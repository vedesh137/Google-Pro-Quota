import React, { useEffect, useState } from 'react';
import { AlertTriangle, OctagonAlert, X } from 'lucide-react';
import { SURFACE_META } from '../data/defaultQuotas';
import { formatMetricValue, getQuotaPct } from '../lib/quotaUtils';
import { SCHEMA_LIMITS, type QuotaPool } from '../types/quota';

interface LogUsageModalProps {
  isOpen: boolean;
  quotas: QuotaPool[];
  initialQuotaId: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    quotaId: string;
    amount: number;
    model: string;
    note: string;
  }) => Promise<void>;
}

export function LogUsageModal({
  isOpen,
  quotas,
  initialQuotaId,
  onClose,
  onSubmit,
}: LogUsageModalProps) {
  const [selectedId, setSelectedId] = useState<string>(initialQuotaId || quotas[0]?.id || '');
  const [amount, setAmount] = useState<string>('10');
  const [model, setModel] = useState<string>('Gemini 4 Neon');
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const selectedPool = quotas.find((q) => q.id === selectedId) || quotas[0];

  useEffect(() => {
    if (!isOpen) return;
    const target = quotas.find((q) => q.id === initialQuotaId) || quotas[0];
    if (target) {
      setSelectedId(target.id);
      setModel(SURFACE_META[target.surface].primaryModels[0]);
      if (target.unit === 'tok') setAmount('50000');
      else if (target.unit === 'req') setAmount('50');
      else if (target.unit === 'USD') setAmount('0.50');
      else if (target.unit === 'runs') setAmount('1');
      else if (target.unit === 'credits') setAmount('25');
      else setAmount('10');
      setNote('');
    }
  }, [isOpen, initialQuotaId, quotas]);

  if (!isOpen || !selectedPool) return null;

  const parsedAmount = Number(amount);
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const projectedUsed = validAmount ? selectedPool.used + parsedAmount : selectedPool.used;
  const projectedPct = getQuotaPct({ used: projectedUsed, limit: selectedPool.limit });
  const willHitCritical = projectedPct >= selectedPool.criticalPct;
  const willHitWarn = !willHitCritical && projectedPct >= selectedPool.warnPct;

  const presets =
    selectedPool.unit === 'tok'
      ? [25000, 100000, 250000]
      : selectedPool.unit === 'req'
        ? [25, 100, 250]
        : selectedPool.unit === 'USD'
          ? [0.25, 1.0, 2.5]
          : selectedPool.unit === 'runs'
            ? [1, 2, 5]
            : [5, 15, 30];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validAmount || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        quotaId: selectedPool.id,
        amount: parsedAmount,
        model,
        note,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-usage-title"
    >
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 id="log-usage-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Log Quota Usage
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Record consumption against any Google AI Pro pool
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="quota-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Quota Pool
            </label>
            <select
              id="quota-select"
              value={selectedPool.id}
              onChange={(e) => {
                const next = quotas.find((q) => q.id === e.target.value);
                if (next) {
                  setSelectedId(next.id);
                  setModel(SURFACE_META[next.surface].primaryModels[0]);
                }
              }}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {(['ai_studio', 'gemini_web', 'antigravity'] as const).map((surface) => (
                <optgroup key={surface} label={SURFACE_META[surface].label}>
                  {quotas
                    .filter((q) => q.surface === surface)
                    .map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.name} ({Math.round(getQuotaPct(q))}%)
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="usage-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Amount ({selectedPool.unit})
              </label>
              <input
                id="usage-amount"
                type="number"
                step="any"
                min="0.01"
                max="10000000"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="usage-model" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Model / Tool
              </label>
              <input
                id="usage-model"
                type="text"
                maxLength={SCHEMA_LIMITS.MODEL_MAX}
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Quick Amount Presets */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Quick add:</span>
            {presets.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(String(val))}
                className="px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                +{formatMetricValue(val, selectedPool.unit)}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="usage-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Session Note (optional)
            </label>
            <input
              id="usage-note"
              type="text"
              maxLength={SCHEMA_LIMITS.NOTE_MAX}
              placeholder="e.g., Antigravity multi-file refactor or Deep Research query"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Projected Utilization Preview */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Projected utilization</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatMetricValue(projectedUsed, selectedPool.unit)} / {formatMetricValue(selectedPool.limit, selectedPool.unit)} ({projectedPct.toFixed(1)}%)
              </span>
            </div>
            {(willHitCritical || willHitWarn) && (
              <div
                className={`flex items-start gap-2 text-xs ${
                  willHitCritical ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {willHitCritical ? (
                  <OctagonAlert className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>
                  {willHitCritical
                    ? `This entry pushes ${selectedPool.name} past the ${selectedPool.criticalPct}% critical threshold.`
                    : `This entry crosses the ${selectedPool.warnPct}% warning threshold.`}
                </span>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!validAmount || submitting}
              className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              {submitting ? 'Saving...' : 'Save Usage'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
