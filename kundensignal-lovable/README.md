# Kundensignal: Lovable + Supabase

Websites und Apps mit Wow-Effekt für Betriebe in **Baden-Württemberg und Bayern**, gefunden bei Google und in der KI.
Dieses Projekt ist die komplette Agentur als React-App (Vite, TypeScript, Tailwind, Supabase), so aufgebaut wie ein Lovable-Projekt.

## Was drin ist

| Seite | Zweck |
|---|---|
| `/` | Agentur-Startseite mit KI-Chat-Demo, Beispielen, Preisen, FAQ und Anfrageformular (speichert in Supabase) |
| `/bestellen` | Bestellseite: Paket wählen → Bestellung in Supabase → Stripe-Zahlungslink |
| `/admin` | Dein Bereich (Login): Betriebe importieren, Websites prüfen, Entwürfe zuordnen, Status pflegen |
| `/admin/briefe` | Druckfertige Briefe (A4, Fensterumschlag) mit Screenshot und QR-Code zum Entwurf |
| `/previews/<slug>/` | Ein Entwurf pro Betrieb (statisches HTML, nicht bei Google gelistet) |
| `/impressum`, `/datenschutz`, `/agb` | **Platzhalter, vor dem Livegang ausfüllen** |

```
src/config.ts                         ← Name, Kontakt, Pakete, Preise, Stripe-Links: HIER anpassen
src/pages/                            Seiten (Index, Bestellen, Legal, admin/…)
public/previews/                      Entwürfe für Kunden + Beispiele
supabase/migrations/…_init.sql        Datenbank (Betriebe, Anfragen, Bestellungen, Admins)
supabase/functions/check-website/     Website-Prüfung (Supabase Edge Function)
beispiel-daten/betriebe-vorlage.csv   Vorlage für den Import von Betrieben
```

## Einrichtung in 4 Schritten

### 1. Projekt nach Lovable bringen
Lovable kann keinen fertigen Code hochladen, aber es synchronisiert mit GitHub. So geht's:

1. In Lovable ein **neues Projekt** anlegen (egal welcher Inhalt).
2. Oben rechts **GitHub → Connect** wählen. Lovable legt ein Repository in deinem GitHub an.
3. Dieses Repository öffnen und **den kompletten Inhalt dieses Ordners hineinkopieren**, die vorhandenen Dateien überschreiben.
   Am einfachsten auf github.com: „Add file → Upload files“ und alle Dateien und Ordner aus der ZIP hineinziehen.
   Oder lass es mich machen: Gib mir Zugriff auf das Repository, dann pushe ich den Code direkt.
4. Lovable übernimmt die Änderung automatisch. Danach kannst du in Lovable weiter per Chat ändern.

### 2. Supabase einrichten
1. Auf supabase.com ein Projekt anlegen, Region **Frankfurt (eu-central-1)**.
2. **SQL Editor** öffnen, den Inhalt von `supabase/migrations/20261206000000_init.sql` einfügen und ausführen.
3. **Authentication → Users → Add user**: deinen Admin-Benutzer mit E-Mail und Passwort anlegen.
4. **Authentication → Sign In / Providers**: „Allow new users to sign up“ **ausschalten**. Dann kann sich niemand sonst registrieren.
5. Im SQL Editor dich als Admin eintragen:
   ```sql
   insert into public.admins (email) values ('deine@email.de');
   ```
6. **Project Settings → API**: „Project URL“ und „anon public key“ kopieren und in `src/lib/supabase.ts` bei `SUPABASE_URL` und `SUPABASE_ANON_KEY` einfügen.
   Bei Vercel oder Netlify stattdessen die Umgebungsvariablen `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` setzen.

### 3. Website-Prüfung (Edge Function) deployen
Mit der Supabase CLI auf deinem Rechner, im Projektordner:
```bash
npx supabase login
```
```bash
npx supabase link --project-ref DEINE_PROJEKT_ID
```
```bash
npx supabase functions deploy check-website
```
Die Projekt-ID steht in der Supabase-URL (`https://DEINE_PROJEKT_ID.supabase.co`).

