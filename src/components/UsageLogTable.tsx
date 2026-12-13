import { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import { SURFACE_META } from '../data/defaultQuotas';
import { exportUsageLogsCsv, formatMetricValue, formatRelativeTime } from '../lib/quotaUtils';
import type { QuotaSurface, UsageLogEntry } from '../types/quota';

interface UsageLogTableProps {
  logs: UsageLogEntry[];
  nowMs: number;
  onDeleteLog: (logId: string) => void;
  onOpenLogModal: () => void;
}

const SOURCE_LABELS: Record<UsageLogEntry['source'], string> = {
  manual: 'Manual',
  quick_add: 'Quick Add',
  live_tracker: 'Live Monitor',
};

export function UsageLogTable({
  logs,
  nowMs,
  onDeleteLog,
  onOpenLogModal,
}: UsageLogTableProps) {
  const [surfaceFilter, setSurfaceFilter] = useState<QuotaSurface | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (surfaceFilter !== 'all' && entry.surface !== surfaceFilter) return false;
      if (!q) return true;
      return (
        entry.quotaName.toLowerCase().includes(q) ||
        entry.model.toLowerCase().includes(q) ||
        entry.note.toLowerCase().includes(q) ||
        SURFACE_META[entry.surface].label.toLowerCase().includes(q)
      );
    });
  }, [logs, surfaceFilter, searchQuery]);

  return (
    <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by pool, model, or note..."
              className="pl-9 pr-3 py-2 text-sm w-64 max-w-full bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-700/80 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter usage logs by surface"
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            {(['all', 'ai_studio', 'gemini_web', 'antigravity'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={surfaceFilter === tab}
                onClick={() => setSurfaceFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  surfaceFilter === tab
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab === 'all' ? 'All Surfaces' : SURFACE_META[tab].shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportUsageLogsCsv(filtered)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
        </div>
      </div>

      {/* Data Grid */}
      {filtered.length === 0 ? (
        <div className="py-14 px-6 text-center space-y-3">
          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No matching usage entries
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {logs.length === 0
              ? 'Usage recorded via quick-add, manual entry, or the Live Monitor will appear here.'
              : 'Adjust your surface filter or search query to inspect earlier usage events.'}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenLogModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Log First Entry
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0D1320]">
                <th className="py-3 px-5 whitespace-nowrap">Time</th>
                <th className="py-3 px-4 whitespace-nowrap">Surface & Pool</th>
                <th className="py-3 px-4 whitespace-nowrap">Model</th>
                <th className="py-3 px-4 whitespace-nowrap">Source</th>
                <th className="py-3 px-4 whitespace-nowrap">Note</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Consumed</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {filtered.map((entry) => (
                <tr
                  key={entry.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                >
                  <td className="py-3 px-5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatRelativeTime(entry.createdAtMs, nowMs)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {entry.quotaName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {SURFACE_META[entry.surface].label}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {entry.model}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {SOURCE_LABELS[entry.source]}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">
                    {entry.note || '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    +{formatMetricValue(entry.amount, entry.unit)}{' '}
                    {entry.unit !== 'USD' ? entry.unit : ''}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onDeleteLog(entry.id)}
                      aria-label={`Delete log entry for ${entry.quotaName}`}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-md transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
