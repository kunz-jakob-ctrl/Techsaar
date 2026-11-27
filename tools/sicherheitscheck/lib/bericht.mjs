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
