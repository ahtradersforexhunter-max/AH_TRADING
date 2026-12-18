import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type {
  ChartIndicatorsState,
  ChartSettingsConfig,
  IndicatorSettingsConfig,
  JournalEntry,
  LiveCandleUpdate,
  MarketInstrument,
  MarketQuote,
  MarketTick,
  PaperAccountState,
  PriceAlert,
  TechnicalSnapshot,
  TerminalNotification,
  Timeframe,
  TradeSignal,
  TradersPost,
  UserCustomStrategy,
  UserNotificationRecord,
  UserProfileData,
  VipMember,
  VipMessage,
} from './types/trading';
import type {
  AdminPermissionKey,
  AdminRoleId,
  RuntimeTerminalAccessPolicy,
  SectionEvaluationResult,
} from './types/admin';
import {
  apiFetch,
  getSessionToken,
  logoutSession,
  restoreSession,
  setUnauthorizedHandler,
} from './lib/api';
import { applyAppThemeMode, loadAppThemeMode, saveAppThemeMode, type AppThemeMode } from './lib/appTheme';
import { auth, signInWithGooglePopup, signOutFirebase, testFirestoreConnection } from './lib/firebase';
import { ensureUserProfileInFirestore, syncSignalToFirestore, syncUserWorkspaceToFirestore } from './lib/firestoreSync';
import { loadVoiceSettings, saveVoiceSettings, sanitizeVoiceSettings } from './lib/voiceSettings';
import { DEFAULT_CHART_INDICATORS, DEFAULT_INDICATOR_SETTINGS } from './lib/indicators';
import {
  getNotificationPermission,
  requestNativeNotificationPermission,
  showNativeSystemNotification,
  type NativeNotificationPermission,
} from './lib/nativeNotifications';
import { getOrderedAvailableTimeframes, syncServerClock } from './lib/timezones';
import PinGate from './components/PinGate';
import TerminalHeader from './components/TerminalHeader';
import TerminalSidebar, { type SidebarTabId } from './components/TerminalSidebar';
import LiveChartView from './components/LiveChartView';
import RightAiPanel from './components/RightAiPanel';
import BottomTradeTerminal from './components/BottomTradeTerminal';
import DashboardView from './components/DashboardView';
import MarketWatchView from './components/MarketWatchView';
import MarketDataView from './components/MarketDataView';
import ForexLiquidityHeatmapView from './components/ForexLiquidityHeatmapView';
import SentimentAnalysisView from './components/SentimentAnalysisView';
import BacktestingView from './components/BacktestingView';
import PaperTradingView from './components/PaperTradingView';
import AiAssistantView from './components/AiAssistantView';
import AiAnalysisView from './components/AiAnalysisView';
import SignalsView from './components/SignalsView';
import VipCommunityView from './components/VipCommunityView';
import YourProfileView from './components/YourProfileView';
import RiskCalculatorView from './components/RiskCalculatorView';
import EconomicCalendarView from './components/EconomicCalendarView';
import TradingJournalView from './components/TradingJournalView';
import SmartSearchModal from './components/SmartSearchModal';
import {
  ChartSettingsView,
  IndicatorsConfigView,
  NotificationsView,
  TerminalSettingsView,
} from './components/TerminalUtilityViews';
import LockAhGate from './components/LockAhGate';
import MaintenanceScreen from './components/MaintenanceScreen';
import AdminAnnouncementBanner from './components/AdminAnnouncementBanner';
import { OfflineIndicator } from './components/PWAInstallButton';
import { MeetingProvider } from './context/MeetingContext';
import FloatingMeetingBar from './components/FloatingMeetingBar';

interface AppSession {
  sub: string;
  role: 'TRADER' | 'ADMIN';
  displayName: string;
  adminUserId?: string;
  adminRole?: AdminRoleId;
  permissions?: AdminPermissionKey[];
}

const DEFAULT_CHART_SETTINGS: ChartSettingsConfig = {
  showGrid: true,
  showOrderBlocks: true,
  showFvg: true,
  showLiquidity: true,
  showSupportResistance: true,
  showSupplyDemand: true,
  showBosChoch: true,
  showTrendlines: true,
  showFibonacci: true,
  showSignals: true,
  clockFormat12h: false,
  soundAlerts: true,
  nativeNotifications: true,
};

const TAB_LABELS: Record<SidebarTabId, string> = {
  dashboard: 'Dashboard',
  marketwatch: 'Market Watch',
  marketdata: 'Market Data & Heatmaps',
  forexheatmap: 'Forex Liquidity Heatmap',
  sentiment: 'Sentiment Analysis',
  charts: 'Live TradingView Charts',
  backtesting: 'Strategy Backtesting',
  paper: 'Paper Trading Simulator',
  assistant: 'AI Strategy Assistant',
  analysis: 'AI Analysis Desk',
  signals: 'Trading Signals',
  vip: 'TRADERS',
  profile: 'YOUR PROFILE',
  calculator: 'Risk & Lot Calculator',
  calendar: 'Economic Calendar',
  journal: 'Trading Journal',
  indicators: 'Indicators Configuration',
  chartsettings: 'Chart Settings',
  notifications: 'Notifications Center',
  settings: 'Terminal Settings',
};

function playAlertTone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  } catch {
    // Ignore audio policy errors
  }
}

