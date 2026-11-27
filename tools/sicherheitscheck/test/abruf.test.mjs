import test from 'node:test';
import assert from 'node:assert/strict';
import { deuteTlsFehler, sammleFakten } from '../lib/abruf.mjs';

test('deuteTlsFehler: Ablehnung durch den Server ist ein klares Nein', () => {
  assert.equal(deuteTlsFehler('ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION'), false);
  assert.equal(deuteTlsFehler('ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE'), false);
  assert.equal(deuteTlsFehler('ECONNRESET'), false);
});

test('deuteTlsFehler: alles andere ist nicht feststellbar', () => {
  assert.equal(deuteTlsFehler('ERR_SSL_NO_PROTOCOLS_AVAILABLE'), null);
  assert.equal(deuteTlsFehler('ETIMEDOUT'), null);
  assert.equal(deuteTlsFehler('ENOTFOUND'), null);
  assert.equal(deuteTlsFehler(undefined), null);
});

test('sammleFakten: nicht existierende Domain wirft nicht, sondern liefert leere Fakten', async () => {
  // .invalid ist nach RFC 2606 garantiert nicht vergeben, es geht also kein
  // Aufruf an einen echten Server.
  const f = await sammleFakten('gibt-es-nicht.invalid');
  assert.equal(f.domain, 'gibt-es-nicht.invalid');
  assert.equal(f.https, null);
  assert.equal(f.zertifikat, null);
  assert.ok(f.http === null || f.http.erreichbar === false);
  assert.deepEqual(f.alteTls, { tls10: null, tls11: null });
  assert.equal(f.wordpressAktuell, null);
});
