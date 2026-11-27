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
