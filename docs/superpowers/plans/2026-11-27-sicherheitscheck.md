# Website-Kurzcheck (Sicherheit) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Skript, das für eine Domain ein einseitiges PDF „Website-Kurzcheck“ mit acht Ampelpunkten erzeugt.

**Architecture:** `abruf.mjs` sammelt rohe Fakten aus dem Netz (HTTP, Headless-Browser, TLS, DNS). `bewertung.mjs` macht daraus ohne Netz acht Befunde nach festen Regeln, `bericht.mjs` daraus HTML, `pdf.mjs` druckt das HTML mit Playwright. `check.mjs` verbindet alles.

**Tech Stack:** Node ab 20 (ES-Module, `node:test`), Playwright als einzige Abhängigkeit.

**Spec:** `docs/superpowers/specs/2026-11-27-sicherheitscheck-design.md`

## Global Constraints

- Alles liegt unter `tools/sicherheitscheck/`. Befehle laufen, wenn nicht anders angegeben, in diesem Ordner.
- Beim Lead nur: ein `http://`-Aufruf der Startseite, ein Browser-Aufruf von `https://domain/`, bis zu drei TLS-Verbindungen, DNS. Keine weiteren Pfade.
- Zeitlimit je Schritt 10 Sekunden, Seitenaufruf 20 Sekunden.
- Die Lead-Domain geht an keinen Drittdienst. Einzige Fremdanfrage: `api.wordpress.org/core/version-check/1.7/`, ohne Domain.
- User-Agent ohne Namen und Kontaktdaten.
- Vier Zustände: `gruen`, `gelb`, `rot`, `grau`. Sätze in Sie-Form, keine rechtliche Bewertung, keine Gesamtnote, kein Preis.
- Alles von der Lead-Seite wird vor dem Einsetzen HTML-maskiert und gekürzt. Das PDF wird ohne Netzzugriff gedruckt.
- PDF: A4 hoch, genau eine Seite.
- Abweichung von der Spec-Dateiliste: Logo und Schriften werden aus dem Repo gelesen (`logo-a-saarschleife.svg`, `fonts/`), nicht nach `assets/` kopiert. Dazu kommen `lib/hilfen.mjs` und `lib/assets.mjs`.
- Commits auf dem Branch `sicherheitscheck`, nur Dateien dieses Plans. Die vier offenen Änderungen im Arbeitsverzeichnis (`index.html`, `impressum.html`, `datenschutz.html`, `legal-data.json`) nie mit `git add` erfassen.

---

### Task 1: Gerüst, Deploy-Ausschluss, Playwright

**Files:**
- Create: `tools/sicherheitscheck/package.json`
- Create: `tools/sicherheitscheck/assets/techsaar-qr.png` (Kopie aus OneDrive)
- Modify: `.github/workflows/deploy.yml` (erster rsync)
- Modify: `.gitignore`

**Interfaces:**
- Produces: `npm test` führt `node --test test/*.test.mjs` aus.

- [ ] **Step 1: package.json anlegen**

**Datei:** `tools/sicherheitscheck/package.json`
```json
{
  "name": "techsaar-sicherheitscheck",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "description": "Website-Kurzcheck: Domain rein, einseitiges PDF raus.",
  "engines": { "node": ">=20" },
  "scripts": {
    "test": "node --test test/*.test.mjs",
    "check": "node check.mjs"
  }
}
```

- [ ] **Step 2: Playwright installieren**

```bash
cd tools/sicherheitscheck && npm install playwright && npx playwright install chromium
```
Expected: `package.json` enthält `dependencies.playwright`, `package-lock.json` entsteht.

- [ ] **Step 3: QR-Code kopieren**

```bash
mkdir -p tools/sicherheitscheck/assets && cp ~/Library/CloudStorage/OneDrive-Persönlich/Tech-Saar/techsaar-qr.png tools/sicherheitscheck/assets/
```

- [ ] **Step 4: Deploy-Ausschluss und .gitignore**

In `.github/workflows/deploy.yml` im ersten `rsync` nach der Zeile `--exclude='eckstueck-demo' \` einfügen:
```
            --exclude='tools' \
```
An `.gitignore` anhängen:
```
# Website-Kurzcheck: erzeugte Berichte bleiben lokal
tools/sicherheitscheck/ausgabe/
```

- [ ] **Step 5: Prüfen und committen**

Run: `grep -n "exclude='tools'" .github/workflows/deploy.yml && git check-ignore tools/sicherheitscheck/node_modules tools/sicherheitscheck/ausgabe`
Expected: eine Trefferzeile, danach beide Pfade.

```bash
git add tools/sicherheitscheck/package.json tools/sicherheitscheck/package-lock.json tools/sicherheitscheck/assets/techsaar-qr.png .github/workflows/deploy.yml .gitignore
git commit -m "feat(sicherheitscheck): Gerüst, Playwright, tools/ vom Deploy ausgeschlossen"
```

---

### Task 2: Hilfsfunktionen

**Files:**
- Create: `tools/sicherheitscheck/lib/hilfen.mjs`
- Test: `tools/sicherheitscheck/test/hilfen.test.mjs`

**Interfaces:**
- Produces:
  - `normalisiereDomain(eingabe: string): string` wirft `Error` bei ungültiger Eingabe
  - `datumIso(d: Date): string` (`JJJJ-MM-TT`, Ortszeit), `datumDe(d: Date): string` (`TT.MM.JJJJ`)
  - `dateiname(domain: string, d: Date): string`
  - `zielordner({ out?: string, home: string, toolOrdner: string, existiert: (pfad) => boolean }): string`
  - `kuerze(text: unknown, max: number): string`
  - `istFremd(host: string, eigeneHosts: string[]): boolean`

- [ ] **Step 1: Test schreiben**

**Datei:** `tools/sicherheitscheck/test/hilfen.test.mjs`
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  normalisiereDomain, datumIso, datumDe, dateiname, zielordner, kuerze, istFremd,
} from '../lib/hilfen.mjs';

test('normalisiereDomain: entfernt Protokoll, Pfad und Großschreibung', () => {
  assert.equal(normalisiereDomain('https://WWW.Beispiel.de/kontakt?x=1'), 'www.beispiel.de');
  assert.equal(normalisiereDomain('  beispiel.de '), 'beispiel.de');
});

test('normalisiereDomain: Umlaut-Domain wird zu Punycode', () => {
  assert.equal(normalisiereDomain('bäckerei-müller.de'), 'xn--bckerei-mller-7hb1s.de');
});

test('normalisiereDomain: lehnt Leeres, IP-Adressen und Unsinn ab', () => {
  assert.throws(() => normalisiereDomain(''), /Keine Domain/);
  assert.throws(() => normalisiereDomain('192.168.0.1'), /keine gültige Domain/);
  assert.throws(() => normalisiereDomain('localhost'), /keine gültige Domain/);
  assert.throws(() => normalisiereDomain('a b.de'), /keine gültige Domain/);
});

test('Datum und Dateiname', () => {
  const d = new Date(2026, 10, 7, 9, 0);
  assert.equal(datumIso(d), '2026-11-07');
  assert.equal(datumDe(d), '07.11.2026');
  assert.equal(dateiname('beispiel.de', d), '2026-11-07_beispiel.de.pdf');
});

test('zielordner: --out gewinnt', () => {
  const z = zielordner({ out: '/tmp/x', home: '/h', toolOrdner: '/t', existiert: () => true });
  assert.equal(z, path.resolve('/tmp/x'));
});

test('zielordner: OneDrive, wenn Tech-Saar dort liegt', () => {
  const z = zielordner({ home: '/h', toolOrdner: '/t', existiert: () => true });
  assert.equal(z, '/h/Library/CloudStorage/OneDrive-Persönlich/Tech-Saar/Leads/Sicherheitschecks');
});

test('zielordner: sonst ausgabe/ neben dem Skript', () => {
  const z = zielordner({ home: '/h', toolOrdner: '/t', existiert: () => false });
  assert.equal(z, '/t/ausgabe');
});

test('kuerze: begrenzt Länge und glättet Leerraum', () => {
  assert.equal(kuerze('  a \n b  ', 10), 'a b');
  assert.equal(kuerze('abcdefghij', 5), 'abcd…');
  assert.equal(kuerze(null, 5), '');
});

test('istFremd: eigene Domain, www und Subdomains sind nicht fremd', () => {
  const eigene = ['beispiel.de', 'www.beispiel.de'];
  assert.equal(istFremd('beispiel.de', eigene), false);
  assert.equal(istFremd('www.beispiel.de', eigene), false);
  assert.equal(istFremd('cdn.beispiel.de', eigene), false);
  assert.equal(istFremd('fonts.googleapis.com', eigene), true);
  assert.equal(istFremd('nichtbeispiel.de', eigene), true);
});
```

- [ ] **Step 2: Test muss scheitern**

Run: `npm test`
Expected: FAIL mit `Cannot find module` für `lib/hilfen.mjs`.

- [ ] **Step 3: Umsetzung**

**Datei:** `tools/sicherheitscheck/lib/hilfen.mjs`
```js
// Kleine Helfer ohne Netz und ohne Dateizugriff.
import path from 'node:path';

/** Macht aus einer Eingabe wie "https://WWW.Beispiel.de/kontakt" den Hostnamen. */
export function normalisiereDomain(eingabe) {
  const roh = String(eingabe ?? '').trim();
  if (!roh) throw new Error('Keine Domain angegeben.');
  const fehler = new Error(`"${roh}" ist keine gültige Domain.`);
  if (/\s/.test(roh)) throw fehler;
  let host;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(roh) ? roh : `http://${roh}`).hostname.toLowerCase();
  } catch {
    throw fehler;
  }
  const istName = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host);
  const istIp = /^\d+(\.\d+){3}$/.test(host);
  if (!istName || istIp) throw fehler;
  return host;
}

