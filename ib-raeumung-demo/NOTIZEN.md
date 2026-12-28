# I&B Räumungsservice GbR · Demo

Ansprechpartner: Jonas (WhatsApp). Stand 21.12.2026.
Das Repo ist öffentlich, deshalb stehen Preise und interne Absprachen nicht hier.

## Was Jonas will (aus den Sprachnachrichten)

- Einfacher One-Pager, kein großer Aufwand
- Leistungen, Telefonnummern zum Antippen, „zwei, drei, vier, fünf“ Vorher/Nachher-Bilder
- Gerne als Vorschau, bei der man vorher und nachher vergleichen kann (umgesetzt als Schieberegler)
- Das Blau aus dem Logo soll bleiben
- **Keine Namen groß herausstellen**, sondern den Namen der GbR und die Leistungen. Namen stehen deshalb nur klein über den beiden Nummern, oben im Startbereich und unten im Kontaktbereich (Wunsch von Leon, 25.12.2026).
- Kein Angebotsformular nötig, Preise klären sie direkt mit dem Kunden
- Hintergrund: Das Google-Profil wird oft aufgerufen, aber ohne Website melden sich wenige.
- Sie sind Kleinunternehmer (relevant fürs Impressum)

## Was Leon dazu gesagt hat (21.12.2026)

- Beide Nummern sind private Handynummern, **beide auf WhatsApp** erreichbar. Auf der Seite hat jede Nummer „Anrufen“ und „WhatsApp“.
- Design hochwertiger, keine großen Funktionen, kein „0815 KI-Template“-Look.
  Deshalb zweiter Entwurf: ruhig wie ein Exposé, Serifenschrift Newsreader, echte Fotos groß,
  Blau aus dem Logo als einziger Akzent. Raus sind Klebeband-Optik, Edding-Schrift, Stempel,
  Raum-Reiter, Karte, Anfrageformular und die mobile Aktionsleiste.
- Texte sollen nicht nach KI klingen. Deshalb ganze, natürliche Sätze und schlichte Überschriften statt knapper Slogans.

## Rückmeldung von Jonas (26.12.2026)

- Gefällt, die Bilder passen. Es war ihnen etwas zu schlicht, und das Weiß wirkte kalt.
- Mehr Logo-Blau gewünscht. Deshalb liegt hinter der Überschrift jetzt ein blaues Band, „Über uns“ ist
  hellblau, der Kontakt dunkelblau und das Weiß wärmer. Ein ganz blauer Startbereich war Leon zu viel.

## Logo

- Kam als `I&B.pdf` (darin nur ein Rasterbild 1563 px). Daraus mit Potrace nachgezeichnet:
  `img/logo.svg` (komplett), `img/logo-zeichen.svg` (ohne Schriftzug, für Kopfzeile und Favicon),
  `img/logo-weiss.svg` (für den dunklen Fußbereich)
- Farben aus dem Logo: Blau `#305C94`, Haus `#2070B4`
- Falls I&B das Logo als echte Vektordatei (SVG, AI, EPS) hat, gern noch holen

## Was wir noch von I&B brauchen

1. Fürs Impressum: Anschrift der GbR, Steuernummer (Gesellschafter sind Edmond Imeraj und Jonas Bonenberger)
2. **E-Mail prüfen:** Auf dem Flyer steht `IB.Raeumungsservice@gmail.de`. Gmail-Adressen enden normalerweise auf `@gmail.com`. Bitte nachfragen, sonst kommen Mails nicht an.
3. Wunschdomain (z. B. ib-raeumungsservice.de)
4. Optional Link zum Google-Profil, dann kann ein Hinweis auf die Bewertungen rein

## Bitte von Jonas bestätigen lassen

- Raumnamen und Texte zur Scheune (Gewölbekeller, Dachboden, Tenne, Futtergang) sind aus den Fotos abgeleitet
- „Hinter I&B stehen zwei Leute aus der Region“
- „Wenn ein Angehöriger verstorben ist, nehmen wir uns Zeit für die Absprache. Was Sie behalten möchten, legen wir zur Seite.“
- Einsatzgebiet Kusel, Kaiserslautern, St. Wendel, Homburg, Saarbrücken (vom Flyer)
- Auf dem Nachher-Foto vom Futtergang steht eine Person von hinten im Bild, ok so?

## Technik

- Reines HTML/CSS/JS, keine externen Anfragen, keine Cookies, Schriften lokal
- Kein Formular. WhatsApp-Knöpfe öffnen nur wa.me mit vorbereitetem Text.
- JavaScript nur für Kopfzeile, sanftes Einblenden und die Vorher/Nachher-Regler
- `fonts/newsreader-hohl.woff2` ist eine feste Instanz ohne Überlappungen, nur für das hohle Wort „leer“
- Fotos: EXIF/GPS entfernt, als WebP in zwei Größen
- `noindex` ist gesetzt, solange es eine Demo ist
- Lokal ansehen: `.claude/launch.json` → „ib-raeumung-demo“ (Port 8137)
