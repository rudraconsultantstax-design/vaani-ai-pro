// Vaani AI Pro - Secure Storage Abstraction
// Wraps window.localStorage / sessionStorage with:
//   - Namespaced keys (no key collisions across modules)
//   - JSON serialization (no manual JSON.parse/stringify in callers)
//   - Optional TTL expiry (records that auto-vanish after N seconds)
//   - Optional AES-GCM encryption via WebCrypto (passphrase-derived key)
//   - try/catch hardening (Safari private mode, quota errors, disabled storage)
//
// PUBLIC API (browser-only — module is a no-op in Node):
//
//   const store = VaaniStorage.create({ namespace: 'vaani.session', backend: 'local' });
//   await store.set('user', { id: 'u_1' });
//   const u = await store.get('user');                   // -> { id: 'u_1' }
//   await store.set('otp', '123456', { ttlSeconds: 60 }); // expires in 60s
//   await store.remove('otp');
//   await store.clear();                                 // namespace-scoped only
//
//   // Encrypted variant — callers pass a passphrase (e.g. derived from auth token).
//   // If WebCrypto is unavailable, falls back to plain (logs a warning).
//   const enc = VaaniStorage.create({ namespace: 'vaani.secure', encrypt: 'user-passphrase' });
//
// SECURITY NOTE: localStorage is accessible to any script on the same origin.
// Encryption here protects against casual inspection (devtools, exfiltrated dumps),
// not against a malicious script running in the same page. Sensitive secrets
// (API keys, long-lived tokens) should still live on the server.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.VaaniStorage = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {

  const hasWindow = typeof window !== 'undefined';
  const hasCrypto = hasWindow && window.crypto && window.crypto.subtle;

  function safeBackend(name) {
    if (!hasWindow) return null;
    try {
      const s = name === 'session' ? window.sessionStorage : window.localStorage;
      const probe = '__vaani_probe__';
      s.setItem(probe, '1');
      s.removeItem(probe);
      return s;
    } catch (e) {
      return null;
    }
  }

  function nowSec() { return Math.floor(Date.now() / 1000); }

  function encodeRecord(value, ttlSeconds) {
    const rec = { v: value };
    if (ttlSeconds && ttlSeconds > 0) rec.exp = nowSec() + ttlSeconds;
    return JSON.stringify(rec);
  }

  function decodeRecord(raw) {
    if (raw == null) return undefined;
    let rec;
    try { rec = JSON.parse(raw); } catch (e) { return undefined; }
    if (rec && rec.exp && rec.exp <= nowSec()) return { __expired: true };
    return rec ? { value: rec.v } : undefined;
  }

  // ── WebCrypto helpers ─────────────────────────────────────────────────────
  async function deriveKey(passphrase, saltBytes) {
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      'raw', enc.encode(passphrase), { name: 'PBKDF2' }, false, ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  function bytesToB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function b64ToBytes(b64) {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  async function encryptString(passphrase, plaintext) {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(passphrase, salt);
    const enc = new TextEncoder().encode(plaintext);
    const ct = new Uint8Array(await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc));
    return JSON.stringify({ __enc: 1, s: bytesToB64(salt), i: bytesToB64(iv), c: bytesToB64(ct) });
  }

  async function decryptString(passphrase, payload) {
    const obj = JSON.parse(payload);
    if (!obj || obj.__enc !== 1) return payload; // not encrypted, pass through
    const salt = b64ToBytes(obj.s);
    const iv = b64ToBytes(obj.i);
    const ct = b64ToBytes(obj.c);
    const key = await deriveKey(passphrase, salt);
    const pt = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(pt);
  }

  // ── Factory ───────────────────────────────────────────────────────────────
  function create(options) {
    const opts = options || {};
    const namespace = opts.namespace || 'vaani';
    const backend = safeBackend(opts.backend === 'session' ? 'session' : 'local');
    const passphrase = opts.encrypt || null;
    const encryptionAvailable = !!(passphrase && hasCrypto);
    if (passphrase && !hasCrypto && hasWindow && window.console) {
      window.console.warn('[VaaniStorage] WebCrypto unavailable — falling back to plaintext for', namespace);
    }

    function fullKey(k) { return namespace + ':' + String(k); }

    async function set(key, value, setOpts) {
      if (!backend) return false;
      const ttl = setOpts && setOpts.ttlSeconds;
      let payload = encodeRecord(value, ttl);
      if (encryptionAvailable) {
        try { payload = await encryptString(passphrase, payload); }
        catch (e) { /* fall through to plaintext */ }
      }
      try { backend.setItem(fullKey(key), payload); return true; }
      catch (e) { return false; }
    }

    async function get(key) {
      if (!backend) return undefined;
      let raw;
      try { raw = backend.getItem(fullKey(key)); }
      catch (e) { return undefined; }
      if (raw == null) return undefined;
      let payload = raw;
      if (encryptionAvailable) {
        try { payload = await decryptString(passphrase, raw); }
        catch (e) { return undefined; }
      }
      const decoded = decodeRecord(payload);
      if (!decoded) return undefined;
      if (decoded.__expired) {
        try { backend.removeItem(fullKey(key)); } catch (e) { /* ignore */ }
        return undefined;
      }
      return decoded.value;
    }

    async function remove(key) {
      if (!backend) return false;
      try { backend.removeItem(fullKey(key)); return true; }
      catch (e) { return false; }
    }

    async function clear() {
      if (!backend) return false;
      const prefix = namespace + ':';
      const toRemove = [];
      try {
        for (let i = 0; i < backend.length; i++) {
          const k = backend.key(i);
          if (k && k.indexOf(prefix) === 0) toRemove.push(k);
        }
        toRemove.forEach(k => backend.removeItem(k));
        return true;
      } catch (e) { return false; }
    }

    async function keys() {
      if (!backend) return [];
      const prefix = namespace + ':';
      const out = [];
      try {
        for (let i = 0; i < backend.length; i++) {
          const k = backend.key(i);
          if (k && k.indexOf(prefix) === 0) out.push(k.slice(prefix.length));
        }
      } catch (e) { /* ignore */ }
      return out;
    }

    return {
      namespace,
      isAvailable: !!backend,
      isEncrypted: encryptionAvailable,
      set, get, remove, clear, keys
    };
  }

  return { create, VERSION: '1.0.0' };
});