export default function App() {
  const [session, setSession] = useState<AppSession | null>(null);
  const [bootingSession, setBootingSession] = useState(true);
  const [gateNotice, setGateNotice] = useState<string | undefined>(undefined);

  const [activeTab, setActiveTab] = useState<SidebarTabId>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab') as SidebarTabId | null;
      if (tab && tab in TAB_LABELS) return tab;
    } catch {
      // Ignore invalid URL
    }
    return 'charts';
  });
  const [highlightedAnnouncementId, setHighlightedAnnouncementId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('ann');
    } catch {
      return null;
    }
  });
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [selectedSymbol, setSelectedSymbol] = useState('XAUUSD');
  const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>('1H');

  const [instruments, setInstruments] = useState<MarketInstrument[]>([]);
  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [latestTick, setLatestTick] = useState<MarketTick | null>(null);
  const [latestLiveCandle, setLatestLiveCandle] = useState<LiveCandleUpdate | null>(null);

  const [signals, setSignals] = useState<TradeSignal[]>([]);
  const [activeSignal, setActiveSignal] = useState<TradeSignal | null>(null);
  const [technical, setTechnical] = useState<TechnicalSnapshot | null>(null);
  const [aiRunning, setAiRunning] = useState(false);
  const [customStrategy, setCustomStrategy] = useState<UserCustomStrategy | null>(null);

  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [paperState, setPaperState] = useState<PaperAccountState | null>(null);

  const [vipMessages, setVipMessages] = useState<VipMessage[]>([]);
  const [tradersPosts, setTradersPosts] = useState<TradersPost[]>([]);
  const [vipSubTab, setVipSubTab] = useState<'feed' | 'signals' | 'meeting' | undefined>(undefined);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [vipMember, setVipMember] = useState<VipMember | null>(null);
  const [onlineCount, setOnlineCount] = useState(1);

  const [exnessStatus, setExnessStatus] = useState<{ configured: boolean; message: string }>({
    configured: false,
    message: 'Market Feed Ready',
  });

  const [runtimePolicy, setRuntimePolicy] = useState<RuntimeTerminalAccessPolicy | null>(null);
  const [rightAiOpen, setRightAiOpen] = useState(true);
  const [bottomTerminalOpen, setBottomTerminalOpen] = useState(false);
  const [smartSearchOpen, setSmartSearchOpen] = useState(false);

  const [indicators, setIndicators] = useState<ChartIndicatorsState>(() => {
    try {
      const saved = localStorage.getItem('ah_indicators_v1');
      return saved ? { ...DEFAULT_CHART_INDICATORS, ...JSON.parse(saved) } : DEFAULT_CHART_INDICATORS;
    } catch {
      return DEFAULT_CHART_INDICATORS;
    }
  });
  const [indicatorSettings, setIndicatorSettings] = useState<IndicatorSettingsConfig>(() => {
    try {
      const saved = localStorage.getItem('ah_indicator_settings_v1');
      return saved ? { ...DEFAULT_INDICATOR_SETTINGS, ...JSON.parse(saved) } : DEFAULT_INDICATOR_SETTINGS;
    } catch {
      return DEFAULT_INDICATOR_SETTINGS;
    }
  });
  const [chartSettings, setChartSettings] = useState<ChartSettingsConfig>(() => {
    try {
      const saved = localStorage.getItem('ah_chart_settings_v1');
      return saved ? { ...DEFAULT_CHART_SETTINGS, ...JSON.parse(saved) } : DEFAULT_CHART_SETTINGS;
    } catch {
      return DEFAULT_CHART_SETTINGS;
    }
  });

  const [themeMode, setThemeMode] = useState<AppThemeMode>(() => loadAppThemeMode());
  const [wsConnected, setWsConnected] = useState(false);
  const [firebaseConnected, setFirebaseConnected] = useState(false);
  const [notifications, setNotifications] = useState<TerminalNotification[]>([]);
  const [notificationPermission, setNotificationPermission] = useState<NativeNotificationPermission>(() =>
    getNotificationPermission()
  );

  const wsRef = useRef<WebSocket | null>(null);
  const settingsRef = useRef(chartSettings);
  useEffect(() => {
    settingsRef.current = chartSettings;
  }, [chartSettings]);

  // Apply theme mode & persist local user chart settings
  useEffect(() => {
    applyAppThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    try {
      localStorage.setItem('ah_indicators_v1', JSON.stringify(indicators));
    } catch {
      // Ignore storage quota
    }
  }, [indicators]);

  useEffect(() => {
    try {
      localStorage.setItem('ah_indicator_settings_v1', JSON.stringify(indicatorSettings));
    } catch {
      // Ignore storage quota
    }
  }, [indicatorSettings]);

  useEffect(() => {
    try {
      localStorage.setItem('ah_chart_settings_v1', JSON.stringify(chartSettings));
    } catch {
      // Ignore storage quota
    }
  }, [chartSettings]);

  const handleChangeThemeMode = useCallback((mode: AppThemeMode) => {
    setThemeMode(mode);
    saveAppThemeMode(mode);
  }, []);

  const workspaceHydratedRef = useRef(false);

  // Debounced server + Firestore sync for user workspace preferences after initial hydration
  useEffect(() => {
    if (!session || !workspaceHydratedRef.current || !getSessionToken()) return;
    const timer = setTimeout(() => {
      const payload = {
        themeMode,
        indicators: indicators as unknown as Record<string, unknown>,
        indicatorSettings: indicatorSettings as unknown as Record<string, unknown>,
        chartSettings: chartSettings as unknown as Record<string, unknown>,
        voiceSettings: loadVoiceSettings() as unknown as Record<string, unknown>,
        defaultSymbol: selectedSymbol,
        defaultTimeframe: selectedTimeframe,
      };
      void apiFetch('/api/user-workspace', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }).catch(() => undefined);
      void syncUserWorkspaceToFirestore(payload).catch(() => undefined);
    }, 900);
    return () => clearTimeout(timer);
  }, [session, themeMode, indicators, indicatorSettings, chartSettings, selectedSymbol, selectedTimeframe]);

  const pushNotification = useCallback(
    (title: string, detail: string, level: 'info' | 'success' | 'warning' = 'info', tag?: string) => {
      const entry: TerminalNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        detail,
        level,
        read: false,
        timestamp: new Date().toISOString(),
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 120));

      if (settingsRef.current.soundAlerts) {
        playAlertTone();
      }
      if (settingsRef.current.nativeNotifications) {
        void showNativeSystemNotification({
          title,
          body: detail,
          tag: tag || `ah-notif-${Date.now()}`,
        });
      }
    },
    []
  );

  // Boot & restore Remember-Me session
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSession(null);
      setGateNotice('Your terminal session expired or was revoked. Enter PIN to unlock.');
    });

    let active = true;
    restoreSession()
      .then((res) => {
        if (!active) return;
        if (res.authenticated && res.session) {
          setSession(res.session as AppSession);
          if (res.member) setVipMember(res.member);
        }
      })
      .finally(() => {
        if (active) setBootingSession(false);
      });

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  // Global deduplicated client runtime error capture -> Admin AH Errors monitor
  useEffect(() => {
    if (!session) return;
    const recentErrors = new Map<string, number>();

    const reportClientError = (message: string, context: string, stack?: string) => {
      const cleanMsg = String(message || '').trim().slice(0, 500);
      if (!cleanMsg) return;
      if (/ResizeObserver loop|Script error\.?|WebSocket/i.test(cleanMsg)) return;
      const token = getSessionToken();
      if (!token) return;
      const now = Date.now();
      const prev = recentErrors.get(cleanMsg);
      if (prev && now - prev < 60_000) return;
      recentErrors.set(cleanMsg, now);
      if (recentErrors.size > 40) {
        const oldestKey = recentErrors.keys().next().value;
        if (oldestKey) recentErrors.delete(oldestKey);
      }
      void fetch('/api/terminal/report-error', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          severity: 'ERROR',
          message: cleanMsg,
          context,
          stack: stack ? String(stack).slice(0, 3500) : undefined,
        }),
      }).catch(() => undefined);
    };

    const onWindowError = (ev: ErrorEvent) => {
      const msg = ev.error instanceof Error ? ev.error.message : ev.message;
      const stk = ev.error instanceof Error ? ev.error.stack : `${ev.filename || ''}:${ev.lineno || 0}`;
      reportClientError(msg, `window.error (${activeTab})`, stk);
    };

    const onUnhandledRejection = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason;
      const msg = reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : 'Unhandled promise rejection';
      const stk = reason instanceof Error ? reason.stack : undefined;
      reportClientError(msg, `unhandledrejection (${activeTab})`, stk);
    };

    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, [session, activeTab]);

  // Monitor Firebase auth + Firestore connection
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const ok = await testFirestoreConnection();
        setFirebaseConnected(ok);
        await ensureUserProfileInFirestore().catch(() => undefined);
        if (getSessionToken()) {
          apiFetch<{ member?: VipMember }>('/api/vip/link-firebase', {
            method: 'POST',
            body: JSON.stringify({
              firebaseUid: user.uid,
              email: user.email || undefined,
              displayName: user.displayName || undefined,
            }),
          })
            .then((r) => {
              if (r.member) setVipMember(r.member);
            })
            .catch(() => undefined);
        }
      } else {
        setFirebaseConnected(false);
      }
    });
    return () => unsub();
  }, []);

  const loadRuntimePolicy = useCallback(async () => {
    if (!getSessionToken()) return;
    try {
      const res = await apiFetch<{
        policy?: RuntimeTerminalAccessPolicy;
        adminRole?: AppSession['adminRole'];
        permissions?: AppSession['permissions'];
      } & Partial<RuntimeTerminalAccessPolicy>>('/api/terminal/access-policy');
      const policy = res.policy ?? (res.sections && res.maintenance ? (res as RuntimeTerminalAccessPolicy) : null);
      if (!policy) return;
      setRuntimePolicy(policy);
      if (policy.serverTimeMs) syncServerClock(policy.serverTimeMs);
      if (policy.instruments && policy.instruments.length > 0) {
        setInstruments(policy.instruments);
      }
      if (res.adminRole || res.permissions) {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                ...(res.adminRole ? { adminRole: res.adminRole } : {}),
                ...(res.permissions ? { permissions: res.permissions } : {}),
              }
            : prev
        );
      }
      if (policy.suspended && session?.role !== 'ADMIN') {
        setGateNotice(policy.suspendReason || 'Your account has been temporarily suspended by Admin.');
      }
    } catch {
      // Non-fatal fallback
    }
  }, [session?.role]);

  const loadQuotes = useCallback(async () => {
    if (!getSessionToken()) return;
    setLoadingQuotes(true);
    try {
      const data = await apiFetch<{ quotes: MarketQuote[]; serverTimeMs?: number }>('/api/market/quotes');
      setQuotes(data.quotes || []);
      if (data.serverTimeMs) syncServerClock(data.serverTimeMs);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingQuotes(false);
    }
  }, []);

  const loadInitialWorkspace = useCallback(async () => {
    if (!getSessionToken()) return;
    await loadRuntimePolicy();
    try {
      const [
        instRes,
        sigRes,
        journalRes,
        alertRes,
        paperRes,
        stratRes,
        vipRes,
        statusRes,
        profileRes,
        postsRes,
        notifRes,
      ] = await Promise.allSettled([
        apiFetch<{ instruments: MarketInstrument[]; exness?: { configured: boolean; message: string } }>(
          '/api/market/instruments'
        ),
        apiFetch<{ signals: TradeSignal[] }>('/api/signals'),
        apiFetch<{ entries: JournalEntry[] }>('/api/journal'),
        apiFetch<{ alerts: PriceAlert[] }>('/api/alerts'),
        apiFetch<{ state: PaperAccountState }>('/api/paper/state'),
        apiFetch<{ strategy: UserCustomStrategy | null }>('/api/ai/strategy'),
        apiFetch<{ messages: VipMessage[]; member?: VipMember; onlineCount?: number }>('/api/vip/messages'),
        apiFetch<{ isAdmin?: boolean }>('/api/admin/status'),
        apiFetch<{ profile: UserProfileData }>('/api/profile/me'),
        apiFetch<{ posts: TradersPost[] }>('/api/traders/posts'),
        apiFetch<{ notifications: UserNotificationRecord[] }>('/api/notifications/me'),
      ]);

      if (instRes.status === 'fulfilled') {
        setInstruments(instRes.value.instruments || []);
        if (instRes.value.exness) setExnessStatus(instRes.value.exness);
      }
      if (sigRes.status === 'fulfilled') {
        const list = sigRes.value.signals || [];
        setSignals(list);
        if (list.length > 0) setActiveSignal(list[0]);
      }
      if (journalRes.status === 'fulfilled') setJournal(journalRes.value.entries || []);
      if (alertRes.status === 'fulfilled') setAlerts(alertRes.value.alerts || []);
      if (paperRes.status === 'fulfilled' && paperRes.value.state) setPaperState(paperRes.value.state);
      if (stratRes.status === 'fulfilled') setCustomStrategy(stratRes.value.strategy || null);
      if (vipRes.status === 'fulfilled') {
        setVipMessages(vipRes.value.messages || []);
        if (vipRes.value.member) setVipMember(vipRes.value.member);
        if (vipRes.value.onlineCount !== undefined) setOnlineCount(vipRes.value.onlineCount);
      }
      if (statusRes.status === 'fulfilled' && statusRes.value.isAdmin && session?.role !== 'ADMIN') {
        setSession((prev) => (prev ? { ...prev, role: 'ADMIN' } : prev));
      }
      if (profileRes.status === 'fulfilled' && profileRes.value.profile) {
        setUserProfile(profileRes.value.profile);
      }
      if (postsRes.status === 'fulfilled' && Array.isArray(postsRes.value.posts)) {
        setTradersPosts(postsRes.value.posts);
      }
      if (notifRes.status === 'fulfilled' && Array.isArray(notifRes.value.notifications)) {
        const serverNotes: TerminalNotification[] = notifRes.value.notifications.map((n) => ({
          id: n.id,
          title: n.title,
          detail: n.detail,
          level: n.level,
          read: n.read,
          timestamp: n.createdAt,
          announcementId: n.announcementId,
          deepLinkUrl: n.deepLinkUrl,
          category: n.category,
          readAt: n.readAt,
          clickedAt: n.clickedAt,
        }));
        setNotifications((prev) => {
          const seen = new Set(serverNotes.map((n) => n.id));
          const merged = [...serverNotes, ...prev.filter((n) => !seen.has(n.id))];
          merged.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
          return merged.slice(0, 120);
        });
      }

      // Non-destructive workspace hydration & one-time localStorage migration
      try {
        const wsRes = await apiFetch<{
          workspace: {
            themeMode?: AppThemeMode;
            indicators?: Partial<ChartIndicatorsState>;
            indicatorSettings?: Partial<IndicatorSettingsConfig>;
            chartSettings?: Partial<ChartSettingsConfig>;
            voiceSettings?: Record<string, unknown>;
            defaultSymbol?: string;
            defaultTimeframe?: Timeframe;
            migratedFromLocalAt?: string;
          } | null;
        }>('/api/user-workspace');
        const serverWs = wsRes.workspace;
        if (serverWs) {
          if (serverWs.themeMode === 'dark' || serverWs.themeMode === 'light') {
            setThemeMode(serverWs.themeMode);
            saveAppThemeMode(serverWs.themeMode);
          }
          if (serverWs.indicators && typeof serverWs.indicators === 'object') {
            setIndicators((prev) => ({ ...prev, ...serverWs.indicators }));
          }
          if (serverWs.indicatorSettings && typeof serverWs.indicatorSettings === 'object') {
            setIndicatorSettings((prev) => ({ ...prev, ...serverWs.indicatorSettings }));
          }
          if (serverWs.chartSettings && typeof serverWs.chartSettings === 'object') {
            setChartSettings((prev) => ({ ...prev, ...serverWs.chartSettings }));
          }
          if (serverWs.voiceSettings && typeof serverWs.voiceSettings === 'object') {
            saveVoiceSettings(sanitizeVoiceSettings(serverWs.voiceSettings));
          }
          if (serverWs.defaultSymbol) {
            setSelectedSymbol(serverWs.defaultSymbol);
          }
          if (serverWs.defaultTimeframe) {
            setSelectedTimeframe(serverWs.defaultTimeframe);
          }
        } else {
          // Server workspace empty: migrate existing browser localStorage settings non-destructively
          await apiFetch('/api/user-workspace', {
            method: 'PUT',
            body: JSON.stringify({
              themeMode: loadAppThemeMode(),
              indicators,
              indicatorSettings,
              chartSettings,
              voiceSettings: loadVoiceSettings(),
              defaultSymbol: selectedSymbol,
              defaultTimeframe: selectedTimeframe,
              migratedFromLocalAt: new Date().toISOString(),
            }),
          });
        }
        workspaceHydratedRef.current = true;
      } catch {
        workspaceHydratedRef.current = true;
      }
    } finally {
      await loadQuotes();
    }
  }, [loadQuotes, loadRuntimePolicy, session?.role]);

  useEffect(() => {
    if (!session) return;
    void loadInitialWorkspace();
  }, [session?.sub]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time WebSocket stream
  useEffect(() => {
    if (!session) return;
    const token = getSessionToken();
    if (!token) return;

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      const activeToken = getSessionToken();
      if (!activeToken) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(activeToken)}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!disposed) {
          setWsConnected(true);
          try {
            ws.send(
              JSON.stringify({
                type: 'market:subscribe',
                payload: { symbol: selectedSymbol, timeframe: selectedTimeframe },
              })
            );
          } catch {
            // Ignore initial sub error
          }
        }
      };

      ws.onclose = () => {
        if (!disposed) {
          setWsConnected(false);
          reconnectTimer = setTimeout(connect, 3500);
        }
      };

      ws.onerror = () => {
        // Closed handler handles reconnect
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data || '{}')) as {
            type: string;
            payload?: any;
            data?: any;
          };
          const payload = msg.payload !== undefined ? msg.payload : msg.data;
          switch (msg.type) {
            case 'market:tick': {
              const tick = payload as MarketTick;
              if (!tick) break;
              setLatestTick(tick);
              if (tick.serverTimeMs) syncServerClock(tick.serverTimeMs);
              setQuotes((prev) =>
                prev.map((q) =>
                  q.symbol === tick.symbol
                    ? {
                        ...q,
                        price: tick.price,
                        bid: tick.bid,
                        ask: tick.ask,
                        change24hPct: tick.change24hPct,
                        timestamp: tick.timestamp,
                        latencyMs: tick.latencyMs ?? q.latencyMs,
                        marketStatus: tick.marketStatus ?? q.marketStatus,
                      }
                    : q
                )
              );
              break;
            }
            case 'market:candle': {
              if (payload) setLatestLiveCandle(payload as LiveCandleUpdate);
              break;
            }
            case 'market:quotes': {
              const nextQuotes = Array.isArray(payload)
                ? (payload as MarketQuote[])
                : Array.isArray(payload?.quotes)
                ? (payload.quotes as MarketQuote[])
                : null;
              if (nextQuotes) setQuotes(nextQuotes);
              if (payload?.serverTimeMs) syncServerClock(payload.serverTimeMs);
              break;
            }
            case 'signal:created': {
              const sig = payload as TradeSignal;
              if (!sig) break;
              setSignals((prev) => [sig, ...prev.filter((s) => s.id !== sig.id)]);
              setActiveSignal(sig);
              pushNotification(
                `AI Signal: ${sig.symbol} ${sig.direction}`,
                `Entry ${sig.entry} · SL ${sig.stopLoss} · TP1 ${sig.tp1}`,
                'info',
                `signal-${sig.id}`
              );
              break;
            }
            case 'signal:updated': {
              const sig = payload as TradeSignal;
              if (!sig) break;
              setSignals((prev) => prev.map((s) => (s.id === sig.id ? sig : s)));
              setActiveSignal((prev) => (prev?.id === sig.id ? sig : prev));
              if (['TP1_HIT', 'TP2_HIT', 'TP3_HIT', 'SL_HIT'].includes(sig.status)) {
                pushNotification(
                  `${sig.symbol} ${sig.status}`,
                  `Trade ${sig.tradeCode} updated to ${sig.status}`,
                  sig.status === 'SL_HIT' ? 'warning' : 'success',
                  `sig-upd-${sig.id}-${sig.status}`
                );
              }
              break;
            }
            case 'journal:created': {
              const entry = payload as JournalEntry;
              if (entry) setJournal((prev) => [entry, ...prev.filter((j) => j.id !== entry.id)]);
              break;
            }
            case 'journal:updated': {
              const entry = payload as JournalEntry;
              if (entry) setJournal((prev) => prev.map((j) => (j.id === entry.id ? entry : j)));
              break;
            }
            case 'alert:triggered': {
              const alert = payload as PriceAlert;
              if (!alert) break;
              setAlerts((prev) => prev.map((a) => (a.id === alert.id ? alert : a)));
              pushNotification(
                `Price Alert: ${alert.symbol}`,
                `${alert.symbol} ${alert.condition} ${alert.targetPrice}`,
                'warning',
                `alert-${alert.id}`
              );
              break;
            }
            case 'vip:init': {
              if (Array.isArray(payload?.messages)) setVipMessages(payload.messages);
              if (payload?.member) setVipMember(payload.member);
              if (typeof payload?.onlineCount === 'number') setOnlineCount(payload.onlineCount);
              window.dispatchEvent(new CustomEvent('ah-meeting-ws', { detail: { type: msg.type, payload } }));
              break;
            }
            case 'meeting:state':
            case 'meeting:ended':
            case 'meeting:kicked':
            case 'meeting:error':
            case 'meeting:rtc_offer':
            case 'meeting:rtc_answer':
            case 'meeting:rtc_ice': {
              window.dispatchEvent(new CustomEvent('ah-meeting-ws', { detail: { type: msg.type, payload } }));
              break;
            }
            case 'vip:message': {
              const m = payload as VipMessage;
              if (m) setVipMessages((prev) => [...prev.filter((x) => x.id !== m.id), m]);
              break;
            }
            case 'vip:updated':
            case 'vip:reaction':
            case 'vip:pin': {
              const updated = payload as VipMessage;
              if (updated) setVipMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
              break;
            }
            case 'vip:deleted':
            case 'vip:delete': {
              const id = payload?.id;
              if (id) setVipMessages((prev) => prev.filter((m) => m.id !== id));
              break;
            }
            case 'vip:member_updated': {
              if (payload?.id === session.sub) setVipMember(payload as VipMember);
              break;
            }
            case 'vip:presence':
            case 'vip:online': {
              if (typeof payload?.onlineCount === 'number') setOnlineCount(payload.onlineCount);
              else if (typeof payload?.count === 'number') setOnlineCount(payload.count);
              break;
            }
            case 'paper:updated': {
              if (payload) setPaperState(payload as PaperAccountState);
              break;
            }
            case 'traders:post_created': {
              const post = payload as TradersPost;
              if (post?.id) {
                setTradersPosts((prev) => [post, ...prev.filter((p) => p.id !== post.id)]);
              }
              break;
            }
            case 'traders:post_updated': {
              const post = payload as TradersPost;
              if (post?.id) {
                setTradersPosts((prev) => prev.map((p) => (p.id === post.id ? post : p)));
              }
              break;
            }
            case 'traders:post_deleted': {
              if (payload?.postId) {
                setTradersPosts((prev) => prev.filter((p) => p.id !== payload.postId));
              } else if (payload?.mediaId) {
                setTradersPosts((prev) =>
                  prev.map((p) =>
                    p.mediaId === payload.mediaId ? { ...p, mediaId: undefined, mediaUrl: undefined } : p
                  )
                );
              }
              break;
            }
            case 'profile:updated': {
              if (payload?.traderId === session.sub) {
                apiFetch<{ profile: UserProfileData }>('/api/profile/me')
                  .then((r) => {
                    if (r.profile) setUserProfile(r.profile);
                  })
                  .catch(() => undefined);
                void loadRuntimePolicy();
              }
              break;
            }
            case 'announcement:synced': {
              void loadRuntimePolicy();
              if (payload?.tradersPost) {
                const post = payload.tradersPost as TradersPost;
                setTradersPosts((prev) => [post, ...prev.filter((p) => p.id !== post.id)]);
              }
              const ann = payload?.announcement;
              if (ann?.title) {
                const entry: TerminalNotification = {
                  id: `notif-ann-${ann.id}`,
                  title: `${ann.category ? `[${ann.category}] ` : ''}${ann.title}`,
                  detail: ann.message || '',
                  level: ann.severity === 'CRITICAL' || ann.severity === 'WARNING' ? 'warning' : 'info',
                  read: false,
                  timestamp: ann.createdAt || new Date().toISOString(),
                  announcementId: ann.id,
                  deepLinkUrl: `/?tab=vip&ann=${encodeURIComponent(ann.id)}`,
                  category: ann.category,
                };
                setNotifications((prev) => [entry, ...prev.filter((n) => n.id !== entry.id && n.announcementId !== ann.id)].slice(0, 120));
                if (settingsRef.current.soundAlerts) playAlertTone();
                if (settingsRef.current.nativeNotifications) {
                  void showNativeSystemNotification({
                    title: entry.title,
                    body: entry.detail,
                    tag: `ann-${ann.id}`,
                  });
                }
              }
              apiFetch<{ notifications: UserNotificationRecord[] }>('/api/notifications/me')
                .then((r) => {
                  if (!Array.isArray(r.notifications)) return;
                  const serverNotes: TerminalNotification[] = r.notifications.map((n) => ({
                    id: n.id,
                    title: n.title,
                    detail: n.detail,
                    level: n.level,
                    read: n.read,
                    timestamp: n.createdAt,
                    announcementId: n.announcementId,
                    deepLinkUrl: n.deepLinkUrl,
                    category: n.category,
                    readAt: n.readAt,
                    clickedAt: n.clickedAt,
                  }));
                  setNotifications((prev) => {
                    const seen = new Set(serverNotes.map((n) => n.id));
                    const merged = [...serverNotes, ...prev.filter((n) => !seen.has(n.id))];
                    merged.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
                    return merged.slice(0, 120);
                  });
                })
                .catch(() => undefined);
              break;
            }
            case 'admin:policy_updated': {
              void loadRuntimePolicy();
              void loadQuotes();
              break;
            }
            case 'admin:notification': {
              if (payload?.title) {
                pushNotification(payload.title, payload.detail || '', payload.level || 'info', `adm-bc-${payload.id}`);
              }
              break;
            }
            case 'payment:reviewed': {
              if (payload?.traderId === session.sub) {
                void loadRuntimePolicy();
                pushNotification(
                  `Payment ${payload.status}: ${payload.targetLabel}`,
                  payload.status === 'APPROVED'
                    ? 'Your terminal access has been unlocked!'
                    : payload.reviewReason || 'Payment rejected by admin.',
                  payload.status === 'APPROVED' ? 'success' : 'warning',
                  `pay-${payload.id}`
                );
              }
              break;
            }
            case 'session:revoked': {
              if (payload?.traderId === session.sub) {
                void logoutSession(false).finally(() => {
                  setSession(null);
                  setGateNotice(payload?.reason || 'Session ended by administrator.');
                });
              }
              break;
            }
          }
        } catch {
          // Ignore malformed WS packets
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try {
        wsRef.current?.close();
      } catch {
        // Ignore
      }
    };
  }, [session?.sub, loadQuotes, loadRuntimePolicy, pushNotification]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(
        JSON.stringify({
          type: 'market:subscribe',
          payload: { symbol: selectedSymbol, timeframe: selectedTimeframe },
        })
      );
    } catch {
      // Ignore subscribe error
    }
  }, [selectedSymbol, selectedTimeframe]);

  const handleSelectTab = useCallback(
    (tab: SidebarTabId) => {
      setActiveTab(tab);
      if (tab !== 'vip') {
        setHighlightedAnnouncementId(null);
      }
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('tab', tab);
        if (tab !== 'vip') url.searchParams.delete('ann');
        window.history.replaceState({}, '', `${url.pathname}?${url.searchParams.toString()}`);
      } catch {
        // Ignore history errors
      }
      if (getSessionToken()) {
        apiFetch('/api/terminal/track-usage', {
          method: 'POST',
          body: JSON.stringify({ sectionId: tab, symbol: selectedSymbol }),
        }).catch(() => undefined);
      }
    },
    [selectedSymbol]
  );

  const openTradersAnnouncement = useCallback(
    (announcementId?: string | null) => {
      setActiveTab('vip');
      setHighlightedAnnouncementId(announcementId || null);
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('tab', 'vip');
        if (announcementId) url.searchParams.set('ann', announcementId);
        else url.searchParams.delete('ann');
        window.history.replaceState({}, '', `${url.pathname}?${url.searchParams.toString()}`);
      } catch {
        // Ignore
      }
      if (getSessionToken()) {
        apiFetch('/api/terminal/track-usage', {
          method: 'POST',
          body: JSON.stringify({ sectionId: 'vip', symbol: selectedSymbol }),
        }).catch(() => undefined);
      }
    },
    [selectedSymbol]
  );

  const handleEnableNativeNotifications = useCallback(async () => {
    const perm = await requestNativeNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      setChartSettings((prev) => ({ ...prev, nativeNotifications: true }));
      pushNotification('AH Alerts Enabled', 'Mobile & desktop trade notifications are now active.', 'success');
    }
  }, [pushNotification]);

  const handleGoogleSync = useCallback(async () => {
    try {
      const cred = await signInWithGooglePopup();
      if (cred.user) {
        const ok = await testFirestoreConnection();
        setFirebaseConnected(ok);
        await ensureUserProfileInFirestore().catch(() => undefined);
        const linkRes = await apiFetch<{ member?: VipMember }>('/api/vip/link-firebase', {
          method: 'POST',
          body: JSON.stringify({
            firebaseUid: cred.user.uid,
            email: cred.user.email || undefined,
            displayName: cred.user.displayName || undefined,
          }),
        });
        if (linkRes.member) setVipMember(linkRes.member);
        pushNotification('Cloud Sync Connected', `Signed in as ${cred.user.email || cred.user.displayName}`, 'success');
      }
    } catch (err) {
      pushNotification(
        'Cloud Sync Cancelled',
        err instanceof Error ? err.message : 'Unable to complete Google Sign-In',
        'warning'
      );
    }
  }, [pushNotification]);

  const handleRunAiAnalysis = useCallback(
    async (sym: string = selectedSymbol, tf: Timeframe = selectedTimeframe) => {
      setAiRunning(true);
      try {
        const res = await apiFetch<{ signal: TradeSignal; snapshot?: TechnicalSnapshot }>('/api/ai/analyze', {
          method: 'POST',
          body: JSON.stringify({
            symbol: sym,
            timeframe: tf,
            customStrategy: customStrategy || undefined,
          }),
        });
        if (res.snapshot) setTechnical(res.snapshot);
        if (res.signal) {
          setSignals((prev) => [res.signal, ...prev.filter((s) => s.id !== res.signal.id)]);
          setActiveSignal(res.signal);
          void syncSignalToFirestore(res.signal).catch(() => undefined);
          pushNotification(
            `AI Analysis: ${sym} ${tf}`,
            `${res.signal.direction} (${res.signal.confidenceScore}%) — ${res.signal.confirmationStatus || res.signal.status}`,
            'info',
            `ai-${res.signal.id}`
          );
        }
        return res;
      } catch (err) {
        void loadRuntimePolicy();
        pushNotification(
          'AI Analysis Notice',
          err instanceof Error ? err.message : 'Could not run AI analysis',
          'warning'
        );
        return undefined;
      } finally {
        setAiRunning(false);
      }
    },
    [customStrategy, loadRuntimePolicy, pushNotification, selectedSymbol, selectedTimeframe]
  );

  const handleEvaluateSignal = useCallback(async (signalId: string) => {
    try {
      const res = await apiFetch<{ signal: TradeSignal }>(`/api/signals/${signalId}/evaluate`, {
        method: 'POST',
      });
      if (res.signal) {
        setSignals((prev) => prev.map((s) => (s.id === res.signal.id ? res.signal : s)));
        setActiveSignal((prev) => (prev?.id === res.signal.id ? res.signal : prev));
      }
    } catch {
      // Ignore transient eval errors
    }
  }, []);

  const handleViewSignalOnChart = useCallback((sig: TradeSignal) => {
    setSelectedSymbol(sig.symbol);
    setSelectedTimeframe(sig.timeframe);
    setActiveSignal(sig);
    setActiveTab('charts');
  }, []);

  const handleShareToVip = useCallback(
    async (sig: TradeSignal) => {
      const payload = {
        text: `[AI SETUP ${sig.tradeCode}] ${sig.symbol} ${sig.timeframe} · ${sig.direction} (${sig.confidenceScore}%) | Entry: ${sig.entry} | SL: ${sig.stopLoss} | TP1: ${sig.tp1} | TP2: ${sig.tp2} | RR 1:${sig.riskReward}`,
        mediaType: 'none' as const,
      };
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'vip:message', payload }));
      } else {
        await apiFetch('/api/vip/messages', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      pushNotification('Shared to VIP Desk', `${sig.symbol} ${sig.direction} posted to VIP Trades`, 'success');
    },
    [pushNotification]
  );

  const handleLogout = useCallback(async (revokeAll = false) => {
    await logoutSession(revokeAll);
    await signOutFirebase().catch(() => undefined);
    setSession(null);
    setGateNotice('Terminal locked.');
  }, []);

  const activeInstrument = useMemo(
    () => instruments.find((i) => i.symbol === selectedSymbol) || instruments[0],
    [instruments, selectedSymbol]
  );
  const activeQuote = useMemo(
    () => quotes.find((q) => q.symbol === selectedSymbol),
    [quotes, selectedSymbol]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );
  const activeSignalsCount = useMemo(
    () => signals.filter((s) => !['CLOSED', 'SL_HIT', 'TP3_HIT', 'INVALIDATED'].includes(s.status)).length,
    [signals]
  );
  const paperPositionsCount = useMemo(
    () => paperState?.openPositions?.length || 0,
    [paperState]
  );

  const availableTimeframes = useMemo(
    () =>
      getOrderedAvailableTimeframes(
        runtimePolicy?.toolsAndIndicators?.enabledTimeframes,
        runtimePolicy?.toolsAndIndicators?.customTimeframes
      ),
    [
      runtimePolicy?.toolsAndIndicators?.enabledTimeframes,
      runtimePolicy?.toolsAndIndicators?.customTimeframes,
    ]
  );

  const sendMeetingWsMessage = useCallback((msg: { type: string; payload?: unknown }) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const isAdmin = session?.role === 'ADMIN';

  if (bootingSession) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#F5D76E] flex items-center justify-center font-mono text-xs">
        Restoring AH TRADING Institutional Session...
      </div>
    );
  }

  if (!session) {
    return (
      <PinGate
        notice={gateNotice}
        onUnlocked={(unlockedSession, member) => {
          setGateNotice(undefined);
          setSession(unlockedSession);
          if (member) setVipMember(member);
        }}
      />
    );
  }

  // Maintenance gate
  if (runtimePolicy?.maintenance?.enabled && !isAdmin) {
    return (
      <MaintenanceScreen
        maintenance={runtimePolicy.maintenance}
        branding={runtimePolicy.branding}
        onRefresh={loadRuntimePolicy}
      />
    );
  }

  // Per-section Lock AH evaluation
  const currentEvaluation: SectionEvaluationResult | undefined =
    !isAdmin ? runtimePolicy?.sections?.[activeTab] : undefined;

  const isCurrentTabLocked = Boolean(
    currentEvaluation && !currentEvaluation.allowed && runtimePolicy
  );

  const renderMainContent = () => {
    if (isCurrentTabLocked && currentEvaluation && runtimePolicy) {
      return (
        <LockAhGate
          sectionId={activeTab}
          sectionLabel={TAB_LABELS[activeTab] || activeTab}
          evaluation={currentEvaluation}
          policy={runtimePolicy}
          onRefreshPolicy={loadRuntimePolicy}
        />
      );
    }

    switch (activeTab) {
      case 'dashboard':
        return (
          <DashboardView
            instruments={instruments}
            quotes={quotes}
            signals={signals}
            journal={journal}
            exnessStatus={exnessStatus}
            loadingQuotes={loadingQuotes}
            onRefreshQuotes={loadQuotes}
            onOpenChart={(sym) => {
              setSelectedSymbol(sym);
              handleSelectTab('charts');
            }}
            onOpenAssistant={(sym) => {
              setSelectedSymbol(sym);
              handleSelectTab('assistant');
            }}
            onViewSignalOnChart={handleViewSignalOnChart}
            onEvaluateSignal={handleEvaluateSignal}
            onOpenJournal={() => handleSelectTab('journal')}
          />
        );

      case 'marketwatch':
        return (
          <MarketWatchView
            instruments={instruments}
            quotes={quotes}
            loadingQuotes={loadingQuotes}
            onRefreshQuotes={loadQuotes}
            onOpenChart={(sym) => {
              setSelectedSymbol(sym);
              handleSelectTab('charts');
            }}
            onOpenAnalysis={(sym) => {
              setSelectedSymbol(sym);
              handleSelectTab('analysis');
            }}
          />
        );

      case 'marketdata':
        return (
          <MarketDataView
            instruments={instruments}
            selectedSymbol={selectedSymbol}
            selectedTimeframe={selectedTimeframe}
            onSymbolChange={setSelectedSymbol}
            onTimeframeChange={setSelectedTimeframe}
          />
        );

      case 'forexheatmap':
        return (
          <ForexLiquidityHeatmapView
            defaultSymbol={selectedSymbol}
            onOpenCharts={(sym, tf) => {
              setSelectedSymbol(sym);
              setSelectedTimeframe(tf);
              handleSelectTab('charts');
            }}
          />
        );

      case 'sentiment':
        return (
          <SentimentAnalysisView
            instruments={instruments}
            selectedSymbol={selectedSymbol}
            onSymbolChange={setSelectedSymbol}
            onOpenCharts={() => handleSelectTab('charts')}
            onOpenAiAnalysis={() => handleSelectTab('analysis')}
            onNotify={pushNotification}
          />
        );

      case 'charts':
        return (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden">
              <LiveChartView
                instruments={instruments}
                symbol={selectedSymbol}
                timeframe={selectedTimeframe}
                onSymbolChange={setSelectedSymbol}
                onTimeframeChange={setSelectedTimeframe}
                activeSignal={activeSignal}
                latestTick={latestTick}
                latestLiveCandle={latestLiveCandle}
                wsConnected={wsConnected}
                indicators={indicators}
                onIndicatorsChange={setIndicators}
                indicatorSettings={indicatorSettings}
                onIndicatorSettingsChange={setIndicatorSettings}
                chartSettings={chartSettings}
                onChartSettingsChange={setChartSettings}
                onSnapshotLoaded={setTechnical}
                onClearActiveSignal={() => setActiveSignal(null)}
                onRunAiSetup={handleRunAiAnalysis}
                customStrategy={customStrategy}
                runtimePolicy={runtimePolicy}
                isAdmin={session?.role === 'ADMIN'}
              />
              <BottomTradeTerminal
                signals={signals}
                journal={journal}
                alerts={alerts}
                notifications={notifications}
                open={bottomTerminalOpen}
                onToggleOpen={() => setBottomTerminalOpen((v) => !v)}
                onViewSignalOnChart={handleViewSignalOnChart}
                onEvaluateSignal={handleEvaluateSignal}
                onOpenAlertsPage={() => handleSelectTab('journal')}
              />
            </div>
            <RightAiPanel
              symbol={selectedSymbol}
              timeframe={selectedTimeframe}
              technical={technical}
              activeSignal={activeSignal}
              aiRunning={aiRunning}
              open={rightAiOpen}
              customStrategy={customStrategy}
              runtimePolicy={runtimePolicy}
              isAdmin={isAdmin}
              onRefreshPolicy={loadRuntimePolicy}
              onToggleOpen={() => setRightAiOpen((v) => !v)}
              onRunAiAnalysis={() => handleRunAiAnalysis(selectedSymbol, selectedTimeframe)}
              onRefreshSnapshot={() => {
                apiFetch<{ snapshot: TechnicalSnapshot }>(
                  `/api/market/technical?symbol=${encodeURIComponent(selectedSymbol)}&timeframe=${encodeURIComponent(selectedTimeframe)}`
                )
                  .then((r) => setTechnical(r.snapshot))
                  .catch(() => undefined);
              }}
            />
          </div>
        );

      case 'backtesting':
        return (
          <BacktestingView
            instruments={instruments}
            defaultSymbol={selectedSymbol}
            defaultTimeframe={selectedTimeframe}
            customStrategy={customStrategy}
          />
        );

      case 'paper':
        return (
          <PaperTradingView
            instruments={instruments}
            quotes={quotes}
            latestTick={latestTick}
            signals={signals}
            paperState={paperState}
            defaultSymbol={selectedSymbol}
            defaultTimeframe={selectedTimeframe}
            onPaperStateChange={setPaperState}
            onNotify={pushNotification}
          />
        );

      case 'assistant':
        return (
          <AiAssistantView
            instruments={instruments}
            symbol={selectedSymbol}
            timeframe={selectedTimeframe}
            availableTimeframes={availableTimeframes}
            customStrategy={customStrategy}
            runtimePolicy={runtimePolicy}
            isAdmin={isAdmin}
            onRefreshPolicy={loadRuntimePolicy}
            onCustomStrategyChange={setCustomStrategy}
            onSymbolChange={setSelectedSymbol}
            onTimeframeChange={setSelectedTimeframe}
            onSignalCreated={(sig) => {
              setSignals((prev) => [sig, ...prev.filter((s) => s.id !== sig.id)]);
              setActiveSignal(sig);
            }}
            onViewSignalOnChart={handleViewSignalOnChart}
            onOpenLiveChart={() => handleSelectTab('charts')}
            onShareToVip={handleShareToVip}
            onNotify={pushNotification}
          />
        );

      case 'analysis':
        return (
          <AiAnalysisView
            instruments={instruments}
            symbol={selectedSymbol}
            timeframe={selectedTimeframe}
            availableTimeframes={availableTimeframes}
            signals={signals}
            customStrategy={customStrategy}
            runtimePolicy={runtimePolicy}
            isAdmin={isAdmin}
            onRefreshPolicy={loadRuntimePolicy}
            onSymbolChange={setSelectedSymbol}
            onTimeframeChange={setSelectedTimeframe}
            onSignalCreated={(sig) => {
              setSignals((prev) => [sig, ...prev.filter((s) => s.id !== sig.id)]);
              setActiveSignal(sig);
            }}
            onViewSignalOnChart={handleViewSignalOnChart}
            onEvaluateSignal={handleEvaluateSignal}
            onShareToVip={handleShareToVip}
          />
        );

      case 'signals':
        return (
          <SignalsView
            signals={signals}
            onViewSignalOnChart={handleViewSignalOnChart}
            onEvaluateSignal={handleEvaluateSignal}
            onShareToVip={handleShareToVip}
            onGoToAnalysis={() => handleSelectTab('analysis')}
          />
        );

      case 'vip':
        return (
          <VipCommunityView
            tradersPosts={tradersPosts}
            officialProfile={runtimePolicy?.officialProfile || null}
            userProfile={userProfile}
            currentUserId={session.sub}
            featurePermissions={runtimePolicy?.featurePermissions}
            highlightedAnnouncementId={highlightedAnnouncementId}
            initialSubTab={vipSubTab}
            member={vipMember}
            onlineCount={onlineCount}
            wsConnected={wsConnected}
            isAdmin={isAdmin}
            signals={signals}
            onPostsUpdated={setTradersPosts}
            onMemberUpdated={setVipMember}
            onViewSignalOnChart={handleViewSignalOnChart}
            onEvaluateSignal={handleEvaluateSignal}
            onOpenProfile={() => handleSelectTab('profile')}
          />
        );

      case 'profile':
        return (
          <YourProfileView
            profile={userProfile}
            featurePermissions={runtimePolicy?.featurePermissions}
            activeLocks={runtimePolicy?.activeFeatureLocks}
            tradersSectionAccess={runtimePolicy?.sections?.vip}
            onProfileUpdated={(updated) => {
              setUserProfile(updated);
              setVipMember((prev) => (prev ? { ...prev, displayName: updated.displayName } : prev));
            }}
            onOpenTraders={() => handleSelectTab('vip')}
          />
        );

      case 'calculator':
        return <RiskCalculatorView instruments={instruments} quotes={quotes} journal={journal} />;

      case 'calendar':
        return <EconomicCalendarView clockFormat12h={chartSettings.clockFormat12h} />;

      case 'journal':
        return (
          <TradingJournalView
            instruments={instruments}
            availableTimeframes={availableTimeframes}
            entries={journal}
            alerts={alerts}
            signals={signals}
            onEntriesChange={setJournal}
            onAlertsChange={setAlerts}
          />
        );

      case 'indicators':
        return (
          <IndicatorsConfigView
            indicators={indicators}
            indicatorSettings={indicatorSettings}
            onChangeIndicators={setIndicators}
            onChangeIndicatorSettings={setIndicatorSettings}
            onOpenCharts={() => handleSelectTab('charts')}
            runtimePolicy={runtimePolicy}
            isAdmin={session?.role === 'ADMIN'}
          />
        );

      case 'chartsettings':
        return (
          <ChartSettingsView
            settings={chartSettings}
            onChangeSettings={setChartSettings}
            onOpenCharts={() => handleSelectTab('charts')}
          />
        );

      case 'notifications':
        return (
          <NotificationsView
            notifications={notifications}
            clockFormat12h={chartSettings.clockFormat12h}
            nativeNotificationsEnabled={chartSettings.nativeNotifications}
            notificationPermission={notificationPermission}
            onEnableNativeNotifications={handleEnableNativeNotifications}
            onToggleNativeNotifications={() =>
              setChartSettings((prev) => ({
                ...prev,
                nativeNotifications: !prev.nativeNotifications,
              }))
            }
            onTestNativeNotification={() =>
              pushNotification('AH TRADING Test Alert', 'Real-time terminal alert pipeline verified.', 'success')
            }
            onMarkAllRead={() => {
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
              apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => undefined);
            }}
            onClearAll={() => {
              setNotifications([]);
              apiFetch('/api/notifications/clear', { method: 'DELETE' }).catch(() => undefined);
            }}
            onOpenNotification={(n) => {
              setNotifications((prev) =>
                prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
              );
              if (n.id.startsWith('unotif_') || n.announcementId) {
                apiFetch(`/api/notifications/${encodeURIComponent(n.id)}/click`, {
                  method: 'POST',
                }).catch(() => undefined);
              }
              if (n.announcementId) {
                openTradersAnnouncement(n.announcementId);
              } else if (n.deepLinkUrl) {
                try {
                  const u = new URL(n.deepLinkUrl, window.location.origin);
                  const tabParam = u.searchParams.get('tab') as SidebarTabId | null;
                  const annParam = u.searchParams.get('ann');
                  if (annParam) openTradersAnnouncement(annParam);
                  else if (tabParam && tabParam in TAB_LABELS) handleSelectTab(tabParam);
                } catch {
                  openTradersAnnouncement(null);
                }
              }
            }}
          />
        );

      case 'settings':
        return (
          <TerminalSettingsView
            settings={chartSettings}
            onChangeSettings={setChartSettings}
            themeMode={themeMode}
            onChangeThemeMode={handleChangeThemeMode}
            wsConnected={wsConnected}
            exnessStatus={exnessStatus}
            notificationPermission={notificationPermission}
            onEnableNativeNotifications={handleEnableNativeNotifications}
            onTestNativeNotification={() =>
              pushNotification('AH TRADING Test Alert', 'Desktop & mobile OS notification active.', 'success')
            }
            session={session}
            vipMember={vipMember}
            onLogout={handleLogout}
          />
        );
    }
  };

  const isChartLayout = activeTab === 'charts' && !isCurrentTabLocked;

  // Keep unread/legacy VIP count sync check safe
  void vipMessages;

  return (
    <MeetingProvider
      session={session}
      userProfile={userProfile}
      wsConnected={wsConnected}
      sendWsMessage={sendMeetingWsMessage}
    >
      <div className="min-h-screen bg-[#050505] text-[#F5F5F5] flex flex-col">
        <OfflineIndicator />
        <TerminalHeader
          selectedSymbol={selectedSymbol}
          activeInstrument={activeInstrument}
          activeQuote={activeQuote}
          wsConnected={wsConnected}
          clockFormat12h={chartSettings.clockFormat12h}
          firebaseConnected={firebaseConnected}
          unreadNotifications={unreadNotifications}
          notificationPermission={notificationPermission}
          nativeNotificationsEnabled={chartSettings.nativeNotifications}
          onEnableNativeNotifications={handleEnableNativeNotifications}
          onOpenNotifications={() => handleSelectTab('notifications')}
          onToggleClockFormat={() =>
            setChartSettings((prev) => ({ ...prev, clockFormat12h: !prev.clockFormat12h }))
          }
          onToggleMobileSidebar={() => setMobileSidebarOpen((v) => !v)}
          onOpenGoogleSync={handleGoogleSync}
          onOpenCharts={() => handleSelectTab('charts')}
          onOpenMarketWatch={() => handleSelectTab('marketwatch')}
          onOpenSmartSearch={() => setSmartSearchOpen(true)}
        />

        <TerminalSidebar
          activeTab={activeTab}
          expanded={sidebarExpanded}
          mobileOpen={mobileSidebarOpen}
          unreadNotifications={unreadNotifications}
          activeSignalsCount={activeSignalsCount}
          paperPositionsCount={paperPositionsCount}
          isAdmin={isAdmin}
          sectionPolicies={runtimePolicy?.sections}
          onSelectTab={handleSelectTab}
          onToggleExpand={() => setSidebarExpanded((v) => !v)}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main
          className={`pt-12 flex-1 flex flex-col min-w-0 transition-all duration-200 ${
            sidebarExpanded ? 'lg:pl-52' : 'lg:pl-14'
          } ${isChartLayout ? 'h-screen overflow-hidden' : 'min-h-screen'}`}
        >
          {runtimePolicy?.announcements && (
            <AdminAnnouncementBanner
              announcements={runtimePolicy.announcements}
              onNavigateSection={(sec) => {
                if (sec.startsWith('vip:')) {
                  const annId = sec.slice(4);
                  openTradersAnnouncement(annId || null);
                } else {
                  handleSelectTab(sec as SidebarTabId);
                }
              }}
            />
          )}
          {renderMainContent()}
        </main>

        <FloatingMeetingBar
          currentUserId={session.sub}
          isAdmin={isAdmin}
          onOpenMeeting={() => {
            setVipSubTab('meeting');
            handleSelectTab('vip');
          }}
        />

        <SmartSearchModal
          open={smartSearchOpen}
          onClose={() => setSmartSearchOpen(false)}
          signals={signals}
          onApplyPresetToChart={(preset) => {
            setIndicators((prev) => ({ ...prev, ...preset }));
            handleSelectTab('charts');
          }}
          onOpenChartSymbol={(sym, tf) => {
            setSelectedSymbol(sym);
            if (tf) setSelectedTimeframe(tf);
            handleSelectTab('charts');
          }}
          onViewSignalOnChart={handleViewSignalOnChart}
        />
      </div>
    </MeetingProvider>
  );
}
