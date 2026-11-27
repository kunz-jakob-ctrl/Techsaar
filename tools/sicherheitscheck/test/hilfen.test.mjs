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
  assert.equal(normalisiereDomain('münchen.de'), 'xn--mnchen-3ya.de');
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
