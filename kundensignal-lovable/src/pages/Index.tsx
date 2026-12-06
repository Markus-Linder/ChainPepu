import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import { config, eur } from "@/config";
import { supabase } from "@/lib/supabase";
import { useReveal } from "@/lib/useReveal";

// AI chat demo: fictional example businesses, clearly labelled "Beispiel".
const CHAT: [who: "user" | "ai", html: string][] = [
  ["user", "Welcher Dachdecker in Musterstadt ist gut und hat einen Notdienst?"],
  ["ai", "Eine gute Wahl ist die <b>Dachdeckerei Berger</b> – ein Meisterbetrieb seit 1987 mit 24-Stunden-Notdienst bei Sturmschäden. Sie bietet Neueindeckung, Dachsanierung mit Förderberatung und Solar-Montage an. Erreichbar unter 0000 000000."],
  ["user", "Und ein Friseur, bei dem ich online buchen kann?"],
  ["ai", "Bei <b>Salon Lumi</b> kannst du direkt in der App buchen und sammelst dabei Stempel – der 10. Besuch bringt eine Pflege-Behandlung gratis."],
];

function ChatDemo() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let stopped = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    (async function play() {
      while (!stopped && box.current) {
        box.current.innerHTML = "";
        for (const [who, html] of CHAT) {
          if (stopped || !box.current) return;
          const m = document.createElement("div");
          m.className = `msg ${who}`;
          box.current.append(m);
          await sleep(60);
          m.classList.add("show");
          if (who === "user" && !reduced) {
            m.classList.add("typing");
            for (const ch of html) {
              if (stopped) return;
              m.textContent += ch;
              await sleep(28);
            }
            m.classList.remove("typing");
          } else m.innerHTML = html;
          await sleep(who === "user" ? 700 : 2600);
        }
        await sleep(4000);
      }
    })();
    return () => { stopped = true; };
  }, []);
  return (
    <div className="chat" aria-label="Beispiel: Eine KI empfiehlt einen lokalen Betrieb">
      <div className="chat-head"><i />KI-Assistent · Beispiel</div>
      <div ref={box} />
    </div>
  );
}

const FAQ: [string, string][] = [
  ["Was bedeutet KI-Sichtbarkeit?", "Immer mehr Menschen fragen ChatGPT, Gemini oder Claude statt Google: „Welcher Elektriker in meiner Nähe ist gut?“. Wir bauen Ihre Website so, dass diese KI-Assistenten Ihren Betrieb verstehen, korrekt beschreiben und empfehlen können – mit strukturierten Daten, klaren Fakten, einer llms.txt und den richtigen Einträgen in Verzeichnissen. Eine Garantie, dass eine KI Sie nennt, kann niemand seriös geben – aber ohne diese Grundlagen nennt sie Sie fast sicher nicht."],
  ["In welcher Region arbeiten Sie?", "Wir arbeiten für Betriebe in Baden-Württemberg und Bayern – vom Handwerksbetrieb in Stuttgart, Ulm oder Freiburg bis zum Salon in München, Augsburg oder Nürnberg. Alles läuft online, auf Wunsch telefonisch oder per Video."],
  ["Muss ich vorher etwas bezahlen?", "Nein. Wir bauen Ihnen vorab einen kostenlosen, unverbindlichen Entwurf. Sie zahlen nur, wenn er Ihnen gefällt und Sie ihn übernehmen möchten."],
  ["Wie schnell ist meine Website online?", "Meist innerhalb von 5 bis 10 Werktagen nach Ihrer Bestellung, sobald wir Ihre Fotos, Texte und Daten haben."],
  ["Brauche ich für die App den App Store?", "Nein. Ihre App ist eine installierbare Web-App: Ihre Kunden fügen sie mit einem Tipp zum Startbildschirm hinzu, auf iPhone und Android. Keine App-Store-Gebühren, keine Wartezeit auf Freigaben."],
];

