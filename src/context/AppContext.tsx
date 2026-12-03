import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Lang } from '../../shared/i18n';
import type {
  AgentRunLog,
  Apiary,
  HarvestRecord,
  Hive,
  HiveInspection,
  HoneyBatch,
  IoTDevice,
  LabReport,
  MarketplaceListing,
  ProcessingBooking,
  ProcessingFacility,
  PurchaseOrder,
  QualityThresholds,
  TelemetryReading,
  TraceEvent,
  UserAccount,
  WeatherFloweringInput,
} from '../../shared/types';

export interface SystemStatus {
  mode: 'demo-preview' | 'firebase-configured';
  firebaseConfigured: boolean;
  paymentGatewayConfigured: boolean;
  weatherProviderConfigured: boolean;
  thresholds: QualityThresholds;
}

export interface OfflineDraft {
  id: string;
  kind: 'apiary' | 'inspection';
  createdAt: string;
  payload: Record<string, unknown>;
  summary: string;
}

export interface WorkspaceData {
  apiaries: Apiary[];
  hives: Hive[];
  inspections: HiveInspection[];
  devices: IoTDevice[];
  telemetry: TelemetryReading[];
  weatherInputs: WeatherFloweringInput[];
  harvests: HarvestRecord[];
  batches: HoneyBatch[];
  labReports: LabReport[];
  facilities: ProcessingFacility[];
  bookings: ProcessingBooking[];
  listings: MarketplaceListing[];
  orders: PurchaseOrder[];
  traceEvents: TraceEvent[];
  thresholds: QualityThresholds;
  agentLogs: AgentRunLog[];
  auditLogs: {
    id: string;
    timestamp: string;
    actorId: string;
    actorRole: string;
    action: string;
    targetId: string;
    detail: string;
    isDemoData: boolean;
  }[];
  pendingBeekeepers: UserAccount[];
}

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  route: string;
  navigate: (to: string) => void;
  token: string | null; // Strictly kept in React memory, never in localStorage
  user: UserAccount | null;
  systemStatus: SystemStatus | null;
  listings: MarketplaceListing[];
  workspace: WorkspaceData | null;
  loadingListings: boolean;
  loadingWorkspace: boolean;
  isOnline: boolean;
  offlineDrafts: OfflineDraft[];
  addOfflineDraft: (draft: Omit<OfflineDraft, 'id' | 'createdAt'>) => void;
  syncOfflineDrafts: () => Promise<{ synced: number; error?: string }>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
  demoSignIn: (userId: string) => Promise<UserAccount>;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: {
    name: string;
    email: string;
    password: string;
    role: 'beekeeper' | 'buyer';
    clusterName?: string;
    district?: string;
    phone?: string;
  }) => Promise<string | undefined>;
  signOut: () => void;
  refreshListings: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  refreshAll: () => Promise<void>;
  authModalOpen: boolean;
  setAuthModalOpen: (v: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const OFFLINE_DRAFTS_KEY = 'honeychain_offline_drafts_v1';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>('en');
  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');
  const [token, setTokenState] = useState<string | null>(null);
  const tokenRef = React.useRef<string | null>(null);
  const setToken = useCallback((next: string | null) => {
    tokenRef.current = next;
    setTokenState(next);
  }, []);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineDraft[]>(() => {
    try {
      const raw = window.localStorage.getItem(OFFLINE_DRAFTS_KEY);
      return raw ? (JSON.parse(raw) as OfflineDraft[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname || '/');
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('popstate', onPop);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFLINE_DRAFTS_KEY, JSON.stringify(offlineDrafts));
    } catch {
      // Ignore storage quota errors
    }
  }, [offlineDrafts]);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const activeToken = tokenRef.current;
      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    []
  );

  const refreshListings = useCallback(async () => {
    try {
      const res = await fetch('/api/listings');
      if (res.ok) {
        const json = (await res.json()) as { listings: MarketplaceListing[] };
        setListings(json.listings);
      }
    } finally {
      setLoadingListings(false);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    const res = await fetch('/api/system/status');
    if (res.ok) {
      const json = (await res.json()) as SystemStatus;
      setSystemStatus(json);
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!token || !user || user.role === 'buyer') {
      setWorkspace(null);
      return;
    }
    setLoadingWorkspace(true);
    try {
      const res = await fetch('/api/workspace/bootstrap', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as WorkspaceData;
        setWorkspace(data);
      }
    } finally {
      setLoadingWorkspace(false);
    }
  }, [token, user]);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshStatus(), refreshListings(), refreshWorkspace()]);
  }, [refreshStatus, refreshListings, refreshWorkspace]);

  useEffect(() => {
    refreshStatus();
    refreshListings();
  }, [refreshStatus, refreshListings]);

  useEffect(() => {
    if (token && user && user.role !== 'buyer') {
      refreshWorkspace();
    } else {
      setWorkspace(null);
    }
  }, [token, user, refreshWorkspace]);

  const demoSignIn = useCallback(async (userId: string) => {
    const res = await fetch('/api/auth/demo-signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Demo sign-in failed');
    setToken(json.token);
    setUser(json.user);
    setAuthModalOpen(false);
    return json.user as UserAccount;
  }, [setToken]);

  const loginWithPassword = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Login failed');
    setToken(json.token);
    setUser(json.user);
    setAuthModalOpen(false);
  }, [setToken]);

  const registerAccount = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      role: 'beekeeper' | 'buyer';
      clusterName?: string;
      district?: string;
      phone?: string;
    }) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Registration failed');
      setToken(json.token);
      setUser(json.user);
      setAuthModalOpen(false);
      return json.notice as string | undefined;
    },
    [setToken]
  );

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    setWorkspace(null);
  }, [setToken]);

  const addOfflineDraft = useCallback((draft: Omit<OfflineDraft, 'id' | 'createdAt'>) => {
    setOfflineDrafts((prev) => [
      {
        ...draft,
        id: `draft-${Date.now()}`,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  }, []);

  const syncOfflineDrafts = useCallback(async () => {
    if (!tokenRef.current || offlineDrafts.length === 0) {
      return { synced: 0, error: !tokenRef.current ? 'Sign in as beekeeper first to sync drafts.' : undefined };
    }
    let synced = 0;
    const remaining: OfflineDraft[] = [];
    let lastError: string | undefined;

    for (const d of offlineDrafts) {
      try {
        const endpoint = d.kind === 'apiary' ? '/api/apiaries' : '/api/inspections';
        await apiFetch(endpoint, {
          method: 'POST',
          body: JSON.stringify(d.payload),
        });
        synced += 1;
      } catch (err) {
        remaining.push(d);
        lastError = err instanceof Error ? err.message : 'Sync failed';
      }
    }
    setOfflineDrafts(remaining);
    if (synced > 0) {
      await refreshAll();
    }
    return { synced, error: lastError };
  }, [offlineDrafts, apiFetch, refreshAll]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        route,
        navigate,
        token,
        user,
        systemStatus,
        listings,
        loadingListings,
        workspace,
        loadingWorkspace,
        isOnline,
        offlineDrafts,
        addOfflineDraft,
        syncOfflineDrafts,
        apiFetch,
        demoSignIn,
        loginWithPassword,
        registerAccount,
        signOut,
        refreshListings,
        refreshWorkspace,
        refreshAll,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
