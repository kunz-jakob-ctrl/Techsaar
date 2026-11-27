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
