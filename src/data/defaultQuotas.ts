import type {
  QuotaAlertItem,
  QuotaPool,
  QuotaSurface,
  ResetCadence,
  UsageLogEntry,
  UserPreferences,
} from '../types/quota';

export const SURFACE_META: Record<
  QuotaSurface,
  {
    label: string;
    shortLabel: string;
    subtitle: string;
    accentHex: string;
    primaryModels: string[];
  }
> = {
  ai_studio: {
    label: 'Google AI Studio',
    shortLabel: 'AI Studio',
    subtitle: 'Personal Pro web interface compute, daily RPD, TPM burst, and bundled API credits',
    accentHex: '#3B82F6',
    primaryModels: ['Gemini 4 Neon', 'Gemini 3.1 Pro', 'Gemini 3 Flash'],
  },
  gemini_web: {
    label: 'Gemini Web Chat',
    shortLabel: 'Gemini Web',
    subtitle: '4x Pro tier 5-hour rolling compute blocks, weekly cap, Deep Research, and 1M-token context',
    accentHex: '#06B6D4',
    primaryModels: ['Gemini 4 Neon', 'Deep Research Agent', 'Veo & Imagen'],
  },
  antigravity: {
    label: 'Google Antigravity',
    shortLabel: 'Antigravity',
    subtitle: 'Agentic IDE orchestration pools, multi-file repo analysis, Gemini CLI, and Flow credits',
    accentHex: '#8B5CF6',
    primaryModels: ['Antigravity Neon Agent', 'Gemini CLI', 'Flow Automation'],
  },
};

export const CADENCE_LABELS: Record<ResetCadence, string> = {
  per_minute: '1-Min Rolling',
  '5h_rolling': '5-Hour Rolling',
  daily: 'Daily · Midnight PT',
  weekly: '7-Day Rolling',
  monthly: 'Monthly Cycle',
};

export function getNextResetTimestamp(cadence: ResetCadence, fromMs = Date.now()): number {
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  switch (cadence) {
    case 'per_minute':
      return fromMs + minute;
    case '5h_rolling':
      return fromMs + 5 * hour;
    case 'daily':
      return fromMs + day;
    case 'weekly':
      return fromMs + 7 * day;
    case 'monthly':
      return fromMs + 30 * day;
  }
}

export function createDefaultPreferences(ownerId: string, displayName = 'Pro Workspace'): UserPreferences {
  return {
    ownerId,
    displayName: displayName.slice(0, 80) || 'Pro Workspace',
    planTier: 'Google AI Pro',
    defaultWarnPct: 75,
    defaultCriticalPct: 90,
    soundAlerts: true,
    seeded: false,
  };
}

