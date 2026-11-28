/* Pulse Pulse · vault.js
   Accounts in config.js are sealed with the account password (PBKDF2-SHA256 → AES-GCM).
   A wrong password simply fails to decrypt, so no password or sheet link sits in the code as plain text. */
(function (g) {
  'use strict';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const subtle = () => {
    const c = g.crypto && g.crypto.subtle;
    if (!c) throw new Error('INSECURE');
    return c;
  };
  async function baseKey(pass) { return subtle().importKey('raw', enc.encode(String(pass)), 'PBKDF2', false, ['deriveKey', 'deriveBits']); }
  async function aesKey(pass, salt, iter) {
    return subtle().deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, await baseKey(pass), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(obj, pass, iter = 210000) {
    const salt = g.crypto.getRandomValues(new Uint8Array(16)), iv = g.crypto.getRandomValues(new Uint8Array(12));
    const k = await aesKey(pass, salt, iter);
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj))));
    return { s: b64(salt), i: b64(iv), n: iter, d: b64(ct) };
  }
  async function open(box, pass) {
    const k = await aesKey(pass, ub64(box.s), box.n || 210000);
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: ub64(box.i) }, k, ub64(box.d));
    return JSON.parse(dec.decode(pt));
  }
  async function bits(pass, salt, iter) {
    return new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, await baseKey(pass), 256));
  }
  async function makeHash(pass, iter = 210000) {
    const salt = g.crypto.getRandomValues(new Uint8Array(16));
    return { s: b64(salt), n: iter, h: b64(await bits(pass, salt, iter)) };
  }
  async function checkHash(pass, rec) {
    if (!rec || !rec.h) return false;
    const a = await bits(pass, ub64(rec.s), rec.n || 210000), b = ub64(rec.h);
    if (a.length !== b.length) return false;
    let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
  }
  g.Vault = { seal, open, makeHash, checkHash, ready: () => !!(g.crypto && g.crypto.subtle) };
})(typeof window !== 'undefined' ? window : globalThis);
