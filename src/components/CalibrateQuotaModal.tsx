import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CADENCE_LABELS, SURFACE_META } from '../data/defaultQuotas';
import { SCHEMA_LIMITS, type QuotaPool, type ResetCadence } from '../types/quota';

interface CalibrateQuotaModalProps {
  pool: QuotaPool | null;
  onClose: () => void;
  onSave: (
    quotaId: string,
    updates: {
      name: string;
      description: string;
      modelScope: string;
      limit: number;
      used: number;
      warnPct: number;
      criticalPct: number;
      resetCadence: ResetCadence;
    }
  ) => Promise<void>;
}

export function CalibrateQuotaModal({ pool, onClose, onSave }: CalibrateQuotaModalProps) {
  const [name, setName] = useState('');
  const [modelScope, setModelScope] = useState('');
  const [description, setDescription] = useState('');
  const [used, setUsed] = useState('0');
  const [limitVal, setLimitVal] = useState('100');
  const [warnPct, setWarnPct] = useState('75');
  const [criticalPct, setCriticalPct] = useState('90');
  const [resetCadence, setResetCadence] = useState<ResetCadence>('5h_rolling');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!pool) return;
    setName(pool.name);
    setModelScope(pool.modelScope);
    setDescription(pool.description);
    setUsed(String(pool.used));
    setLimitVal(String(pool.limit));
    setWarnPct(String(pool.warnPct));
    setCriticalPct(String(pool.criticalPct));
    setResetCadence(pool.resetCadence);
  }, [pool]);

  if (!pool) return null;

  const numWarn = Number(warnPct);
  const numCrit = Number(criticalPct);
  const numLimit = Number(limitVal);
  const numUsed = Number(used);
  const isValid =
    name.trim().length > 0 &&
    Number.isFinite(numLimit) &&
    numLimit > 0 &&
    Number.isFinite(numUsed) &&
    numUsed >= 0 &&
    numWarn >= 10 &&
    numWarn <= 95 &&
    numCrit > numWarn &&
    numCrit <= 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || saving) return;
    setSaving(true);
    try {
      await onSave(pool.id, {
        name,
        description,
        modelScope,
        limit: numLimit,
        used: numUsed,
        warnPct: numWarn,
        criticalPct: numCrit,
        resetCadence,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibrate-quota-title"
    >
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 id="calibrate-quota-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Calibrate Quota Pool
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {SURFACE_META[pool.surface].label} · Unit: {pool.unit}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calibration modal"
            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="cal-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Pool Name
              </label>
              <input
                id="cal-name"
                type="text"
                maxLength={SCHEMA_LIMITS.NAME_MAX}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cal-scope" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Model Scope
              </label>
              <input
                id="cal-scope"
                type="text"
                maxLength={SCHEMA_LIMITS.MODEL_SCOPE_MAX}
                required
                value={modelScope}
                onChange={(e) => setModelScope(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="cal-used" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Current Used ({pool.unit})
              </label>
              <input
                id="cal-used"
                type="number"
                step="any"
                min="0"
                max="100000000"
                required
                value={used}
                onChange={(e) => setUsed(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cal-limit" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Quota Limit ({pool.unit})
              </label>
              <input
                id="cal-limit"
                type="number"
                step="any"
                min="1"
                max="100000000"
                required
                value={limitVal}
                onChange={(e) => setLimitVal(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="cal-warn" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Warn at (%)
              </label>
              <input
                id="cal-warn"
                type="number"
                min={10}
                max={95}
                required
                value={warnPct}
                onChange={(e) => setWarnPct(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cal-crit" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Critical at (%)
              </label>
              <input
                id="cal-crit"
                type="number"
                min={11}
                max={100}
                required
                value={criticalPct}
                onChange={(e) => setCriticalPct(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cal-cadence" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Reset Window
              </label>
              <select
                id="cal-cadence"
                value={resetCadence}
                onChange={(e) => setResetCadence(e.target.value as ResetCadence)}
                className="w-full px-2.5 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {(Object.keys(CADENCE_LABELS) as ResetCadence[]).map((c) => (
                  <option key={c} value={c}>
                    {CADENCE_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {numCrit <= numWarn && (
            <p className="text-xs text-red-500">Critical threshold must be higher than warning threshold.</p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="cal-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes / Allocation Details
            </label>
            <textarea
              id="cal-desc"
              rows={2}
              maxLength={SCHEMA_LIMITS.DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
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
              disabled={!isValid || saving}
              className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? 'Saving...' : 'Save Calibration'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
