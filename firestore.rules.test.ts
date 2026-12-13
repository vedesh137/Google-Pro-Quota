/**
 * Payload-First Security Test Suite Specification for ProQuota Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads expect PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: string;
  pillar: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  existingData?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    pillar: 'Authentication Gate',
    operation: 'get',
    path: '/users/user_a/quotas/ai_studio_5h',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    pillar: 'Verified Email Enforcement',
    operation: 'create',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: false },
    payload: {
      ownerId: 'user_a',
      displayName: 'Unverified User',
      planTier: 'Google AI Pro',
      defaultWarnPct: 75,
      defaultCriticalPct: 90,
      soundAlerts: true,
      seeded: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    pillar: 'Identity Integrity',
    operation: 'create',
    path: '/users/user_a/quotas/ai_studio_5h',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      ownerId: 'user_b',
      surface: 'ai_studio',
      name: 'Spoofed Quota',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    pillar: 'PII & Private Read Isolation',
    operation: 'get',
    path: '/users/user_a',
    auth: { uid: 'user_b', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    pillar: 'Anti-Shadow-Field Create',
    operation: 'create',
    path: '/users/user_a/quotas/q_shadow',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      ownerId: 'user_a',
      surface: 'ai_studio',
      name: 'Test Pool',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    pillar: 'Action-Based Update Allowlist',
    operation: 'update',
    path: '/users/user_a/quotas/ai_studio_5h',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      used: 50,
      ghostField: 'injected',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    pillar: 'Path Variable Hardening',
    operation: 'create',
    path: `/users/user_a/quotas/${'a'.repeat(150)}`,
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    pillar: 'Master Gate & Referential Consistency',
    operation: 'create',
    path: '/users/user_a/usageLogs/log_orphan',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      ownerId: 'user_a',
      quotaId: 'non_existent_quota',
      surface: 'antigravity',
      quotaName: 'Orphan',
      amount: 10,
      unit: 'units',
      model: 'Gemini 4 Neon',
      source: 'manual',
      note: 'Orphaned write',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    pillar: 'Temporal Integrity',
    operation: 'create',
    path: '/users/user_a/usageLogs/log_backdated',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      ownerId: 'user_a',
      quotaId: 'ai_studio_5h',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    pillar: 'Immortal Field Protection',
    operation: 'update',
    path: '/users/user_a/quotas/ai_studio_5h',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      ownerId: 'user_c',
      createdAt: '2025-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    pillar: 'Value Poisoning Guard',
    operation: 'update',
    path: '/users/user_a/quotas/ai_studio_5h',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      used: -42,
      warnPct: 95,
      criticalPct: 80,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    pillar: 'Terminal State Locking',
    operation: 'update',
    path: '/users/user_a/alerts/alert_1',
    auth: { uid: 'user_a', email_verified: true },
    existingData: { status: 'resolved', ownerId: 'user_a' },
    payload: { status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
];
