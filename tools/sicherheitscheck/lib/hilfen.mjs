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