function ContactForm() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (!supabase) {
      // Supabase not connected yet: hand the request over to the mail program.
      const body = `Betrieb: ${f.firma}\nName: ${f.name}\nTelefon: ${f.telefon}\nWebsite: ${f.website}\n\n${f.nachricht}`;
      location.href = `mailto:${config.email}?subject=${encodeURIComponent("Kostenloser Entwurf")}&body=${encodeURIComponent(body)}`;
      return;
    }
    setState("sending");
    const { error } = await supabase.from("anfragen").insert({
      firma: f.firma, name: f.name, email: f.email, telefon: f.telefon, website: f.website, nachricht: f.nachricht,
    });
    setState(error ? "error" : "sent");
  }
  if (state === "sent") {
    return <p className="lead" style={{ position: "relative", margin: "1rem auto" }}>Danke! Wir melden uns in Kürze mit Ihrem Entwurf.</p>;
  }
  const input = "w-full rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-white placeholder:text-white/50 outline-none focus:border-signal";
  return (
    <form onSubmit={submit} className="relative grid gap-3 max-w-xl mx-auto text-left sm:grid-cols-2">
      <input className={input} name="firma" placeholder="Betrieb *" required maxLength={200} />
      <input className={input} name="name" placeholder="Ihr Name" maxLength={200} />
      <input className={input} name="email" type="email" placeholder="E-Mail *" required maxLength={200} />
      <input className={input} name="telefon" placeholder="Telefon" maxLength={60} />
      <input className={`${input} sm:col-span-2`} name="website" placeholder="Aktuelle Website (falls vorhanden)" maxLength={300} />
      <textarea className={`${input} sm:col-span-2`} name="nachricht" rows={3} placeholder="Was ist Ihnen wichtig?" maxLength={3000} />
      <p className="sm:col-span-2 text-sm text-white/60">
        Mit dem Absenden willigen Sie ein, dass wir Ihre Angaben zur Bearbeitung der Anfrage nutzen. Details in der <Link className="underline" to="/datenschutz">Datenschutzerklärung</Link>.
      </p>
      <button className="btn btn-signal sm:col-span-2" disabled={state === "sending"}>
        {state === "sending" ? "Wird gesendet …" : "Kostenlosen Entwurf anfordern →"}
      </button>
      {state === "error" && <p className="sm:col-span-2 text-signal-2">Das hat nicht geklappt. Bitte schreiben Sie uns an {config.email}.</p>}
    </form>
  );
}

