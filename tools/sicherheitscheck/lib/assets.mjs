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
