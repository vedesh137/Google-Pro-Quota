import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createDefaultPreferences,
  createDefaultQuotas,
  createInitialAlerts,
  createInitialLogs,
  getNextResetTimestamp,
  SURFACE_META,
} from '../data/defaultQuotas';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  generateSafeId,
  getQuotaHealth,
  getQuotaPct,
  playAlertChime,
  sanitizeText,
} from '../lib/quotaUtils';
import {
  SCHEMA_LIMITS,
  type LiveToast,
  type QuotaAlertItem,
  type QuotaPool,
  type QuotaSurface,
  type ResetCadence,
  type UsageLogEntry,
  type UsageSource,
  type UserPreferences,
} from '../types/quota';

const LOCAL_STORAGE_KEY = 'proquota_workspace_v1';

interface LocalWorkspaceSnapshot {
  preferences: UserPreferences;
  quotas: QuotaPool[];
  logs: UsageLogEntry[];
  alerts: QuotaAlertItem[];
}

interface LogUsageInput {
  quotaId: string;
  amount: number;
  model: string;
  source: UsageSource;
  note: string;
}

interface CalibrateQuotaInput {
  name: string;
  description: string;
  modelScope: string;
  limit: number;
  used: number;
  warnPct: number;
  criticalPct: number;
  resetCadence: ResetCadence;
}

interface QuotaContextValue {
  user: User | null;
  authReady: boolean;
  syncLoading: boolean;
  syncMode: 'cloud' | 'local';
  nowMs: number;
  preferences: UserPreferences;
  quotas: QuotaPool[];
  logs: UsageLogEntry[];
  alerts: QuotaAlertItem[];
  toasts: LiveToast[];
  liveMonitorActive: boolean;
  liveMonitorSurface: QuotaSurface | 'all';
  liveSessionDeltaCount: number;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  logUsage: (input: LogUsageInput) => Promise<void>;
  resetQuotaWindow: (quotaId: string) => Promise<void>;
  calibrateQuota: (quotaId: string, updates: CalibrateQuotaInput) => Promise<void>;
  acknowledgeAlert: (alertId: string) => Promise<void>;
  resolveAlert: (alertId: string) => Promise<void>;
  acknowledgeAllAlerts: () => Promise<void>;
  updatePreferences: (
    updates: Partial<Pick<UserPreferences, 'defaultWarnPct' | 'defaultCriticalPct' | 'soundAlerts' | 'displayName'>>,
    applyThresholdsToAll?: boolean
  ) => Promise<void>;
  deleteUsageLog: (logId: string) => Promise<void>;
  toggleLiveMonitor: (surface?: QuotaSurface | 'all') => void;
  setLiveMonitorSurface: (surface: QuotaSurface | 'all') => void;
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<LiveToast, 'id'>) => void;
}

const QuotaContext = createContext<QuotaContextValue | null>(null);

function loadLocalWorkspace(): LocalWorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalWorkspaceSnapshot;
      if (parsed && Array.isArray(parsed.quotas) && parsed.quotas.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fall through to defaults
  }
  const now = Date.now();
  return {
    preferences: createDefaultPreferences('local_user', 'Google AI Pro'),
    quotas: createDefaultQuotas('local_user', now),
    logs: createInitialLogs('local_user', now),
    alerts: createInitialAlerts('local_user', now),
  };
}

function saveLocalWorkspace(snapshot: LocalWorkspaceSnapshot): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

function toMillis(ts: unknown, fallback = Date.now()): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return fallback;
}

