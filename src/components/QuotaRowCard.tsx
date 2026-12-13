import { AlertTriangle, CheckCircle2, OctagonAlert, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { CADENCE_LABELS, SURFACE_META } from '../data/defaultQuotas';
import {
  estimateTimeToLimit,
  formatCountdown,
  formatMetricValue,
  getHealthLabel,
  getQuotaHealth,
  getQuotaPct,
} from '../lib/quotaUtils';
import type { QuotaPool } from '../types/quota';

interface QuotaRowCardProps {
  pool: QuotaPool;
  nowMs: number;
  showSurfaceLabel?: boolean;
  onQuickAdd: (pool: QuotaPool, amount: number) => void;
  onOpenLog: (pool: QuotaPool) => void;
  onOpenCalibrate: (pool: QuotaPool) => void;
  onResetWindow: (poolId: string) => void;
}

function getQuickAddStep(pool: QuotaPool): number {
  if (pool.unit === 'tok') return 50000;
  if (pool.unit === 'req') return 50;
  if (pool.unit === 'USD') return 0.5;
  if (pool.unit === 'credits') return 25;
  if (pool.unit === 'runs') return 1;
  return 5;
}

export function QuotaRowCard({
  pool,
  nowMs,
  showSurfaceLabel = true,
  onQuickAdd,
  onOpenLog,
  onOpenCalibrate,
  onResetWindow,
}: QuotaRowCardProps) {
  const pct = getQuotaPct(pool);
  const health = getQuotaHealth(pool);
  const healthLabel = getHealthLabel(health, pct);
  const countdown = formatCountdown(pool.resetsAtMs, nowMs);
  const eta = estimateTimeToLimit(pool, nowMs);
  const quickStep = getQuickAddStep(pool);
  const surfaceMeta = SURFACE_META[pool.surface];

  const barColor =
    health === 'critical'
      ? 'bg-red-500'
      : health === 'warning'
        ? 'bg-amber-500'
        : 'bg-blue-500';

  const statusTextClass =
    health === 'critical'
      ? 'text-red-600 dark:text-red-400'
      : health === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-emerald-600 dark:text-emerald-400';

  const StatusIcon =
    health === 'critical'
      ? OctagonAlert
      : health === 'warning'
        ? AlertTriangle
        : CheckCircle2;

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300 dark:hover:border-slate-700/90">
      {/* Top Header Row */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug truncate">
            {pool.name}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            {showSurfaceLabel && (
              <>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {surfaceMeta.shortLabel}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{pool.modelScope}</span>
            <span aria-hidden="true">·</span>
            <span>{CADENCE_LABELS[pool.resetCadence]}</span>
          </div>
        </div>

        {/* Explicit Status Indicator (Color + Icon + Text — never hue-only, never pill) */}
        <div className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 whitespace-nowrap ${statusTextClass}`}>
          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{healthLabel}</span>
        </div>
      </div>

      {/* Progress Meter with Warn & Critical Threshold Ticks */}
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-4">
          <div className="font-mono tabular-nums">
            <span className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              {formatMetricValue(pool.used, pool.unit)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">
              / {formatMetricValue(pool.limit, pool.unit)} {pool.unit !== 'USD' ? pool.unit : ''}
            </span>
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {pct.toFixed(1)}%
          </div>
        </div>

        <div className="relative h-2 w-full bg-slate-100 dark:bg-slate-800/90 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-[transform] duration-200 origin-left ${barColor}`}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
          {/* Warning Threshold Tick */}
          <div
            title={`Warning threshold: ${pool.warnPct}%`}
            className="absolute top-0 bottom-0 w-px bg-amber-400/80"
            style={{ left: `${pool.warnPct}%` }}
          />
          {/* Critical Threshold Tick */}
          <div
            title={`Critical threshold: ${pool.criticalPct}%`}
            className="absolute top-0 bottom-0 w-px bg-red-400/90"
            style={{ left: `${pool.criticalPct}%` }}
          />
        </div>

        {/* Secondary Telemetry Line */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <div className="flex items-center gap-2">
            <span>Resets {countdown}</span>
            <span aria-hidden="true">·</span>
            <span>
              Burn {formatMetricValue(pool.burnRatePerHour, pool.unit)}/hr
            </span>
          </div>
          <span
            className={
              eta.willExhaustBeforeReset
                ? 'text-red-600 dark:text-red-400 font-medium'
                : 'text-slate-500 dark:text-slate-400'
            }
          >
            ETA {eta.label}
          </span>
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onQuickAdd(pool, quickStep)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium font-mono tabular-nums text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            {formatMetricValue(quickStep, pool.unit)}
          </button>
          <button
            type="button"
            onClick={() => onOpenLog(pool)}
            className="px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:text-blue-300 dark:hover:bg-blue-500/10 rounded-md transition-colors whitespace-nowrap"
          >
            Log usage
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenCalibrate(pool)}
            title="Calibrate limits and thresholds"
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Calibrate</span>
          </button>
          <button
            type="button"
            onClick={() => onResetWindow(pool.id)}
            title="Reset quota window"
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
