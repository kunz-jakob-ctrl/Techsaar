# Website-Kurzcheck (Sicherheit) — Design

Stand: 2026-11-27 · Verständnis und Weg A (Node + Playwright) im Gespräch freigegeben, Spec noch nicht

## Ziel

Ein Skript, das für eine Domain ein einseitiges PDF im TechSaar-Look erzeugt:
„Website-Kurzcheck“. Es ist ein Türöffner für Leads vor dem Erstgespräch, kein
verkauftes Produkt. Jakob und Leon bekommen bei gleicher Domain das gleiche
Ergebnis, weil die Ampeln nach festen Regeln vergeben werden.

Aufruf:

```bash
node tools/sicherheitscheck/check.mjs beispiel.de --name "Bäckerei Beispiel"
```

## Nicht im Umfang

- Kein bezahlter Check, keine Preise im PDF
- Keine Suche nach offen liegenden Dateien (`/.git/`, `/.env`, Backups), keine Unterseiten
- Keine Eingabe- oder Angriffsversuche, keine Portscans
- Keine rechtliche Bewertung (kein „DSGVO-Verstoß“, kein „abmahnfähig“)
- Keine Gesamtnote
- Die Lead-Domain geht an keinen Online-Scanner oder sonstigen Drittdienst
- Kein Versand, keine Lead-Verwaltung, kein Eintrag ins Lead-Tracking

---

## Was das Skript beim Lead abruft

Genau das, was ein normaler Besucher auslöst, plus öffentliche DNS-Einträge:

1. Ein Aufruf von `http://domain/` ohne Weiterleitungen zu folgen (leitet die Seite auf HTTPS um?)
2. Ein Seitenaufruf von `https://domain/` in einem Headless-Chromium. Dabei werden
   Antwort-Header, gesetzte Cookies und alle nachgeladenen Fremdadressen mitgeschrieben.
   Nichts wird angeklickt, kein Cookie-Banner bestätigt.
3. Bis zu drei TLS-Verbindungsversuche (Zertifikat lesen, TLS 1.0 und 1.1 probieren)
4. DNS-Abfragen: MX, TXT (SPF), `_dmarc`, DKIM für eine feste Liste gängiger Selektoren

Zeitlimit je Schritt 10 Sekunden, Seitenaufruf 20 Sekunden. User-Agent neutral
(ohne Namen, ohne Kontaktdaten). Ein Lauf pro Domain, keine Wiederholungen.

Die einzige Anfrage an einen Dritten: `api.wordpress.org/core/version-check/`,
und nur, wenn die Seite WordPress mit sichtbarer Versionsnummer ist. Dabei wird
die Lead-Domain nicht übermittelt.

## Die acht Prüfpunkte und ihre Ampelregeln

Vier Zustände: grün, gelb, rot, grau („nicht feststellbar“). Rot gibt es nur bei
echten Risiken, nicht bei fehlenden Extras.

| # | Punkt | grün | gelb | rot |
|---|---|---|---|---|
| 1 | Verschlüsselte Verbindung | HTTP leitet auf HTTPS um | HTTPS geht, HTTP leitet nicht um | kein HTTPS |
| 2 | Zertifikat | gültig, noch mehr als 14 Tage | läuft in 14 Tagen oder weniger ab | abgelaufen oder passt nicht zur Domain |
| 3 | Veraltete Verschlüsselung | TLS 1.0 und 1.1 abgelehnt | eines davon wird noch angenommen | — |
| 4 | Schutz-Einstellungen des Servers | mindestens 4 von 5 Headern gesetzt | weniger als 4 | — |
| 5 | Schutz vor gefälschten E-Mails | SPF vorhanden und DMARC `quarantine` oder `reject` | SPF vorhanden, DMARC fehlt oder `none` | weder SPF noch DMARC |
| 6 | Cookies beim ersten Aufruf | keine | Cookies ohne vorherige Zustimmung gesetzt | — |
| 7 | Einbindungen von Fremdanbietern | keine | mindestens eine (Schriften, Statistik, Karten, Sonstiges) | — |
| 8 | Eingesetzte Software | kein System erkennbar oder WordPress aktuell | Versionsnummer öffentlich sichtbar | WordPress mit veralteter Hauptversion |

Einzelheiten:

- **Punkt 4**, die fünf Header: `Strict-Transport-Security`, `X-Content-Type-Options`,
  Einbettungsschutz (`X-Frame-Options` oder CSP `frame-ancestors`), `Referrer-Policy`,
  `Content-Security-Policy` (irgendeine).
- **Punkt 5** entfällt mit grau und dem Text „Über diese Domain werden keine E-Mails
  empfangen“, wenn es keinen MX-Eintrag gibt. DKIM fließt nicht in die Ampel ein,
  weil es ohne Selektor nicht sicher feststellbar ist. Wird ein Selektor gefunden,
  steht das als Pluspunkt im Text.
- **Punkt 7** ordnet Fremdadressen über eine feste Liste in `daten/anbieter.json`
  in Gruppen: Schriften (z. B. `fonts.googleapis.com`), Statistik und Werbung
  (z. B. `google-analytics.com`, `googletagmanager.com`, `connect.facebook.net`),
  Karten, Sonstiges. Der Text nennt die Gruppen und höchstens drei Anbieter beim Namen.
  Formulierung rein technisch: „Beim Aufruf werden Daten an … übertragen.“
- **Punkt 8** erkennt das System aus dem `generator`-Meta-Tag und typischen Pfaden
  im Quelltext der Startseite (`/wp-content/`). „Veraltet“ heißt: Hauptversion liegt
  hinter der von wordpress.org gemeldeten aktuellen. Für andere Systeme gibt es nur
  grün oder gelb.