export function QuotaProvider({ children }: { children: React.ReactNode }) {
  const initialLocal = useMemo(() => loadLocalWorkspace(), []);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [preferences, setPreferences] = useState<UserPreferences>(initialLocal.preferences);
  const [quotas, setQuotas] = useState<QuotaPool[]>(initialLocal.quotas);
  const [logs, setLogs] = useState<UsageLogEntry[]>(initialLocal.logs);
  const [alerts, setAlerts] = useState<QuotaAlertItem[]>(initialLocal.alerts);
  const [toasts, setToasts] = useState<LiveToast[]>([]);

  const [liveMonitorActive, setLiveMonitorActive] = useState(false);
  const [liveMonitorSurface, setLiveMonitorSurface] = useState<QuotaSurface | 'all'>('all');
  const [liveSessionDeltaCount, setLiveSessionDeltaCount] = useState(0);

  const quotasRef = useRef(quotas);
  quotasRef.current = quotas;
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const userRef = useRef(user);
  userRef.current = user;

  const pendingLiveCommitsRef = useRef<Record<string, { amount: number; model: string }>>({});

  const syncMode: 'cloud' | 'local' = user ? 'cloud' : 'local';

  const pushToast = useCallback((toast: Omit<LiveToast, 'id'>) => {
    const id = generateSafeId('toast');
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // 1-second real-time countdown clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist local workspace whenever not signed in
  useEffect(() => {
    if (!user && authReady) {
      saveLocalWorkspace({ preferences, quotas, logs, alerts });
    }
  }, [user, authReady, preferences, quotas, logs, alerts]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Initialize & subscribe to Firestore when authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      const local = loadLocalWorkspace();
      setPreferences(local.preferences);
      setQuotas(local.quotas);
      setLogs(local.logs);
      setAlerts(local.alerts);
      setSyncLoading(false);
      return;
    }

    const uid = user.uid;
    let isCancelled = false;
    let unsubQuotas: (() => void) | null = null;
    let unsubLogs: (() => void) | null = null;
    let unsubAlerts: (() => void) | null = null;

    async function bootstrapCloudWorkspace() {
      setSyncLoading(true);
      const userDocPath = `users/${uid}`;
      const userDocRef = doc(db, 'users', uid);

      try {
        const snap = await getDoc(userDocRef);
        let profileData: UserPreferences;

        if (!snap.exists()) {
          const defaultName = sanitizeText(user?.displayName || 'Pro Workspace', SCHEMA_LIMITS.DISPLAY_NAME_MAX);
          profileData = createDefaultPreferences(uid, defaultName || 'Pro Workspace');
          await setDoc(userDocRef, {
            ownerId: uid,
            displayName: profileData.displayName,
            planTier: 'Google AI Pro',
            defaultWarnPct: profileData.defaultWarnPct,
            defaultCriticalPct: profileData.defaultCriticalPct,
            soundAlerts: profileData.soundAlerts,
            seeded: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const d = snap.data();
          profileData = {
            ownerId: uid,
            displayName: String(d.displayName || 'Pro Workspace'),
            planTier: 'Google AI Pro',
            defaultWarnPct: Number(d.defaultWarnPct ?? 75),
            defaultCriticalPct: Number(d.defaultCriticalPct ?? 90),
            soundAlerts: Boolean(d.soundAlerts ?? true),
            seeded: Boolean(d.seeded ?? false),
          };
        }

        if (!profileData.seeded) {
          const now = Date.now();
          const defaultQuotas = createDefaultQuotas(uid, now);
          const batchQuotas = writeBatch(db);
          for (const q of defaultQuotas) {
            const qRef = doc(db, 'users', uid, 'quotas', q.id);
            batchQuotas.set(qRef, {
              ownerId: uid,
              surface: q.surface,
              name: q.name,
              description: q.description,
              modelScope: q.modelScope,
              unit: q.unit,
              used: q.used,
              limit: q.limit,
              resetCadence: q.resetCadence,
              resetsAtMs: q.resetsAtMs,
              warnPct: q.warnPct,
              criticalPct: q.criticalPct,
              burnRatePerHour: q.burnRatePerHour,
              alertAcknowledged: q.alertAcknowledged,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          batchQuotas.update(userDocRef, {
            seeded: true,
            updatedAt: serverTimestamp(),
          });
          await batchQuotas.commit();

          // Now quotas exist; seed initial logs & alerts in a second atomic batch
          const batchEvents = writeBatch(db);
          for (const l of createInitialLogs(uid, now)) {
            const lRef = doc(db, 'users', uid, 'usageLogs', l.id);
            batchEvents.set(lRef, {
              ownerId: uid,
              quotaId: l.quotaId,
              surface: l.surface,
              quotaName: l.quotaName,
              amount: l.amount,
              unit: l.unit,
              model: l.model,
              source: l.source,
              note: l.note,
              createdAt: serverTimestamp(),
            });
          }
          for (const a of createInitialAlerts(uid, now)) {
            const aRef = doc(db, 'users', uid, 'alerts', a.id);
            batchEvents.set(aRef, {
              ownerId: uid,
              quotaId: a.quotaId,
              surface: a.surface,
              quotaName: a.quotaName,
              severity: a.severity,
              pctAtTrigger: a.pctAtTrigger,
              message: a.message,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batchEvents.commit();
          profileData = { ...profileData, seeded: true };
        }

        if (isCancelled) return;
        setPreferences(profileData);

        const quotasPath = `users/${uid}/quotas`;
        const qQuery = query(collection(db, 'users', uid, 'quotas'), where('ownerId', '==', uid), limit(30));
        unsubQuotas = onSnapshot(
          qQuery,
          (snapshot) => {
            const items: QuotaPool[] = snapshot.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                ownerId: String(d.ownerId),
                surface: d.surface as QuotaSurface,
                name: String(d.name),
                description: String(d.description || ''),
                modelScope: String(d.modelScope || ''),
                unit: String(d.unit || 'units'),
                used: Number(d.used ?? 0),
                limit: Number(d.limit ?? 100),
                resetCadence: d.resetCadence as ResetCadence,
                resetsAtMs: Number(d.resetsAtMs ?? Date.now() + 3600_000),
                warnPct: Number(d.warnPct ?? 75),
                criticalPct: Number(d.criticalPct ?? 90),
                burnRatePerHour: Number(d.burnRatePerHour ?? 0),
                alertAcknowledged: Boolean(d.alertAcknowledged),
                updatedAtMs: toMillis(d.updatedAt),
              };
            });
            // Keep consistent surface + cadence ordering
            const surfaceOrder: Record<QuotaSurface, number> = { ai_studio: 0, gemini_web: 1, antigravity: 2 };
            items.sort((a, b) => surfaceOrder[a.surface] - surfaceOrder[b.surface] || a.id.localeCompare(b.id));
            setQuotas(items);
            setSyncLoading(false);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, quotasPath)
        );

        const logsPath = `users/${uid}/usageLogs`;
        const lQuery = query(collection(db, 'users', uid, 'usageLogs'), where('ownerId', '==', uid), limit(80));
        unsubLogs = onSnapshot(
          lQuery,
          (snapshot) => {
            const items: UsageLogEntry[] = snapshot.docs
              .map((docSnap) => {
                const d = docSnap.data();
                return {
                  id: docSnap.id,
                  ownerId: String(d.ownerId),
                  quotaId: String(d.quotaId),
                  surface: d.surface as QuotaSurface,
                  quotaName: String(d.quotaName),
                  amount: Number(d.amount ?? 0),
                  unit: String(d.unit || 'units'),
                  model: String(d.model || ''),
                  source: (d.source || 'manual') as UsageSource,
                  note: String(d.note || ''),
                  createdAtMs: toMillis(d.createdAt),
                };
              })
              .sort((a, b) => b.createdAtMs - a.createdAtMs);
            setLogs(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, logsPath)
        );

        const alertsPath = `users/${uid}/alerts`;
        const aQuery = query(collection(db, 'users', uid, 'alerts'), where('ownerId', '==', uid), limit(50));
        unsubAlerts = onSnapshot(
          aQuery,
          (snapshot) => {
            const items: QuotaAlertItem[] = snapshot.docs
              .map((docSnap) => {
                const d = docSnap.data();
                return {
                  id: docSnap.id,
                  ownerId: String(d.ownerId),
                  quotaId: String(d.quotaId),
                  surface: d.surface as QuotaSurface,
                  quotaName: String(d.quotaName),
                  severity: d.severity as 'warning' | 'critical',
                  pctAtTrigger: Number(d.pctAtTrigger ?? 0),
                  message: String(d.message || ''),
                  status: d.status as 'active' | 'acknowledged' | 'resolved',
                  createdAtMs: toMillis(d.createdAt),
                  updatedAtMs: toMillis(d.updatedAt),
                };
              })
              .sort((a, b) => b.createdAtMs - a.createdAtMs);
            setAlerts(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, alertsPath)
        );
      } catch (err) {
        setSyncLoading(false);
        handleFirestoreError(err, OperationType.WRITE, userDocPath);
      }
    }

    void bootstrapCloudWorkspace();

    return () => {
      isCancelled = true;
      unsubQuotas?.();
      unsubLogs?.();
      unsubAlerts?.();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast({
        title: 'Cloud Sync Connected',
        message: 'Signed in with Google. Your Google AI Pro quotas are synced across sessions.',
        severity: 'success',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in.';
      if (!msg.includes('popup-closed-by-user')) {
        pushToast({
          title: 'Sign-In Failed',
          message: msg,
          severity: 'critical',
        });
      }
    }
  }, [pushToast]);

  const signOutUser = useCallback(async () => {
    setLiveMonitorActive(false);
    await signOut(auth);
    pushToast({
      title: 'Signed Out',
      message: 'Switched back to local browser workspace.',
      severity: 'info',
    });
  }, [pushToast]);

  const logUsage = useCallback(
    async ({ quotaId, amount, model, source, note }: LogUsageInput) => {
      const target = quotasRef.current.find((q) => q.id === quotaId);
      if (!target || amount <= 0) return;

      const safeAmount = Math.min(10_000_000, Math.round(amount * 100) / 100);
      const safeModel = sanitizeText(model || target.modelScope, SCHEMA_LIMITS.MODEL_MAX) || 'Gemini 4 Neon';
      const safeNote = sanitizeText(note || '', SCHEMA_LIMITS.NOTE_MAX);
      const prevHealth = getQuotaHealth(target);
      const nextUsed = Math.min(100_000_000, Math.round((target.used + safeAmount) * 100) / 100);
      const nextBurnRate = Math.min(
        10_000_000,
        Math.round((target.burnRatePerHour * 0.7 + safeAmount * 1.4) * 10) / 10
      );
      const nextPool: QuotaPool = {
        ...target,
        used: nextUsed,
        burnRatePerHour: nextBurnRate,
        alertAcknowledged: false,
        updatedAtMs: Date.now(),
      };
      const nextPct = Math.round(getQuotaPct(nextPool));
      const nextHealth = getQuotaHealth(nextPool);

      const crossedThreshold =
        (nextHealth === 'critical' && prevHealth !== 'critical') ||
        (nextHealth === 'warning' && prevHealth === 'nominal');

      const alertSeverity: 'warning' | 'critical' | null = crossedThreshold
        ? nextHealth === 'critical'
          ? 'critical'
          : 'warning'
        : null;

      const alertMessage = alertSeverity
        ? sanitizeText(
            `${target.name} reached ${nextPct}% (${nextUsed.toLocaleString()} / ${target.limit.toLocaleString()} ${target.unit}).`,
            SCHEMA_LIMITS.MESSAGE_MAX
          )
        : '';

      const currentUser = userRef.current;
      const now = Date.now();
      const logId = generateSafeId('log');
      const alertId = alertSeverity ? generateSafeId('alert') : null;

      if (currentUser) {
        const uid = currentUser.uid;
        const batchPath = `users/${uid}/quotas/${quotaId}`;
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', uid, 'quotas', quotaId), {
            used: nextUsed,
            burnRatePerHour: nextBurnRate,
            alertAcknowledged: false,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', uid, 'usageLogs', logId), {
            ownerId: uid,
            quotaId,
            surface: target.surface,
            quotaName: target.name,
            amount: safeAmount,
            unit: target.unit,
            model: safeModel,
            source,
            note: safeNote,
            createdAt: serverTimestamp(),
          });
          if (alertSeverity && alertId) {
            batch.set(doc(db, 'users', uid, 'alerts', alertId), {
              ownerId: uid,
              quotaId,
              surface: target.surface,
              quotaName: target.name,
              severity: alertSeverity,
              pctAtTrigger: nextPct,
              message: alertMessage,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, batchPath);
        }
      } else {
        setQuotas((prev) => prev.map((q) => (q.id === quotaId ? nextPool : q)));
        setLogs((prev) => [
          {
            id: logId,
            ownerId: 'local_user',
            quotaId,
            surface: target.surface,
            quotaName: target.name,
            amount: safeAmount,
            unit: target.unit,
            model: safeModel,
            source,
            note: safeNote,
            createdAtMs: now,
          },
          ...prev,
        ]);
        if (alertSeverity && alertId) {
          setAlerts((prev) => [
            {
              id: alertId,
              ownerId: 'local_user',
              quotaId,
              surface: target.surface,
              quotaName: target.name,
              severity: alertSeverity,
              pctAtTrigger: nextPct,
              message: alertMessage,
              status: 'active',
              createdAtMs: now,
              updatedAtMs: now,
            },
            ...prev,
          ]);
        }
      }

      if (alertSeverity) {
        if (preferencesRef.current.soundAlerts) {
          playAlertChime(alertSeverity);
        }
        pushToast({
          title: alertSeverity === 'critical' ? 'Critical Quota Alert' : 'Approaching Quota Limit',
          message: alertMessage,
          severity: alertSeverity,
          quotaId,
        });
      }
    },
    [pushToast]
  );

  // Flush accumulated live monitor deltas cleanly (avoids high-frequency Firestore writes)
  const flushLiveDeltas = useCallback(async () => {
    const entries = Object.entries(pendingLiveCommitsRef.current);
    if (entries.length === 0) return;
    pendingLiveCommitsRef.current = {};

    for (const [quotaId, entry] of entries) {
      if (entry.amount > 0) {
        await logUsage({
          quotaId,
          amount: entry.amount,
          model: entry.model,
          source: 'live_tracker',
          note: 'Tracked during active Live Monitor session',
        });
      }
    }
  }, [logUsage]);

  // Live Monitor real-time tick loop
  useEffect(() => {
    if (!liveMonitorActive) return;

    const tickInterval = window.setInterval(() => {
      const candidates = quotasRef.current.filter(
        (q) => (liveMonitorSurface === 'all' || q.surface === liveMonitorSurface) && q.used < q.limit
      );
      if (candidates.length === 0) return;

      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      let step = 1;
      if (picked.unit === 'tok') step = 22000;
      else if (picked.unit === 'req') step = 14;
      else if (picked.unit === 'USD') step = 0.08;
      else if (picked.unit === 'credits') step = 5;
      else if (picked.unit === 'runs') step = 1;
      else step = 2;

      const model = SURFACE_META[picked.surface].primaryModels[0];

      // Optimistically update local display & accumulate commit delta
      if (!userRef.current) {
        void logUsage({
          quotaId: picked.id,
          amount: step,
          model,
          source: 'live_tracker',
          note: 'Live session monitor capture',
        });
      } else {
        const existing = pendingLiveCommitsRef.current[picked.id];
        pendingLiveCommitsRef.current[picked.id] = {
          amount: Math.round(((existing?.amount || 0) + step) * 100) / 100,
          model,
        };
        setQuotas((prev) =>
          prev.map((q) => {
            if (q.id !== picked.id) return q;
            const prevH = getQuotaHealth(q);
            const nextUsed = Math.min(q.limit, Math.round((q.used + step) * 100) / 100);
            const updated = { ...q, used: nextUsed, updatedAtMs: Date.now() };
            const nextH = getQuotaHealth(updated);
            if ((nextH === 'critical' && prevH !== 'critical') || (nextH === 'warning' && prevH === 'nominal')) {
              if (preferencesRef.current.soundAlerts) {
                playAlertChime(nextH === 'critical' ? 'critical' : 'warning');
              }
              pushToast({
                title: nextH === 'critical' ? 'Critical Quota Alert' : 'Approaching Quota Limit',
                message: `${q.name} crossed ${Math.round(getQuotaPct(updated))}% during live tracking.`,
                severity: nextH === 'critical' ? 'critical' : 'warning',
                quotaId: q.id,
              });
            }
            return updated;
          })
        );
      }

      setLiveSessionDeltaCount((c) => c + 1);
    }, 3500);

    // Periodic batched cloud flush every 18s while live monitor runs
    const flushInterval = window.setInterval(() => {
      if (userRef.current) {
        void flushLiveDeltas();
      }
    }, 18000);

    return () => {
      window.clearInterval(tickInterval);
      window.clearInterval(flushInterval);
    };
  }, [liveMonitorActive, liveMonitorSurface, logUsage, flushLiveDeltas, pushToast]);

  const toggleLiveMonitor = useCallback(
    (surface?: QuotaSurface | 'all') => {
      if (surface) setLiveMonitorSurface(surface);
      setLiveMonitorActive((prev) => {
        if (prev) {
          void flushLiveDeltas();
          pushToast({
            title: 'Live Monitor Paused',
            message: 'Session usage delta saved to your quota pools.',
            severity: 'info',
          });
          return false;
        }
        setLiveSessionDeltaCount(0);
        pushToast({
          title: 'Live Monitor Active',
          message: 'Tracking real-time quota consumption and limit thresholds.',
          severity: 'info',
        });
        return true;
      });
    },
    [flushLiveDeltas, pushToast]
  );

  const resetQuotaWindow = useCallback(
    async (quotaId: string) => {
      const target = quotasRef.current.find((q) => q.id === quotaId);
      if (!target) return;

      const nextResetMs = getNextResetTimestamp(target.resetCadence, Date.now());
      const openAlertsForQuota = alerts.filter((a) => a.quotaId === quotaId && a.status !== 'resolved');

      if (userRef.current) {
        const uid = userRef.current.uid;
        const path = `users/${uid}/quotas/${quotaId}`;
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', uid, 'quotas', quotaId), {
            used: 0,
            resetsAtMs: nextResetMs,
            burnRatePerHour: 0,
            alertAcknowledged: false,
            updatedAt: serverTimestamp(),
          });
          for (const a of openAlertsForQuota) {
            batch.update(doc(db, 'users', uid, 'alerts', a.id), {
              status: 'resolved',
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        setQuotas((prev) =>
          prev.map((q) =>
            q.id === quotaId
              ? { ...q, used: 0, resetsAtMs: nextResetMs, burnRatePerHour: 0, alertAcknowledged: false, updatedAtMs: Date.now() }
              : q
          )
        );
        setAlerts((prev) =>
          prev.map((a) =>
            a.quotaId === quotaId && a.status !== 'resolved' ? { ...a, status: 'resolved', updatedAtMs: Date.now() } : a
          )
        );
      }

      pushToast({
        title: 'Quota Window Reset',
        message: `${target.name} cleared to 0 and window timer restarted.`,
        severity: 'success',
      });
    },
    [alerts, pushToast]
  );

  const calibrateQuota = useCallback(
    async (quotaId: string, updates: CalibrateQuotaInput) => {
      const target = quotasRef.current.find((q) => q.id === quotaId);
      if (!target) return;

      const safeName = sanitizeText(updates.name, SCHEMA_LIMITS.NAME_MAX) || target.name;
      const safeDesc = sanitizeText(updates.description, SCHEMA_LIMITS.DESC_MAX);
      const safeScope = sanitizeText(updates.modelScope, SCHEMA_LIMITS.MODEL_SCOPE_MAX) || target.modelScope;
      const safeLimit = Math.max(1, Math.min(100_000_000, updates.limit));
      const safeUsed = Math.max(0, Math.min(100_000_000, updates.used));
      const safeWarn = Math.max(SCHEMA_LIMITS.MIN_WARN_PCT, Math.min(SCHEMA_LIMITS.MAX_WARN_PCT, Math.round(updates.warnPct)));
      const safeCrit = Math.max(safeWarn + 1, Math.min(SCHEMA_LIMITS.MAX_CRITICAL_PCT, Math.round(updates.criticalPct)));
      const nextResetMs =
        updates.resetCadence !== target.resetCadence
          ? getNextResetTimestamp(updates.resetCadence, Date.now())
          : target.resetsAtMs;

      if (userRef.current) {
        const uid = userRef.current.uid;
        const path = `users/${uid}/quotas/${quotaId}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'quotas', quotaId), {
            name: safeName,
            description: safeDesc,
            modelScope: safeScope,
            limit: safeLimit,
            used: safeUsed,
            warnPct: safeWarn,
            criticalPct: safeCrit,
            resetCadence: updates.resetCadence,
            resetsAtMs: nextResetMs,
            alertAcknowledged: false,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        setQuotas((prev) =>
          prev.map((q) =>
            q.id === quotaId
              ? {
                  ...q,
                  name: safeName,
                  description: safeDesc,
                  modelScope: safeScope,
                  limit: safeLimit,
                  used: safeUsed,
                  warnPct: safeWarn,
                  criticalPct: safeCrit,
                  resetCadence: updates.resetCadence,
                  resetsAtMs: nextResetMs,
                  alertAcknowledged: false,
                  updatedAtMs: Date.now(),
                }
              : q
          )
        );
      }

      pushToast({
        title: 'Quota Calibrated',
        message: `Saved updated limits and alert thresholds for ${safeName}.`,
        severity: 'success',
      });
    },
    [pushToast]
  );

  const acknowledgeAlert = useCallback(async (alertId: string) => {
    const target = alerts.find((a) => a.id === alertId);
    if (!target || target.status !== 'active') return;

    if (userRef.current) {
      const uid = userRef.current.uid;
      const path = `users/${uid}/alerts/${alertId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'alerts', alertId), {
          status: 'acknowledged',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, status: 'acknowledged', updatedAtMs: Date.now() } : a))
      );
    }
  }, [alerts]);

  const resolveAlert = useCallback(async (alertId: string) => {
    const target = alerts.find((a) => a.id === alertId);
    if (!target || target.status === 'resolved') return;

    if (userRef.current) {
      const uid = userRef.current.uid;
      const path = `users/${uid}/alerts/${alertId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'alerts', alertId), {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, status: 'resolved', updatedAtMs: Date.now() } : a))
      );
    }
  }, [alerts]);

  const acknowledgeAllAlerts = useCallback(async () => {
    const activeOnes = alerts.filter((a) => a.status === 'active');
    if (activeOnes.length === 0) return;

    if (userRef.current) {
      const uid = userRef.current.uid;
      const path = `users/${uid}/alerts`;
      try {
        const batch = writeBatch(db);
        for (const a of activeOnes) {
          batch.update(doc(db, 'users', uid, 'alerts', a.id), {
            status: 'acknowledged',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setAlerts((prev) =>
        prev.map((a) => (a.status === 'active' ? { ...a, status: 'acknowledged', updatedAtMs: Date.now() } : a))
      );
    }
  }, [alerts]);

  const updatePreferences = useCallback(
    async (
      updates: Partial<Pick<UserPreferences, 'defaultWarnPct' | 'defaultCriticalPct' | 'soundAlerts' | 'displayName'>>,
      applyThresholdsToAll = false
    ) => {
      const current = preferencesRef.current;
      const nextWarn = Math.max(
        SCHEMA_LIMITS.MIN_WARN_PCT,
        Math.min(SCHEMA_LIMITS.MAX_WARN_PCT, Math.round(updates.defaultWarnPct ?? current.defaultWarnPct))
      );
      const nextCrit = Math.max(
        nextWarn + 1,
        Math.min(SCHEMA_LIMITS.MAX_CRITICAL_PCT, Math.round(updates.defaultCriticalPct ?? current.defaultCriticalPct))
      );
      const nextSound = updates.soundAlerts ?? current.soundAlerts;
      const nextName =
        sanitizeText(updates.displayName ?? current.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || current.displayName;

      const nextPrefs: UserPreferences = {
        ...current,
        defaultWarnPct: nextWarn,
        defaultCriticalPct: nextCrit,
        soundAlerts: nextSound,
        displayName: nextName,
      };

      if (userRef.current) {
        const uid = userRef.current.uid;
        const path = `users/${uid}`;
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', uid), {
            defaultWarnPct: nextWarn,
            defaultCriticalPct: nextCrit,
            soundAlerts: nextSound,
            displayName: nextName,
            updatedAt: serverTimestamp(),
          });
          if (applyThresholdsToAll) {
            for (const q of quotasRef.current) {
              batch.update(doc(db, 'users', uid, 'quotas', q.id), {
                warnPct: nextWarn,
                criticalPct: nextCrit,
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        if (applyThresholdsToAll) {
          setQuotas((prev) => prev.map((q) => ({ ...q, warnPct: nextWarn, criticalPct: nextCrit })));
        }
      }

      setPreferences(nextPrefs);
      pushToast({
        title: 'Alert Settings Updated',
        message: applyThresholdsToAll
          ? `Applied ${nextWarn}% warning and ${nextCrit}% critical thresholds to all quota pools.`
          : 'Saved global notification preferences.',
        severity: 'success',
      });
    },
    [pushToast]
  );

  const deleteUsageLog = useCallback(async (logId: string) => {
    if (userRef.current) {
      const uid = userRef.current.uid;
      const path = `users/${uid}/usageLogs/${logId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'usageLogs', logId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    } else {
      setLogs((prev) => prev.filter((l) => l.id !== logId));
    }
  }, []);

  const value: QuotaContextValue = {
    user,
    authReady,
    syncLoading,
    syncMode,
    nowMs,
    preferences,
    quotas,
    logs,
    alerts,
    toasts,
    liveMonitorActive,
    liveMonitorSurface,
    liveSessionDeltaCount,
    signInWithGoogle,
    signOutUser,
    logUsage,
    resetQuotaWindow,
    calibrateQuota,
    acknowledgeAlert,
    resolveAlert,
    acknowledgeAllAlerts,
    updatePreferences,
    deleteUsageLog,
    toggleLiveMonitor,
    setLiveMonitorSurface,
    dismissToast,
    pushToast,
  };

  return <QuotaContext.Provider value={value}>{children}</QuotaContext.Provider>;
}

export function useQuota(): QuotaContextValue {
  const ctx = useContext(QuotaContext);
  if (!ctx) throw new Error('useQuota must be used within QuotaProvider');
  return ctx;
}
