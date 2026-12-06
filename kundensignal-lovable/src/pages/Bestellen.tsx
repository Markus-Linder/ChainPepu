import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Nav from "@/components/Nav";
import { config, eur, findPackage, type PackageId } from "@/config";
import { supabase } from "@/lib/supabase";

export default function Bestellen() {
  const [params] = useSearchParams();
  const site = (params.get("site") ?? "").slice(0, 100);
  const firmaParam = (params.get("firma") ?? "").slice(0, 200);
  const [chosen, setChosen] = useState<PackageId>(findPackage(params.get("paket")).id);
  const [agb, setAgb] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const p = findPackage(chosen);
  const what = p.id === "app" ? "App" : p.id === "kombi" ? "Website + App" : "Website";

  const mailHref = (f?: Record<string, string>) => {
    const subject = encodeURIComponent(`Bestellung ${p.name}${firmaParam ? ` – ${firmaParam}` : ""}`);
    const body = encodeURIComponent(
      `Hallo ${config.agencyName},\n\nwir möchten das Paket „${p.name}“ bestellen.\nEntwurf: ${site || "-"}\nBetrieb: ${f?.firma || firmaParam || "-"}\n\nAnsprechpartner: ${f?.name ?? ""}\nTelefon: ${f?.telefon ?? ""}\n`,
    );
    return `mailto:${config.email}?subject=${subject}&body=${body}`;
  };

  async function order(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    if (supabase) {
      const { error: err } = await supabase.from("bestellungen").insert({
        paket: p.id, site, firma: f.firma, name: f.name, email: f.email, telefon: f.telefon,
      });
      if (err) {
        setBusy(false);
        setError(`Das hat nicht geklappt. Bitte schreiben Sie uns an ${config.email}.`);
        return;
      }
    }
    if (p.stripePaymentLink) {
      // Stripe Payment Links accept client_reference_id, so each payment is matched to its draft.
      const url = new URL(p.stripePaymentLink);
      if (site) url.searchParams.set("client_reference_id", site.replace(/[^\w-]/g, "_"));
      if (f.email) url.searchParams.set("prefilled_email", f.email);
      location.href = url.toString();
    } else if (supabase) {
      setBusy(false);
      setDone(true);
    } else {
      location.href = mailHref(f);
    }
  }
  const input = "w-full rounded-xl border border-line px-4 py-3 bg-white outline-none focus:border-signal";
  return (
    <>
      <Nav solid cta={false} />
      <main className="order">
        <p className="eyebrow">Bestellung</p>
        <h1 style={{ fontSize: "clamp(2rem,5vw,3.4rem)" }}>{firmaParam ? `${firmaParam}: ` : ""}Ihre neue {what} – in wenigen Tagen online.</h1>
        <p className="lead">Wählen Sie Ihr Paket. Nach der Bestellung melden wir uns innerhalb von 24 Stunden, übernehmen Ihre echten Fotos, Texte und Daten und schalten alles frei.</p>
        <div className="packs">
          {config.packages.map((x) => (
            <div key={x.id} className={`pack ${x.id === p.id ? "sel" : ""}`} onClick={() => setChosen(x.id)} role="button" tabIndex={0}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setChosen(x.id)}>
              <h3>{x.name}</h3>
              <div className="price">{eur(x.setupPrice)} <small>einmalig</small></div>
              <div className="fine">+ {eur(x.monthlyPrice)} / Monat</div>
              <ul>{x.includes.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
        {done ? (
          <div className="checkout"><b>Vielen Dank für Ihre Bestellung!</b><p>Wir melden uns innerhalb von 24 Stunden bei Ihnen und schicken Ihnen die Rechnung.</p></div>
        ) : (
          <form className="checkout" onSubmit={order}>
            <div>
              <b>{p.name}{firmaParam ? ` für ${firmaParam}` : ""}: {eur(p.setupPrice)} einmalig + {eur(p.monthlyPrice)} / Monat</b>
              {site && <div className="fine">Entwurf: {site}</div>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className={input} name="firma" defaultValue={firmaParam} placeholder="Betrieb *" required maxLength={200} />
              <input className={input} name="name" placeholder="Ihr Name *" required maxLength={200} />
              <input className={input} name="email" type="email" placeholder="E-Mail *" required maxLength={200} />
              <input className={input} name="telefon" placeholder="Telefon" maxLength={60} />
            </div>
            <label>
              <input type="checkbox" checked={agb} onChange={(e) => setAgb(e.target.checked)} />
              <span>Ich bestelle als Unternehmer und akzeptiere die <Link to="/agb" target="_blank">AGB</Link>. Die monatliche Gebühr ist nach einer Mindestlaufzeit von 12 Monaten monatlich kündbar.</span>
            </label>
            <button className="btn btn-signal" disabled={!agb || busy}>{busy ? "Einen Moment …" : "Jetzt verbindlich bestellen"}</button>
            {error && <p className="text-signal">{error}</p>}
            <p className="fine">
              Alle Preise zzgl. gesetzlicher MwSt. Lieber erst sprechen? <a href={`tel:${config.phone.replace(/\s/g, "")}`}>Rufen Sie uns an</a> oder <a href={mailHref()}>schreiben Sie uns</a>.
            </p>
          </form>
        )}
      </main>
    </>
  );
}
