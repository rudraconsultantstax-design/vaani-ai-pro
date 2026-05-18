// Vaani AI Pro - Auth Module (provider-agnostic stub)
// Designed to be drop-in replaced by Firebase Auth (or Supabase / Auth0) without
// touching call sites. See ENTERPRISE_UPGRADE_PLAN.md Phase 1.
//
// Until a backend is wired up, this module:
//   - Maintains a session in memory + sessionStorage (via VaaniStorage)
//   - Exposes a minimal API: signInDemo, signOut, getSession, onChange, requirePermission
//   - Resolves role/permissions through VaaniDataModel
//   - Triggers an inactivity auto-logout (configurable; default 15 min)
//
// IMPORTANT: This stub does NOT verify identity. Phone OTP / Google sign-in / email
// login must hit a real backend. Do not ship a paid product relying solely on this
// stub for access control — backend (Cloud Functions or equivalent) is authoritative.
//
// Usage:
//   const session = await VaaniAuth.signInDemo({ role: 'owner', name: 'Demo Owner' });
//   VaaniAuth.onChange(s => render(s));
//   if (VaaniAuth.requirePermission('billing.manage')) { ... }

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.VaaniAuth = api;
})(typeof self !== 'undefined' ? self : this, function () {

  const STORAGE_KEY = 'session';
  const STORAGE_NAMESPACE = 'vaani.auth';
  const DEFAULT_INACTIVITY_MS = 15 * 60 * 1000; // 15 minutes

  function dataModel() {
    return (typeof window !== 'undefined' && window.VaaniDataModel) || null;
  }
  function storageBackend() {
    if (typeof window === 'undefined' || !window.VaaniStorage) return null;
    return window.VaaniStorage.create({ namespace: STORAGE_NAMESPACE, backend: 'session' });
  }

  // ── State ──────────────────────────────────────────────────────────────────
  let currentSession = null;
  const listeners = new Set();
  let inactivityTimer = null;
  let inactivityMs = DEFAULT_INACTIVITY_MS;

  function emit() {
    listeners.forEach(fn => { try { fn(currentSession); } catch (e) { /* ignore */ } });
  }

  function clearInactivityTimer() {
    if (inactivityTimer) { clearTimeout(inactivityTimer); inactivityTimer = null; }
  }
  function armInactivityTimer() {
    clearInactivityTimer();
    if (!currentSession || typeof window === 'undefined') return;
    inactivityTimer = setTimeout(() => { signOut('inactivity'); }, inactivityMs);
  }

  function bumpActivity() {
    if (!currentSession) return;
    currentSession.lastActivityAt = Date.now();
    armInactivityTimer();
  }

  function attachActivityListeners() {
    if (typeof window === 'undefined' || attachActivityListeners._attached) return;
    attachActivityListeners._attached = true;
    ['click', 'keydown', 'mousemove', 'touchstart'].forEach(evt => {
      window.addEventListener(evt, bumpActivity, { passive: true });
    });
  }

  // ── Session shape ──────────────────────────────────────────────────────────
  // {
  //   uid, role, businessId, displayName, phone, email,
  //   provider: 'demo' | 'firebase.phone' | 'firebase.google' | ...,
  //   loggedInAt, lastActivityAt
  // }

  async function loadFromStorage() {
    const store = storageBackend();
    if (!store) return null;
    const s = await store.get(STORAGE_KEY);
    return s || null;
  }
  async function persist() {
    const store = storageBackend();
    if (!store) return;
    if (currentSession) await store.set(STORAGE_KEY, currentSession);
    else await store.remove(STORAGE_KEY);
  }

  // ── Public API ─────────────────────────────────────────────────────────────
  async function init(options) {
    const opts = options || {};
    if (typeof opts.inactivityMs === 'number' && opts.inactivityMs > 0) {
      inactivityMs = opts.inactivityMs;
    }
    currentSession = await loadFromStorage();
    if (currentSession) {
      attachActivityListeners();
      armInactivityTimer();
    }
    emit();
    return currentSession;
  }

  async function signInDemo(profile) {
    const dm = dataModel();
    const role = (profile && profile.role) || (dm ? dm.ROLES.OWNER : 'owner');
    currentSession = {
      uid: 'demo_' + Math.random().toString(36).slice(2, 10),
      role,
      businessId: (profile && profile.businessId) || 'demo_business',
      displayName: (profile && profile.name) || 'Demo User',
      phone: (profile && profile.phone) || null,
      email: (profile && profile.email) || null,
      provider: 'demo',
      loggedInAt: Date.now(),
      lastActivityAt: Date.now()
    };
    await persist();
    attachActivityListeners();
    armInactivityTimer();
    emit();
    return currentSession;
  }

  // Placeholder slots — replace these when wiring Firebase Auth.
  async function signInWithPhone(_phone, _otpCallback) {
    throw new Error('signInWithPhone: backend not wired. See ENTERPRISE_UPGRADE_PLAN.md Phase 1.');
  }
  async function signInWithGoogle() {
    throw new Error('signInWithGoogle: backend not wired. See ENTERPRISE_UPGRADE_PLAN.md Phase 1.');
  }
  async function signInWithEmail(_email, _password) {
    throw new Error('signInWithEmail: backend not wired. See ENTERPRISE_UPGRADE_PLAN.md Phase 1.');
  }

  async function signOut(_reason) {
    currentSession = null;
    clearInactivityTimer();
    await persist();
    emit();
  }

  function getSession() { return currentSession; }
  function isAuthenticated() { return !!currentSession; }

  function requirePermission(permission) {
    if (!currentSession) return false;
    const dm = dataModel();
    if (!dm) return false;
    return dm.hasPermission(currentSession.role, permission);
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    try { fn(currentSession); } catch (e) { /* ignore */ }
    return () => listeners.delete(fn);
  }

  return {
    init,
    signInDemo,
    signInWithPhone,
    signInWithGoogle,
    signInWithEmail,
    signOut,
    getSession,
    isAuthenticated,
    requirePermission,
    onChange,
    VERSION: '1.0.0'
  };
});
