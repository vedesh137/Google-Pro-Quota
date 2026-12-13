import { AlertTriangle, CheckCircle2, Info, OctagonAlert, X } from 'lucide-react';
import { useQuota } from '../context/QuotaContext';

export function ToastStack() {
  const { toasts, dismissToast } = useQuota();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.severity === 'critical'
            ? OctagonAlert
            : toast.severity === 'warning'
              ? AlertTriangle
              : toast.severity === 'success'
                ? CheckCircle2
                : Info;

        const iconColor =
          toast.severity === 'critical'
            ? 'text-red-500'
            : toast.severity === 'warning'
              ? 'text-amber-500'
              : toast.severity === 'success'
                ? 'text-emerald-500'
                : 'text-blue-500';

        const borderColor =
          toast.severity === 'critical'
            ? 'border-red-500/40'
            : toast.severity === 'warning'
              ? 'border-amber-500/40'
              : 'border-slate-200 dark:border-slate-700/80';

        return (
          <div
            key={toast.id}
            className={`bg-white dark:bg-[#141C2B] border ${borderColor} rounded-xl p-3.5 shadow-xl flex items-start gap-3`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {toast.title}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
