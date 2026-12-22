// Web-Push (Apple, Google, Microsoft, Mozilla) nur mit der eingebauten Verschlüsselung von Deno/Node, ohne fremdes Paket.
//   RFC 8291: Inhalt verschlüsseln (nur das Gerät kann ihn lesen)   RFC 8292: Ausweis des Absenders (VAPID)
const enc = new TextEncoder();
export const b64u = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', namedCurve: 'P-256' };

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
/** Nachricht für ein Gerät verschlüsseln. fixed = { keys, salt } nur für den Test mit dem Beispiel aus dem Standard. */
export async function encrypt(text, p256dh, auth, fixed = {}) {
  const ua = unb64u(p256dh), keys = fixed.keys || await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const salt = fixed.salt || crypto.getRandomValues(new Uint8Array(16));
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, keys.privateKey, 256));
  const ikm = await hkdf(unb64u(auth), shared, concat(enc.encode('WebPush: info\0'), ua, pub), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(text), Uint8Array.of(2))));
  return concat(salt, Uint8Array.of(0, 0, 16, 0, pub.length), pub, body);
}

/** Neues Schlüsselpaar des Absenders: { publicKey (für die App), jwk (bleibt auf dem Server) } */
export async function newVapid() {
  const k = await crypto.subtle.generateKey(SIG, true, ['sign', 'verify']);
  return { publicKey: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
}
export async function vapidHeader(endpoint, vapid, subject, now = Date.now()) {
  const part = o => b64u(enc.encode(JSON.stringify(o)));
  const data = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject });
  const { kty, crv, x, y, d } = vapid.jwk;
  const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, SIG, false, ['sign']);
  return `vapid t=${data}.${b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(data)))}, k=${vapid.publicKey}`;
}

/** Nur echte Push-Dienste, damit die Funktion nirgendwo anders hin sendet */
export function allowedEndpoint(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && !u.port && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname); } catch { return false; }
}
/** Sendet an ein Gerät. Ergebnis: 'ok' | 'weg' (Gerät hat Mitteilungen abgeschaltet) | 'fehler' */
export async function sendPush(sub, msg, vapid, { subject = '', ttl = 3600, f = fetch } = {}) {
  if (!allowedEndpoint(sub.endpoint)) return 'weg';
  try {
    const res = await f(sub.endpoint, {
      method: 'POST', body: await encrypt(JSON.stringify(msg), sub.p256dh, sub.auth), signal: AbortSignal.timeout(10000),
      headers: { Authorization: await vapidHeader(sub.endpoint, vapid, subject), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: 'high' }
    });
    if (res.ok) { await res.body?.cancel(); return 'ok'; }
    console.error('Push', new URL(sub.endpoint).hostname, res.status, (await res.text()).slice(0, 200));
    return res.status === 404 || res.status === 410 ? 'weg' : 'fehler';
  } catch (e) { console.error('Push', e); return 'fehler'; }
}
