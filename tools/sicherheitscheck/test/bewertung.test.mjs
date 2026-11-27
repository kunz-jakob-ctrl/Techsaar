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
