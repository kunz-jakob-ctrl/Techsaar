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