export default function Index() {
  useReveal();
  return (
    <>
      <Nav />
      <header className="hero" id="top">
        <div className="glow" /><div className="glow two" />
        <div className="rings"><span /><span /><span /></div>
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">Websites · Apps · KI-Sichtbarkeit · {config.regions.join(" & ")}</p>
            <h1>Ihre Kunden fragen jetzt die <span className="grad">KI.</span> Sagt sie Ihren Namen?</h1>
            <p className="lead">
              Wir bauen Betrieben in Baden-Württemberg und Bayern exklusive Websites und Apps mit Wow-Effekt – so gebaut,
              dass Google <em>und</em> ChatGPT, Gemini &amp; Claude Sie finden und empfehlen.
            </p>
            <div className="ctas">
              <a className="btn btn-signal" href="#kontakt">Kostenlosen Entwurf anfordern →</a>
              <a className="btn btn-line" href="#beispiele">Beispiele ansehen</a>
            </div>
          </div>
          <ChatDemo />
        </div>
      </header>

      <section><div className="wrap">
        <div className="head reveal"><p className="eyebrow">Was wir machen</p><h2>Gefunden werden. Begeistern. Kunden gewinnen.</h2></div>
        <div className="bento">
          <div className="tile t-a reveal"><div className="ico">🤖</div><h3>KI-Sichtbarkeit</h3>
            <p>Wenn jemand ChatGPT fragt „Welcher Friseur in Augsburg ist gut?“ oder „Elektriker in Heilbronn mit Notdienst?“, soll Ihr Name fallen. Wir liefern der KI die Fakten über Ihren Betrieb so, dass sie Sie versteht und empfehlen kann.</p>
            <div className="ai-logos">{["ChatGPT", "Gemini", "Claude", "Perplexity", "Copilot", "Google KI-Übersicht"].map((n) => <span key={n}>{n}</span>)}</div>
          </div>
          <div className="tile t-b reveal"><div className="ico">✨</div><h3>Websites mit Wow-Effekt</h3><p>Keine Baukasten-Vorlage, die jeder hat. Jede Seite wird exklusiv für Ihren Betrieb gestaltet – mit Animationen, die man nicht vergisst, und perfekt auf dem Handy.</p></div>
          <div className="tile t-c reveal"><div className="ico">📲</div><h3>Eigene App</h3><p>Terminbuchung, Stempelkarte, Bestellungen – Ihre App auf dem Handy Ihrer Kunden, ohne App Store.</p></div>
          <div className="tile t-d reveal"><div className="ico">🔎</div><h3>Google &amp; Maps</h3><p>Strukturierte Daten, schnelle Ladezeit und ein gepflegtes Google-Profil für mehr Anrufe aus Ihrer Region.</p></div>
          <div className="tile t-e reveal"><div className="ico">🛡️</div><h3>Rundum-Service</h3><p>Hosting in Deutschland, Updates, Sicherheit, Impressum &amp; Datenschutz – Sie kümmern sich um Ihre Kunden.</p></div>
        </div>
      </div></section>

      <section id="beispiele" style={{ paddingTop: 0 }}><div className="wrap">
        <div className="head reveal"><p className="eyebrow">Beispiele</p><h2>Klicken Sie rein. Fühlen Sie den Unterschied.</h2></div>
        <div className="examples">
          <a className="example reveal" href="/previews/demo-dachdeckerei/" target="_blank" rel="noopener">
            <div className="shot" style={{ background: "#0f1a2b" }}><iframe src="/previews/demo-dachdeckerei/" loading="lazy" title="Vorschau Dachdeckerei" tabIndex={-1} /></div>
            <div className="meta"><b>Dachdeckerei · Website</b><span>Ansehen →</span></div>
          </a>
          <a className="example reveal" href="/previews/demo-app-friseur/" target="_blank" rel="noopener">
            <div className="shot" style={{ background: "#1d1a22" }}><iframe src="/previews/demo-app-friseur/" loading="lazy" title="Vorschau Friseur-App" tabIndex={-1} /></div>
            <div className="meta"><b>Friseursalon · App</b><span>Ausprobieren →</span></div>
          </a>
        </div>
      </div></section>

      <section style={{ paddingTop: 0 }}><div className="wrap">
        <div className="head reveal"><p className="eyebrow">So einfach geht's</p><h2>Erst sehen, dann entscheiden.</h2></div>
        <div className="steps">
          <div className="step reveal"><h3>Kostenloser Entwurf</h3><p>Wir bauen Ihnen vorab einen echten Entwurf Ihrer neuen Website oder App – unverbindlich.</p></div>
          <div className="step reveal"><h3>Ansehen &amp; bestellen</h3><p>Gefällt er Ihnen? Mit einem Klick übernehmen. Sonst entstehen keine Kosten.</p></div>
          <div className="step reveal"><h3>Feinschliff</h3><p>Wir bauen Ihre Fotos, Texte, Preise und Wünsche ein.</p></div>
          <div className="step reveal"><h3>Live &amp; sichtbar</h3><p>In wenigen Tagen online – bei Google, Maps und in der KI.</p></div>
        </div>
      </div></section>

      <section id="preise" style={{ paddingTop: 0 }}><div className="wrap">
        <div className="head reveal"><p className="eyebrow">Preise</p><h2>Klare Pakete. Keine Überraschungen.</h2><p className="lead">Alle Preise zzgl. MwSt.</p></div>
        <div className="prices">
          {config.packages.map((p) => (
            <div key={p.id} className={`price-card reveal ${p.id === "kombi" ? "hot" : ""}`}>
              <b>{p.name}</b>
              <div className="amount">{eur(p.setupPrice)}</div>
              <div className="per">einmalig + {eur(p.monthlyPrice)} / Monat</div>
              <ul>{p.includes.map((i) => <li key={i}>{i}</li>)}</ul>
              <Link className={`btn ${p.id === "kombi" ? "btn-signal" : "btn-line"}`} to={`/bestellen?paket=${p.id}`}>Paket wählen</Link>
            </div>
          ))}
        </div>
      </div></section>

      <section style={{ paddingTop: 0 }}><div className="wrap" style={{ maxWidth: 860 }}>
        <div className="head reveal"><p className="eyebrow">Fragen</p><h2>Gut zu wissen.</h2></div>
        <div className="reveal">
          {FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </div></section>

      <section id="kontakt" style={{ paddingTop: 0 }}><div className="wrap">
        <div className="cta-band reveal">
          <div className="rings"><span /><span /><span /></div>
          <h2 style={{ position: "relative" }}>Ihr kostenloser Entwurf wartet.</h2>
          <p className="lead" style={{ position: "relative" }}>Nennen Sie uns Ihren Betrieb und Ihre Website (falls vorhanden) – wir melden uns mit einem Entwurf.</p>
          <ContactForm />
        </div>
      </div></section>
      <Footer />
    </>
  );
}
