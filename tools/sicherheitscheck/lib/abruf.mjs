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
