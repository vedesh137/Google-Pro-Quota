import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCheck,
  OctagonAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SURFACE_META } from '../data/defaultQuotas';
import { formatRelativeTime } from '../lib/quotaUtils';
import type { AlertStatus, NavSection, QuotaAlertItem, UserPreferences } from '../types/quota';

interface AlertsPanelProps {
  alerts: QuotaAlertItem[];
  preferences: UserPreferences;
  nowMs: number;
  onAcknowledge: (alertId: string) => void;
  onResolve: (alertId: string) => void;
  onAcknowledgeAll: () => void;
  onSavePreferences: (
    updates: Partial<Pick<UserPreferences, 'defaultWarnPct' | 'defaultCriticalPct' | 'soundAlerts'>>,
    applyToAll: boolean
  ) => Promise<void>;
  onJumpToSurface: (surface: NavSection) => void;
}

export function AlertsPanel({
  alerts,
  preferences,
  nowMs,
  onAcknowledge,
  onResolve,
  onAcknowledgeAll,
  onSavePreferences,
  onJumpToSurface,
}: AlertsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [warnPct, setWarnPct] = useState(preferences.defaultWarnPct);
  const [critPct, setCritPct] = useState(preferences.defaultCriticalPct);
  const [soundAlerts, setSoundAlerts] = useState(preferences.soundAlerts);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setWarnPct(preferences.defaultWarnPct);
    setCritPct(preferences.defaultCriticalPct);
    setSoundAlerts(preferences.soundAlerts);
  }, [preferences]);

  const activeCount = alerts.filter((a) => a.status === 'active').length;
  const filteredAlerts = alerts.filter((a) => statusFilter === 'all' || a.status === statusFilter);
  const validThresholds = warnPct >= 10 && warnPct <= 95 && critPct > warnPct && critPct <= 100;

  const handleSave = async (e: React.FormEvent, applyAll: boolean) => {
    e.preventDefault();
    if (!validThresholds || saving) return;
    setSaving(true);
    try {
      await onSavePreferences(
        { defaultWarnPct: warnPct, defaultCriticalPct: critPct, soundAlerts },
        applyAll
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Global Alert Threshold Configuration */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Global Alert Thresholds
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Configure when ProQuota triggers approaching-limit warnings and critical alerts across all surfaces.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSoundAlerts((s) => !s)}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg transition-colors whitespace-nowrap self-start md:self-auto"
          >
            {soundAlerts ? <Volume2 className="w-4 h-4 text-blue-500" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            {soundAlerts ? 'Audio Chime On' : 'Audio Chime Muted'}
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e, false)} className="pt-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="global-warn" className="font-medium text-slate-700 dark:text-slate-300">
                  Warning Threshold (Approaching Limit)
                </label>
                <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {warnPct}%
                </span>
              </div>
              <input
                id="global-warn"
                type="range"
                min={20}
                max={95}
                value={warnPct}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setWarnPct(val);
                  if (critPct <= val) setCritPct(Math.min(100, val + 5));
                }}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Flags amber warning banners and logs an alert once a rolling or daily pool crosses {warnPct}%.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="global-crit" className="font-medium text-slate-700 dark:text-slate-300">
                  Critical Threshold (Near Exhaustion)
                </label>
                <span className="font-mono font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {critPct}%
                </span>
              </div>
              <input
                id="global-crit"
                type="range"
                min={Math.min(99, warnPct + 1)}
                max={100}
                value={critPct}
                onChange={(e) => setCritPct(Number(e.target.value))}
                className="w-full accent-red-500 cursor-pointer"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Elevates to critical alert with immediate toast warning at {critPct}% saturation.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={!validThresholds || saving}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              Save Defaults
            </button>
            <button
              type="button"
              disabled={!validThresholds || saving}
              onClick={(e) => void handleSave(e, true)}
              className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              Apply Thresholds to All 12 Pools
            </button>
          </div>
        </form>
      </section>

      {/* Alert Feed */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter alerts by status"
              className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              {(['all', 'active', 'acknowledged', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={onAcknowledgeAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Acknowledge All ({activeCount})
            </button>
          )}
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No alerts in this view
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All monitored Google AI Pro pools are operating cleanly within your selected filter.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredAlerts.map((alert) => {
              const isCritical = alert.severity === 'critical';
              const Icon = isCritical ? OctagonAlert : AlertTriangle;
              const toneClass = isCritical
                ? 'text-red-600 dark:text-red-400'
                : 'text-amber-600 dark:text-amber-400';

              return (
                <div
                  key={alert.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${toneClass}`} />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-semibold ${toneClass}`}>
                          {isCritical ? 'Critical' : 'Warning'}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {alert.quotaName}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {SURFACE_META[alert.surface].label}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {alert.pctAtTrigger}% · {formatRelativeTime(alert.createdAtMs, nowMs)}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="capitalize text-slate-500 dark:text-slate-400">
                          {alert.status}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {alert.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-7 md:pl-0">
                    <button
                      type="button"
                      onClick={() => onJumpToSurface(alert.surface)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      Inspect
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    {alert.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onAcknowledge(alert.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Acknowledge
                      </button>
                    )}
                    {alert.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => onResolve(alert.id)}
                        className="px-2.5 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-md transition-colors whitespace-nowrap"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
