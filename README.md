# ONYX – The Creator Book

Prototyp einer App für iOS und Android (Expo / React Native): ein durchsuchbares Verzeichnis für Streamer und Creator, in dem Wachstum statt Größe zählt. „ONYX“ ist ein Arbeitstitel.

| Start | Book & Suche | Drops | Verdienen |
|---|---|---|---|
| ![](docs/1-welcome.png) | ![](docs/3-book.png) | ![](docs/6-drops.png) | ![](docs/7-earn.png) |

## Starten

```bash
npm install
```

```bash
npx expo start
```

Dann den QR-Code mit Expo Go scannen oder `w` für die Web-Vorschau drücken.

## Das Konzept

| Mechanik | Was sie bewirkt | Wo im Code |
|---|---|---|
| **Suche zuerst** | Die Startseite ist eine Suchleiste mit Filtern (Live, Plattform, Kategorie). Sortiert nach Relevanz, dann Momentum. | `src/lib/ranking.ts` → `search` |
| **Momentum statt Größe** | Hype wird relativ zur eigenen Reichweite gemessen. Ein Creator mit 2.000 Followern kann einen mit 2 Mio. überholen. | `momentumRaw` |
| **Vier Ligen** | Rookie, Rising, Pro, Icon – jede mit eigener Nummer 1. | `leagueOf`, Tab „Charts“ |
| **Open Stage** | Feste, nicht käufliche Rotation auf der Startseite. Jeder kommt dran. | `openStage` |
| **Hype** | Fans haben 5 Gratis-Hypes pro Tag. Creator brauchen ihre Community in der App, um zu steigen – das ist der Wachstumsmotor. | `store.tsx` → `hype` |
| **Scout-Punkte** | Fans werden belohnt, wenn sie kleine Creator früh hypen. | `hype` |
| **Founder-Nummer** | Die ersten 1.000 bekommen eine dauerhafte Nummer. Nicht käuflich. | `welcome.tsx` |
| **Drops** | Limitierte Gratis-Spotlights, wer zuerst zugreift, gewinnt. | `dropState`, Tab „Drops“ |
| **Circle** | Einladungscode mit Stufen: Sparks, Extra-Hypes, Spotlight, Pro. | Tab „Verdienen“ |

## Jeder verdient mit: der ONYX Split

Jeder **gekaufte** Spark, der für einen Creator ausgegeben wird, wird geteilt (`src/lib/economy.ts`):

| Anteil | Wer | Warum |
|---|---|---|
| 50 % | Creator | Für ihn wurde bezahlt. |
| 20 % | Scouts | Fans, die den Creator per Gratis-Hype früh entdeckt haben. In der Rookie-Liga zählt ein Hype 3-fach, in der Icon-Liga 1-fach. |
| 10 % | Einlader | Wer den zahlenden Nutzer eingeladen hat. Nur eine Ebene. |
| 20 % | ONYX | Plattform. |

Drei Regeln halten das sauber:

- **Nur gekaufte Sparks schütten aus.** Bonus-Sparks werden zuerst verbraucht und erzeugen nie eine Auszahlung – sonst könnte man sich mit Gratis-Guthaben selbst Geld auszahlen.
- **Scout-Anteile sind nicht käuflich.** Nur Gratis-Hypes erzeugen Anteile. Bezahlte Hypes zählen fürs Ranking, aber nicht als Anteil – damit ist es kein Glücksspiel und keine Geldanlage.
- **Einladungen zahlen nur eine Ebene.** Verdient wird am Umsatz, nicht an der Anwerbung – kein Schneeballsystem.

## Einnahmen

1. **Sparks** (In-App-Währung) für Extra-Hypes und Spotlights – auch Fans können Spotlights für ihre Creator kaufen.
2. **Spotlight** – bezahlte Platzierung oben in Suche und Startseite, immer als „Anzeige“ gekennzeichnet.
3. **ONYX Pro** – Abo für Creator (Analytics, Profil-Design, ein Spotlight pro Monat).

Charts, Ligen und Open Stage sind bewusst nicht käuflich. Das hält das Ranking glaubwürdig und ist zugleich die rechtlich saubere Trennung von Werbung und organischen Ergebnissen.

## Was noch ein Prototyp ist

- **Daten:** Die Creator sind erfunden und liegen lokal in `src/lib/data.ts`. Es gibt noch kein Backend, keine Konten, keine echten Live-Daten von Twitch/YouTube/Kick.
- **Käufe:** Sparks und Pro werden ohne Zahlung gutgeschrieben. Für die Stores müssen sie über In-App-Käufe von Apple und Google laufen.
- **Verdienen:** Es gibt keine anderen Nutzer, also sind deren Ausgaben simuliert (`sparkRate`, `communityWeight`, `INVITEE_RATE`). Die angezeigten Beträge sind keine Prognose. Auszahlung ist nicht angebunden; dafür braucht es ein Server-Ledger, einen Zahlungsanbieter mit Identitätsprüfung und eine rechtliche Prüfung.
- **Einladungen:** Der Code wird erzeugt und geteilt, aber noch nicht serverseitig eingelöst. Der Knopf „Demo: Einladung eingelöst“ erscheint nur im Entwicklungsmodus.
- **Drops:** Laufen in der Demo alle 15 Minuten, die Konkurrenz um Plätze ist simuliert. Founder-Nummern vergibt später der Server in Anmeldereihenfolge.