- Scheitert eine einzelne Prüfung technisch, wird der Punkt grau. Ist die Domain gar
  nicht erreichbar, bricht das Skript mit einer Meldung ab und erzeugt kein PDF.

Jeder Zustand hat einen festen Satz in Alltagssprache und Sie-Form in
`daten/texte.json`, z. B. Punkt 5 gelb: „Ihre Domain ist nur teilweise dagegen
geschützt, dass Fremde E-Mails in Ihrem Namen verschicken.“ Grüne Punkte stehen
genauso im Bericht wie gelbe und rote.

## Das PDF

A4 hoch, genau eine Seite:

- **Kopf:** Saarschleife-Logo, „Website-Kurzcheck“, Domain, optional Betriebsname, Datum
- **Einleitung:** ein Satz, was geprüft wurde
- **Tabelle:** acht Zeilen mit Ampelpunkt, Titel und dem Satz zum Zustand. Die Ampel
  trägt zusätzlich ein Wort („in Ordnung“, „verbesserbar“, „dringend“, „nicht
  feststellbar“), damit der Ausdruck auch in Schwarzweiß lesbar ist.
- **Abschluss:** Gesprächsangebot ohne Preis, Jakob und Leon, E-Mail, QR-Code zu tech-saar.de (keine Telefonnummer, wie auf der Website)
- **Fußzeile:** „Momentaufnahme des öffentlich Sichtbaren vom TT.MM.JJJJ, keine
  vollständige Sicherheitsprüfung.“

Farben und Schriften nach `00 Kontext/Branding.md`: Space Grotesk und Inter aus
`fonts/`, Akzent Lila `#8B7CF6`, Hintergrund weiß für den Druck. Ampelfarben sind
eigene, druckfeste Töne, nicht die Pastellfarben der Marke.

## Aufbau

```
tools/sicherheitscheck/
  check.mjs            Kommandozeile: Argumente, Ablauf, Ausgabeort
  lib/abruf.mjs        Netz: HTTP, Browser-Aufruf, TLS, DNS -> rohe Fakten (ein Objekt)
  lib/bewertung.mjs    rein: Fakten -> acht Befunde mit Zustand und Text
  lib/bericht.mjs      rein: Befunde -> HTML-Zeichenkette
  lib/pdf.mjs          HTML -> PDF über Playwright
  vorlage.html         Seitenvorlage mit Platzhaltern
  daten/texte.json     Sätze je Punkt und Zustand
  daten/anbieter.json  Zuordnung Fremdadresse -> Gruppe und Anzeigename
  assets/              Logo, QR-Code
  test/                Tests (node:test)
  package.json         einzige Abhängigkeit: playwright
  README.md            Einrichtung, Aufruf, Grenzen
```

Die Trennung hat einen Grund: `bewertung.mjs` und `bericht.mjs` kennen kein Netz
und lassen sich mit festen Fakten testen. Nur `abruf.mjs` und `pdf.mjs` berühren
die Außenwelt.

**Fremde Inhalte sind Daten.** Alles, was von der Lead-Seite kommt (Hostnamen,
Generator-Text, Cookie-Namen), wird vor dem Einsetzen in die Vorlage HTML-maskiert
und in der Länge begrenzt. Das PDF wird aus einer lokalen Datei ohne Netzzugriff gedruckt.

## Ausgabe

Dateiname `JJJJ-MM-TT_domain.pdf`. Zielordner in dieser Reihenfolge:

1. `--out <ordner>`, wenn angegeben
2. `~/Library/CloudStorage/OneDrive-Persönlich/Tech-Saar/Leads/Sicherheitschecks/`, wenn `Tech-Saar/` dort existiert
3. sonst `tools/sicherheitscheck/ausgabe/` (per `.gitignore` ausgeschlossen)

Mit `--html` wird zusätzlich die HTML-Fassung daneben gelegt, zum Anpassen der Vorlage.

## Änderungen außerhalb des Ordners

- `.github/workflows/deploy.yml`: `--exclude='tools'` im ersten rsync. Ohne das würde
  der Ordner öffentlich auf tech-saar.de landen, weil der Deploy alles hochlädt, was
  nicht ausgeschlossen ist.
- `.gitignore`: `tools/sicherheitscheck/ausgabe/`

## Tests

- **Bewertung:** je Punkt und Zustand ein Fall mit festen Fakten, dazu die Grenzen
  (genau 14 Tage, genau 4 Header, kein MX).
- **Bericht:** acht Zeilen vorhanden, feindliche Zeichenketten aus der Lead-Seite
  erscheinen maskiert, überlange Werte werden gekürzt.
- **PDF:** ein Lauf mit Maximaltexten ergibt genau eine Seite.
- **Echtlauf (von Hand):** tech-saar.de und eckstueck-stwendel.de. Erwartung nach
  dem Pilot-Check vom 27.11.2026: Punkte 1, 2, 3, 6 grün, Punkt 4 und 5 gelb.

## Einrichtung (einmalig je Rechner)

```bash
cd tools/sicherheitscheck && npm install && npx playwright install chromium
```

Lädt etwa 150 MB Browser herunter. Node ab Version 20.

## Grenzen, die in der README stehen

- Nur für Seiten nutzen, deren Betreiber ihr ansprechen wollt, ein Lauf pro Domain.
- Der Bericht ist eine Momentaufnahme der Startseite. Ein grüner Bericht heißt nicht, dass die Seite sicher ist.
- Seiten mit Bot-Schutz können dem Skript eine andere Seite zeigen als einem Menschen. Dann vor dem Ausdrucken gegenlesen.
- Cookies und Fremdeinbindungen, die erst nach einem Klick entstehen, sieht das Skript nicht.
