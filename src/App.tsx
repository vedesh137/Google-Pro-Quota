/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Menu,
  OctagonAlert,
  Pause,
  Play,
  Plus,
} from 'lucide-react';
import { AlertsPanel } from './components/AlertsPanel';
import { CalibrateQuotaModal } from './components/CalibrateQuotaModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LogUsageModal } from './components/LogUsageModal';
import { QuotaRowCard } from './components/QuotaRowCard';
import { Sidebar } from './components/Sidebar';
import { ToastStack } from './components/ToastStack';
import { UsageCharts } from './components/UsageCharts';
import { UsageLogTable } from './components/UsageLogTable';
import { QuotaProvider, useQuota } from './context/QuotaContext';
import { SURFACE_META } from './data/defaultQuotas';
import {
  formatCountdown,
  getHealthLabel,
  getQuotaHealth,
  getQuotaPct,
} from './lib/quotaUtils';
import type { NavSection, QuotaPool, QuotaSurface } from './types/quota';

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  ai_studio: 'Google AI Studio',
  gemini_web: 'Gemini Web Chat',
  antigravity: 'Google Antigravity',
  logs: 'Usage Log',
  alerts: 'Alerts & Thresholds',
};

function DashboardWorkspace() {
  const {
    syncLoading,
    nowMs,
    preferences,
    quotas,
    logs,
    alerts,
    liveMonitorActive,
    liveSessionDeltaCount,
    logUsage,
    resetQuotaWindow,
    calibrateQuota,
    acknowledgeAlert,
    resolveAlert,
    acknowledgeAllAlerts,
    updatePreferences,
    deleteUsageLog,
    toggleLiveMonitor,
  } = useQuota();

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('proquota_theme');
    return saved ? saved === 'dark' : true;
  });

  const [poolFilter, setPoolFilter] = useState<'all' | 'flagged' | QuotaSurface>('all');
  const [sortBy, setSortBy] = useState<'pressure' | 'reset' | 'name'>('pressure');

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logModalQuotaId, setLogModalQuotaId] = useState<string | null>(null);
  const [calibrateTarget, setCalibrateTarget] = useState<QuotaPool | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('proquota_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('proquota_theme', 'light');
    }
  }, [isDark]);

  // Derived metrics across all quotas
  const metrics = useMemo(() => {
    if (quotas.length === 0) {
      return {
        avgPct: 0,
        criticalCount: 0,
        warningCount: 0,
        nominalCount: 0,
        peakPool: null as QuotaPool | null,
        soonestResetPool: null as QuotaPool | null,
      };
    }

    let pctSum = 0;
    let criticalCount = 0;
    let warningCount = 0;
    let nominalCount = 0;
    let peakPool = quotas[0];
    let peakPct = -1;

    const rollingCandidates = quotas.filter((q) => q.resetCadence !== 'per_minute');
    let soonestResetPool = rollingCandidates[0] || quotas[0];

    for (const q of quotas) {
      const pct = getQuotaPct(q);
      const h = getQuotaHealth(q);
      pctSum += pct;
      if (h === 'critical') criticalCount++;
      else if (h === 'warning') warningCount++;
      else nominalCount++;

      if (pct > peakPct) {
        peakPct = pct;
        peakPool = q;
      }
      if (q.resetCadence !== 'per_minute' && q.resetsAtMs < soonestResetPool.resetsAtMs) {
        soonestResetPool = q;
      }
    }

    return {
      avgPct: pctSum / quotas.length,
      criticalCount,
      warningCount,
      nominalCount,
      peakPool,
      soonestResetPool,
    };
  }, [quotas]);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'active'),
    [alerts]
  );

  const hasCriticalActiveAlert = activeAlerts.some((a) => a.severity === 'critical');

  // Surface summaries for Overview
  const surfaceSummaries = useMemo(() => {
    return (['ai_studio', 'gemini_web', 'antigravity'] as QuotaSurface[]).map((surface) => {
      const list = quotas.filter((q) => q.surface === surface);
      const avgPct =
        list.length > 0
          ? list.reduce((sum, q) => sum + getQuotaPct(q), 0) / list.length
          : 0;
      const peak = list.reduce<QuotaPool | null>(
        (best, q) => (!best || getQuotaPct(q) > getQuotaPct(best) ? q : best),
        null
      );
      const flagged = list.filter((q) => getQuotaHealth(q) !== 'nominal').length;
      return {
        surface,
        meta: SURFACE_META[surface],
        count: list.length,
        avgPct,
        peak,
        flagged,
      };
    });
  }, [quotas]);

  const isSurfaceSection =
    activeSection === 'ai_studio' ||
    activeSection === 'gemini_web' ||
    activeSection === 'antigravity';

  const visibleQuotas = useMemo(() => {
    let list = quotas;
    if (isSurfaceSection) {
      list = list.filter((q) => q.surface === activeSection);
    } else if (poolFilter === 'flagged') {
      list = list.filter((q) => getQuotaHealth(q) !== 'nominal');
    } else if (poolFilter !== 'all') {
      list = list.filter((q) => q.surface === poolFilter);
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'pressure') return getQuotaPct(b) - getQuotaPct(a);
      if (sortBy === 'reset') return a.resetsAtMs - b.resetsAtMs;
      return a.name.localeCompare(b.name);
    });
  }, [quotas, activeSection, isSurfaceSection, poolFilter, sortBy]);

  const handleOpenLog = (pool?: QuotaPool) => {
    setLogModalQuotaId(pool?.id || quotas[0]?.id || null);
    setLogModalOpen(true);
  };

  const handleQuickAdd = (pool: QuotaPool, amount: number) => {
    void logUsage({
      quotaId: pool.id,
      amount,
      model: SURFACE_META[pool.surface].primaryModels[0],
      source: 'quick_add',
      note: 'Quick increment from dashboard',
    });
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec === 'overview') setPoolFilter('all');
        }}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, 2 Functional Actions on Right */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 bg-slate-50/90 dark:bg-[#090D16]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap hidden sm:inline">
                Google AI Pro
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600 hidden sm:inline">
                /
              </span>
              <h1 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {SECTION_TITLES[activeSection]}
              </h1>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleLiveMonitor(isSurfaceSection ? activeSection : 'all')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                liveMonitorActive
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/35 hover:bg-emerald-500/20'
                  : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {liveMonitorActive ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Live ({liveSessionDeltaCount})
                  </span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>Live Monitor</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleOpenLog()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              Log Usage
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Active Threshold Breach Banner */}
          {activeAlerts.length > 0 && activeSection !== 'alerts' && (
            <div
              role="status"
              className={`rounded-xl border px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                hasCriticalActiveAlert
                  ? 'bg-red-500/[0.07] border-red-500/35 text-red-900 dark:text-red-200'
                  : 'bg-amber-500/[0.07] border-amber-500/35 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start md:items-center gap-3 min-w-0">
                {hasCriticalActiveAlert ? (
                  <OctagonAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5 md:mt-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 md:mt-0" />
                )}
                <div className="text-xs sm:text-sm min-w-0">
                  <span className="font-semibold">
                    {hasCriticalActiveAlert ? 'Quota Near Exhaustion' : 'Approaching Quota Limits'}
                  </span>
                  <span className="mx-2 opacity-50" aria-hidden="true">·</span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {activeAlerts
                      .slice(0, 2)
                      .map((a) => `${a.quotaName} (${a.pctAtTrigger}%)`)
                      .join(', ')}
                    {activeAlerts.length > 2 ? ` and ${activeAlerts.length - 2} more` : ''}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 pl-7 md:pl-0">
                <button
                  type="button"
                  onClick={() => setActiveSection('alerts')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white/80 hover:bg-white dark:bg-slate-900/70 dark:hover:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap"
                >
                  Review Alerts
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void acknowledgeAllAlerts()}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100 rounded-md transition-colors whitespace-nowrap"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* VIEW: OVERVIEW OR SURFACE DETAIL */}
          {(activeSection === 'overview' || isSurfaceSection) && (
            <>
              {/* Surface Intro when inside a specific surface */}
              {isSurfaceSection && (
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                      {SURFACE_META[activeSection].label}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
                      {SURFACE_META[activeSection].subtitle}
                    </p>
                  </div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    Models: {SURFACE_META[activeSection].primaryModels.join(' · ')}
                  </div>
                </div>
              )}

              {/* 4-Column Unified KPI Strip (Single Elevation, Hairline Dividers) */}
              {activeSection === 'overview' && (
                <section
                  aria-label="Key quota metrics"
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800/80"
                >
                  <div className="p-5 space-y-1.5">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Aggregate Saturation
                    </div>
                    <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                      {metrics.avgPct.toFixed(1)}%
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {metrics.nominalCount} nominal · {metrics.warningCount + metrics.criticalCount} flagged
                    </div>
                  </div>

                  <div className="p-5 space-y-1.5">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Highest Pressure Pool
                    </div>
                    <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                      {metrics.peakPool ? `${getQuotaPct(metrics.peakPool).toFixed(1)}%` : '—'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {metrics.peakPool
                        ? `${metrics.peakPool.name} · ${SURFACE_META[metrics.peakPool.surface].shortLabel}`
                        : 'No pools'}
                    </div>
                  </div>

                  <div className="p-5 space-y-1.5">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Next Rolling Refill
                    </div>
                    <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                      {metrics.soonestResetPool
                        ? formatCountdown(metrics.soonestResetPool.resetsAtMs, nowMs)
                        : '—'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {metrics.soonestResetPool ? metrics.soonestResetPool.name : '—'}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveSection('alerts')}
                    className="p-5 space-y-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors rounded-b-xl xl:rounded-b-none xl:rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Active Limit Alerts</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                    <div
                      className={`font-mono text-2xl font-semibold tabular-nums ${
                        metrics.criticalCount > 0
                          ? 'text-red-600 dark:text-red-400'
                          : metrics.warningCount > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {activeAlerts.length}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {metrics.criticalCount} critical · {metrics.warningCount} warning
                    </div>
                  </button>
                </section>
              )}

              {/* 3-Surface Overview Selector Cards */}
              {activeSection === 'overview' && (
                <section aria-label="Google AI Pro surfaces" className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {surfaceSummaries.map(({ surface, meta, avgPct, peak, flagged }) => {
                    const peakPct = peak ? getQuotaPct(peak) : 0;
                    const peakHealth = peak ? getQuotaHealth(peak) : 'nominal';
                    return (
                      <button
                        key={surface}
                        type="button"
                        onClick={() => setActiveSection(surface)}
                        className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 space-y-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {meta.label}
                          </span>
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {avgPct.toFixed(0)}% avg
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, avgPct)}%`,
                              backgroundColor: meta.accentHex,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="truncate">
                            Peak: {peak ? `${peak.name} (${peakPct.toFixed(0)}%)` : '—'}
                          </span>
                          <span
                            className={`shrink-0 font-medium whitespace-nowrap ${
                              peakHealth === 'critical'
                                ? 'text-red-600 dark:text-red-400'
                                : peakHealth === 'warning'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {flagged > 0 ? `${flagged} ${getHealthLabel(peakHealth, peakPct)}` : 'Nominal'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </section>
              )}

              {/* Live Analytics Charts */}
              <UsageCharts
                quotas={quotas}
                logs={logs}
                warnPct={preferences.defaultWarnPct}
                criticalPct={preferences.defaultCriticalPct}
                isDark={isDark}
                filterSurface={isSurfaceSection ? activeSection : undefined}
              />

              {/* Quota Pools Grid Header & Filter Controls */}
              <section aria-label="Tracked quota pools" className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {isSurfaceSection
                        ? `${SURFACE_META[activeSection].label} Pools`
                        : 'All Google AI Pro Quota Pools'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Real-time window countdowns, burn rates, and threshold indicators
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeSection === 'overview' && (
                      <div
                        role="tablist"
                        aria-label="Filter quota pools"
                        className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto"
                      >
                        {(
                          [
                            { id: 'all', label: 'All (12)' },
                            { id: 'flagged', label: `Flagged (${metrics.warningCount + metrics.criticalCount})` },
                            { id: 'ai_studio', label: 'AI Studio' },
                            { id: 'gemini_web', label: 'Gemini Web' },
                            { id: 'antigravity', label: 'Antigravity' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={poolFilter === tab.id}
                            onClick={() => setPoolFilter(tab.id)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              poolFilter === tab.id
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <select
                      aria-label="Sort quota pools"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'pressure' | 'reset' | 'name')}
                      className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="pressure">Sort: Highest Pressure</option>
                      <option value="reset">Sort: Soonest Reset</option>
                      <option value="name">Sort: Pool Name</option>
                    </select>
                  </div>
                </div>

                {/* Loading Skeletons or Quota Cards */}
                {syncLoading ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-44 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 animate-pulse"
                      />
                    ))}
                  </div>
                ) : visibleQuotas.length === 0 ? (
                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl py-12 px-6 text-center space-y-2">
                    <Activity className="w-5 h-5 text-emerald-500 mx-auto" />
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      No flagged quota pools
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      All monitored pools are currently below their warning thresholds.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {visibleQuotas.map((pool) => (
                      <QuotaRowCard
                        key={pool.id}
                        pool={pool}
                        nowMs={nowMs}
                        showSurfaceLabel={!isSurfaceSection}
                        onQuickAdd={handleQuickAdd}
                        onOpenLog={handleOpenLog}
                        onOpenCalibrate={(p) => setCalibrateTarget(p)}
                        onResetWindow={(id) => void resetQuotaWindow(id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* VIEW: USAGE LOG */}
          {activeSection === 'logs' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  Real-Time Usage Log
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Searchable audit trail of logged consumption across Google AI Studio, Gemini Web Chat, and Antigravity.
                </p>
              </div>
              <UsageLogTable
                logs={logs}
                nowMs={nowMs}
                onDeleteLog={(id) => void deleteUsageLog(id)}
                onOpenLogModal={() => handleOpenLog()}
              />
            </div>
          )}

          {/* VIEW: ALERTS & THRESHOLDS */}
          {activeSection === 'alerts' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  Alerts & Limit Thresholds
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Tune warning and critical limits so you never hit an unexpected 5-hour or weekly cap mid-session.
                </p>
              </div>
              <AlertsPanel
                alerts={alerts}
                preferences={preferences}
                nowMs={nowMs}
                onAcknowledge={(id) => void acknowledgeAlert(id)}
                onResolve={(id) => void resolveAlert(id)}
                onAcknowledgeAll={() => void acknowledgeAllAlerts()}
                onSavePreferences={updatePreferences}
                onJumpToSurface={(sec) => setActiveSection(sec)}
              />
            </div>
          )}
        </main>
      </div>

      {/* Modals & Notifications */}
      <LogUsageModal
        isOpen={logModalOpen}
        quotas={quotas}
        initialQuotaId={logModalQuotaId}
        onClose={() => setLogModalOpen(false)}
        onSubmit={async (payload) => {
          await logUsage({
            ...payload,
            source: 'manual',
          });
        }}
      />

      <CalibrateQuotaModal
        pool={calibrateTarget}
        onClose={() => setCalibrateTarget(null)}
        onSave={calibrateQuota}
      />

      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QuotaProvider>
        <DashboardWorkspace />
      </QuotaProvider>
    </ErrorBoundary>
  );
}
