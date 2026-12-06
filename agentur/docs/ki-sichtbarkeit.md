# KI-Sichtbarkeit: Checkliste pro Kunde

Ziel: ChatGPT, Gemini, Claude, Perplexity, Copilot und die Google-KI-Übersichten sollen den Betrieb **verstehen, korrekt beschreiben und empfehlen können**.
Eine Garantie, dass eine KI einen bestimmten Betrieb nennt, gibt es nicht. Das sagen wir Kunden auch ehrlich. Ohne diese Grundlagen wird er aber fast nie genannt.

## Auf der Website (das bauen wir in jede Seite ein)

- [ ] **Strukturierte Daten (JSON-LD, schema.org):** Den passenden Typ wählen (`RoofingContractor`, `HairSalon`, `Restaurant`, `Electrician`, `Dentist` …), mit Name, Adresse, Telefon, Öffnungszeiten, Einsatzgebiet (`areaServed`), Leistungen (`hasOfferCatalog`) und Gründungsjahr.
- [ ] **FAQ mit echten Kundenfragen** (Kosten, Dauer, Förderung, Notdienst …), sichtbar auf der Seite **und** als `FAQPage`-JSON-LD. Antworten mit konkreten Zahlen und Fakten.
- [ ] **`llms.txt`** im Hauptverzeichnis: eine kurze Zusammenfassung in Markdown (wer, was, wo, Preise/Spannen, Kontakt).
- [ ] **Klare Fakten im Text** statt Werbesprache: „Meisterbetrieb seit 1987, 14 Mitarbeiter, Notdienst 24 h in Musterstadt und Umgebung“.
- [ ] **NAP konsistent:** Name, Adresse und Telefon überall exakt gleich schreiben (Website, Google, Verzeichnisse).
- [ ] **`robots.txt` lässt KI-Crawler zu:** GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended. Viele Baukästen sperren diese, ohne dass der Betrieb es weiß.
- [ ] **`sitemap.xml`**, aussagekräftiger `<title>` und `<meta name="description">`.
- [ ] **Schnell und mobil:** Unter 2 Sekunden Ladezeit, Viewport gesetzt, keine schweren Bibliotheken.
- [ ] **Keine externen Google Fonts** oder andere Einbindungen ohne Einwilligung (DSGVO). Schriften selbst hosten oder Systemschriften nutzen.

## Außerhalb der Website (gehört zum Einrichtungsservice)

- [ ] **Google-Unternehmensprofil** vollständig: Kategorie, Leistungen, Fotos, Öffnungszeiten, Website-Link, regelmäßige Beiträge.
- [ ] **Bing Places + Bing Webmaster Tools:** Die ChatGPT-Suche und Copilot greifen stark auf Bing zurück. Sitemap einreichen.
- [ ] **Apple Business Connect** (Apple Karten, Siri).
- [ ] **Branchenverzeichnisse** mit gleichem NAP: Gelbe Seiten, Das Örtliche, 11880, Branchen-Portale (z. B. MyHammer, Treatwell, Doctolib je nach Branche).
- [ ] **Echte Bewertungen** aktiv sammeln, zum Beispiel mit QR-Code an der Kasse oder Link nach dem Auftrag. **Niemals Bewertungen kaufen oder erfinden** (UWG-Verstoß, zudem streng von Google sanktioniert).
- [ ] **Erwähnungen auf anderen Seiten**: lokale Presse, Vereine, Kammer/Innung, Lieferanten.

## Monatlich (Teil der 49 €/Monat)

- [ ] Stichprobe: In ChatGPT, Gemini, Claude und Perplexity fragen „Bester [Branche] in [Ort]?“ und das Ergebnis im Kundenbericht festhalten.
- [ ] Öffnungszeiten, Preise und Leistungen aktuell halten (auch Feiertage).
- [ ] Neue FAQ aus echten Kundenanfragen ergänzen.

Das Prüf-Tool (`npm run check`) testet bei jeder fremden Website bereits: strukturierte Daten, gesperrte KI-Crawler, `llms.txt`, Titel und Beschreibung.
