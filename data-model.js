// Vaani AI Pro - Data Model & Permissions
// Frozen constants describing the role/permission/business schema.
// Frontend uses these to gate UI; backend (Cloud Functions) MUST re-enforce.
//
// Roles match the enterprise plan (ENTERPRISE_UPGRADE_PLAN.md, Phase 1):
//   owner   — Business Owner: billing, settings, all access
//   manager — Manager: analytics + agents, no billing
//   agent   — Agent: handle conversations only
//   customer — End customer chatting via widget (verified)
//   anon    — Unauthenticated visitor (demo only, read-only)

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.VaaniDataModel = api;
})(typeof self !== 'undefined' ? self : this, function () {

  const ROLES = Object.freeze({
    OWNER: 'owner',
    MANAGER: 'manager',
    AGENT: 'agent',
    CUSTOMER: 'customer',
    ANON: 'anon'
  });

  // Atomic permissions. Compose into role grants below.
  const PERMISSIONS = Object.freeze({
    BILLING_MANAGE: 'billing.manage',
    BUSINESS_EDIT: 'business.edit',
    BUSINESS_VIEW: 'business.view',
    USERS_MANAGE: 'users.manage',
    AGENTS_MANAGE: 'agents.manage',
    ANALYTICS_VIEW: 'analytics.view',
    ANALYTICS_EXPORT: 'analytics.export',
    CONVERSATIONS_HANDLE: 'conversations.handle',
    CONVERSATIONS_VIEW_ALL: 'conversations.view.all',
    CONVERSATIONS_VIEW_OWN: 'conversations.view.own',
    LEADS_VIEW: 'leads.view',
    LEADS_EXPORT: 'leads.export',
    SETTINGS_MANAGE: 'settings.manage',
    DATA_EXPORT: 'data.export',
    DATA_DELETE: 'data.delete'
  });
  const P = PERMISSIONS;

  const ROLE_PERMISSIONS = Object.freeze({
    [ROLES.OWNER]: Object.freeze([
      P.BILLING_MANAGE, P.BUSINESS_EDIT, P.BUSINESS_VIEW,
      P.USERS_MANAGE, P.AGENTS_MANAGE,
      P.ANALYTICS_VIEW, P.ANALYTICS_EXPORT,
      P.CONVERSATIONS_HANDLE, P.CONVERSATIONS_VIEW_ALL, P.CONVERSATIONS_VIEW_OWN,
      P.LEADS_VIEW, P.LEADS_EXPORT,
      P.SETTINGS_MANAGE, P.DATA_EXPORT, P.DATA_DELETE
    ]),
    [ROLES.MANAGER]: Object.freeze([
      P.BUSINESS_VIEW,
      P.AGENTS_MANAGE,
      P.ANALYTICS_VIEW, P.ANALYTICS_EXPORT,
      P.CONVERSATIONS_HANDLE, P.CONVERSATIONS_VIEW_ALL, P.CONVERSATIONS_VIEW_OWN,
      P.LEADS_VIEW, P.LEADS_EXPORT,
      P.DATA_EXPORT
    ]),
    [ROLES.AGENT]: Object.freeze([
      P.BUSINESS_VIEW,
      P.CONVERSATIONS_HANDLE, P.CONVERSATIONS_VIEW_OWN,
      P.LEADS_VIEW
    ]),
    [ROLES.CUSTOMER]: Object.freeze([
      P.CONVERSATIONS_VIEW_OWN
    ]),
    [ROLES.ANON]: Object.freeze([])
  });

  function hasPermission(role, permission) {
    const grants = ROLE_PERMISSIONS[role];
    return !!(grants && grants.indexOf(permission) !== -1);
  }

  function permissionsFor(role) {
    return ROLE_PERMISSIONS[role] || [];
  }

  // ── Business schema (target shape; backend authoritative) ────────────────
  // Documents what the business object looks like once Firestore is wired in.
  const BUSINESS_SCHEMA = Object.freeze({
    id: 'string',                 // Firestore doc id
    ownerUid: 'string',           // Firebase Auth UID of the owner
    name: 'string',               // legal/display name
    type: 'string',               // 'pharmacy' | 'retail' | 'clinic' | ...
    gstin: 'string?',
    pan: 'string?',
    city: 'string',
    state: 'string',
    plan: 'string',               // 'free' | 'basic' | 'pro' | 'enterprise'
    planRenewsAt: 'timestamp?',
    messageQuotaMonthly: 'number',
    messagesUsedThisMonth: 'number',
    settings: {
      tone: 'string',             // 'professional' | 'casual' | ...
      language: 'string',         // 'Hinglish' | 'Hindi' | 'English' | 'Rajasthani'
      autoResponses: 'boolean',
      retentionDays: 'number'     // chat retention; tied to plan
    },
    createdAt: 'timestamp',
    updatedAt: 'timestamp'
  });

  const USER_SCHEMA = Object.freeze({
    uid: 'string',                // Firebase Auth UID
    role: 'string',               // ROLES.*
    businessId: 'string?',        // null for super-admin or unaffiliated
    displayName: 'string',
    phone: 'string?',
    email: 'string?',
    lastLoginAt: 'timestamp?',
    createdAt: 'timestamp'
  });

  const PLANS = Object.freeze({
    free:       Object.freeze({ id:'free',       monthlyINR: 0,    msgQuota: 500,    agents: 1,         retentionDays: 30 }),
    basic:      Object.freeze({ id:'basic',      monthlyINR: 999,  msgQuota: 5000,   agents: 3,         retentionDays: 60 }),
    pro:        Object.freeze({ id:'pro',        monthlyINR: 2499, msgQuota: 25000,  agents: 10,        retentionDays: 90 }),
    enterprise: Object.freeze({ id:'enterprise', monthlyINR: 4999, msgQuota: -1,     agents: -1,        retentionDays: 365 })
  });

  return {
    ROLES,
    PERMISSIONS,
    ROLE_PERMISSIONS,
    BUSINESS_SCHEMA,
    USER_SCHEMA,
    PLANS,
    hasPermission,
    permissionsFor,
    VERSION: '1.0.0'
  };
});
