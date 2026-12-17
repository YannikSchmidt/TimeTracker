# TimeTracker

Zeiterfassung für Aufträge – als **Web-App (PWA)** für iPhone und Android, ohne App Store:
**https://yannikschmidt.github.io/TimeTracker/** (→ „Zum Home-Bildschirm“).

Daten liegen lokal auf dem Gerät (offline nutzbar) und werden – wenn eingerichtet – **verschlüsselt** über ein
privates GitHub-Repo mit dem Team abgeglichen. Einrichtung: **[docs/EINRICHTUNG.md](docs/EINRICHTUNG.md)**.

Gebaut mit [Expo](https://expo.dev) / React Native und TypeScript; dieselbe Codebasis läuft auch als native App
(dort aktuell nur lokal, SQLite).

## Funktionen

- **Aufträge als Timer-Liste**: Mehrere Aufträge können offen sein, aber immer läuft nur einer. Jeder Auftrag hat
  seine eigene Farbe; Nacharbeit läuft in der Kachel ihres Auftrags.
  Starten oder Fortsetzen eines Auftrags pausiert automatisch den laufenden. Jeder Auftrag ist pausierbar.
- **Start mit Scan zuerst**: „Neuer Auftrag“ → Codes vom Auftragspapier in beliebiger Reihenfolge scannen (Auftrag
  als Strichcode, Artikel als Data-Matrix-Quadrat). Die App erkennt am
  Aufbau, was es ist (Auftrag `25/26/27*****`, Gesamtgerät `07******`, Front/Einzelteil `500000****` – in den
  Einstellungen änderbar) und fragt, ob die nächste Nummer gescannt werden soll. Ist der Auftrag schon bekannt, werden
  Artikel und Stückzahl übernommen. Eintippen (Nummer oder Bezeichnung) und „ohne Auftrag/Artikel“ gehen jederzeit;
  Artikel lassen sich auch nur mit Bezeichnung anlegen.
- **Arbeitsschritte**: Gesamtgeräte und Fronten mit Untergruppen; jede Gruppe hat einen frei bearbeitbaren Ablauf
  (z.B. Teile holen → Gesamtmontage → Prüfen). Im Timer schließt „Schritt fertig“ den Schritt ab und startet den
  nächsten; die Zeit pro Schritt steht im Auftrag. Beim Start kann auch nur ein einzelner Schritt getrackt werden.
  Der Knopf **„Schritt“** neben Pause/Fertig wechselt jederzeit auf einen beliebigen Schritt – Auswahl aus dem Ablauf
  und den schon verwendeten Schritten des Artikels, oder einen neuen eingeben. Lief schon Zeit seit dem Start bzw. dem
  letzten Wechsel, fragt die App, ob diese Zeit auch zum gewählten Schritt zählen soll. Über **„Bearbeiten“** in der
  Auswahl lassen sich früher verwendete Schritte umbenennen oder entfernen; im Auftrag kann man bei jedem
  Arbeitsabschnitt Zeit und Schritt korrigieren oder den Abschnitt löschen. Den laufenden Schritt (Name/Schritt-Uhr in
  der Kachel) antippen: **Schritt beendet**, **= ganze Arbeitszeit** oder **Schrittzeit löschen**. Nach „Schritt
  beendet“ zählt die Zeit bis zur Wahl des nächsten Schritts automatisch zu diesem (Arbeitszeit minus beendete Schritte).
- **Gesamtgeräte in zwei Teilen**: Nach dem Scan eines Gesamtgeräts fragt die App „Display-Verheiratung oder
  Gesamtmontage?“. Beide Teile sind eigenständige Aufträge mit eigenem Ablauf, eigenen Vorgabezeiten und eigenem
  Eintrag in der Statistik. Wer beides macht, startet nach „Fertig“ direkt mit „Weiter mit Gesamtmontage“ den anderen
  Teil. Pro Artikel abschaltbar („In Display-Verheiratung und Gesamtmontage aufteilen“).
- **Vorgabe gegen Ist**: Pro Artikel und Arbeitsschritt Rüstzeit (einmal pro Auftrag) und Einzelzeit (pro Stück) in
  Minuten. Die Kachel zeigt die Vorgabe, der Auftrag Ist/Soll/Bilanz je Schritt, die Statistik die Arbeitsbilanz,
  jeden Auftrag einzeln (Ist- und Soll-Balken, Anteil bei Zusammenarbeit) und den Vergleich je Untergruppe und Artikel
  (Gesamtgeräte und Fronten getrennt). **Bilanz = Soll − Ist**: + schneller, − länger als geplant. Die Arbeitsbilanz in der
  Statistik zieht zusätzlich die Nacharbeit im Zeitraum ab. Arbeits-/Fehlzeiten werden nicht ausgewertet (Stempeluhr).
- **Mehrere Personen**: Personenzähler im Timer (Zeit zählt mal Personen, änderbar während der Timer läuft).
  Starten mehrere Personen eigene Timer auf denselben Auftrag, wird die Vorgabe im Verhältnis der geleisteten Zeit
  aufgeteilt (z.B. 15 h Vorgabe, 8 h + 2 h gearbeitet → 12 h + 3 h gutgeschrieben). Nach „Fertig“ mit mehr als einer
  Person: **„Wer hat mitgearbeitet?“** – jede benannte Person bekommt ihre Zeit als eigenen Auftrag (auch wer noch nicht
  im Team ist; sie wird beim Beitreten gefragt), wahlweise mit oder ohne Arbeitsschritte.
- **Vorschläge aus früheren Eingaben**: zuletzt verwendete Auftragsnummern, häufige Artikel, Stückzahl
  (häufigste des Artikels, sonst Standard 24 – einstellbar) und bisherige Nacharbeitsgründe.
- **Nacharbeit**: eigener Timer zu einem Auftrag (offen oder abgeschlossen). Beim Beenden wird der Grund
  eingetragen – bisherige Gründe stehen als Vorschlag bereit.
- **Abschluss**: zeigt die **Arbeitszeit** (Timer lief) groß, dazu Gesamtzeit (erster Start bis Abschluss),
  Pausen und die Nacharbeit.
- **Verlauf**: Aufträge nach Tag mit Arbeitszeit, Gesamtzeit und Nacharbeit; Arbeitsabschnitte einzeln korrigierbar,
  Aufträge nachtragbar.
- **Artikel**: eigener Tab, getrennt nach Gesamtgeräten, Fronten und Sonstigen; Suche, Scan, Nummer, Benennung,
  Endgerät (freie Notiz) und Untergruppe. Beim Start lässt sich
  der Artikel auch über die Benennung suchen.
- **Timer-Namen** aus Auftragsnummer und Benennung, z.B. „A-2026-0815 · Halter links“.
- **Statistik** (Woche/Monat/Jahr): Zeit an Aufträgen, Ist gegen Vorgabe, Nacharbeit, Aufträge, Verteilung nach
  Artikel/Auftrag/Merkmal, Artikel & Stückzahlen, Nacharbeit nach Grund, Verlauf.
- **Datenschutz**: Verlauf und Statistik zeigen nur die eigenen Zeiten. Mit dem Team gibt es nur einen groben,
  positiven Vergleich („Du warst am schnellsten im Team“) – niemand wird als langsam angezeigt.
- **Team-Sync** (Web-App): verschlüsselt (AES-256, Team-Passwort) über ein privates GitHub-Repo; persönlicher Token
  pro Person, damit jede Änderung nachvollziehbar ist. Jede Person sieht nur ihre eigenen Zeiten
  und bearbeitet nur ihre eigenen Aufträge. Offline nutzbar, Abgleich automatisch.
- **Löschen nur durch den Admin**: alle anderen schlagen Löschungen mit Begründung vor; der Admin entscheidet in den
  Einstellungen. Bestätigte Löschungen fremder Aufträge führt das Gerät der Besitzerin/des Besitzers aus.
- **Kollegen einladen per QR-Code**: kein GitHub-Konto nötig – QR scannen, Name und Team-Passwort eingeben.
- **Verbesserungsvorschläge** aus der App → Issues im privaten Daten-Repo (offline vorgemerkt).
- **Automatische Updates**: keine Neuinstallation; die App lädt neue Versionen selbst (im Hintergrund oder per Hinweis).
- **Scanner**: Live-Kamera (App und Web-App), alternativ per Foto. Liest Code 39, Code 128 und Data Matrix; ein Code
  zählt erst, wenn er mehrmals gleich erkannt wurde (gegen halb gelesene Nummern). 2×-Zoom für kleine Codes.
- **Statistik über Zeitraumgrenzen**: Läuft ein Auftrag über das Wochen- bzw. Monatsende, zählt er anteilig nach der
  Zeit im Zeitraum (Ist und Vorgabe gleichermaßen).
- **Lager-Artikel** mit der Endung „LA“ (z.B. 07123456LA) werden wie normale Gesamtgeräte bzw. Fronten erkannt.
- **Automatischer Stopp**: Läuft der Timer 4 h am Stück ohne Pause (Schrittwechsel zählen nicht als Pause), stoppt er
  automatisch genau dort – die Zeit danach zählt nicht. So verfälscht ein vergessener Timer nicht die Statistik. War die
  App geschlossen, wird beim nächsten Öffnen rückwirkend gestoppt; ein Hinweis bietet „Fortsetzen“ an.
- **Planer**: Artikel mit Stückzahl eintragen → Vorgabezeit gesamt in Stunden, Arbeitstagen und Wochen, was diese Woche
  nach der schon gearbeiteten Zeit noch frei ist und wie viele Stück je Artikel noch reinpassen. Jede Zeile ist ein
  Auftrag mit eigener Rüstzeit – derselbe Artikel kann mehrmals eingetragen werden. Die Liste bleibt gespeichert, bis
  sie geleert wird.
- **Hilfsarbeit**: eigener Timer („Hilfsarbeit starten“ im Timer-Tab) für Unterstützung ohne eigenen Auftrag – zählt
  weder als Auftrag noch als Nacharbeit, hat keine Vorgabe und geht nicht in die Arbeitsbilanz ein. Optional mit
  „Wobei geholfen?“; nachtragbar, im Verlauf filterbar, in der Statistik als „davon Hilfsarbeit“.
- **Verlauf mit Suche und Filter**: Suche nach Auftrags-/Artikelnummer, Benennung, Notiz oder Nacharbeitsgrund; Filter
  nach Art (Aufträge / Nacharbeit / Hilfsarbeit), Status (offen / fertig) und Zeitraum (heute / Woche / Monat). Die Tagessummen
  zählen dann nur die angezeigten Aufträge.
- **Einstellungen**: Standard-Stückzahl, Arbeitszeit (Wochenstunden, Arbeitstage – pro Person),
  Nummernmuster, Merkmale, Team-Sync, CSV-Export pro Auftrag, JSON-Backup.

## Entwickeln und testen

Voraussetzung: [Node.js](https://nodejs.org) (LTS) auf dem Rechner, die App **Expo Go** auf dem Handy
([Android](https://play.google.com/store/apps/details?id=host.exp.exponent) / [iOS](https://apps.apple.com/app/expo-go/id982107779)).

```bash
npm install
npx expo start
```

Den angezeigten QR-Code mit Expo Go (Android) bzw. der Kamera-App (iPhone) scannen. Handy und Rechner müssen im
selben WLAN sein – sonst `npx expo start --tunnel` verwenden.

### Web-App lokal

```bash
npx expo start --web     # Entwicklung im Browser (http://localhost:8081/TimeTracker/)
npx expo export -p web   # Build wie auf GitHub Pages → dist/
```

Bei jedem Push auf `main` baut `.github/workflows/pages.yml` die Web-App und veröffentlicht sie auf GitHub Pages.

### Einzelne HTML-Datei (Vorschau)

```bash
npm run build:preview   # → dist-preview/timetracker.html (eine Datei, alles eingebettet)
```

Die Datei läuft in jedem Browser, auch auf dem Handy. Im Browser werden die Daten im `localStorage`
gespeichert statt in SQLite, und Export/Backup sind dort ausgeblendet. Scannen funktioniert dort per Foto
(die Kamera-App öffnet sich, das Foto wird ausgewertet) statt mit Live-Kamerabild.

Eine installierbare App (APK / TestFlight) lässt sich später mit [EAS Build](https://docs.expo.dev/build/introduction/) erzeugen.

## Entwicklung

```bash
npm test            # Unit-Tests (Statistik, Zeit-Logik, CSV)
npm run typecheck   # TypeScript
npm run lint        # ESLint
```

### Struktur

```
src/
  app/                 Screens (Expo Router): Timer, Einträge, Artikel, Planer, Statistik, Einstellungen, Eintrag bearbeiten
  components/          UI-Bausteine, Diagramme (react-native-svg), Merkmal-Auswahl, Datum/Uhrzeit
  data/DataProvider    Repositories per Context + useQuery (lädt nach Änderungen automatisch neu)
  db/                  SQLite-Migrationen
  sync/                Team-Sync: Verschlüsselung, GitHub-Client, Sync-Engine, Einrichtung
  domain/              Reine Logik ohne UI: Zeit, Statistik, CSV-Export (mit Tests)
  repositories/        Interfaces + SQLite-Implementierung
```

### Datenmodell & späterer Server-Sync

- `jobs` (Auftrag bzw. Nacharbeit: Status, Artikel, Auftragsnummer, Stückzahl, Grund, Start/Abschluss),
  `entries` (Arbeitsabschnitte eines Auftrags: Start, Ende – `NULL` = läuft), `articles`, `dimensions` (Merkmale),
  `dimension_values`, `job_values` (Zuordnung n:m), `settings`.
- Alle Datensätze haben UUIDs sowie `created_at`, `updated_at` und `deleted_at` (Soft-Delete).
- Team-Sync (Web): pro Person eine verschlüsselte Datei `people/<login>.enc` (nur sie schreibt),
  gemeinsame Daten in `shared.enc`. Abgleich per Drei-Wege-Merge pro Feld (Basis = letzter gemeinsamer Stand),
  Konflikte beim Schreiben werden über die Datei-SHA erkannt und automatisch neu zusammengeführt.
- Die Screens greifen nur über die Interfaces in `src/repositories/types.ts` auf Daten zu.
  Für einen Server-Sync wird dort eine weitere Implementierung ergänzt, die UI bleibt unverändert.
- Neue Merkmale (z.B. Person, Auftrag) sind nur Datensätze in `dimensions` – keine Schema-Änderung nötig,
  und die Statistik kann automatisch danach gruppieren.
