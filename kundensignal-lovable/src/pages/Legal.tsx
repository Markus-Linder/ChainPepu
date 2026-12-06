import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import { config } from "@/config";

// Placeholder legal pages. Replace the text with real content (e.g. from a generator like eRecht24 or a lawyer) before going live.
export default function Legal({ title }: { title: string }) {
  return (
    <>
      <Nav solid cta={false} />
      <main className="legal">
        <h1>{title}</h1>
        <div className="todo"><b>Platzhalter:</b> Diesen Text vor dem Livegang durch rechtssicheren Inhalt ersetzen (Datei <code>src/pages/Legal.tsx</code>).</div>
        {title === "Impressum" && (
          <>
            <p>Angaben gemäß § 5 DDG</p>
            <p>{config.agencyName}<br />{config.owner}<br />{config.street}<br />{config.city}</p>
            <p>Telefon: {config.phone}<br />E-Mail: {config.email}</p>
            <p>Umsatzsteuer-ID: (falls vorhanden)</p>
          </>
        )}
        {title.startsWith("Datenschutz") && (
          <>
            <p>Verantwortlich: {config.agencyName}, {config.owner}, {config.street}, {config.city}, {config.email}.</p>
            <p><b>Anschreiben von Betrieben (Art. 14 DSGVO):</b> Wir verarbeiten öffentlich zugängliche Firmendaten (Name, Adresse, Website) aus Branchenverzeichnissen und Online-Karten, um Betrieben per Post einen kostenlosen Website-Entwurf vorzustellen (berechtigtes Interesse, Art. 6 Abs. 1 lit. f DSGVO). Sie können jederzeit widersprechen (Art. 21 DSGVO) – eine Nachricht an {config.email} genügt. Ihre Daten werden dann gesperrt und nie wieder genutzt.</p>
            <p><b>Kontaktformular und Bestellung:</b> Ihre Angaben speichern wir zur Bearbeitung (Art. 6 Abs. 1 lit. b DSGVO) bei unserem Auftragsverarbeiter Supabase (Server in der EU).</p>
            <p><b>Zahlung:</b> Über Stripe Payments Europe Ltd.</p>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