const zwei = (n) => String(n).padStart(2, '0');

/** JJJJ-MM-TT in Ortszeit. */
export function datumIso(d) {
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}

/** TT.MM.JJJJ in Ortszeit. */
export function datumDe(d) {
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function dateiname(domain, d) {
  return `${datumIso(d)}_${domain}.pdf`;
}

/**
 * Wohin das PDF kommt: --out, sonst der gemeinsame OneDrive-Ordner, sonst
 * ausgabe/ neben dem Skript (z. B. wenn OneDrive auf dem Rechner anders heißt).
 */
export function zielordner({ out, home, toolOrdner, existiert }) {
  if (out) return path.resolve(out);
  const techSaar = path.join(home, 'Library', 'CloudStorage', 'OneDrive-Persönlich', 'Tech-Saar');
  if (existiert(techSaar)) return path.join(techSaar, 'Leads', 'Sicherheitschecks');
  return path.join(toolOrdner, 'ausgabe');
}

/** Glättet Leerraum und kürzt auf höchstens max Zeichen. */
export function kuerze(text, max) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Fremd ist ein Host, der weder die eigene Domain noch eine Subdomain davon ist. */
export function istFremd(host, eigeneHosts) {
  const h = String(host).toLowerCase();
  return !eigeneHosts.some((eigen) => {
    const basis = String(eigen).toLowerCase().replace(/^www\./, '');
    return h === basis || h.endsWith(`.${basis}`);
  });
}
```

- [ ] **Step 4: Test muss bestehen**

Run: `npm test`
Expected: PASS, 9 Tests.

- [ ] **Step 5: Commit**

```bash
git add tools/sicherheitscheck/lib/hilfen.mjs tools/sicherheitscheck/test/hilfen.test.mjs
git commit -m "feat(sicherheitscheck): Hilfsfunktionen für Domain, Datum, Zielordner"
```

---

### Task 3: Bewertung (Fakten zu acht Befunden)

**Files:**
- Create: `tools/sicherheitscheck/daten/texte.json`
- Create: `tools/sicherheitscheck/daten/anbieter.json`
- Create: `tools/sicherheitscheck/lib/bewertung.mjs`
- Test: `tools/sicherheitscheck/test/bewertung.test.mjs`

**Interfaces:**
- Consumes: `kuerze` aus `lib/hilfen.mjs`
- Produces:
  - Typ `Fakten`:
    ```
    {
      domain: string,
      http:  { erreichbar: boolean, status?: number, ziel?: string|null } | null,
      https: { erreichbar: true, header: Record<string,string>, cookies: {name,domain}[],
               fremdHosts: string[], html: string, endHost: string } | null,
      zertifikat: { gueltig: boolean, grund: string|null, ablauf: string /* ISO */ } | null,
      alteTls: { tls10: boolean|null, tls11: boolean|null },
      dns: { fehler: boolean, mx: string[], spf: string|null, dmarc: string|null, dkimSelektor: string|null },
      wordpressAktuell: string|null
    }
    ```
  - Typ `Befund`: `{ nr: number, id: string, titel: string, zustand: 'gruen'|'gelb'|'rot'|'grau', text: string }`
  - `bewerte(fakten: Fakten, texte: object, anbieter: object[], jetzt?: Date): Befund[]` (immer acht, in fester Reihenfolge `verbindung, zertifikat, alteTls, header, mail, cookies, fremd, software`)
  - `erkenneSystem(html: string): { system: string, version: string|null } | null`
  - `zaehleSchutzHeader(header: Record<string,string>): number` (0 bis 5)

- [ ] **Step 1: Texte und Anbieterliste anlegen**

**Datei:** `tools/sicherheitscheck/daten/texte.json`
```json
{
  "verbindung": {
    "titel": "Verschlüsselte Verbindung",
    "gruen": "Ihre Website ist nur verschlüsselt erreichbar. Besucher landen automatisch auf der sicheren Adresse.",
    "gelb": "Ihre Website ist verschlüsselt erreichbar, leitet Besucher der unverschlüsselten Adresse aber nicht automatisch um.",
    "rot": "Ihre Website ist nicht verschlüsselt erreichbar. Browser zeigen Besuchern dafür eine Warnung an.",
    "grau": "Die Verbindung ließ sich von außen nicht prüfen."
  },
  "zertifikat": {
    "titel": "Sicherheitszertifikat",
    "gruen": "Das Zertifikat ist gültig, noch {tage} Tage.",
    "gelb": "Das Zertifikat läuft in {tage} Tagen ab. Wird es nicht erneuert, zeigen Browser eine Warnung.",
    "rot": "Das Zertifikat ist abgelaufen oder passt nicht zu Ihrer Adresse. Browser warnen Besucher vor der Seite.",
    "grau": "Das Zertifikat ließ sich von außen nicht prüfen."
  },
  "alteTls": {
    "titel": "Veraltete Verschlüsselung",
    "gruen": "Der Server lehnt veraltete Verschlüsselungsverfahren ab.",
    "gelb": "Der Server nimmt noch veraltete Verschlüsselungsverfahren an, die als unsicher gelten.",
    "grau": "Ob der Server veraltete Verschlüsselungsverfahren annimmt, ließ sich nicht prüfen."
  },
  "header": {
    "titel": "Schutz-Einstellungen des Servers",
    "gruen": "{anzahl} von 5 üblichen Schutz-Einstellungen sind gesetzt.",
    "gelb": "{anzahl} von 5 üblichen Schutz-Einstellungen sind gesetzt. Die fehlenden lassen sich ohne Umbau der Seite nachrüsten.",
    "grau": "Die Schutz-Einstellungen des Servers ließen sich nicht prüfen."
  },
  "mail": {
    "titel": "Schutz vor gefälschten E-Mails",
    "gruen": "Ihre Domain ist dagegen geschützt, dass Fremde E-Mails in Ihrem Namen verschicken.",
    "gelb": "Ihre Domain ist nur teilweise dagegen geschützt, dass Fremde E-Mails in Ihrem Namen verschicken.",
    "rot": "Ihre Domain ist nicht dagegen geschützt, dass Fremde E-Mails in Ihrem Namen verschicken.",
    "grau": "Der E-Mail-Schutz ließ sich von außen nicht prüfen.",
    "keinMx": "Über diese Domain werden keine E-Mails empfangen.",
    "dkimPlus": " Ausgehende E-Mails werden digital signiert."
  },
  "cookies": {
    "titel": "Cookies beim ersten Aufruf",
    "gruen": "Beim Aufruf der Startseite werden keine Cookies gesetzt.",
    "gelb": "Beim Aufruf der Startseite werden bereits Cookies gesetzt (Anzahl: {anzahl}), bevor ein Besucher zustimmen kann.",
    "grau": "Ob die Startseite Cookies setzt, ließ sich nicht prüfen."
  },
  "fremd": {
    "titel": "Einbindungen von Fremdanbietern",
    "gruen": "Die Startseite lädt alle Inhalte vom eigenen Server.",
    "gelb": "Beim Aufruf werden Daten an Fremdanbieter übertragen ({gruppen}), darunter {anbieter}.",
    "grau": "Ob die Startseite Inhalte von Fremdanbietern lädt, ließ sich nicht prüfen."
  },
  "software": {
    "titel": "Eingesetzte Software",
    "gruen": "Von außen ist kein Redaktionssystem erkennbar. Das verkleinert die Angriffsfläche.",
    "gruenSystem": "Die Seite läuft mit {system}. Die Versionsnummer ist von außen nicht sichtbar.",
    "gruenAktuell": "Die Seite läuft mit einer aktuellen Version von WordPress.",
    "gelb": "Die Seite läuft mit {system} und zeigt die Versionsnummer ({version}) öffentlich. Das erleichtert gezielte Angriffe.",
    "rot": "Die Seite läuft mit einer veralteten WordPress-Version ({version}). Für alte Versionen sind Sicherheitslücken öffentlich bekannt.",
    "grau": "Die eingesetzte Software ließ sich nicht prüfen."
  }
}
```

**Datei:** `tools/sicherheitscheck/daten/anbieter.json`
```json
[
  { "endung": "fonts.googleapis.com", "gruppe": "Schriften", "name": "Google Fonts" },
  { "endung": "fonts.gstatic.com", "gruppe": "Schriften", "name": "Google Fonts" },
  { "endung": "use.typekit.net", "gruppe": "Schriften", "name": "Adobe Fonts" },
  { "endung": "use.fontawesome.com", "gruppe": "Schriften", "name": "Font Awesome" },
  { "endung": "google-analytics.com", "gruppe": "Statistik und Werbung", "name": "Google Analytics" },
  { "endung": "googletagmanager.com", "gruppe": "Statistik und Werbung", "name": "Google Tag Manager" },
  { "endung": "doubleclick.net", "gruppe": "Statistik und Werbung", "name": "Google Ads" },
  { "endung": "googleadservices.com", "gruppe": "Statistik und Werbung", "name": "Google Ads" },
  { "endung": "googlesyndication.com", "gruppe": "Statistik und Werbung", "name": "Google Ads" },
  { "endung": "connect.facebook.net", "gruppe": "Statistik und Werbung", "name": "Meta (Facebook)" },
  { "endung": "facebook.com", "gruppe": "Statistik und Werbung", "name": "Meta (Facebook)" },
  { "endung": "hotjar.com", "gruppe": "Statistik und Werbung", "name": "Hotjar" },
  { "endung": "clarity.ms", "gruppe": "Statistik und Werbung", "name": "Microsoft Clarity" },
  { "endung": "maps.googleapis.com", "gruppe": "Karten", "name": "Google Maps" },
  { "endung": "maps.gstatic.com", "gruppe": "Karten", "name": "Google Maps" },
  { "endung": "maps.google.com", "gruppe": "Karten", "name": "Google Maps" },
  { "endung": "openstreetmap.org", "gruppe": "Karten", "name": "OpenStreetMap" },
  { "endung": "youtube.com", "gruppe": "Videos", "name": "YouTube" },
  { "endung": "youtube-nocookie.com", "gruppe": "Videos", "name": "YouTube" },
  { "endung": "ytimg.com", "gruppe": "Videos", "name": "YouTube" },
  { "endung": "vimeo.com", "gruppe": "Videos", "name": "Vimeo" },
  { "endung": "google.com", "gruppe": "Sonstiges", "name": "Google" },
  { "endung": "gstatic.com", "gruppe": "Sonstiges", "name": "Google" },
  { "endung": "googleapis.com", "gruppe": "Sonstiges", "name": "Google" },
  { "endung": "cloudflare.com", "gruppe": "Sonstiges", "name": "Cloudflare" },
  { "endung": "jsdelivr.net", "gruppe": "Sonstiges", "name": "jsDelivr" },
  { "endung": "unpkg.com", "gruppe": "Sonstiges", "name": "unpkg" },
  { "endung": "instagram.com", "gruppe": "Sonstiges", "name": "Instagram" }
]
```
Die Reihenfolge zählt: der erste passende Eintrag gewinnt, deshalb stehen genaue Hosts vor allgemeinen wie `google.com`.

- [ ] **Step 2: Test schreiben**

**Datei:** `tools/sicherheitscheck/test/bewertung.test.mjs`
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bewerte, erkenneSystem, zaehleSchutzHeader } from '../lib/bewertung.mjs';

const lies = (datei) => JSON.parse(readFileSync(new URL(`../daten/${datei}`, import.meta.url), 'utf8'));
const texte = lies('texte.json');
const anbieter = lies('anbieter.json');
const JETZT = new Date('2026-11-27T12:00:00Z');
const inTagen = (n) => new Date(JETZT.getTime() + n * 86400000).toISOString();

const ALLE_HEADER = {
  'strict-transport-security': 'max-age=86400',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "object-src 'none'",
};

/** Fakten einer Seite, bei der alles grün ist. Einzelne Teile lassen sich überschreiben. */
function fakten(aenderung = {}) {
  return {
    domain: 'beispiel.de',
    http: { erreichbar: true, status: 301, ziel: 'https://beispiel.de/' },
    https: { erreichbar: true, header: ALLE_HEADER, cookies: [], fremdHosts: [], html: '<html></html>', endHost: 'beispiel.de' },
    zertifikat: { gueltig: true, grund: null, ablauf: inTagen(60) },
    alteTls: { tls10: false, tls11: false },
    dns: { fehler: false, mx: ['mx.beispiel.de'], spf: 'v=spf1 -all', dmarc: 'v=DMARC1; p=reject', dkimSelektor: null },
    wordpressAktuell: null,
    ...aenderung,
  };
}
const befund = (f, id) => bewerte(f, texte, anbieter, JETZT).find((b) => b.id === id);
const mitHttps = (teil) => fakten({ https: { ...fakten().https, ...teil } });

test('alles grün: acht Befunde in fester Reihenfolge', () => {
  const b = bewerte(fakten(), texte, anbieter, JETZT);
  assert.deepEqual(b.map((x) => x.id), ['verbindung', 'zertifikat', 'alteTls', 'header', 'mail', 'cookies', 'fremd', 'software']);
  assert.deepEqual(b.map((x) => x.nr), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(b.every((x) => x.zustand === 'gruen'), JSON.stringify(b.map((x) => [x.id, x.zustand])));
  assert.ok(b.every((x) => x.titel && x.text && !/[{}]/.test(x.text)));
});

test('1 Verbindung', () => {
  assert.equal(befund(fakten({ http: { erreichbar: true, status: 200, ziel: null } }), 'verbindung').zustand, 'gelb');
  assert.equal(befund(fakten({ http: { erreichbar: true, status: 301, ziel: 'http://www.beispiel.de/' } }), 'verbindung').zustand, 'gelb');
  assert.equal(befund(fakten({ http: { erreichbar: false } }), 'verbindung').zustand, 'gruen');
  assert.equal(befund(fakten({ http: null }), 'verbindung').zustand, 'gruen');
  assert.equal(befund(fakten({ https: null, zertifikat: null }), 'verbindung').zustand, 'rot');
});

test('1 Verbindung: Browser-Aufruf gescheitert, aber Zertifikat da, ist kein Rot', () => {
  const f = fakten({ https: null });
  assert.equal(befund(f, 'verbindung').zustand, 'gruen');
  for (const id of ['header', 'cookies', 'fremd', 'software']) assert.equal(befund(f, id).zustand, 'grau', id);
});

test('2 Zertifikat: Grenze bei 14 Tagen', () => {
  const mit = (z) => befund(fakten({ zertifikat: z }), 'zertifikat');
  assert.equal(mit({ gueltig: true, grund: null, ablauf: inTagen(15) }).zustand, 'gruen');
  assert.match(mit({ gueltig: true, grund: null, ablauf: inTagen(15) }).text, /noch 15 Tage/);
  assert.equal(mit({ gueltig: true, grund: null, ablauf: inTagen(14) }).zustand, 'gelb');
  assert.match(mit({ gueltig: true, grund: null, ablauf: inTagen(14) }).text, /in 14 Tagen/);
  assert.equal(mit({ gueltig: false, grund: 'CERT_HAS_EXPIRED', ablauf: inTagen(-3) }).zustand, 'rot');
  assert.equal(mit(null).zustand, 'grau');
});

test('3 Veraltete Verschlüsselung', () => {
  const mit = (a) => befund(fakten({ alteTls: a }), 'alteTls').zustand;
  assert.equal(mit({ tls10: false, tls11: true }), 'gelb');
  assert.equal(mit({ tls10: true, tls11: null }), 'gelb');
  assert.equal(mit({ tls10: null, tls11: false }), 'grau');
  assert.equal(mit({ tls10: null, tls11: null }), 'grau');
});

test('4 Header: Grenze bei 4 von 5', () => {
  const vier = { ...ALLE_HEADER };
  delete vier['referrer-policy'];
  assert.equal(befund(mitHttps({ header: vier }), 'header').zustand, 'gruen');
  assert.match(befund(mitHttps({ header: vier }), 'header').text, /^4 von 5/);
  const drei = { ...vier };
  delete drei['strict-transport-security'];
  assert.equal(befund(mitHttps({ header: drei }), 'header').zustand, 'gelb');
  assert.match(befund(mitHttps({ header: {} }), 'header').text, /^0 von 5/);
});

test('zaehleSchutzHeader: frame-ancestors zählt als Einbettungsschutz, Großschreibung egal', () => {
  assert.equal(zaehleSchutzHeader({ 'Content-Security-Policy': "frame-ancestors 'self'" }), 2);
  assert.equal(zaehleSchutzHeader({ 'X-Content-Type-Options': 'sniff' }), 0);
  assert.equal(zaehleSchutzHeader(ALLE_HEADER), 5);
});

test('5 E-Mail-Schutz', () => {
  const mit = (d) => befund(fakten({ dns: { ...fakten().dns, ...d } }), 'mail');
  assert.equal(mit({ dmarc: 'v=DMARC1; p=quarantine' }).zustand, 'gruen');
  assert.equal(mit({ dmarc: 'v=DMARC1; p=none' }).zustand, 'gelb');
  assert.equal(mit({ dmarc: null }).zustand, 'gelb');
  assert.equal(mit({ spf: null }).zustand, 'gelb');
  assert.equal(mit({ spf: null, dmarc: null }).zustand, 'rot');
  assert.equal(mit({ fehler: true }).zustand, 'grau');
  const ohneMx = mit({ mx: [], spf: null, dmarc: null });
  assert.equal(ohneMx.zustand, 'grau');
  assert.match(ohneMx.text, /keine E-Mails empfangen/);
});

test('5 E-Mail-Schutz: DKIM ist Pluspunkt im Text, ändert die Ampel nicht', () => {
  const mit = befund(fakten({ dns: { ...fakten().dns, dmarc: 'v=DMARC1; p=none', dkimSelektor: 'default' } }), 'mail');
  assert.equal(mit.zustand, 'gelb');
  assert.match(mit.text, /digital signiert/);
});

test('6 Cookies', () => {
  const b = befund(mitHttps({ cookies: [{ name: '_ga', domain: '.beispiel.de' }, { name: 'x', domain: 'beispiel.de' }] }), 'cookies');
  assert.equal(b.zustand, 'gelb');
  assert.match(b.text, /Anzahl: 2/);
});

test('7 Fremdanbieter: Gruppen und höchstens drei Namen, ohne Doppelte', () => {
  const b = befund(mitHttps({
    fremdHosts: ['fonts.googleapis.com', 'fonts.gstatic.com', 'www.google-analytics.com', 'www.googletagmanager.com', 'maps.googleapis.com', 'cdn.unbekannt.example'],
  }), 'fremd');
  assert.equal(b.zustand, 'gelb');
  assert.match(b.text, /\(Schriften, Statistik und Werbung, Karten, Sonstiges\)/);
  assert.match(b.text, /darunter Google Fonts, Google Analytics, Google Tag Manager\.$/);
});

test('7 Fremdanbieter: unbekannter Host wird gekürzt beim Namen genannt', () => {
  const lang = `${'a'.repeat(80)}.example`;
  const b = befund(mitHttps({ fremdHosts: [lang] }), 'fremd');
  assert.match(b.text, /\(Sonstiges\)/);
  assert.ok(b.text.length < 200);
});

test('erkenneSystem', () => {
  assert.deepEqual(erkenneSystem('<meta name="generator" content="WordPress 6.4.2">'), { system: 'WordPress', version: '6.4.2' });
  assert.deepEqual(erkenneSystem("<meta content='Joomla! - Open Source Content Management' name='generator'>"), { system: 'Joomla! - Open Source Content…', version: null });
  assert.deepEqual(erkenneSystem('<link href="/wp-content/themes/x/style.css">'), { system: 'WordPress', version: null });
  assert.equal(erkenneSystem('<html><body>Hallo</body></html>'), null);
  assert.equal(erkenneSystem(null), null);
});

test('8 Software', () => {
  const wp = (version, aktuell) => befund(
    fakten({ https: { ...fakten().https, html: `<meta name="generator" content="WordPress ${version}">` }, wordpressAktuell: aktuell }),
    'software',
  );
  assert.equal(wp('6.4.2', '6.8.3').zustand, 'rot');
  assert.match(wp('6.4.2', '6.8.3').text, /\(6\.4\.2\)/);
  assert.equal(wp('6.8.1', '6.8.3').zustand, 'gruen');
  assert.match(wp('6.8.1', '6.8.3').text, /aktuellen Version/);
  assert.equal(wp('6.4.2', null).zustand, 'gelb');
  const ohneVersion = befund(mitHttps({ html: '<script src="/wp-includes/js/x.js"></script>' }), 'software');
  assert.equal(ohneVersion.zustand, 'gruen');
  assert.match(ohneVersion.text, /läuft mit WordPress\./);
  const anderes = befund(mitHttps({ html: '<meta name="generator" content="TYPO3 CMS 11.5">' }), 'software');
  assert.equal(anderes.zustand, 'gelb');
  assert.match(anderes.text, /TYPO3 CMS .*\(11\.5\)/);
});
```

- [ ] **Step 3: Test muss scheitern**

Run: `npm test`
Expected: FAIL mit `Cannot find module` für `lib/bewertung.mjs`.

- [ ] **Step 4: Umsetzung**

**Datei:** `tools/sicherheitscheck/lib/bewertung.mjs`
```js
// Fakten -> acht Befunde. Kein Netz, kein Dateizugriff: alles hier ist mit
// festen Eingaben testbar. Die Regeln stehen in der Spec
// (docs/superpowers/specs/2026-11-27-sicherheitscheck-design.md).
import { kuerze } from './hilfen.mjs';

const TAG_MS = 86400000;
const ZERTIFIKAT_WARNUNG_TAGE = 14;
const HEADER_GRUEN_AB = 4;

function fuelle(text, werte = {}) {
  return text.replace(/\{(\w+)\}/g, (_, schluessel) => String(werte[schluessel] ?? ''));
}

/** Erkennt das Redaktionssystem aus dem Quelltext der Startseite. */
export function erkenneSystem(html) {
  const quelle = String(html ?? '');
  const tag = quelle.match(/<meta[^>]*name=["']generator["'][^>]*>/i);
  const inhalt = tag ? tag[0].match(/content=["']([^"']*)["']/i) : null;
  if (inhalt && inhalt[1].trim()) {
    const text = inhalt[1].trim();
    const version = text.match(/\d+(?:\.\d+)+/);
    const name = text.replace(/\s*v?\d+(?:\.\d+)+.*$/, '').trim() || text;
    return { system: kuerze(name, 30), version: version ? version[0] : null };
  }
  if (/\/wp-(content|includes)\//i.test(quelle)) return { system: 'WordPress', version: null };
  return null;
}

/** Zählt, wie viele der fünf üblichen Schutz-Header gesetzt sind. */
export function zaehleSchutzHeader(header = {}) {
  const h = Object.fromEntries(Object.entries(header).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const csp = h['content-security-policy'] ?? '';
  return [
    Boolean(h['strict-transport-security']),
    /nosniff/i.test(h['x-content-type-options'] ?? ''),
    Boolean(h['x-frame-options']) || /frame-ancestors/i.test(csp),
    Boolean(h['referrer-policy']),
    Boolean(csp.trim()),
  ].filter(Boolean).length;
}

/** Ordnet Fremdadressen Gruppen und Anzeigenamen zu, jeweils ohne Doppelte. */
function ordneAnbieter(hosts, anbieter) {
  const gruppen = [];
  const namen = [];
  for (const host of hosts) {
    const h = String(host).toLowerCase();
    const treffer = anbieter.find((a) => h === a.endung || h.endsWith(`.${a.endung}`));
    const gruppe = treffer ? treffer.gruppe : 'Sonstiges';
    const name = treffer ? treffer.name : kuerze(h, 40);
    if (!gruppen.includes(gruppe)) gruppen.push(gruppe);
    if (!namen.includes(name)) namen.push(name);
  }
  return { gruppen, namen };
}

/** Veraltet heißt: Hauptversion (die ersten zwei Stellen) liegt hinter der aktuellen. */
function istVeraltet(version, aktuell) {
  const teile = (v) => String(v).split('.').slice(0, 2).map((n) => Number.parseInt(n, 10) || 0);
  const [a1, a2 = 0] = teile(version);
  const [b1, b2 = 0] = teile(aktuell);
  return a1 < b1 || (a1 === b1 && a2 < b2);
}

export function bewerte(fakten, texte, anbieter, jetzt = new Date()) {
  const b = (id, zustand, werte, schluessel = zustand) => ({
    id,
    titel: texte[id].titel,
    zustand,
    text: fuelle(texte[id][schluessel], werte),
  });
  const https = fakten.https && fakten.https.erreichbar ? fakten.https : null;
  const befunde = [];

  // 1 Verschlüsselte Verbindung. Ein lesbares Zertifikat beweist HTTPS auch
  // dann, wenn der Browser-Aufruf gescheitert ist (z. B. Bot-Schutz).
  if (!https && !fakten.zertifikat) {
    befunde.push(b('verbindung', 'rot'));
  } else {
    const http = fakten.http;
    const unverschluesseltOffen = Boolean(http && http.erreichbar && !/^https:\/\//i.test(http.ziel ?? ''));
    befunde.push(b('verbindung', unverschluesseltOffen ? 'gelb' : 'gruen'));
  }

  // 2 Zertifikat
  const zert = fakten.zertifikat;
  if (!zert) {
    befunde.push(b('zertifikat', 'grau'));
  } else if (!zert.gueltig) {
    befunde.push(b('zertifikat', 'rot'));
  } else {
    const tage = Math.max(0, Math.floor((new Date(zert.ablauf).getTime() - jetzt.getTime()) / TAG_MS));
    befunde.push(b('zertifikat', tage <= ZERTIFIKAT_WARNUNG_TAGE ? 'gelb' : 'gruen', { tage }));
  }

  // 3 Veraltete Verschlüsselung
  const { tls10 = null, tls11 = null } = fakten.alteTls ?? {};
  if (tls10 === true || tls11 === true) befunde.push(b('alteTls', 'gelb'));
  else if (tls10 === false && tls11 === false) befunde.push(b('alteTls', 'gruen'));
  else befunde.push(b('alteTls', 'grau'));

  // 4 Schutz-Einstellungen des Servers
  if (!https) {
    befunde.push(b('header', 'grau'));
  } else {
    const anzahl = zaehleSchutzHeader(https.header);
    befunde.push(b('header', anzahl >= HEADER_GRUEN_AB ? 'gruen' : 'gelb', { anzahl }));
  }

  // 5 Schutz vor gefälschten E-Mails
  const dns = fakten.dns;
  if (!dns || dns.fehler) {
    befunde.push(b('mail', 'grau'));
  } else if (!dns.mx || dns.mx.length === 0) {
    befunde.push(b('mail', 'grau', {}, 'keinMx'));
  } else {
    const streng = /\bp\s*=\s*(quarantine|reject)\b/i.test(dns.dmarc ?? '');
    let zustand = 'gelb';
    if (!dns.spf && !dns.dmarc) zustand = 'rot';
    else if (dns.spf && streng) zustand = 'gruen';
    const befund = b('mail', zustand);
    if (dns.dkimSelektor) befund.text += texte.mail.dkimPlus;
    befunde.push(befund);
  }

  // 6 Cookies beim ersten Aufruf
  if (!https) befunde.push(b('cookies', 'grau'));
  else if (https.cookies.length === 0) befunde.push(b('cookies', 'gruen'));
  else befunde.push(b('cookies', 'gelb', { anzahl: https.cookies.length }));

  // 7 Einbindungen von Fremdanbietern
  if (!https) {
    befunde.push(b('fremd', 'grau'));
  } else if (https.fremdHosts.length === 0) {
    befunde.push(b('fremd', 'gruen'));
  } else {
    const { gruppen, namen } = ordneAnbieter(https.fremdHosts, anbieter);
    befunde.push(b('fremd', 'gelb', { gruppen: gruppen.join(', '), anbieter: namen.slice(0, 3).join(', ') }));
  }

  // 8 Eingesetzte Software
  if (!https) {
    befunde.push(b('software', 'grau'));
  } else {
    const system = erkenneSystem(https.html);
    if (!system) {
      befunde.push(b('software', 'gruen'));
    } else if (!system.version) {
      befunde.push(b('software', 'gruen', system, 'gruenSystem'));
    } else if (system.system === 'WordPress' && fakten.wordpressAktuell) {
      if (istVeraltet(system.version, fakten.wordpressAktuell)) befunde.push(b('software', 'rot', system));
      else befunde.push(b('software', 'gruen', system, 'gruenAktuell'));
    } else {
      befunde.push(b('software', 'gelb', system));
    }
  }

  return befunde.map((befund, i) => ({ nr: i + 1, ...befund }));
}
```

- [ ] **Step 5: Test muss bestehen**

Run: `npm test`
Expected: PASS, alle Tests aus `hilfen` und `bewertung`.

- [ ] **Step 6: Commit**

```bash
git add tools/sicherheitscheck/daten tools/sicherheitscheck/lib/bewertung.mjs tools/sicherheitscheck/test/bewertung.test.mjs
git commit -m "feat(sicherheitscheck): Ampelregeln für die acht Prüfpunkte"
```

---

### Task 4: Bericht (Befunde zu HTML)

**Files:**
- Create: `tools/sicherheitscheck/vorlage.html`
- Create: `tools/sicherheitscheck/lib/bericht.mjs`
- Create: `tools/sicherheitscheck/lib/assets.mjs`
- Test: `tools/sicherheitscheck/test/bericht.test.mjs`

**Interfaces:**
- Consumes: `Befund[]` aus Task 3, `kuerze` aus Task 2
- Produces:
  - `maskiere(text: unknown): string`
  - `baueHtml({ vorlage: string, befunde: Befund[], domain: string, name?: string, datum: string, logo: string, qr: string, schriften: string }): string`
  - `ladeAssets({ repoOrdner: string, toolOrdner: string }): { vorlage: string, logo: string, qr: string, schriften: string }` (`logo` ist SVG-Markup, `qr` eine `data:`-URI, `schriften` ein Block `@font-face`-Regeln)
  - Die Vorlage enthält ein Element `.seite`, das genau eine A4-Seite ist. Task 5 misst daran den Überlauf.

- [ ] **Step 1: Test schreiben**

**Datei:** `tools/sicherheitscheck/test/bericht.test.mjs`
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { maskiere, baueHtml } from '../lib/bericht.mjs';
import { ladeAssets } from '../lib/assets.mjs';

const toolOrdner = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoOrdner = path.resolve(toolOrdner, '..', '..');
const assets = ladeAssets({ repoOrdner, toolOrdner });

const ZUSTAENDE = ['gruen', 'gelb', 'rot', 'grau', 'gruen', 'gelb', 'gruen', 'gruen'];
const befunde = ZUSTAENDE.map((zustand, i) => ({ nr: i + 1, id: `p${i}`, titel: `Punkt ${i + 1}`, zustand, text: `Satz ${i + 1}.` }));
const html = (extra = {}) => baueHtml({ ...assets, befunde, domain: 'beispiel.de', name: 'Bäckerei Beispiel', datum: '27.11.2026', ...extra });

test('maskiere', () => {
  assert.equal(maskiere(`<a href="x" onclick='y'>&</a>`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.equal(maskiere(null), '');
});

test('ladeAssets: Vorlage, Logo, QR und Schriften sind da', () => {
  assert.match(assets.vorlage, /class="seite"/);
  assert.match(assets.logo, /^<svg/);
  assert.match(assets.qr, /^data:image\/png;base64,/);
  assert.equal((assets.schriften.match(/@font-face/g) ?? []).length, 4);
});

test('baueHtml: acht Zeilen, Kopfangaben, keine offenen Platzhalter', () => {
  const h = html();
  assert.equal((h.match(/<tr class="z-/g) ?? []).length, 8);
  assert.match(h, /beispiel\.de/);
  assert.match(h, /Bäckerei Beispiel/);
  assert.match(h, /27\.11\.2026/);
  assert.doesNotMatch(h, /\{\{\w+\}\}/);
});

test('baueHtml: Ampel trägt ein Wort, damit Schwarzweiß lesbar bleibt', () => {
  const h = html();
  for (const wort of ['in Ordnung', 'verbesserbar', 'dringend', 'nicht feststellbar']) assert.match(h, new RegExp(wort));
});

test('baueHtml: feindliche Inhalte der Lead-Seite erscheinen maskiert', () => {
  const boese = [{ nr: 1, id: 'x', titel: '<script>alert(1)</script>', zustand: 'gelb', text: '<img src=x onerror=alert(1)> {{QR}}' }];
  const h = baueHtml({ ...assets, befunde: boese, domain: 'bei<b>spiel.de', name: '"><script>x</script>', datum: '27.11.2026' });
  assert.doesNotMatch(h, /<script>alert/);
  assert.doesNotMatch(h, /<img src=x/);
  assert.doesNotMatch(h, /<script>x<\/script>/);
  assert.match(h, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(h, /bei&lt;b&gt;spiel\.de/);
  assert.match(h, /\{\{QR\}\}/, 'Platzhalter im Befundtext wird nicht nachträglich ersetzt');
});

test('baueHtml: unbekannter Zustand wird grau, ohne Namen fehlt die Namenszeile', () => {
  const h = baueHtml({ ...assets, befunde: [{ nr: 1, id: 'x', titel: 'T', zustand: 'lila"', text: 'S' }], domain: 'beispiel.de', datum: '27.11.2026' });
  assert.match(h, /<tr class="z-grau">/);
  assert.doesNotMatch(h, /class="betrieb"/);
});

test('baueHtml: überlanger Betriebsname wird gekürzt', () => {
  assert.match(html({ name: 'x'.repeat(200) }), /x{59}…/);
});
```

- [ ] **Step 2: Test muss scheitern**

Run: `npm test`
Expected: FAIL mit `Cannot find module` für `lib/bericht.mjs`.

- [ ] **Step 3: Vorlage**

**Datei:** `tools/sicherheitscheck/vorlage.html`
```html
<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Website-Kurzcheck {{DOMAIN}}</title>
<style>
{{SCHRIFTEN}}
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body {
  font-family: 'Inter', Helvetica, Arial, sans-serif;
  font-size: 9.6pt; line-height: 1.42; color: #1A1A22;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
/* Genau eine A4-Seite. overflow:hidden macht einen Überlauf messbar
   (scrollHeight > clientHeight), lib/pdf.mjs prüft das vor dem Druck. */
.seite {
  width: 210mm; height: 297mm; padding: 15mm 17mm 11mm;
  display: flex; flex-direction: column; overflow: hidden;
}
.seite > * { flex-shrink: 0; }

.kopf { display: flex; align-items: center; justify-content: space-between; }
.marke { display: flex; align-items: center; gap: 2.5mm; font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 13pt; }
.marke svg { width: 8mm; height: 8mm; color: #1A1A22; }
.art { font-family: 'Space Grotesk', sans-serif; font-weight: 500; font-size: 9pt; letter-spacing: .08em; text-transform: uppercase; color: #6B6B76; }

h1 { font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 23pt; line-height: 1.12; margin: 9mm 0 0; overflow-wrap: anywhere; }
.betrieb { font-size: 11pt; color: #1A1A22; margin: 1.5mm 0 0; }
.meta { color: #6B6B76; margin: 1.5mm 0 0; }
.einleitung { margin: 6mm 0 0; max-width: 150mm; }

table { width: 100%; border-collapse: collapse; margin: 6mm 0 0; }
tr { border-top: 0.3mm solid #E6E3DC; }
tr:last-child { border-bottom: 0.3mm solid #E6E3DC; }
td { padding: 2.7mm 0; vertical-align: top; }
td.ampel { width: 41mm; padding-right: 4mm; font-weight: 600; font-size: 8.6pt; white-space: nowrap; }
.punkt { display: inline-block; width: 3.4mm; height: 3.4mm; border-radius: 50%; margin-right: 2mm; vertical-align: -0.5mm; }
td strong { font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 10.4pt; }
td p { margin: 0.6mm 0 0; color: #3A3A44; overflow-wrap: anywhere; }

/* Ampelfarben: bewusst kräftiger als die Pastelltöne der Marke, damit sie
   auch auf einem Bürodrucker unterscheidbar bleiben. */
.z-gruen .ampel { color: #1E8E5A; } .z-gruen .punkt { background: #1E8E5A; }
.z-gelb  .ampel { color: #B27A00; } .z-gelb  .punkt { background: #E0A100; }
.z-rot   .ampel { color: #C6352B; } .z-rot   .punkt { background: #C6352B; }
.z-grau  .ampel { color: #7A7A85; } .z-grau  .punkt { background: #fff; border: 0.5mm solid #9A9AA5; }

.abschluss {
  margin-top: auto; display: flex; gap: 8mm; align-items: center;
  border: 0.4mm solid #8B7CF6; border-radius: 3mm; padding: 5mm 6mm;
}
.abschluss h2 { font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 12.5pt; margin: 0 0 1.5mm; }
.abschluss p { margin: 0; }
.abschluss .kontakt { margin-top: 2.5mm; font-weight: 600; }
.abschluss img { width: 24mm; height: 24mm; flex: none; }
.abschluss .text { flex: 1; }
.fuss { margin-top: 4mm; font-size: 7.6pt; color: #6B6B76; }
</style>
</head>
<body>
<div class="seite">
  <div class="kopf">
    <div class="marke">{{LOGO}}<span>TechSaar</span></div>
    <div class="art">Website-Kurzcheck</div>
  </div>

  <h1>{{DOMAIN}}</h1>
  {{NAME}}
  <p class="meta">Geprüft am {{DATUM}}</p>

  <p class="einleitung">Wir haben uns angesehen, was jeder Besucher Ihrer Startseite von außen sehen kann: Verschlüsselung, Schutz-Einstellungen, E-Mail-Schutz und eingebundene Dienste. Hier ist das Ergebnis in acht Punkten.</p>

  <table>
{{ZEILEN}}
  </table>

  <div class="abschluss">
    <div class="text">
      <h2>Sollen wir das gemeinsam durchgehen?</h2>
      <p>Die meisten dieser Punkte lassen sich in kurzer Zeit beheben. Wir erklären Ihnen gern in einem Gespräch, was für Ihren Betrieb wirklich wichtig ist und was warten kann.</p>
      <p class="kontakt">Jakob Kunz &amp; Leon Thies · 0157 71232099 · info@tech-saar.de · tech-saar.de</p>
    </div>
    <img src="{{QR}}" alt="QR-Code zu tech-saar.de">
  </div>

  <p class="fuss">Momentaufnahme des öffentlich Sichtbaren vom {{DATUM}}, keine vollständige Sicherheitsprüfung. Geprüft wurde nur die Startseite, ohne Anmeldung und ohne Eingriff in die Seite. TechSaar GbR · Moderne Websites, Apps &amp; KI aus dem Saarland.</p>
</div>
</body>
</html>
```

- [ ] **Step 4: Umsetzung**

**Datei:** `tools/sicherheitscheck/lib/bericht.mjs`
```js
// Befunde -> HTML. Kein Netz, kein Dateizugriff.
// Alles, was hier hereinkommt, kann von der Lead-Seite stammen und gilt als
// Daten: es wird maskiert und nie als HTML eingesetzt.
import { kuerze } from './hilfen.mjs';

const WORT = {
  gruen: 'in Ordnung',
  gelb: 'verbesserbar',
  rot: 'dringend',
  grau: 'nicht feststellbar',
};

const ZEICHEN = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function maskiere(text) {
  return String(text ?? '').replace(/[&<>"']/g, (z) => ZEICHEN[z]);
}

function zeile(befund) {
  const zustand = Object.hasOwn(WORT, befund.zustand) ? befund.zustand : 'grau';
  return [
    `    <tr class="z-${zustand}">`,
    `      <td class="ampel"><span class="punkt"></span>${WORT[zustand]}</td>`,
    `      <td><strong>${maskiere(kuerze(befund.titel, 80))}</strong><p>${maskiere(kuerze(befund.text, 400))}</p></td>`,
    '    </tr>',
  ].join('\n');
}

export function baueHtml({ vorlage, befunde, domain, name, datum, logo, qr, schriften }) {
  const werte = {
    DOMAIN: maskiere(kuerze(domain, 80)),
    NAME: name ? `<p class="betrieb">${maskiere(kuerze(name, 60))}</p>` : '',
    DATUM: maskiere(datum),
    ZEILEN: befunde.map(zeile).join('\n'),
    LOGO: logo,
    QR: qr,
    SCHRIFTEN: schriften,
  };
  // Ein einziger Durchlauf: was eingesetzt wurde, wird nicht erneut nach
  // Platzhaltern durchsucht. Ein "{{QR}}" im Text eines Befunds bleibt Text.
  return vorlage.replace(/\{\{(\w+)\}\}/g, (ganz, schluessel) => (Object.hasOwn(werte, schluessel) ? werte[schluessel] : ganz));
}
```

**Datei:** `tools/sicherheitscheck/lib/assets.mjs`
```js
// Liest Vorlage, Logo, QR-Code und Schriften von der Platte und bettet sie so
// ein, dass das HTML ohne Netz und ohne Nachbardateien druckbar ist.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const SCHRIFTEN = [
  { familie: 'Inter', gewicht: 400, datei: 'Inter-400-latin.woff2' },
  { familie: 'Inter', gewicht: 600, datei: 'Inter-600-latin.woff2' },
  { familie: 'Space Grotesk', gewicht: 500, datei: 'SpaceGrotesk-500-latin.woff2' },
  { familie: 'Space Grotesk', gewicht: 700, datei: 'SpaceGrotesk-700-latin.woff2' },
];

export function ladeAssets({ repoOrdner, toolOrdner }) {
  const schriften = SCHRIFTEN.map(({ familie, gewicht, datei }) => {
    const daten = readFileSync(path.join(repoOrdner, 'fonts', datei)).toString('base64');
    return `@font-face { font-family: '${familie}'; font-weight: ${gewicht}; font-style: normal; src: url(data:font/woff2;base64,${daten}) format('woff2'); }`;
  }).join('\n');
  const logo = readFileSync(path.join(repoOrdner, 'logo-a-saarschleife.svg'), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  const qr = `data:image/png;base64,${readFileSync(path.join(toolOrdner, 'assets', 'techsaar-qr.png')).toString('base64')}`;
  const vorlage = readFileSync(path.join(toolOrdner, 'vorlage.html'), 'utf8');
  return { vorlage, logo, qr, schriften };
}
```

- [ ] **Step 5: Test muss bestehen**

Run: `npm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add tools/sicherheitscheck/vorlage.html tools/sicherheitscheck/lib/bericht.mjs tools/sicherheitscheck/lib/assets.mjs tools/sicherheitscheck/test/bericht.test.mjs
git commit -m "feat(sicherheitscheck): HTML-Bericht mit maskierten Lead-Inhalten"
```

---

### Task 5: PDF-Druck

**Files:**
- Create: `tools/sicherheitscheck/lib/pdf.mjs`
- Test: `tools/sicherheitscheck/test/pdf.test.mjs`

**Interfaces:**
- Consumes: `baueHtml`, `ladeAssets` aus Task 4, `texte.json` aus Task 3
- Produces: `druckePdf(html: string, zielPfad: string): Promise<{ ueberlauf: boolean }>` schreibt die Datei und meldet, ob der Inhalt über die eine Seite hinausläuft.

- [ ] **Step 1: Test schreiben**

**Datei:** `tools/sicherheitscheck/test/pdf.test.mjs`
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { baueHtml } from '../lib/bericht.mjs';
import { ladeAssets } from '../lib/assets.mjs';
import { druckePdf } from '../lib/pdf.mjs';

const toolOrdner = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoOrdner = path.resolve(toolOrdner, '..', '..');
const texte = JSON.parse(readFileSync(path.join(toolOrdner, 'daten', 'texte.json'), 'utf8'));
const IDS = ['verbindung', 'zertifikat', 'alteTls', 'header', 'mail', 'cookies', 'fremd', 'software'];

/** Je Punkt der längste Satz, Platzhalter mit langen Werten gefüllt: der schlimmste Fall fürs Layout. */
function maximalBefunde() {
  const lang = {
    tage: '365', anzahl: '12', version: '10.12.14',
    system: 'Joomla! - Open Source Content…',
    gruppen: 'Schriften, Statistik und Werbung, Karten, Videos, Sonstiges',
    anbieter: 'Google Tag Manager, Microsoft Clarity, Meta (Facebook)',
  };
  return IDS.map((id, i) => {
    const saetze = Object.entries(texte[id]).filter(([k]) => !['titel', 'dkimPlus'].includes(k)).map(([, v]) => v);
    let text = saetze.reduce((a, c) => (c.length > a.length ? c : a), '').replace(/\{(\w+)\}/g, (_, k) => lang[k] ?? '');
    if (id === 'mail') text += texte.mail.dkimPlus;
    return { nr: i + 1, id, titel: texte[id].titel, zustand: ['rot', 'gelb', 'grau', 'gruen'][i % 4], text };
  });
}

test('druckePdf: Maximaltexte passen auf genau eine Seite', async () => {
  const ordner = mkdtempSync(path.join(os.tmpdir(), 'kurzcheck-'));
  try {
    const html = baueHtml({
      ...ladeAssets({ repoOrdner, toolOrdner }),
      befunde: maximalBefunde(),
      domain: 'eine-ziemlich-lange-beispieldomain-fuer-den-test.de',
      name: 'Bäckerei und Konditorei Beispiel am Marktplatz Sankt Wendel',
      datum: '27.11.2026',
    });
    const ziel = path.join(ordner, 'test.pdf');
    const { ueberlauf } = await druckePdf(html, ziel);
    assert.equal(ueberlauf, false, 'Inhalt läuft über die Seite hinaus');
    const pdf = readFileSync(ziel);
    assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
    const seiten = (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
    assert.equal(seiten, 1);
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
});

test('druckePdf: meldet Überlauf, wenn der Inhalt nicht passt', async () => {
  const ordner = mkdtempSync(path.join(os.tmpdir(), 'kurzcheck-'));
  try {
    const viele = Array.from({ length: 40 }, (_, i) => ({ nr: i + 1, id: 'x', titel: `Punkt ${i + 1}`, zustand: 'gelb', text: 'Ein Satz, der Platz braucht. '.repeat(4) }));
    const html = baueHtml({ ...ladeAssets({ repoOrdner, toolOrdner }), befunde: viele, domain: 'beispiel.de', datum: '27.11.2026' });
    const { ueberlauf } = await druckePdf(html, path.join(ordner, 'voll.pdf'));
    assert.equal(ueberlauf, true);
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
});
```

- [ ] **Step 2: Test muss scheitern**

Run: `npm test`
Expected: FAIL mit `Cannot find module` für `lib/pdf.mjs`.

- [ ] **Step 3: Umsetzung**

**Datei:** `tools/sicherheitscheck/lib/pdf.mjs`
```js
// HTML -> PDF über das mitgelieferte Chromium von Playwright.
// Der Druck läuft ohne Netz: das HTML bringt Schriften und Bilder selbst mit.
import { chromium } from 'playwright';

export async function druckePdf(html, zielPfad) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const ueberlauf = await page.evaluate(() => {
      const seite = document.querySelector('.seite');
      return seite ? seite.scrollHeight > seite.clientHeight + 1 : false;
    });
    await page.pdf({
      path: zielPfad,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    });
    return { ueberlauf };
  } finally {
    await browser.close();
  }
}
```

- [ ] **Step 4: Test muss bestehen**

Run: `npm test`
Expected: PASS. Scheitert der erste Test mit Überlauf, in `vorlage.html` zuerst `td { padding }` und dann `h1 { margin }` verkleinern, nicht die Texte kürzen.

- [ ] **Step 5: Commit**

```bash
git add tools/sicherheitscheck/lib/pdf.mjs tools/sicherheitscheck/test/pdf.test.mjs
git commit -m "feat(sicherheitscheck): PDF-Druck mit Überlaufprüfung"
```

---

### Task 6: Abruf (Netz)

**Files:**
- Create: `tools/sicherheitscheck/lib/abruf.mjs`
- Test: `tools/sicherheitscheck/test/abruf.test.mjs`

**Interfaces:**
- Consumes: `istFremd` aus Task 2, `erkenneSystem` aus Task 3
- Produces:
  - `sammleFakten(domain: string): Promise<Fakten>` (Typ aus Task 3). Wirft nie wegen der Zielseite: was scheitert, wird `null` bzw. `fehler: true`.
  - `deuteTlsFehler(code: string|undefined): false|null` (`false` = Server hat die alte Version abgelehnt, `null` = nicht feststellbar)

- [ ] **Step 1: Test schreiben**

**Datei:** `tools/sicherheitscheck/test/abruf.test.mjs`
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { deuteTlsFehler, sammleFakten } from '../lib/abruf.mjs';

test('deuteTlsFehler: Ablehnung durch den Server ist ein klares Nein', () => {
  assert.equal(deuteTlsFehler('ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION'), false);
  assert.equal(deuteTlsFehler('ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE'), false);
  assert.equal(deuteTlsFehler('ECONNRESET'), false);
});

test('deuteTlsFehler: alles andere ist nicht feststellbar', () => {
  assert.equal(deuteTlsFehler('ERR_SSL_NO_PROTOCOLS_AVAILABLE'), null);
  assert.equal(deuteTlsFehler('ETIMEDOUT'), null);
  assert.equal(deuteTlsFehler('ENOTFOUND'), null);
  assert.equal(deuteTlsFehler(undefined), null);
});

test('sammleFakten: nicht existierende Domain wirft nicht, sondern liefert leere Fakten', async () => {
  // .invalid ist nach RFC 2606 garantiert nicht vergeben, es geht also kein
  // Aufruf an einen echten Server.
  const f = await sammleFakten('gibt-es-nicht.invalid');
  assert.equal(f.domain, 'gibt-es-nicht.invalid');
  assert.equal(f.https, null);
  assert.equal(f.zertifikat, null);
  assert.ok(f.http === null || f.http.erreichbar === false);
  assert.deepEqual(f.alteTls, { tls10: null, tls11: null });
  assert.equal(f.wordpressAktuell, null);
});
```

- [ ] **Step 2: Test muss scheitern**

Run: `npm test`
Expected: FAIL mit `Cannot find module` für `lib/abruf.mjs`.

- [ ] **Step 3: Umsetzung**

**Datei:** `tools/sicherheitscheck/lib/abruf.mjs`
```js
// Sammelt die rohen Fakten zu einer Domain. Das ist die einzige Datei, die
// die Zielseite berührt. Sie ruft nur ab, was ein normaler Besucher auslöst,
// plus öffentliche DNS-Einträge: keine weiteren Pfade, keine Eingaben.
import http from 'node:http';
import tls from 'node:tls';
import { Resolver } from 'node:dns/promises';
import { chromium } from 'playwright';
import { istFremd } from './hilfen.mjs';
import { erkenneSystem } from './bewertung.mjs';

const ZEITLIMIT_MS = 10000;
const SEITE_ZEITLIMIT_MS = 20000;
const NACHLADE_PAUSE_MS = 2000;
const MAX_HTML = 2_000_000;

// Neutral: kein Name, keine Kontaktdaten.
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

// DKIM lässt sich ohne Selektor nicht sicher feststellen. Diese Liste deckt
// gängige Anbieter ab; ein Treffer ist ein Pluspunkt, kein Treffer sagt nichts.
const DKIM_SELEKTOREN = ['default', 'google', 'selector1', 'selector2', 'k1', 's1', 's2', 'dkim', 'mail', 'hostingermail-a'];

const DNS_LEER = new Set(['ENODATA', 'ENOTFOUND', 'ENOENT', 'ENONAME']);

/** Ruft http://domain/ ab, ohne Weiterleitungen zu folgen. */
function pruefeHttp(domain) {
  return new Promise((fertig) => {
    const anfrage = http.request(
      { host: domain, port: 80, path: '/', method: 'GET', headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' }, timeout: ZEITLIMIT_MS },
      (antwort) => {
        fertig({ erreichbar: true, status: antwort.statusCode, ziel: antwort.headers.location ?? null });
        antwort.destroy();
      },
    );
    anfrage.on('timeout', () => anfrage.destroy(new Error('Zeitlimit')));
    anfrage.on('error', () => fertig({ erreichbar: false }));
    anfrage.end();
  });
}

/** Baut eine TLS-Verbindung auf und liefert Zertifikatsdaten oder den Fehlercode. */
function tlsVerbindung(domain, optionen = {}) {
  return new Promise((fertig) => {
    let erledigt = false;
    const ende = (ergebnis) => {
      if (erledigt) return;
      erledigt = true;
      socket.destroy();
      fertig(ergebnis);
    };
    const socket = tls.connect({ host: domain, port: 443, servername: domain, rejectUnauthorized: false, timeout: ZEITLIMIT_MS, ...optionen });
    socket.once('secureConnect', () => {
      const zert = socket.getPeerCertificate();
      ende({ ok: true, gueltig: socket.authorized, grund: socket.authorized ? null : String(socket.authorizationError ?? ''), ablauf: zert && zert.valid_to ? zert.valid_to : null });
    });
    socket.once('timeout', () => ende({ ok: false, code: 'ETIMEDOUT' }));
    socket.once('error', (fehler) => ende({ ok: false, code: fehler.code }));
  });
}

async function pruefeZertifikat(domain) {
  const v = await tlsVerbindung(domain);
  if (!v.ok || !v.ablauf) return null;
  const ablauf = new Date(v.ablauf);
  if (Number.isNaN(ablauf.getTime())) return null;
  return { gueltig: v.gueltig, grund: v.grund, ablauf: ablauf.toISOString() };
}

/** false = der Server hat die alte Version abgelehnt, null = nicht feststellbar. */
export function deuteTlsFehler(code) {
  if (code === 'ECONNRESET') return false;
  if (typeof code === 'string' && code.startsWith('ERR_SSL') && code.includes('ALERT')) return false;
  return null;
}

/** Nimmt der Server genau diese alte TLS-Version noch an? */
async function pruefeAlteVersion(domain, version) {
  try {
    // SECLEVEL=0 erlaubt dem eigenen OpenSSL überhaupt erst, alte Versionen anzubieten.
    const v = await tlsVerbindung(domain, { minVersion: version, maxVersion: version, ciphers: 'DEFAULT@SECLEVEL=0' });
    return v.ok ? true : deuteTlsFehler(v.code);
  } catch {
    return null;
  }
}

async function pruefeDns(domain) {
  const resolver = new Resolver({ timeout: 4000, tries: 2 });
  const leerBeiNichts = async (abfrage) => {
    try {
      return await abfrage();
    } catch (fehler) {
      if (DNS_LEER.has(fehler.code)) return [];
      throw fehler;
    }
  };
  const txt = async (name) => (await leerBeiNichts(() => resolver.resolveTxt(name))).map((teile) => teile.join(''));
  try {
    const mx = (await leerBeiNichts(() => resolver.resolveMx(domain))).map((m) => m.exchange).filter((x) => x && x !== '.');
    const [haupt, dmarcTxt] = await Promise.all([txt(domain), txt(`_dmarc.${domain}`)]);
    const spf = haupt.find((t) => /^v=spf1/i.test(t)) ?? null;
    const dmarc = dmarcTxt.find((t) => /^v=DMARC1/i.test(t)) ?? null;
    let dkimSelektor = null;
    if (mx.length > 0) {
      for (const selektor of DKIM_SELEKTOREN) {
        const eintraege = await txt(`${selektor}._domainkey.${domain}`).catch(() => []);
        if (eintraege.some((t) => /p=[A-Za-z0-9+/]{20,}/.test(t))) {
          dkimSelektor = selektor;
          break;
        }
      }
    }
    return { fehler: false, mx, spf, dmarc, dkimSelektor };
  } catch {
    return { fehler: true, mx: [], spf: null, dmarc: null, dkimSelektor: null };
  }
}

/** Lädt die Startseite wie ein Besucher und schreibt mit, was dabei passiert. Klickt nichts an. */
async function ladeSeite(domain) {
  let browser;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({ ignoreHTTPSErrors: true, userAgent: USER_AGENT, locale: 'de-DE' });
    const page = await context.newPage();
    const hosts = new Set();
    page.on('request', (anfrage) => {
      try {
        const url = new URL(anfrage.url());
        if (url.protocol === 'http:' || url.protocol === 'https:') hosts.add(url.hostname.toLowerCase());
      } catch { /* keine gültige Adresse, z. B. data: */ }
    });
    const antwort = await page.goto(`https://${domain}/`, { waitUntil: 'load', timeout: SEITE_ZEITLIMIT_MS });
    await page.waitForTimeout(NACHLADE_PAUSE_MS);
    const endHost = new URL(page.url()).hostname.toLowerCase();
    const cookies = (await context.cookies()).map((c) => ({ name: c.name, domain: c.domain }));
    const html = (await page.content()).slice(0, MAX_HTML);
    return {
      erreichbar: true,
      header: antwort ? antwort.headers() : {},
      cookies,
      fremdHosts: [...hosts].filter((h) => istFremd(h, [domain, endHost])).sort(),
      html,
      endHost,
    };
  } catch {
    return null;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

/** Aktuelle WordPress-Version von wordpress.org. Die Lead-Domain wird dabei nicht übermittelt. */
async function holeWordpressAktuell() {
  try {
    const antwort = await fetch('https://api.wordpress.org/core/version-check/1.7/', { signal: AbortSignal.timeout(ZEITLIMIT_MS) });
    const daten = await antwort.json();
    const version = daten?.offers?.[0]?.current;
    return typeof version === 'string' && /^\d+(\.\d+)+$/.test(version) ? version : null;
  } catch {
    return null;
  }
}

export async function sammleFakten(domain) {
  const [httpErgebnis, zertifikat, tls10, tls11, dns] = await Promise.all([
    pruefeHttp(domain).catch(() => null),
    pruefeZertifikat(domain).catch(() => null),
    pruefeAlteVersion(domain, 'TLSv1'),
    pruefeAlteVersion(domain, 'TLSv1.1'),
    pruefeDns(domain),
  ]);
  const https = await ladeSeite(domain);
  const system = https ? erkenneSystem(https.html) : null;
  const wordpressAktuell = system && system.system === 'WordPress' && system.version ? await holeWordpressAktuell() : null;
  return { domain, http: httpErgebnis, https, zertifikat, alteTls: { tls10, tls11 }, dns, wordpressAktuell };
}
```

- [ ] **Step 4: Test muss bestehen**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: TLS-Erkennung gegen eine bekannte Gegenstelle prüfen**

`tls-v1-0.badssl.com:1010` ist ein öffentlicher Testserver, der nur TLS 1.0 spricht. Damit lässt sich prüfen, ob das eigene Node alte Versionen überhaupt anbieten kann:

```bash
node -e "import('node:tls').then(({default:tls})=>{const s=tls.connect({host:'tls-v1-0.badssl.com',port:1010,servername:'tls-v1-0.badssl.com',rejectUnauthorized:false,minVersion:'TLSv1',maxVersion:'TLSv1',ciphers:'DEFAULT@SECLEVEL=0',timeout:10000});s.once('secureConnect',()=>{console.log('angenommen',s.getProtocol());s.destroy()});s.once('error',e=>console.log('fehler',e.code));s.once('timeout',()=>{console.log('zeitlimit');s.destroy()})})"
```
Expected: `angenommen TLSv1`. Kommt stattdessen `fehler ERR_SSL_NO_PROTOCOLS_AVAILABLE`, kann dieses Node kein TLS 1.0, Punkt 3 wird dann grau statt falsch grün. Das ist das gewollte Verhalten und kein Fehler im Skript, gehört aber in die README.

- [ ] **Step 6: Commit**

```bash
git add tools/sicherheitscheck/lib/abruf.mjs tools/sicherheitscheck/test/abruf.test.mjs
git commit -m "feat(sicherheitscheck): Abruf von HTTP, Startseite, TLS und DNS"
```

---

### Task 7: Kommandozeile, README, Echtlauf

**Files:**
- Create: `tools/sicherheitscheck/check.mjs`
- Create: `tools/sicherheitscheck/README.md`

**Interfaces:**
- Consumes: alles aus Task 2 bis 6
- Produces: `node check.mjs <domain> [--name "Betrieb"] [--out <ordner>] [--html]`. Exit 0 bei geschriebenem PDF, 1 bei Fehler.

- [ ] **Step 1: Umsetzung**

**Datei:** `tools/sicherheitscheck/check.mjs`
```js
#!/usr/bin/env node
// Website-Kurzcheck: Domain rein, einseitiges PDF raus.
// Aufruf: node check.mjs beispiel.de [--name "Betrieb"] [--out ordner] [--html]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { normalisiereDomain, datumDe, dateiname, zielordner } from './lib/hilfen.mjs';
import { sammleFakten } from './lib/abruf.mjs';
import { bewerte } from './lib/bewertung.mjs';
import { baueHtml } from './lib/bericht.mjs';
import { ladeAssets } from './lib/assets.mjs';
import { druckePdf } from './lib/pdf.mjs';

const toolOrdner = path.dirname(fileURLToPath(import.meta.url));
const repoOrdner = path.resolve(toolOrdner, '..', '..');
const HILFE = 'Aufruf: node check.mjs <domain> [--name "Betrieb"] [--out <ordner>] [--html]';
const ZEICHEN = { gruen: '●  in Ordnung', gelb: '◐  verbesserbar', rot: '■  dringend', grau: '○  nicht feststellbar' };

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { name: { type: 'string' }, out: { type: 'string' }, html: { type: 'boolean', default: false } },
  });
  if (positionals.length !== 1) throw new Error(HILFE);
  const domain = normalisiereDomain(positionals[0]);
  const jetzt = new Date();

  console.log(`Prüfe ${domain} …`);
  const fakten = await sammleFakten(domain);
  const erreichbar = Boolean(fakten.https || fakten.zertifikat || (fakten.http && fakten.http.erreichbar));
  if (!erreichbar) throw new Error(`${domain} ist nicht erreichbar. Kein Bericht erstellt.`);

  const lies = (datei) => JSON.parse(readFileSync(path.join(toolOrdner, 'daten', datei), 'utf8'));
  const befunde = bewerte(fakten, lies('texte.json'), lies('anbieter.json'), jetzt);
  const html = baueHtml({ ...ladeAssets({ repoOrdner, toolOrdner }), befunde, domain, name: values.name, datum: datumDe(jetzt) });

  const ordner = zielordner({ out: values.out, home: os.homedir(), toolOrdner, existiert: existsSync });
  mkdirSync(ordner, { recursive: true });
  const ziel = path.join(ordner, dateiname(domain, jetzt));
  const { ueberlauf } = await druckePdf(html, ziel);
  if (values.html) writeFileSync(ziel.replace(/\.pdf$/, '.html'), html);

  console.log('');
  for (const b of befunde) console.log(`${String(b.nr).padStart(2)}  ${ZEICHEN[b.zustand].padEnd(24)} ${b.titel}`);
  console.log('');
  if (!fakten.https) console.log('Hinweis: Die Startseite ließ sich im Browser nicht laden (Bot-Schutz oder Zeitlimit). Mehrere Punkte sind deshalb grau.');
  if (ueberlauf) console.log('Achtung: Der Inhalt passt nicht auf eine Seite. Bitte das PDF ansehen, bevor es rausgeht.');
  console.log(`PDF: ${ziel}`);
}

main().catch((fehler) => {
  console.error(fehler.message);
  process.exit(1);
});
```

**Datei:** `tools/sicherheitscheck/README.md`
````markdown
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
````

- [ ] **Step 2: Fehlerfälle der Kommandozeile prüfen**

Run: `node check.mjs; echo "exit=$?"`
Expected: Zeile `Aufruf: node check.mjs <domain> …`, `exit=1`.

Run: `node check.mjs gibt-es-nicht.invalid; echo "exit=$?"`
Expected: `gibt-es-nicht.invalid ist nicht erreichbar. Kein Bericht erstellt.`, `exit=1`.

- [ ] **Step 3: Echtlauf**

Run: `node check.mjs tech-saar.de --name "TechSaar" && node check.mjs eckstueck-stwendel.de --name "Keramikmalstudio Eckstück"`
Expected nach dem Pilot-Check vom 27.11.2026: Punkte 1, 2, 6 grün, Punkt 4 und 5 gelb, Punkt 3 grün oder grau. Zwei PDFs im Zielordner. Beide PDFs öffnen und ansehen: eine Seite, Schriften stimmen, nichts abgeschnitten.

- [ ] **Step 4: Gesamttest und Commit**

Run: `npm test`
Expected: PASS.

```bash
git add tools/sicherheitscheck/check.mjs tools/sicherheitscheck/README.md
git commit -m "feat(sicherheitscheck): Kommandozeile und README"
```
