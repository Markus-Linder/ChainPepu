import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { config, eur, findPackage } from "@/config";
import { supabase, type Lead } from "@/lib/supabase";
import Login from "./Login";
import { useAdmin } from "./useAdmin";

// Printable letters (DIN A4, window envelope DIN 5008 Form B). "Drucken" → "Als PDF speichern",
// then upload the PDF to an online letter service (e.g. Pingen, LetterXpress).
const PRINT_CSS = `
@page { size: A4; margin: 0; }
@media print { body { background: #fff !important; } .no-print { display: none !important; } .letter { box-shadow: none !important; margin: 0 !important; } }
.letter { position: relative; overflow: hidden; width: 210mm; height: 297mm; margin: 10mm auto; background: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.12);
  padding: 0 20mm 0 25mm; box-sizing: border-box; font: 10pt/1.42 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #121217; page-break-after: always; break-after: page; }
.letter .brand { position: absolute; top: 14mm; right: 20mm; text-align: right; font-size: 8.5pt; color: #646470; }
.letter .brand b { display: block; font-size: 16pt; color: #121217; letter-spacing: -.02em; }
.letter .brand b i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #ff5c35; margin-left: 3px; }
.letter .sender { position: absolute; top: 45mm; left: 25mm; font-size: 7pt; color: #646470; }
.letter .address { position: absolute; top: 50mm; left: 25mm; width: 85mm; height: 40mm; font-size: 11pt; }
.letter .date { position: absolute; top: 92mm; right: 20mm; }
.letter .body { position: absolute; top: 99mm; left: 25mm; right: 20mm; }
.letter h1 { font-size: 14pt; margin: 0 0 3mm; letter-spacing: -.01em; line-height: 1.2; }
.letter .show { display: grid; grid-template-columns: 1fr 36mm; gap: 6mm; align-items: center; margin: 3mm 0; }
.letter img.shot { width: 100%; max-height: 62mm; object-fit: cover; object-position: top; border-radius: 3mm; box-shadow: 0 2mm 6mm rgba(0,0,0,.18); }
.letter .qr { text-align: center; font-size: 8pt; color: #646470; }
.letter .qr img { width: 32mm; height: 32mm; margin: 0 auto; }
.letter .url { font-family: ui-monospace, monospace; font-size: 8pt; word-break: break-all; }
.letter p { margin: 0 0 2.2mm; }
.letter .finding { border-left: 1mm solid #ff5c35; padding: 1mm 0 1mm 4mm; margin: 3mm 0; }
.letter .foot { position: absolute; bottom: 10mm; left: 25mm; right: 20mm; font-size: 7pt; color: #8a8a96; border-top: .2mm solid #ddd; padding-top: 2mm; }
`;

function Letter({ lead, qr }: { lead: Lead; qr: string }) {
  const pkg = findPackage(lead.paket);
  const what = pkg.id === "app" ? "eine eigene App" : pkg.id === "kombi" ? "eine neue Website und eine eigene App" : "eine neue Website";
  const previewUrl = `${config.baseUrl}/previews/${lead.slug}/`;
  const [shot, setShot] = useState(true);
  return (
    <div className="letter">
      <div className="brand"><b>{config.agencyName}<i /></b>{config.domain}<br />{config.phone}<br />{config.email}</div>
      <div className="sender">{config.agencyName} · {config.street} · {config.city}</div>
      <div className="address">{lead.name}<br />{lead.ansprechpartner && <>{lead.ansprechpartner}<br /></>}{lead.strasse}<br />{lead.plz_ort}</div>
      <div className="date">{new Date().toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}</div>
      <div className="body">
        <h1>Wir haben {what} für {lead.name} gebaut.</h1>
        <p>{lead.ansprechpartner ? `Guten Tag ${lead.ansprechpartner},` : "Sehr geehrte Damen und Herren,"}</p>
        <p>wir sind {config.agencyName} und gestalten Websites und Apps für Betriebe in {config.regions.join(" und ")}. Statt Ihnen ein Angebot zu schicken, haben wir einfach losgelegt: Für {lead.name} gibt es jetzt einen <b>fertigen, kostenlosen Entwurf</b> – exklusiv für Sie gestaltet.</p>
        {lead.befund_brief && <div className="finding">Uns ist aufgefallen: {lead.befund_brief}</div>}
        <div className="show">
          {shot ? <img className="shot" src={`/previews/${lead.slug}/vorschau.png`} alt="" onError={() => setShot(false)} /> : <div />}
          <div className="qr"><img src={qr} alt="QR-Code zum Entwurf" /><br />Mit dem Handy scannen<br /><span className="url">{previewUrl}</span></div>
        </div>
        <p>Der Entwurf ist so gebaut, dass Google und KI-Assistenten wie ChatGPT, Gemini und Claude Ihren Betrieb verstehen und empfehlen können. Gefällt er Ihnen, übernehmen Sie ihn direkt auf der Seite – ab {eur(pkg.setupPrice)} einmalig, wir bauen dann Ihre echten Fotos und Texte ein. Gefällt er Ihnen nicht, passiert nichts: Der Entwurf wird nach {config.previewDays} Tagen gelöscht.</p>
        <p>Fragen? Rufen Sie mich gern an: {config.phone}.</p>
        <p>Mit freundlichen Grüßen<br /><br />{config.owner}<br />{config.agencyName}</p>
      </div>
      <div className="foot">
        Ihre Adresse stammt aus öffentlich zugänglichen Quellen{lead.quelle ? ` (${lead.quelle})` : " (Branchenverzeichnisse, Online-Karten)"}. Sie können der Nutzung Ihrer Daten für Werbung jederzeit widersprechen – eine kurze Nachricht an {config.email} genügt. Details: {config.baseUrl}/datenschutz
      </div>
    </div>
  );
}