### 4. Livegang
- [ ] `src/config.ts`: echter Name, Adresse, Telefon, E-Mail; Postfach `hallo@kundensignal.de` einrichten
- [ ] Impressum, Datenschutz, AGB in `src/pages/Legal.tsx` ersetzen (Generator wie eRecht24 oder Anwalt)
- [ ] Gewerbe anmelden; Kleinunternehmerregelung oder Umsatzsteuer klären (Preise sind netto)
- [ ] Stripe: pro Paket einen **Payment Link** anlegen und in `src/config.ts` bei `stripePaymentLink` eintragen
- [ ] In Lovable **Publish** und die Domain `kundensignal.de` verbinden (Settings → Domains)
- [ ] Google-Unternehmensprofil und Bing Webmaster Tools für Kundensignal einrichten
- [ ] Vertragsvorlage mit Auftragsverarbeitung (AVV) für Kunden, weil ihr deren Websites hostet

## Der tägliche Ablauf

1. **Betriebe finden:** Claude sucht Betriebe in BW und Bayern (nur öffentliche Firmendaten) und liefert eine CSV im Format von `beispiel-daten/betriebe-vorlage.csv`.
2. **Importieren:** `/admin` → „CSV importieren“. Duplikate werden übersprungen.
3. **Prüfen:** „Ungeprüfte prüfen“. Jeder Betrieb bekommt Punkte und Befunde (Handy, HTTPS, Impressum, KI-Sichtbarkeit …). Je höher die Punktzahl, desto dringender braucht er eine neue Seite.
4. **Entwurf bauen:** Für die besten Kandidaten baut Claude einen individuellen Entwurf unter `public/previews/<slug>/` und erstellt dafür `vorschau.png` (Screenshot für den Brief). Im Admin den Slug und einen Satz für den Brief eintragen.
5. **Briefe:** Betriebe auswählen → „Briefe für Auswahl“ → „Drucken / Als PDF speichern“. Das PDF bei Pingen oder LetterXpress hochladen (ca. 1–1,50 € pro Brief). Danach „Als verschickt markieren“.
6. **Bestellung:** Der Betrieb scannt den QR-Code, sieht seinen Entwurf, klickt „Website übernehmen“ und bestellt. Die Bestellung landet in Supabase (Tabelle `bestellungen`) und geht zu Stripe.
7. **Aufräumen:** Nicht bestellte Entwürfe nach 30 Tagen aus `public/previews/` löschen. Wer widerspricht, bekommt den Status „Widerspruch“; für diese Betriebe werden keine Briefe mehr erzeugt.

**Warum Brief statt E-Mail?** Ungefragte Werbe-E-Mails sind in Deutschland auch an Firmen verboten (§ 7 UWG) und werden abgemahnt. Briefe sind erlaubt. Jeder Brief nennt die Datenquelle und das Widerspruchsrecht (DSGVO Art. 14/21).

### Regeln für Entwürfe
- Eigenes Design pro Betrieb, keine Vorlage. Maßstab: `public/previews/demo-dachdeckerei` (Website) und `demo-app-friseur` (App).
- **Keine Fotos oder Texte der alten Website übernehmen** (Urheberrecht).
- `<meta name="robots" content="noindex, nofollow">` und die Entwurf-Leiste einbinden:
  `<script src="../_shared/vorschau.js" data-slug="<slug>" data-firma="<Firmenname>" data-paket="website|app|kombi" defer></script>`
- KI-Sichtbarkeit: JSON-LD (`LocalBusiness`-Typ, FAQ), `llms.txt`, klare Fakten. Keine erfundenen Bewertungen als echt ausgeben.

## Lokal entwickeln
```bash
npm install
```
```bash
npm run dev
```
```bash
npm test
```
