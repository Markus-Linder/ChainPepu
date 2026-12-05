# ChainPepu

An international multiplayer economy game: build a company, produce, ship and trade in a shared world.
*Eine internationale Multiplayer-Wirtschaftssimulation: Firma aufbauen, produzieren, liefern und handeln.*

> **Phase 1 – play money only.** No real money is in the game yet. See the roadmap below.

## Spielprinzip

- **Weltkarte** mit drei Städten (Northport, Riverside, Hilltown). Grundstücke: Ackerland, Gewerbegebiet, Innenstadt, Wohngebiet, Stadtmarkt.
- **Rollen:** Bauer (Weizenfeld, Gewächshaus), Produzent (Mühle, Soßenfabrik, Bäckerei, Pizzeria), Logistik (LKW-Depot, Transporter, LKW, Sattelzug), Händler. Jeder kann alles kombinieren.
- **Lieferketten:** Weizen → Mehl → Brot, und Weizen + Tomaten → Mehl + Soße → Pizza.
- **Waren liegen immer an einem Ort.** Wer sie woanders braucht, muss sie transportieren lassen. So bekommen Logistik-Spieler echte Aufträge.
- **Frachtaufträge:** Ein Spieler vergibt einen Auftrag, ein anderer Spieler fährt. Die Belohnung liegt bis zur Lieferung in Treuhand.
- **Spielermarkt:** Waren an andere Spieler verkaufen. Abgeholt wird beim Verkäufer.
- **Stadtmärkte (NPC-Kunden):** Hier wird an die Stadt verkauft. Die Preise fallen, wenn viel verkauft wird, und erholen sich danach.
- **Villa** als Statussymbol für Prestige und die **Rangliste** nach Firmenwert.
- **Plattform-Einnahmen:** 5 % Gebühr auf jeden Handel zwischen Spielern und auf jede Frachtbelohnung. Dazu kommen Einnahmen aus Grundstücks-, Bau- und Fahrzeugkäufen. Alles wird im Ledger gebucht.
- **Sprachen:** Englisch und Deutsch. Eine weitere Sprache kommt dazu, indem man `public/i18n/<code>.json` anlegt und sie in `LANGS` in `public/app.js` einträgt. Ein Test prüft, dass alle Sprachen vollständig sind.

## Starten

Voraussetzung: Node.js ≥ 22.13 (nutzt das eingebaute SQLite, keine Datenbank-Installation nötig).

```bash
npm install
```

```bash
npm start
```

Danach http://localhost:3000 öffnen. Für schnelles Testen laufen Produktion und Fahrten mit `npm run dev` zehnmal so schnell (`TIME_SCALE=0.1`).

```bash
npm test
```

Umgebungsvariablen:

| Variable | Bedeutung | Standard |
|---|---|---|
| `PORT` | HTTP-Port | `3000` |
| `DB_FILE` | SQLite-Datei | `data/chainpepu.db` |
| `TIME_SCALE` | Faktor für alle Spielzeiten | `1` |
| `ADMIN_TOKEN` | Schützt `GET /api/admin/stats` (Plattform-Einnahmen) über den Header `x-admin-token` | nicht gesetzt → gesperrt |

## Aufbau

```
src/config.js   Spielbalance: Waren, Gebäude, Fahrzeuge, Preise, Gebühren
src/db.js       SQLite-Schema und Erzeugung der Weltkarte
src/game.js     Spiellogik (jede Aktion in einer Transaktion, Geld als ganze Zahlen)
src/server.js   HTTP-API (Express), Login per HttpOnly-Cookie
public/         Web-App ohne Build-Schritt, läuft auch auf dem Handy
test/           Tests für Spiellogik, API und Übersetzungen
```

## Roadmap

**Phase 1 – Spielgeld (jetzt):** Den Kern spielbar machen und mit einer Test-Community die Balance finden.
Nächste Ideen: Mitarbeiter einstellen (andere Spieler anstellen), Kaufaufträge, mehr Lieferketten (Milch, Holz, Metall), Straßen und Routen, Firmen mit mehreren Inhabern, Chat, Events.

**Phase 2 – Echtgeld (erst nach rechtlicher Prüfung):**
- Firma (GmbH/UG) gründen und die Spielregeln von einem Anwalt (Glücksspiel- und Zahlungsrecht) prüfen lassen.
- Wallets und Auszahlungen nur über einen lizenzierten Anbieter (z. B. Mangopay oder Stripe Connect), inklusive KYC und Geldwäscheprüfung. Niemals selbst Kundengeld verwalten.
- **Kein Zufall bei Echtgeld:** Der Ertrag darf nur von Planung und Können abhängen (keine Lootboxen, kein zufälliges Wetter, keine Glücksräder).
- **Kein Schneeballsystem und keine Renditeversprechen:** Die Wirtschaft muss von Spielern getragen werden, die zum Spaß Geld ausgeben (Statusgüter, Erlebnisse), nicht von neuen Spielern, die die alten bezahlen. Die NPC-Stadtnachfrage der Spielgeld-Phase muss dann durch solche echten Ausgaben finanziert werden.
- Meldepflicht für Plattformen (DAC7), Jugendschutz (Echtgeld erst ab 18), Länder schrittweise freischalten (EU/UK zuerst, die USA zuletzt).
