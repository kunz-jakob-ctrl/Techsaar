# Website-Kurzcheck

Domain rein, einseitiges PDF raus. Türöffner für Leads vor dem Erstgespräch.
Hintergrund und Regeln: `docs/superpowers/specs/2026-11-27-sicherheitscheck-design.md`.

## Einrichtung (einmalig je Rechner)

Node ab Version 20. Lädt etwa 150 MB Browser herunter.

```bash
cd tools/sicherheitscheck && npm install && npx playwright install chromium
```

## Aufruf

```bash
node tools/sicherheitscheck/check.mjs beispiel.de --name "Bäckerei Beispiel"
```

- `--name` Betriebsname für den Kopf des Berichts (optional)
- `--out <ordner>` anderer Zielordner
- `--html` legt zusätzlich die HTML-Fassung daneben, zum Anpassen der Vorlage

Das PDF heißt `JJJJ-MM-TT_domain.pdf` und landet in
`OneDrive/Tech-Saar/Leads/Sicherheitschecks/`. Findet das Skript den
OneDrive-Ordner nicht, schreibt es nach `tools/sicherheitscheck/ausgabe/`.

## Was das Skript beim Lead abruft

Nur das, was ein normaler Besucher auslöst, plus öffentliche DNS-Einträge: einen
Aufruf von `http://domain/`, einen Aufruf der Startseite in einem
Headless-Browser, bis zu drei TLS-Verbindungen. Keine Unterseiten, keine Suche
nach Dateien, keine Eingaben. Die Domain geht an keinen Drittdienst.

## Grenzen

- Nur für Seiten nutzen, deren Betreiber ihr ansprechen wollt. Ein Lauf pro Domain.
- Der Bericht ist eine Momentaufnahme der Startseite. Ein grüner Bericht heißt nicht, dass die Seite sicher ist.
- Seiten mit Bot-Schutz können dem Skript eine andere Seite zeigen als einem Menschen. Das PDF vor dem Ausdrucken gegenlesen.
- Cookies und Fremdeinbindungen, die erst nach einem Klick entstehen, sieht das Skript nicht.
- Kann das eigene Node kein TLS 1.0 mehr anbieten, wird der Punkt „Veraltete Verschlüsselung“ grau statt grün.
- „Veraltet“ beurteilt das Skript nur bei WordPress.

## Anpassen

- Sätze: `daten/texte.json`
- Zuordnung von Fremdadressen zu Anbietern: `daten/anbieter.json` (der erste passende Eintrag gewinnt)
- Aussehen: `vorlage.html`
- Ampelregeln: `lib/bewertung.mjs`, dazu die Tests in `test/bewertung.test.mjs`

Nach jeder Änderung:

```bash
cd tools/sicherheitscheck && npm test
```
