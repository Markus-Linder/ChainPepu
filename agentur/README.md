# Kundensignal: Agentur-System

Exklusive Websites und Apps für lokale Betriebe, gefunden bei Google und in der KI.
Dieses Paket enthält alles für den Ablauf **Betriebe finden → kostenloser Entwurf → Brief mit QR-Code → Kunde bestellt mit einem Klick**.

```
site/                      Statische Website, deploybar auf Netlify, Vercel oder Cloudflare Pages
  index.html               Agentur-Startseite (kundensignal.de)
  config.json              ← Name, Kontakt, Pakete, Preise, Stripe-Links: hier alles anpassen
  bestellen/               Bestellseite (Paketwahl → Stripe Payment Link oder E-Mail)
  previews/<slug>/         Ein Entwurf pro Kunde (noindex, nur per Link erreichbar)
  previews/_shared/        Entwurf-Leiste „Website übernehmen →“
  impressum.html …         Platzhalter: vor dem Livegang ausfüllen!
  robots.txt, llms.txt, sitemap.xml
tools/
  check-websites.js        Prüft Websites und sortiert Betriebe nach Bedarf (inkl. KI-Sichtbarkeit)
  make-letters.js          Erzeugt pro Betrieb einen Brief (PDF) mit Screenshot und QR-Code
  serve.js                 Lokaler Server für die Vorschau
leads/                     Betriebslisten (CSV) und Prüfergebnisse
briefe/                    Erzeugte Brief-PDFs
docs/ki-sichtbarkeit.md    Checkliste KI-Sichtbarkeit für jeden Kunden
```

## Einrichtung

```bash
cd agentur
```

```bash
npm install
```

```bash
npm run serve
```

Danach http://localhost:4000 öffnen (Agentur-Seite, Beispiele und Bestellseite).

## Der Ablauf

### 1. Betriebe finden
Eine CSV-Datei in `leads/` anlegen (Spalten: `name;branche;bundesland;ansprechpartner;strasse;plz_ort;telefon;website;quelle`, wie im Admin-Import) oder von Claude erstellen lassen („Suche Elektriker in Augsburg“). Nur öffentlich zugängliche **Firmendaten** sammeln, kein Scraping von Google Maps.

### 2. Websites prüfen
```bash
npm run check -- leads/augsburg.csv
```
Ergebnis: `leads/augsburg.ergebnis.csv`, sortiert nach Punktzahl. Oben stehen die Betriebe, die eine neue Seite am dringendsten brauchen, mit konkretem Befund („nicht für Handys optimiert“, „Impressum fehlt“, „sperrt KI-Suchen aus“ …).

### 3. Entwurf bauen
Für die besten Kandidaten baut Claude einen **individuellen** Entwurf unter `site/previews/<slug>/`. Qualitätsmaßstab sind die Beispiele `demo-dachdeckerei` (Website) und `demo-app-friseur` (App). Regeln:
- Eigenes Design pro Betrieb, keine Vorlage. Wow-Effekt durch Animation, Interaktion und starke Typografie.
- **Keine Fotos oder Texte von der alten Website übernehmen** (Urheberrecht). Texte neu schreiben, Bilder als Illustration oder lizenzfrei.
- `<meta name="robots" content="noindex, nofollow">` und die Entwurf-Leiste einbinden:
  `<script src="../_shared/vorschau.js" data-slug="<slug>" data-firma="<Firmenname>" data-paket="website|app|kombi" defer></script>`
- KI-Sichtbarkeit nach `docs/ki-sichtbarkeit.md` (JSON-LD, FAQ, `llms.txt`).
- Keine erfundenen Bewertungen als echt darstellen. Beispiel-Texte sind als „Entwurf“ gekennzeichnet.

### 4. Briefe erzeugen und verschicken
`leads/briefe.csv` anlegen (Spalten: `firma,ansprechpartner,strasse,plz_ort,slug,paket,befund`, siehe `leads/beispiel-briefe.csv`), dann:
```bash
npm run letters -- leads/briefe.csv
```
Die PDFs in `briefe/` bei einem Online-Briefdienst (z. B. Pingen, LetterXpress) hochladen. Die drucken und verschicken sie für ca. 1–1,50 € pro Brief.

**Warum Brief statt E-Mail?** Ungefragte Werbe-E-Mails sind in Deutschland auch an Firmen verboten (§ 7 UWG) und werden teuer abgemahnt. Briefe sind erlaubt. Jeder Brief enthält den Hinweis auf die Datenquelle und das Widerspruchsrecht (DSGVO Art. 14/21). Wer widerspricht, bekommt keine Post mehr; dafür eine Sperrliste führen. Per E-Mail schreiben wir erst, wenn der Betrieb sich meldet.

### 5. Bestellung
Der Kunde klickt im Entwurf auf „Website übernehmen“ → `bestellen/` → wählt das Paket → bezahlt über den Stripe Payment Link (`client_reference_id` = Entwurf-Slug). Ohne Stripe-Link wird die Bestellung als E-Mail vorbereitet.

### 6. Aufräumen
Nicht bestellte Entwürfe nach `previewDays` (Standard 30) aus `site/previews/` löschen.

## Vor dem Livegang

- [ ] Gewerbe anmelden; Kleinunternehmerregelung oder Umsatzsteuer klären (Preise in `config.json` sind netto angegeben)
- [ ] `config.json` ausfüllen: Name, Adresse, Telefon, E-Mail-Postfach `hallo@kundensignal.de` einrichten
- [ ] Impressum, Datenschutzerklärung und AGB erstellen (Generator wie eRecht24 oder Anwalt)
- [ ] Stripe-Konto anlegen, pro Paket einen **Payment Link** erstellen (Einrichtung + Abo) und in `config.json` eintragen
- [ ] Hosting: Ordner `site/` bei Netlify, Vercel oder Cloudflare Pages deployen und `kundensignal.de` verbinden
- [ ] Google-Unternehmensprofil und Bing Webmaster Tools für Kundensignal selbst einrichten
- [ ] Vorlage für einen Kundenvertrag mit Auftragsverarbeitung (AVV), weil ihr die Websites der Kunden hostet

## Tests

```bash
npm test
```