export function createDefaultQuotas(ownerId: string, nowMs = Date.now()): QuotaPool[] {
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  return [
    // --- Google AI Studio ---
    {
      id: 'ai_studio_web_5h',
      ownerId,
      surface: 'ai_studio',
      name: 'AI Studio Web Compute',
      description: 'Personal Google AI Pro compute pool inside the Google AI Studio prompt & build workbench.',
      modelScope: 'Gemini 4 Neon · Pro',
      unit: 'units',
      used: 64,
      limit: 100,
      resetCadence: '5h_rolling',
      resetsAtMs: nowMs + 2 * hour + 18 * minute,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 14.2,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'ai_studio_rpd',
      ownerId,
      surface: 'ai_studio',
      name: 'Daily Request Allowance (RPD)',
      description: 'Daily request allocation across AI Studio testing, structured JSON runs, and grounded prompts.',
      modelScope: 'Gemini 4 Neon & Flash',
      unit: 'req',
      used: 1185,
      limit: 1500,
      resetCadence: 'daily',
      resetsAtMs: nowMs + 6 * hour + 33 * minute,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 92,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'ai_studio_tpm',
      ownerId,
      surface: 'ai_studio',
      name: 'Token Throughput (TPM)',
      description: 'Live per-minute input & output token ceiling with 1M-token context support.',
      modelScope: '1M Context Window',
      unit: 'tok',
      used: 340000,
      limit: 1000000,
      resetCadence: 'per_minute',
      resetsAtMs: nowMs + 44 * 1000,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 240000,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'ai_studio_credits',
      ownerId,
      surface: 'ai_studio',
      name: 'Monthly Bundled API Credits',
      description: 'Included Google AI Pro monthly API credit balance for pay-as-you-go overflow calls.',
      modelScope: 'Gemini API Overflow',
      unit: 'USD',
      used: 6.4,
      limit: 10,
      resetCadence: 'monthly',
      resetsAtMs: nowMs + 14 * day,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 0.08,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },

    // --- Gemini Web Chat ---
    {
      id: 'gemini_web_5h',
      ownerId,
      surface: 'gemini_web',
      name: 'Gemini 4 Neon 5-Hour Pool',
      description: '4x Free tier compute-weighted chat allowance refreshing on a rolling 5-hour window.',
      modelScope: 'Gemini 4 Neon · Live',
      unit: 'units',
      used: 78,
      limit: 100,
      resetCadence: '5h_rolling',
      resetsAtMs: nowMs + 1 * hour + 42 * minute,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 18.5,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'gemini_web_weekly',
      ownerId,
      surface: 'gemini_web',
      name: 'Weekly Rolling Compute Cap',
      description: 'Cumulative 7-day ceiling across long-context web conversations and Workspace side panels.',
      modelScope: 'All Web Chat Models',
      unit: 'units',
      used: 512,
      limit: 800,
      resetCadence: 'weekly',
      resetsAtMs: nowMs + 2 * day + 9 * hour,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 6.4,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'gemini_web_deep_research',
      ownerId,
      surface: 'gemini_web',
      name: 'Deep Research Runs',
      description: 'Multi-step web synthesis and cited report generation allowance per day.',
      modelScope: 'Deep Research Agent',
      unit: 'runs',
      used: 14,
      limit: 20,
      resetCadence: 'daily',
      resetsAtMs: nowMs + 6 * hour + 33 * minute,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 1.5,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'gemini_web_media',
      ownerId,
      surface: 'gemini_web',
      name: 'Image, Video & 1M Context',
      description: 'High-compute multimodal prompts including Imagen, Veo clips, and full-document uploads.',
      modelScope: 'Imagen · Veo · Docs',
      unit: 'gens',
      used: 46,
      limit: 100,
      resetCadence: 'daily',
      resetsAtMs: nowMs + 6 * hour + 33 * minute,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 5.2,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },

    // --- Google Antigravity ---
    {
      id: 'antigravity_agent_5h',
      ownerId,
      surface: 'antigravity',
      name: 'Agentic IDE 5-Hour Pool',
      description: 'High-intensity multi-file orchestration, repository debugging, and autonomous test loops.',
      modelScope: 'Antigravity Neon Agent',
      unit: 'units',
      used: 110,
      limit: 120,
      resetCadence: '5h_rolling',
      resetsAtMs: nowMs + 1 * hour + 12 * minute,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 24.0,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'antigravity_weekly',
      ownerId,
      surface: 'antigravity',
      name: 'Weekly Agentic Capacity',
      description: '7-day aggregate agent compute envelope for sustained coding sprints in Antigravity.',
      modelScope: 'Repo Orchestration',
      unit: 'units',
      used: 645,
      limit: 900,
      resetCadence: 'weekly',
      resetsAtMs: nowMs + 3 * day + 4 * hour,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 11.2,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'antigravity_cli_rpd',
      ownerId,
      surface: 'antigravity',
      name: 'Gemini CLI & Code Assist',
      description: 'Daily request quota for terminal Gemini CLI sessions, Android Studio, and IDE inline edits.',
      modelScope: 'Gemini CLI · Code Assist',
      unit: 'req',
      used: 920,
      limit: 1500,
      resetCadence: 'daily',
      resetsAtMs: nowMs + 6 * hour + 33 * minute,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 78,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
    {
      id: 'antigravity_flow_credits',
      ownerId,
      surface: 'antigravity',
      name: 'Monthly Flow Credits',
      description: '1,000 included monthly Flow credits for automated task pipelines and media workflows.',
      modelScope: 'Google AI Pro Flow',
      unit: 'credits',
      used: 410,
      limit: 1000,
      resetCadence: 'monthly',
      resetsAtMs: nowMs + 14 * day,
      warnPct: 75,
      criticalPct: 90,
      burnRatePerHour: 1.4,
      alertAcknowledged: false,
      updatedAtMs: nowMs,
    },
  ];
}

export function createInitialLogs(ownerId: string, nowMs = Date.now()): UsageLogEntry[] {
  const min = 60 * 1000;
  return [
    {
      id: 'log_seed_1',
      ownerId,
      quotaId: 'antigravity_agent_5h',
      surface: 'antigravity',
      quotaName: 'Agentic IDE 5-Hour Pool',
      amount: 18,
      unit: 'units',
      model: 'Antigravity Neon Agent',
      source: 'live_tracker',
      note: 'Multi-file TypeScript refactor & integration test suite pass',
      createdAtMs: nowMs - 8 * min,
    },
    {
      id: 'log_seed_2',
      ownerId,
      quotaId: 'ai_studio_rpd',
      surface: 'ai_studio',
      quotaName: 'Daily Request Allowance (RPD)',
      amount: 145,
      unit: 'req',
      model: 'Gemini 4 Neon',
      source: 'manual',
      note: 'Batch evaluation prompts on JSON schema extraction',
      createdAtMs: nowMs - 24 * min,
    },
    {
      id: 'log_seed_3',
      ownerId,
      quotaId: 'gemini_web_5h',
      surface: 'gemini_web',
      quotaName: 'Gemini 4 Neon 5-Hour Pool',
      amount: 12,
      unit: 'units',
      model: 'Gemini 4 Neon',
      source: 'quick_add',
      note: 'Long-context architecture review with 420k-token spec PDF',
      createdAtMs: nowMs - 47 * min,
    },
    {
      id: 'log_seed_4',
      ownerId,
      quotaId: 'antigravity_cli_rpd',
      surface: 'antigravity',
      quotaName: 'Gemini CLI & Code Assist',
      amount: 110,
      unit: 'req',
      model: 'Gemini CLI',
      source: 'live_tracker',
      note: 'Terminal git diff summaries and automated lint fixes',
      createdAtMs: nowMs - 85 * min,
    },
    {
      id: 'log_seed_5',
      ownerId,
      quotaId: 'gemini_web_deep_research',
      surface: 'gemini_web',
      quotaName: 'Deep Research Runs',
      amount: 2,
      unit: 'runs',
      model: 'Deep Research Agent',
      source: 'manual',
      note: 'Competitive latency benchmark synthesis across inference tiers',
      createdAtMs: nowMs - 140 * min,
    },
    {
      id: 'log_seed_6',
      ownerId,
      quotaId: 'ai_studio_web_5h',
      surface: 'ai_studio',
      quotaName: 'AI Studio Web Compute',
      amount: 16,
      unit: 'units',
      model: 'Gemini 4 Neon',
      source: 'quick_add',
      note: 'System instruction tuning and few-shot comparison runs',
      createdAtMs: nowMs - 195 * min,
    },
  ];
}

export function createInitialAlerts(ownerId: string, nowMs = Date.now()): QuotaAlertItem[] {
  const min = 60 * 1000;
  return [
    {
      id: 'alert_seed_antigravity_crit',
      ownerId,
      quotaId: 'antigravity_agent_5h',
      surface: 'antigravity',
      quotaName: 'Agentic IDE 5-Hour Pool',
      severity: 'critical',
      pctAtTrigger: 92,
      message: 'Agentic IDE 5-Hour Pool reached 92% (110 / 120 units). At current burn rate, pool will exhaust before window reset.',
      status: 'active',
      createdAtMs: nowMs - 8 * min,
      updatedAtMs: nowMs - 8 * min,
    },
    {
      id: 'alert_seed_aistudio_warn',
      ownerId,
      quotaId: 'ai_studio_rpd',
      surface: 'ai_studio',
      quotaName: 'Daily Request Allowance (RPD)',
      severity: 'warning',
      pctAtTrigger: 79,
      message: 'Daily Request Allowance (RPD) crossed 75% warning threshold (1,185 / 1,500 req).',
      status: 'active',
      createdAtMs: nowMs - 24 * min,
      updatedAtMs: nowMs - 24 * min,
    },
    {
      id: 'alert_seed_gemini_warn',
      ownerId,
      quotaId: 'gemini_web_5h',
      surface: 'gemini_web',
      quotaName: 'Gemini 4 Neon 5-Hour Pool',
      severity: 'warning',
      pctAtTrigger: 78,
      message: 'Gemini 4 Neon 5-Hour Pool crossed 75% warning threshold (78 / 100 units).',
      status: 'active',
      createdAtMs: nowMs - 47 * min,
      updatedAtMs: nowMs - 47 * min,
    },
  ];
}
