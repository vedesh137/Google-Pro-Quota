export type QuotaSurface = 'ai_studio' | 'gemini_web' | 'antigravity';

export type ResetCadence = 'per_minute' | '5h_rolling' | 'daily' | 'weekly' | 'monthly';

export type UsageSource = 'manual' | 'quick_add' | 'live_tracker';

export type AlertSeverity = 'warning' | 'critical';

export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

export type QuotaHealth = 'nominal' | 'warning' | 'critical';

export type NavSection =
  | 'overview'
  | 'ai_studio'
  | 'gemini_web'
  | 'antigravity'
  | 'logs'
  | 'alerts';

export interface UserPreferences {
  ownerId: string;
  displayName: string;
  planTier: 'Google AI Pro';
  defaultWarnPct: number;
  defaultCriticalPct: number;
  soundAlerts: boolean;
  seeded: boolean;
}

export interface QuotaPool {
  id: string;
  ownerId: string;
  surface: QuotaSurface;
  name: string;
  description: string;
  modelScope: string;
  unit: string;
  used: number;
  limit: number;
  resetCadence: ResetCadence;
  resetsAtMs: number;
  warnPct: number;
  criticalPct: number;
  burnRatePerHour: number;
  alertAcknowledged: boolean;
  updatedAtMs: number;
}

export interface UsageLogEntry {
  id: string;
  ownerId: string;
  quotaId: string;
  surface: QuotaSurface;
  quotaName: string;
  amount: number;
  unit: string;
  model: string;
  source: UsageSource;
  note: string;
  createdAtMs: number;
}

export interface QuotaAlertItem {
  id: string;
  ownerId: string;
  quotaId: string;
  surface: QuotaSurface;
  quotaName: string;
  severity: AlertSeverity;
  pctAtTrigger: number;
  message: string;
  status: AlertStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LiveToast {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  quotaId?: string;
}

/** Validation constants synchronized verbatim with firebase-blueprint.json */
export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  NAME_MAX: 80,
  DESC_MAX: 240,
  MODEL_MAX: 64,
  MODEL_SCOPE_MAX: 80,
  UNIT_MAX: 24,
  NOTE_MAX: 200,
  MESSAGE_MAX: 240,
  DISPLAY_NAME_MAX: 80,
  MIN_WARN_PCT: 10,
  MAX_WARN_PCT: 95,
  MAX_CRITICAL_PCT: 100,
} as const;
