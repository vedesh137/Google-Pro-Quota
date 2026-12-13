import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SURFACE_META } from '../data/defaultQuotas';
import { getQuotaHealth, getQuotaPct } from '../lib/quotaUtils';
import type { QuotaPool, QuotaSurface, UsageLogEntry } from '../types/quota';

interface UsageChartsProps {
  quotas: QuotaPool[];
  logs: UsageLogEntry[];
  warnPct: number;
  criticalPct: number;
  isDark: boolean;
  filterSurface?: QuotaSurface;
}

export function UsageCharts({
  quotas,
  logs,
  warnPct,
  criticalPct,
  isDark,
  filterSurface,
}: UsageChartsProps) {
  const filteredQuotas = useMemo(
    () => (filterSurface ? quotas.filter((q) => q.surface === filterSurface) : quotas),
    [quotas, filterSurface]
  );

  const barData = useMemo(
    () =>
      filteredQuotas.map((q) => {
        const pct = Math.round(getQuotaPct(q) * 10) / 10;
        const health = getQuotaHealth(q);
        return {
          name: q.name.length > 18 ? `${q.name.slice(0, 17)}…` : q.name,
          fullName: q.name,
          surface: SURFACE_META[q.surface].shortLabel,
          pct,
          health,
        };
      }),
    [filteredQuotas]
  );

  // Build 8-slot rolling hourly burn trend incorporating live logged usage
  const trendData = useMemo(() => {
    const now = Date.now();
    const hourMs = 60 * 60 * 1000;
    const baseline = [
      { ai_studio: 18, gemini_web: 22, antigravity: 26 },
      { ai_studio: 24, gemini_web: 31, antigravity: 35 },
      { ai_studio: 33, gemini_web: 44, antigravity: 48 },
      { ai_studio: 42, gemini_web: 52, antigravity: 61 },
      { ai_studio: 54, gemini_web: 61, antigravity: 74 },
      { ai_studio: 63, gemini_web: 69, antigravity: 84 },
      { ai_studio: 71, gemini_web: 74, antigravity: 89 },
    ];

    const avgPctFor = (surface: QuotaSurface) => {
      const list = quotas.filter((q) => q.surface === surface);
      if (list.length === 0) return 0;
      const sum = list.reduce((acc, q) => acc + getQuotaPct(q), 0);
      return Math.round((sum / list.length) * 10) / 10;
    };

    const currentPoint = {
      ai_studio: avgPctFor('ai_studio'),
      gemini_web: avgPctFor('gemini_web'),
      antigravity: avgPctFor('antigravity'),
    };

    const recentLogCount = logs.filter((l) => now - l.createdAtMs < hourMs).length;
    const points = [...baseline, currentPoint];

    return points.map((pt, idx) => {
      const offsetHours = points.length - 1 - idx;
      const labelDate = new Date(now - offsetHours * hourMs);
      const label =
        offsetHours === 0
          ? 'Now'
          : `${String(labelDate.getHours()).padStart(2, '0')}:00`;
      const boost = offsetHours === 0 ? Math.min(4, recentLogCount * 0.4) : 0;
      return {
        time: label,
        ai_studio: Math.min(100, Math.round((pt.ai_studio + boost) * 10) / 10),
        gemini_web: Math.min(100, Math.round((pt.gemini_web + boost) * 10) / 10),
        antigravity: Math.min(100, Math.round((pt.antigravity + boost) * 10) / 10),
      };
    });
  }, [quotas, logs]);

  const gridStroke = isDark ? 'rgba(148, 163, 184, 0.1)' : 'rgba(148, 163, 184, 0.25)';
  const axisStroke = isDark ? '#64748B' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#1E293B' : '#E2E8F0',
    borderRadius: '8px',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Chart 1: Quota Utilization vs Thresholds */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pool Utilization vs Alert Thresholds
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Warning line at {warnPct}% · Critical line at {criticalPct}%
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span className="text-amber-500">{warnPct}% Warn</span>
            <span className="text-red-500">{criticalPct}% Crit</span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 8, right: 8, left: -18, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: axisStroke }}
                interval={0}
                angle={-25}
                textAnchor="end"
                height={52}
                axisLine={{ stroke: gridStroke }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: axisStroke }}
                tickFormatter={(v) => `${v}%`}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }}
                formatter={(value: unknown) => [`${value}%`, 'Utilization']}
                labelFormatter={(_, payload) => {
                  const row = payload?.[0]?.payload as { fullName?: string; surface?: string } | undefined;
                  return row ? `${row.fullName} · ${row.surface}` : '';
                }}
              />
              <ReferenceLine y={warnPct} stroke="#D97706" strokeDasharray="4 4" strokeWidth={1.2} />
              <ReferenceLine y={criticalPct} stroke="#DC2626" strokeDasharray="4 4" strokeWidth={1.2} />
              <Bar dataKey="pct" radius={[4, 4, 0, 0]} maxBarSize={32}>
                {barData.map((entry, idx) => (
                  <Cell
                    key={`bar-${idx}`}
                    fill={
                      entry.health === 'critical'
                        ? '#DC2626'
                        : entry.health === 'warning'
                          ? '#D97706'
                          : '#3B82F6'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Chart 2: Rolling 8-Hour Burn Trajectory by Surface */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Rolling Window Burn Trajectory
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Average pool saturation (%) across Google AI Pro surfaces over the last 8 hours
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {(!filterSurface || filterSurface === 'ai_studio') && (
              <span className="text-blue-500 font-medium">AI Studio</span>
            )}
            {(!filterSurface || filterSurface === 'gemini_web') && (
              <span className="text-cyan-500 font-medium">Gemini Web</span>
            )}
            {(!filterSurface || filterSurface === 'antigravity') && (
              <span className="text-violet-400 font-medium">Antigravity</span>
            )}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 4 }}>
              <defs>
                <linearGradient id="gradStudio" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradGemini" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.24} />
                  <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradAntigravity" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 11, fill: axisStroke }}
                axisLine={{ stroke: gridStroke }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: axisStroke }}
                tickFormatter={(v) => `${v}%`}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: unknown, name: unknown) => {
                  const key = String(name);
                  const label =
                    key === 'ai_studio'
                      ? 'Google AI Studio'
                      : key === 'gemini_web'
                        ? 'Gemini Web Chat'
                        : 'Google Antigravity';
                  return [`${value}%`, label];
                }}
              />
              <ReferenceLine y={warnPct} stroke="#D97706" strokeDasharray="3 3" strokeOpacity={0.7} />
              {(!filterSurface || filterSurface === 'ai_studio') && (
                <Area
                  type="monotone"
                  dataKey="ai_studio"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="url(#gradStudio)"
                />
              )}
              {(!filterSurface || filterSurface === 'gemini_web') && (
                <Area
                  type="monotone"
                  dataKey="gemini_web"
                  stroke="#06B6D4"
                  strokeWidth={2}
                  fill="url(#gradGemini)"
                />
              )}
              {(!filterSurface || filterSurface === 'antigravity') && (
                <Area
                  type="monotone"
                  dataKey="antigravity"
                  stroke="#8B5CF6"
                  strokeWidth={2}
                  fill="url(#gradAntigravity)"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
