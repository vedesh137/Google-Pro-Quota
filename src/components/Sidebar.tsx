import {
  Activity,
  Bell,
  Cloud,
  Cpu,
  History,
  LayoutGrid,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useQuota } from '../context/QuotaContext';
import type { NavSection } from '../types/quota';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  isDark,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { user, syncMode, alerts, quotas, signInWithGoogle, signOutUser } = useQuota();

  const activeAlertCount = alerts.filter((a) => a.status === 'active').length;
  const criticalCount = quotas.filter((q) => (q.used / q.limit) * 100 >= q.criticalPct).length;

  const navItems: {
    id: NavSection;
    label: string;
    icon: typeof LayoutGrid;
    count?: number;
    tone?: 'critical' | 'warning';
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'ai_studio', label: 'AI Studio', icon: Cpu },
    { id: 'gemini_web', label: 'Gemini Web', icon: MessageSquare },
    { id: 'antigravity', label: 'Antigravity', icon: Terminal },
    { id: 'logs', label: 'Usage Log', icon: History },
    {
      id: 'alerts',
      label: 'Alerts',
      icon: Bell,
      count: activeAlertCount > 0 ? activeAlertCount : undefined,
      tone: criticalCount > 0 ? 'critical' : 'warning',
    },
  ];

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0D1320] border-r border-slate-200 dark:border-slate-800/90">
      {/* Brand Header */}
      <div className="px-6 h-16 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('overview')}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            ProQuota
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Plan Summary Strip (clean unboxed text) */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800/80">
        <div className="text-xs font-medium text-slate-900 dark:text-slate-200">
          Google AI Pro
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <span>$19.99/mo</span>
          <span aria-hidden="true">·</span>
          <span>12 pools</span>
          <span aria-hidden="true">·</span>
          <span>5 TB</span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isActive
                  ? 'bg-blue-600/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    item.tone === 'critical'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Account & Theme Controls */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 space-y-3 shrink-0">
        <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-2 whitespace-nowrap">
            {syncMode === 'cloud' ? (
              <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <Activity className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <span>{syncMode === 'cloud' ? 'Cloud synced' : 'Local storage'}</span>
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        {user ? (
          <div className="flex items-center justify-between gap-2 px-2 pt-2 border-t border-slate-200 dark:border-slate-800/70">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-500 flex items-center justify-center text-xs font-semibold shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || 'Google Account'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              aria-label="Sign out"
              title="Sign out"
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/90 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
