import { SCHEMA_LIMITS, type QuotaHealth, type QuotaPool, type UsageLogEntry } from '../types/quota';

export function getQuotaPct(pool: Pick<QuotaPool, 'used' | 'limit'>): number {
  if (pool.limit <= 0) return 0;
  return Math.min(100, Math.max(0, (pool.used / pool.limit) * 100));
}

export function getQuotaHealth(pool: Pick<QuotaPool, 'used' | 'limit' | 'warnPct' | 'criticalPct'>): QuotaHealth {
  const pct = getQuotaPct(pool);
  if (pct >= pool.criticalPct) return 'critical';
  if (pct >= pool.warnPct) return 'warning';
  return 'nominal';
}

export function getHealthLabel(health: QuotaHealth, pct: number): string {
  if (pct >= 100) return 'Limit Reached';
  if (health === 'critical') return 'Near Exhaustion';
  if (health === 'warning') return 'Approaching Limit';
  return 'Nominal';
}

export function formatMetricValue(value: number, unit: string): string {
  if (unit === 'USD') {
    return `$${value.toFixed(2)}`;
  }
  if (unit === 'tok' && value >= 1000) {
    if (value >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(2)}M`;
    }
    return `${Math.round(value / 1000).toLocaleString()}k`;
  }
  if (Number.isInteger(value)) {
    return value.toLocaleString();
  }
  return value.toFixed(1);
}

export function formatCountdown(resetsAtMs: number, nowMs: number): string {
  const diff = Math.max(0, resetsAtMs - nowMs);
  if (diff === 0) return 'Resetting';

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  }
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function estimateTimeToLimit(pool: QuotaPool, nowMs: number): {
  label: string;
  willExhaustBeforeReset: boolean;
} {
  const remaining = Math.max(0, pool.limit - pool.used);
  if (remaining <= 0) {
    return { label: 'Exhausted', willExhaustBeforeReset: true };
  }
  if (pool.burnRatePerHour <= 0) {
    return { label: 'Idle', willExhaustBeforeReset: false };
  }

  const hoursLeft = remaining / pool.burnRatePerHour;
  const resetHoursLeft = Math.max(0, (pool.resetsAtMs - nowMs) / (1000 * 60 * 60));
  const willExhaustBeforeReset = hoursLeft < resetHoursLeft;

  if (hoursLeft < 1) {
    const mins = Math.max(1, Math.round(hoursLeft * 60));
    return { label: `~${mins}m left`, willExhaustBeforeReset };
  }
  if (hoursLeft < 48) {
    return { label: `~${hoursLeft.toFixed(1)}h left`, willExhaustBeforeReset };
  }
  return { label: `~${Math.round(hoursLeft / 24)}d left`, willExhaustBeforeReset };
}

export function formatRelativeTime(timestampMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function sanitizeText(value: string, maxLen: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc';
  const random = Math.random().toString(36).slice(2, 10);
  const id = `${cleanPrefix}_${Date.now()}_${random}`.slice(0, SCHEMA_LIMITS.ID_MAX);
  return SCHEMA_LIMITS.ID_PATTERN.test(id) ? id : `id_${Date.now()}`;
}

export function playAlertChime(severity: 'warning' | 'critical'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const freqs = severity === 'critical' ? [660, 880, 660] : [523.25, 659.25];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.2);
    });
  } catch {
    // Audio playback may be blocked until user gesture; fail silently
  }
}

export function exportUsageLogsCsv(logs: UsageLogEntry[]): void {
  const header = ['Timestamp', 'Surface', 'Quota Pool', 'Amount', 'Unit', 'Model', 'Source', 'Note'];
  const escapeCsv = (val: string | number) => {
    const s = String(val).replace(/"/g, '""');
    return `"${s}"`;
  };
  const rows = logs.map((log) => [
    new Date(log.createdAtMs).toISOString(),
    log.surface,
    log.quotaName,
    log.amount,
    log.unit,
    log.model,
    log.source,
    log.note,
  ]);
  const csv = [header, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `proquota-usage-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
