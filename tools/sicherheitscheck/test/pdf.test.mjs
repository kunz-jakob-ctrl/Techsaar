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