export default function Briefe() {
  const { session, isAdmin } = useAdmin();
  const [params] = useSearchParams();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const ids = (params.get("ids") ?? "").split(",").filter(Boolean);

  useEffect(() => {
    if (!supabase || !isAdmin || !ids.length) return;
    supabase.from("leads").select("*").in("id", ids).then(async ({ data }) => {
      const list = (data as Lead[]) ?? [];
      setLeads(list);
      const entries = await Promise.all(list.filter((l) => l.slug).map(async (l) =>
        [l.id, await QRCode.toDataURL(`${config.baseUrl}/previews/${l.slug}/`, { margin: 0, width: 400, errorCorrectionLevel: "M" })] as const));
      setQrs(Object.fromEntries(entries));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, params]);

  if (!supabase) return <p className="p-10">Supabase ist nicht verbunden.</p>;
  if (!session) return <Login />;
  if (!isAdmin) return <p className="p-10">Kein Zugriff.</p>;

  const blocked = leads.filter((l) => l.status === "widerspruch");
  const missing = leads.filter((l) => !l.slug && l.status !== "widerspruch");
  const ready = leads.filter((l) => l.slug && l.status !== "widerspruch");

  async function markSent() {
    await supabase!.from("leads").update({ status: "brief" }).in("id", ready.map((l) => l.id));
    alert(`${ready.length} Betriebe auf „Brief verschickt“ gesetzt.`);
  }

  return (
    <div className="bg-[#e9e6e0] min-h-screen py-6">
      <style>{PRINT_CSS}</style>
      <div className="no-print max-w-[210mm] mx-auto mb-4 flex flex-wrap gap-2 items-center">
        <Link className="btn btn-line btn-sm" to="/admin">← Zurück</Link>
        <button className="btn btn-signal btn-sm" disabled={!ready.length} onClick={() => window.print()}>Drucken / Als PDF speichern ({ready.length})</button>
        <button className="btn btn-line btn-sm" disabled={!ready.length} onClick={markSent}>Als verschickt markieren</button>
        {missing.length > 0 && <p className="w-full text-signal">Ohne Entwurf (kein Slug), übersprungen: {missing.map((l) => l.name).join(", ")}</p>}
        {blocked.length > 0 && <p className="w-full text-signal">Widerspruch, übersprungen: {blocked.map((l) => l.name).join(", ")}</p>}
        <p className="w-full text-sm text-muted">Tipp: Im Druckdialog „Ränder: Keine“ und „Hintergrundgrafiken“ aktivieren. Das PDF dann bei Pingen oder LetterXpress hochladen.</p>
      </div>
      {ready.map((l) => <Letter key={l.id} lead={l} qr={qrs[l.id] ?? ""} />)}
    </div>
  );
}
