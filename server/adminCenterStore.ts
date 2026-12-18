import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminBroadcastNotification,
  AdminPermissionKey,
  AdminRoleId,
  AdminStaffRecord,
  AdminStaffSummary,
  AiAccessAuditEntry,
  AiAccessControlConfig,
  AnnouncementRecord,
  BackupSnapshotMeta,
  BuiltInTradingToolConfig,
  CodeDiagnosticItem,
  CustomIndicatorRecord,
  CustomTradingToolRecord,
  DiagnosticLogEntry,
  DynamicInstrumentConfig,
  EffectiveFeatureLockStatus,
  EffectiveUserFeatureState,
  FeatureLockMode,
  FeatureLockRule,
  FeatureLockTarget,
  GlobalAiAccessMode,
  IndicatorParamSchemaItem,
  IndicatorStyleConfig,
  MaintenanceConfig,
  MarketProviderAdminConfig,
  PaymentMethodRecord,
  PaymentRequestRecord,
  PlatformBrandingSettings,
  PublishedCustomIndicatorRuntime,
  PublishedCustomToolRuntime,
  RuntimeTerminalAccessPolicy,
  SectionAccessDefaultMode,
  SectionEvaluationResult,
  SectionMode,
  SecurityPolicyConfig,
  SubscriptionPackageRecord,
  SupportTicketRecord,
  TerminalSectionPolicy,
  TradingToolStyleDefaultAdmin,
  TradingToolsAndIndicatorsControl,
  UserAccessOverride,
  UserAiAccessMode,
  UserAiEffectiveStatus,
  UserAiEntitlement,
  UserAiEvaluationResult,
  UserGroupRecord,
} from '../src/types/admin.ts';
import type {
  MarketInstrument,
  SyncedAnnouncementRecord,
  VipMember,
} from '../src/types/trading.ts';
import { getOfficialAdminProfile } from './store.ts';
import {
  buildDefaultBuiltInToolConfigs,
  DEFAULT_GOLDEN_TOOL_STYLE,
} from '../src/lib/toolSandbox.ts';
import {
  ALL_TIMEFRAMES,
  normalizeTimeframeLabel,
  parseTimeframeToSeconds,
} from '../src/lib/timezones.ts';
import { ensureUploadsDir, SHARED_UPLOADS_DIR } from './mediaUpload.ts';

const DATA_DIR = path.resolve(process.env.AH_DATA_DIR || path.resolve(process.cwd(), '.data'));
const ADMIN_STORE_PATH = path.join(DATA_DIR, 'admin_center.json');
const PROVIDER_CREDS_PATH = path.join(DATA_DIR, '.provider_credentials.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

export const ROLE_PERMISSION_PRESETS: Record<AdminRoleId, AdminPermissionKey[]> = {
  SUPER_ADMIN: [
    'overview.view',
    'analytics.view',
    'terminal.control',
    'lock.manage',
    'payments.view',
    'payments.verify',
    'payment_methods.manage',
    'packages.manage',
    'users.view',
    'users.manage',
    'users.bulk',
    'users.full_access',
    'markets.manage',
    'providers.manage',
    'tools.manage',
    'ai.manage',
    'signals.manage',
    'comms.manage',
    'settings.manage',
    'maintenance.manage',
    'security.manage',
    'roles.manage',
    'logs.view',
    'backup.manage',
    'health.view',
  ],
  ADMINISTRATOR: [
    'overview.view',
    'analytics.view',
    'terminal.control',
    'lock.manage',
    'payments.view',
    'payments.verify',
    'payment_methods.manage',
    'packages.manage',
    'users.view',
    'users.manage',
    'users.bulk',
    'users.full_access',
    'markets.manage',
    'providers.manage',
    'tools.manage',
    'ai.manage',
    'signals.manage',
    'comms.manage',
    'settings.manage',
    'maintenance.manage',
    'security.manage',
    'logs.view',
    'backup.manage',
    'health.view',
  ],
  PAYMENT_MANAGER: [
    'overview.view',
    'analytics.view',
    'payments.view',
    'payments.verify',
    'payment_methods.manage',
    'packages.manage',
    'users.view',
    'users.full_access',
    'logs.view',
  ],
  USER_MANAGER: [
    'overview.view',
    'users.view',
    'users.manage',
    'users.bulk',
    'users.full_access',
    'comms.manage',
    'logs.view',
  ],
  MARKET_MANAGER: [
    'overview.view',
    'analytics.view',
    'markets.manage',
    'providers.manage',
    'tools.manage',
    'ai.manage',
    'signals.manage',
    'health.view',
  ],
  SUPPORT_MANAGER: [
    'overview.view',
    'payments.view',
    'users.view',
    'comms.manage',
    'logs.view',
  ],
  READ_ONLY_ANALYST: [
    'overview.view',
    'analytics.view',
    'payments.view',
    'users.view',
    'logs.view',
    'health.view',
  ],
};

function nowIso(): string {
  return new Date().toISOString();
}

function hashPasscode(secret: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPasscodeHash(candidate: string, stored: { salt: string; hash: string }): boolean {
  const derived = crypto.scryptSync(candidate, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const DEFAULT_SECTIONS: TerminalSectionPolicy[] = [
  { sectionId: 'dashboard', label: 'Dashboard', category: 'CORE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: '', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'marketwatch', label: 'Market Watch', category: 'CORE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: '', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'marketdata', label: 'Market Data & Heatmaps', category: 'TRADING', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Institutional Derivatives, Open Interest & Liquidation Heatmaps require unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'forexheatmap', label: 'Forex Liquidity Heatmap', category: 'TRADING', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Quantitative Forex Liquidity Heatmap requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'sentiment', label: 'Sentiment Analysis', category: 'TRADING', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Multi-Asset Institutional Sentiment & Divergence Radar requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'charts', label: 'Live Charts', category: 'CORE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Pro Multi-Pane Charts require unlock.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'backtesting', label: 'Backtesting Engine', category: 'TRADING', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Institutional Historical Backtester requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'paper', label: 'Paper Trading', category: 'TRADING', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Virtual Margin Paper Trading Desk requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'assistant', label: 'AI Assistant', category: 'AI', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Conversational AI Trade Desk & Chart Vision requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'analysis', label: 'AI Analysis', category: 'AI', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Automated Institutional AI Setup Scanner requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'signals', label: 'Trading Signals', category: 'AI', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Verified Live AI Signals Ledger requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'vip', label: 'TRADERS', category: 'TRADING', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: TRADERS Community Feed & VIP Trade Setups require active access or unlock.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'profile', label: 'YOUR PROFILE', category: 'CORE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: YOUR PROFILE section is restricted by Administrator.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'calculator', label: 'Risk Calculator', category: 'UTILITY', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Institutional Position Sizing & Lot Calculator requires unlock.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'calendar', label: 'Economic Calendar', category: 'UTILITY', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Macroeconomic Event Schedule requires unlock.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'journal', label: 'Trading Journal', category: 'UTILITY', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Verified Performance Journal & Ledger requires unlock.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'indicators', label: 'Indicators', category: 'UTILITY', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Institutional Indicator Presets & Multi-EMA Ribbon requires unlock.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'chartsettings', label: 'Chart Settings', category: 'UTILITY', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: '', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'notifications', label: 'Notifications', category: 'CORE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: '', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'settings', label: 'Settings', category: 'CORE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: '', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'liquidation_heatmap', label: 'Liquidation Heatmap Sub-Module', category: 'SUBMODULE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Liquidation Cluster Heatmap requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'chart_drawing_tools', label: 'Chart Drawing Studio', category: 'SUBMODULE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Pro Chart Drawing Tools require unlock.', priceUsd: 10, paymentRequired: false, showPreview: true, updatedAt: nowIso() },
  { sectionId: 'multi_chart_layout', label: 'Multi-Chart Workspace (2/4 Split)', category: 'SUBMODULE', mode: 'ACTIVE', requiredTier: 'FREE', lockMessage: 'LOCK AH: Multi-Chart Layout requires unlock.', priceUsd: 10, paymentRequired: true, showPreview: true, updatedAt: nowIso() },
];

const DEFAULT_PAYMENT_METHODS: PaymentMethodRecord[] = [
  {
    id: 'pm_binance_bid',
    name: 'Binance Pay (BID)',
    type: 'CRYPTO',
    accountTitle: 'AH TRADING',
    accountNumberOrId: '1133232396',
    networkOrBank: 'Binance Pay ID (Instant Zero-Fee Transfer)',
    defaultAmountUsd: 10,
    instructions:
      'Open Binance App -> Pay -> Send -> Enter Binance ID (BID): 1133232396. Send the exact USD amount ($10 default or package price), then enter your Order/Transaction ID and upload payment screenshot below.',
    enabled: true,
    sortOrder: 1,
    updatedAt: nowIso(),
  },
  {
    id: 'pm_easypaisa',
    name: 'Easypaisa',
    type: 'MOBILE_WALLET',
    accountTitle: 'AH TRADING',
    accountNumberOrId: '03443285679',
    networkOrBank: 'Easypaisa Mobile Wallet (Pakistan)',
    defaultAmountUsd: 10,
    instructions:
      'Send the USD-equivalent amount to Easypaisa account 03443285679. Save the TID / TRX ID and attach the screenshot for fast manual verification by Admin.',
    enabled: true,
    sortOrder: 2,
    updatedAt: nowIso(),
  },
  {
    id: 'pm_jazzcash',
    name: 'JazzCash',
    type: 'MOBILE_WALLET',
    accountTitle: 'AH TRADING',
    accountNumberOrId: '03017687264',
    networkOrBank: 'JazzCash Mobile Wallet (Pakistan)',
    defaultAmountUsd: 10,
    instructions:
      'Send the USD-equivalent amount to JazzCash account 03017687264. Enter your TID reference and attach payment proof for manual verification.',
    enabled: true,
    sortOrder: 3,
    updatedAt: nowIso(),
  },
];

const DEFAULT_PACKAGES: SubscriptionPackageRecord[] = [
  {
    id: 'pkg_free',
    name: 'Starter Terminal Access',
    slug: 'free',
    description: 'Core Dashboard, Market Watch, Live Charts & Economic Calendar.',
    priceUsd: 0,
    durationDays: null,
    grantsFullAccess: false,
    includesAi: false,
    unlockedSections: ['dashboard', 'marketwatch', 'charts', 'calendar', 'calculator', 'journal', 'indicators', 'chartsettings', 'notifications', 'settings'],
    badgeText: 'FREE TIER',
    enabled: true,
    featured: false,
    sortOrder: 1,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 'pkg_pro_monthly',
    name: 'AH Pro Intelligence (Monthly)',
    slug: 'pro-monthly',
    description: 'Unlocks AI Analysis, AI Assistant, Sentiment, Market Data Heatmaps, Backtesting & Paper Trading for 30 days.',
    priceUsd: 10,
    durationDays: 30,
    grantsFullAccess: false,
    unlockedSections: ['dashboard', 'marketwatch', 'marketdata', 'forexheatmap', 'sentiment', 'charts', 'backtesting', 'paper', 'assistant', 'analysis', 'signals', 'calculator', 'calendar', 'journal', 'indicators', 'chartsettings', 'liquidation_heatmap', 'chart_drawing_tools', 'multi_chart_layout'],
    badgeText: 'POPULAR',
    enabled: true,
    featured: true,
    sortOrder: 2,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 'pkg_full_access',
    name: 'FULL AH TRADING ACCESS',
    slug: 'full-ah-trading-access',
    description: 'Unlocks every single AH TRADING terminal section, VIP Trades, AI engines, Heatmaps & Pro tools.',
    priceUsd: 29,
    durationDays: 30,
    grantsFullAccess: true,
    unlockedSections: DEFAULT_SECTIONS.map((s) => s.sectionId),
    badgeText: 'FULL ACCESS',
    enabled: true,
    featured: true,
    sortOrder: 3,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 'pkg_lifetime_vip',
    name: 'Lifetime VIP Master Key',
    slug: 'lifetime-vip',
    description: 'Permanent FULL AH TRADING ACCESS with zero monthly renewals.',
    priceUsd: 199,
    durationDays: null,
    grantsFullAccess: true,
    unlockedSections: DEFAULT_SECTIONS.map((s) => s.sectionId),
    badgeText: 'LIFETIME',
    enabled: true,
    featured: false,
    sortOrder: 4,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
];

const DEFAULT_PROVIDERS: MarketProviderAdminConfig[] = [
  { id: 'binance_rest', name: 'Binance Spot & Futures REST', assetScope: 'CRYPTO', enabled: true, priority: 1, adminNote: 'Primary Crypto OHLCV, Funding, OI & Liquidations', updatedAt: nowIso() },
  { id: 'binance_ws', name: 'Binance Live WebSocket', assetScope: 'CRYPTO', enabled: true, priority: 1, adminNote: 'Real-time sub-second crypto tick stream', updatedAt: nowIso() },
  { id: 'oanda_ws', name: 'OANDA Real-Time Stream & v20 REST', assetScope: 'FOREX', enabled: true, priority: 1, adminNote: '28 Forex pairs, Spot Gold/Silver & Indices', requiresEnvKey: 'OANDA_API_TOKEN', updatedAt: nowIso() },
  { id: 'yahoo_fallback', name: 'FX / Metals Spot Fallback', assetScope: 'GOLD', enabled: true, priority: 3, adminNote: 'Automatic redundancy when OANDA WS reconnects', updatedAt: nowIso() },
  { id: 'forexfactory_cal', name: 'ForexFactory Economic Calendar', assetScope: 'MACRO', enabled: true, priority: 1, adminNote: 'High/Medium/Low macroeconomic news feed', updatedAt: nowIso() },
];

const DEFAULT_GOLDEN_STYLE: IndicatorStyleConfig = {
  color: '#D4AF37',
  secondaryColor: '#F5D76E',
  lineThickness: 2,
  lineStyle: 'solid',
  opacity: 1,
  backgroundColor: '#D4AF37',
  backgroundOpacity: 0.12,
  showLabels: true,
  labelText: '',
  visible: true,
};

const DEFAULT_TOOLS_CONTROLS: TradingToolsAndIndicatorsControl = {
  disabledIndicators: [],
  lockedIndicators: [],
  disabledTools: [],
  lockedTools: [],
  enabledTimeframes: [...ALL_TIMEFRAMES],
  customTimeframes: [],
  defaultSymbol: 'XAUUSD',
  defaultTimeframe: '1H',
  maxDrawingsPerChart: 250,
  multiChartEnabled: true,
  drawingToolsEnabled: true,
  aiCooldownSeconds: 5,
  aiDailyLimitPerUser: 100,
  builtInIndicatorOverrides: {},
  builtInToolConfigs: buildDefaultBuiltInToolConfigs(nowIso()),
  updatedAt: nowIso(),
};

const DEFAULT_BRANDING: PlatformBrandingSettings = {
  platformName: 'AH TRADING',
  tagline: 'Institutional Crypto, Forex & XAUUSD Terminal',
  supportEmail: 'bissnusscreator2@gmail.com',
  supportTelegram: '',
  supportWhatsApp: '',
  defaultCurrency: 'USD',
  sessionTimeoutHours: 24,
  requirePinOnLaunch: true,
  defaultLockMessage: 'LOCK AH — Upgrade or verify payment to unlock this AH TRADING institutional module.',
  defaultUnlockPriceUsd: 10,
  updatedAt: nowIso(),
};

const DEFAULT_MAINTENANCE: MaintenanceConfig = {
  enabled: false,
  message: 'AH TRADING is undergoing scheduled institutional maintenance. Admin access remains online.',
  allowAdminBypass: true,
  scheduledStartIso: null,
  scheduledEndIso: null,
  updatedAt: nowIso(),
};

const DEFAULT_SECURITY: SecurityPolicyConfig = {
  blockedIps: [],
  maxPinFailures: 5,
  lockoutSeconds: 60,
  requireStrongAdminPasscode: false,
  updatedAt: nowIso(),
};

const DEFAULT_AI_ACCESS_CONFIG: AiAccessControlConfig = {
  globalMode: 'FREE_FOR_EVERYONE',
  lockBannerMessage:
    'LOCK AI: Institutional AI Assistant, Chart AI Analysis, and Multi-Asset AI Scanner are currently locked by the Administrator. All manual chart tools, drawings, indicators, and market feeds remain available.',
  subscriptionPromptMessage:
    'AI Subscription Required: Subscribe to an AI-enabled plan or submit payment verification to unlock AI Assistant, Chart AI Scan, and Institutional AI Analysis.',
  allowFreeTrial: false,
  defaultTrialDays: 7,
  updatedAt: nowIso(),
};

interface AdminCenterPersistedState {
  adminStaff: AdminStaffRecord[];
  sectionPolicies: Record<string, TerminalSectionPolicy>;
  paymentMethods: PaymentMethodRecord[];
  paymentRequests: PaymentRequestRecord[];
  packages: SubscriptionPackageRecord[];
  userOverrides: Record<string, UserAccessOverride>;
  featureLocks: Record<string, FeatureLockRule[]>;
  userGroups: UserGroupRecord[];
  instrumentOverrides: Record<string, DynamicInstrumentConfig>;
  customInstruments: DynamicInstrumentConfig[];
  providerConfigs: MarketProviderAdminConfig[];
  toolsAndIndicators: TradingToolsAndIndicatorsControl;
  customIndicators: CustomIndicatorRecord[];
  customTools: CustomTradingToolRecord[];
  announcements: AnnouncementRecord[];
  syncedAnnouncements: SyncedAnnouncementRecord[];
  broadcasts: AdminBroadcastNotification[];
  supportTickets: SupportTicketRecord[];
  maintenance: MaintenanceConfig;
  branding: PlatformBrandingSettings;
  security: SecurityPolicyConfig;
  diagnostics: DiagnosticLogEntry[];
  backupMetas: BackupSnapshotMeta[];
  sectionUsageCounts: Record<string, number>;
  aiAccessConfig: AiAccessControlConfig;
  aiAccessAuditLogs: AiAccessAuditEntry[];
  userAiUsageLastAt: Record<string, string>;
}

const state: AdminCenterPersistedState = {
  adminStaff: [],
  sectionPolicies: Object.fromEntries(DEFAULT_SECTIONS.map((s) => [s.sectionId, s])),
  paymentMethods: [...DEFAULT_PAYMENT_METHODS],
  paymentRequests: [],
  packages: [...DEFAULT_PACKAGES],
  userOverrides: {},
  featureLocks: {},
  userGroups: [],
  instrumentOverrides: {},
  customInstruments: [],
  providerConfigs: [...DEFAULT_PROVIDERS],
  toolsAndIndicators: { ...DEFAULT_TOOLS_CONTROLS },
  customIndicators: [],
  customTools: [],
  announcements: [],
  syncedAnnouncements: [],
  broadcasts: [],
  supportTickets: [],
  maintenance: { ...DEFAULT_MAINTENANCE },
  branding: { ...DEFAULT_BRANDING },
  security: { ...DEFAULT_SECURITY },
  diagnostics: [],
  backupMetas: [],
  sectionUsageCounts: {},
  aiAccessConfig: { ...DEFAULT_AI_ACCESS_CONFIG },
  aiAccessAuditLogs: [],
  userAiUsageLastAt: {},
};

function ensureRootSuperAdmin(): void {
  if (state.adminStaff.length === 0) {
    state.adminStaff.push({
      id: 'adm-root-super',
      name: 'Master Super Admin',
      email: 'bissnusscreator2@gmail.com',
      role: 'SUPER_ADMIN',
      permissions: [...ROLE_PERMISSION_PRESETS.SUPER_ADMIN],
      status: 'ACTIVE',
      passcodeConfigured: true,
      createdAt: nowIso(),
    });
  }
}

function loadAdminStore(): void {
  try {
    if (!fs.existsSync(ADMIN_STORE_PATH)) {
      ensureRootSuperAdmin();
      return;
    }
    const raw = JSON.parse(fs.readFileSync(ADMIN_STORE_PATH, 'utf8')) as Partial<AdminCenterPersistedState>;
    if (Array.isArray(raw.adminStaff)) state.adminStaff = raw.adminStaff;
    if (raw.sectionPolicies && typeof raw.sectionPolicies === 'object') {
      for (const def of DEFAULT_SECTIONS) {
        state.sectionPolicies[def.sectionId] = raw.sectionPolicies[def.sectionId]
          ? {
              ...def,
              ...raw.sectionPolicies[def.sectionId],
              label:
                def.sectionId === 'vip' && raw.sectionPolicies[def.sectionId].label === 'VIP Trades Community'
                  ? 'TRADERS'
                  : raw.sectionPolicies[def.sectionId].label || def.label,
            }
          : def;
      }
      for (const [k, v] of Object.entries(raw.sectionPolicies)) {
        if (!state.sectionPolicies[k] && v) state.sectionPolicies[k] = v;
      }
    }
    if (Array.isArray(raw.paymentMethods) && raw.paymentMethods.length > 0) {
      state.paymentMethods = raw.paymentMethods;
    }
    if (Array.isArray(raw.paymentRequests)) state.paymentRequests = raw.paymentRequests;
    if (Array.isArray(raw.packages) && raw.packages.length > 0) state.packages = raw.packages;
    if (raw.userOverrides && typeof raw.userOverrides === 'object') state.userOverrides = raw.userOverrides;
    if (raw.featureLocks && typeof raw.featureLocks === 'object') state.featureLocks = raw.featureLocks;
    if (Array.isArray(raw.userGroups)) state.userGroups = raw.userGroups;
    if (raw.instrumentOverrides && typeof raw.instrumentOverrides === 'object') state.instrumentOverrides = raw.instrumentOverrides;
    if (Array.isArray(raw.customInstruments)) state.customInstruments = raw.customInstruments;
    if (Array.isArray(raw.providerConfigs) && raw.providerConfigs.length > 0) state.providerConfigs = raw.providerConfigs;
    if (raw.toolsAndIndicators) {
      state.toolsAndIndicators = {
        ...DEFAULT_TOOLS_CONTROLS,
        ...raw.toolsAndIndicators,
        builtInToolConfigs: {
          ...buildDefaultBuiltInToolConfigs(nowIso()),
          ...(raw.toolsAndIndicators.builtInToolConfigs || {}),
        },
        builtInIndicatorOverrides: {
          ...(raw.toolsAndIndicators.builtInIndicatorOverrides || {}),
        },
      };
    }
    if (Array.isArray(raw.customIndicators)) state.customIndicators = raw.customIndicators;
    if (Array.isArray(raw.customTools)) state.customTools = raw.customTools;
    if (Array.isArray(raw.announcements)) state.announcements = raw.announcements;
    if (Array.isArray(raw.syncedAnnouncements)) state.syncedAnnouncements = raw.syncedAnnouncements;
    if (Array.isArray(raw.broadcasts)) state.broadcasts = raw.broadcasts;
    if (Array.isArray(raw.supportTickets)) state.supportTickets = raw.supportTickets;
    if (raw.maintenance) state.maintenance = { ...DEFAULT_MAINTENANCE, ...raw.maintenance };
    if (raw.branding) state.branding = { ...DEFAULT_BRANDING, ...raw.branding };
    if (raw.security) state.security = { ...DEFAULT_SECURITY, ...raw.security };
    if (Array.isArray(raw.diagnostics)) state.diagnostics = raw.diagnostics.slice(0, 300);
    if (Array.isArray(raw.backupMetas)) state.backupMetas = raw.backupMetas.slice(0, 40);
    if (raw.sectionUsageCounts && typeof raw.sectionUsageCounts === 'object') state.sectionUsageCounts = raw.sectionUsageCounts;
    if (raw.aiAccessConfig && typeof raw.aiAccessConfig === 'object') {
      state.aiAccessConfig = { ...DEFAULT_AI_ACCESS_CONFIG, ...raw.aiAccessConfig };
    }
    if (Array.isArray(raw.aiAccessAuditLogs)) {
      state.aiAccessAuditLogs = raw.aiAccessAuditLogs.slice(0, 400);
    }
    if (raw.userAiUsageLastAt && typeof raw.userAiUsageLastAt === 'object') {
      state.userAiUsageLastAt = raw.userAiUsageLastAt;
    }
    ensureRootSuperAdmin();
  } catch {
    ensureRootSuperAdmin();
  }
}

let writeTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(): void {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${ADMIN_STORE_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, ADMIN_STORE_PATH);
    } catch {
      // Ignore disk write issues
    }
  }, 150);
}

export function flushAdminStoreSync(): void {
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${ADMIN_STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, ADMIN_STORE_PATH);
  } catch {
    // Ignore
  }
}

loadAdminStore();

// Diagnostics Helper
export function pushDiagnosticLog(
  source: DiagnosticLogEntry['source'],
  severity: DiagnosticLogEntry['severity'],
  message: string,
  context?: string,
  stack?: string
): DiagnosticLogEntry {
  const entry: DiagnosticLogEntry = {
    id: `diag-${crypto.randomUUID().slice(0, 8)}`,
    source,
    severity,
    message: message.slice(0, 400),
    context: context?.slice(0, 600),
    stack: stack?.slice(0, 1200),
    resolved: false,
    createdAt: nowIso(),
  };
  state.diagnostics.unshift(entry);
  if (state.diagnostics.length > 300) state.diagnostics.length = 300;
  scheduleSave();
  return entry;
}

export function listDiagnostics(): DiagnosticLogEntry[] {
  return [...state.diagnostics];
}

export function resolveDiagnosticLog(
  id: string,
  actor: string,
  resolved = true
): DiagnosticLogEntry | null {
  const entry = state.diagnostics.find((d) => d.id === id);
  if (!entry) return null;
  entry.resolved = resolved;
  entry.resolvedAt = resolved ? nowIso() : undefined;
  entry.resolvedBy = resolved ? actor : undefined;
  scheduleSave();
  return { ...entry };
}

export function clearDiagnosticLogs(mode: 'RESOLVED' | 'ALL'): number {
  const before = state.diagnostics.length;
  if (mode === 'ALL') {
    state.diagnostics = [];
  } else {
    state.diagnostics = state.diagnostics.filter((d) => !d.resolved);
  }
  scheduleSave();
  return before - state.diagnostics.length;
}

// RBAC Staff & Authentication Helpers
export function authenticateAdminStaffPasscode(passcode: string): AdminStaffSummary | null {
  for (const staff of state.adminStaff) {
    if (staff.status !== 'ACTIVE' || !staff.passcodeHash) continue;
    if (verifyPasscodeHash(passcode, staff.passcodeHash)) {
      staff.lastLoginAt = nowIso();
      scheduleSave();
      const { passcodeHash: _h, ...summary } = staff;
      return summary;
    }
  }
  return null;
}

export function listAdminStaff(): AdminStaffSummary[] {
  return state.adminStaff.map(({ passcodeHash: _h, ...rest }) => rest);
}

export function getAdminStaffById(id: string): AdminStaffSummary | null {
  const found = state.adminStaff.find((s) => s.id === id);
  if (!found) return null;
  const { passcodeHash: _h, ...rest } = found;
  return rest;
}

export function upsertAdminStaff(input: {
  id?: string;
  name: string;
  email: string;
  role: AdminRoleId;
  permissions?: AdminPermissionKey[];
  status?: 'ACTIVE' | 'SUSPENDED';
  passcode?: string;
}): AdminStaffSummary {
  const existing = input.id ? state.adminStaff.find((s) => s.id === input.id) : undefined;
  const rolePerms =
    input.permissions && input.permissions.length > 0
      ? input.permissions
      : [...(ROLE_PERMISSION_PRESETS[input.role] || ROLE_PERMISSION_PRESETS.READ_ONLY_ANALYST)];

  if (existing) {
    existing.name = input.name.trim().slice(0, 80) || existing.name;
    existing.email = input.email.trim().slice(0, 160) || existing.email;
    existing.role = input.role;
    existing.permissions = rolePerms;
    if (input.status) existing.status = input.status;
    if (input.passcode && input.passcode.trim().length >= 4) {
      existing.passcodeHash = hashPasscode(input.passcode.trim());
      existing.passcodeConfigured = true;
    }
    scheduleSave();
    const { passcodeHash: _h, ...summary } = existing;
    return summary;
  }

  const created: AdminStaffRecord = {
    id: `adm-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim().slice(0, 80) || 'AH Staff',
    email: input.email.trim().slice(0, 160),
    role: input.role,
    permissions: rolePerms,
    status: input.status || 'ACTIVE',
    passcodeHash: input.passcode && input.passcode.trim().length >= 4 ? hashPasscode(input.passcode.trim()) : undefined,
    passcodeConfigured: Boolean(input.passcode && input.passcode.trim().length >= 4),
    createdAt: nowIso(),
  };
  state.adminStaff.push(created);
  scheduleSave();
  const { passcodeHash: _h, ...summary } = created;
  return summary;
}

export function deleteAdminStaff(id: string): boolean {
  if (id === 'adm-root-super') return false;
  const idx = state.adminStaff.findIndex((s) => s.id === id);
  if (idx === -1) return false;
  state.adminStaff.splice(idx, 1);
  scheduleSave();
  return true;
}

// Section Policies & LOCK AH Evaluation
export function listSectionPolicies(): TerminalSectionPolicy[] {
  return Object.values(state.sectionPolicies);
}

export function updateSectionPolicy(
  sectionId: string,
  patch: Partial<TerminalSectionPolicy>
): TerminalSectionPolicy | null {
  const cur = state.sectionPolicies[sectionId];
  if (!cur) return null;
  const updated: TerminalSectionPolicy = {
    ...cur,
    ...patch,
    sectionId: cur.sectionId,
    updatedAt: nowIso(),
  };
  state.sectionPolicies[sectionId] = updated;
  scheduleSave();
  return updated;
}

export function getOrInitUserOverride(traderId: string): UserAccessOverride {
  if (!state.userOverrides[traderId]) {
    state.userOverrides[traderId] = {
      traderId,
      fullAppAccess: false,
      fullAppExpiresAt: null,
      activePackageId: null,
      activePackageExpiresAt: null,
      suspended: false,
      sectionOverrides: {},
      updatedAt: nowIso(),
    };
  }
  return state.userOverrides[traderId];
}

export function listUserOverrides(): Record<string, UserAccessOverride> {
  return { ...state.userOverrides };
}

export function updateUserOverride(
  traderId: string,
  patch: Partial<UserAccessOverride>
): UserAccessOverride {
  const cur = getOrInitUserOverride(traderId);
  const updated: UserAccessOverride = {
    ...cur,
    ...patch,
    traderId,
    sectionOverrides: {
      ...cur.sectionOverrides,
      ...(patch.sectionOverrides || {}),
    },
    updatedAt: nowIso(),
  };
  state.userOverrides[traderId] = updated;
  scheduleSave();
  return updated;
}

export function setSectionGlobalDefaultMode(
  sectionId: string,
  defaultMode: SectionAccessDefaultMode
): TerminalSectionPolicy | null {
  const cur = state.sectionPolicies[sectionId];
  if (!cur) return null;
  const patch: Partial<TerminalSectionPolicy> =
    defaultMode === 'FREE_ALL'
      ? { mode: 'ACTIVE', requiredTier: 'FREE', paymentRequired: false }
      : defaultMode === 'PAID_ONLY'
      ? { mode: 'ACTIVE', requiredTier: 'PAID', paymentRequired: true }
      : { mode: 'HIDDEN', paymentRequired: false };
  return updateSectionPolicy(sectionId, patch);
}

export function setUserSectionOverride(
  traderId: string,
  sectionId: string,
  action: 'UNLOCK' | 'LOCK_AH' | 'HIDDEN' | 'CLEAR' | 'FREE' | 'PAID' | 'LOCKED'
): UserAccessOverride {
  const cur = getOrInitUserOverride(traderId);
  const nextMap = { ...cur.sectionOverrides };
  if (action === 'CLEAR') {
    delete nextMap[sectionId];
  } else if (action === 'FREE') {
    nextMap[sectionId] = 'UNLOCK';
  } else if (action === 'PAID' || action === 'LOCKED') {
    nextMap[sectionId] = 'LOCK_AH';
  } else {
    nextMap[sectionId] = action;
  }
  cur.sectionOverrides = nextMap;
  cur.updatedAt = nowIso();
  scheduleSave();
  return { ...cur };
}

function isFutureOrNull(iso?: string | null): boolean {
  if (!iso) return true;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms > Date.now();
}

export function isIpBlocked(ip: string): boolean {
  return state.security.blockedIps.includes(ip);
}

export function isTraderSuspended(traderId: string): { suspended: boolean; reason?: string } {
  const ov = state.userOverrides[traderId];
  if (ov?.suspended) {
    return { suspended: true, reason: ov.suspendReason || 'Account suspended by Administrator.' };
  }
  return { suspended: false };
}

/**
 * Exact 8-Tier Server-Side Access Evaluation Priority:
 * 1. Global Maintenance Mode
 * 2. Suspended / Banned User
 * 3. Full App Unlock (FULL AH TRADING ACCESS)
 * 4. Direct Admin User Override
 * 5. Approved Active Payment
 * 6. Active Paid Package
 * 7. Free / Trial / VIP Role Rule
 * 8. Global Terminal Section Setting + Fallback (LOCK AH)
 */
export function evaluateSectionAccess(params: {
  traderId: string;
  sectionId: string;
  isAdmin: boolean;
  vipMember?: VipMember | null;
}): SectionEvaluationResult {
  const { traderId, sectionId, isAdmin, vipMember } = params;
  const policy = state.sectionPolicies[sectionId] || {
    sectionId,
    label: sectionId,
    category: 'CORE' as const,
    mode: 'ACTIVE' as const,
    requiredTier: 'FREE' as const,
    lockMessage: state.branding.defaultLockMessage,
    priceUsd: state.branding.defaultUnlockPriceUsd,
    paymentRequired: false,
    showPreview: true,
    updatedAt: nowIso(),
  };

  const lockMessage = policy.lockMessage || state.branding.defaultLockMessage;
  const priceUsd = policy.priceUsd ?? state.branding.defaultUnlockPriceUsd;

  // Priority 1: Global Maintenance Mode (admins bypass if allowed)
  if (state.maintenance.enabled && !(isAdmin && state.maintenance.allowAdminBypass)) {
    return {
      sectionId,
      allowed: false,
      effectiveMode: 'MAINTENANCE',
      reason: 'MAINTENANCE_MODE',
      lockMessage: state.maintenance.message,
      priceUsd,
      paymentRequired: false,
      showPreview: false,
    };
  }

  // Priority 2: Suspended User (non-admin)
  const ov = state.userOverrides[traderId];
  if (!isAdmin && ov?.suspended) {
    return {
      sectionId,
      allowed: false,
      effectiveMode: 'LOCK_AH',
      reason: 'SUSPENDED',
      lockMessage: ov.suspendReason || 'Account access suspended by Administrator.',
      priceUsd,
      paymentRequired: false,
      showPreview: false,
    };
  }

  // Admin Console bypasses trader paywalls when user has admin role
  if (isAdmin) {
    return {
      sectionId,
      allowed: true,
      effectiveMode: 'ACTIVE',
      reason: 'GLOBAL_SECTION_ACTIVE',
      lockMessage,
      priceUsd,
      paymentRequired: policy.paymentRequired,
      showPreview: policy.showPreview,
    };
  }

  // Global HIDDEN check before unlocks (unless explicit user UNLOCK override)
  const userDirect = ov?.sectionOverrides?.[sectionId];
  if (userDirect === 'HIDDEN') {
    return {
      sectionId,
      allowed: false,
      effectiveMode: 'HIDDEN',
      reason: 'USER_OVERRIDE_HIDDEN',
      lockMessage,
      priceUsd,
      paymentRequired: false,
      showPreview: false,
    };
  }

  if (policy.mode === 'HIDDEN' && userDirect !== 'UNLOCK') {
    return {
      sectionId,
      allowed: false,
      effectiveMode: 'HIDDEN',
      reason: 'GLOBAL_SECTION_HIDDEN',
      lockMessage,
      priceUsd,
      paymentRequired: false,
      showPreview: false,
    };
  }

  if (policy.mode === 'MAINTENANCE' && userDirect !== 'UNLOCK') {
    return {
      sectionId,
      allowed: false,
      effectiveMode: 'MAINTENANCE',
      reason: 'GLOBAL_SECTION_MAINTENANCE',
      lockMessage: policy.lockMessage || 'This terminal module is temporarily under maintenance.',
      priceUsd,
      paymentRequired: false,
      showPreview: false,
    };
  }

  // Priority 3: FULL AH TRADING ACCESS
  if (ov?.fullAppAccess && isFutureOrNull(ov.fullAppExpiresAt)) {
    return {
      sectionId,
      allowed: true,
      effectiveMode: 'ACTIVE',
      reason: 'FULL_APP_ACCESS',
      lockMessage,
      priceUsd,
      paymentRequired: policy.paymentRequired,
      showPreview: policy.showPreview,
    };
  }

  // Priority 4: Direct Admin User Override
  if (userDirect === 'UNLOCK') {
    return {
      sectionId,
      allowed: true,
      effectiveMode: 'ACTIVE',
      reason: 'USER_OVERRIDE_UNLOCK',
      lockMessage,
      priceUsd,
      paymentRequired: policy.paymentRequired,
      showPreview: policy.showPreview,
    };
  }
  if (userDirect === 'LOCK_AH') {
    return {
      sectionId,
      allowed: false,
      effectiveMode: 'LOCK_AH',
      reason: 'USER_OVERRIDE_LOCK',
      lockMessage,
      priceUsd,
      paymentRequired: true,
      showPreview: policy.showPreview,
    };
  }

  // Priority 4.5: User Group Policies
  const traderGroups = state.userGroups.filter((g) => g.enabled && g.memberIds.includes(traderId));
  if (traderGroups.length > 0) {
    if (traderGroups.some((g) => g.lockedSections.includes(sectionId))) {
      return {
        sectionId,
        allowed: false,
        effectiveMode: 'LOCK_AH',
        reason: 'GROUP_LOCK',
        lockMessage,
        priceUsd,
        paymentRequired: true,
        showPreview: policy.showPreview,
      };
    }
    const groupUnlocks = traderGroups.some((g) => {
      if (g.grantsFullAccess || g.unlockedSections.includes(sectionId)) return true;
      if (g.assignedPackageId) {
        const pkg = state.packages.find((pk) => pk.id === g.assignedPackageId && pk.enabled);
        if (pkg && (pkg.grantsFullAccess || pkg.unlockedSections.includes(sectionId))) return true;
      }
      return false;
    });
    if (groupUnlocks) {
      return {
        sectionId,
        allowed: true,
        effectiveMode: 'ACTIVE',
        reason: 'GROUP_UNLOCK',
        lockMessage,
        priceUsd,
        paymentRequired: policy.paymentRequired,
        showPreview: policy.showPreview,
      };
    }
  }

  // Priority 5: Approved Active Payment
  const hasApprovedPayment = state.paymentRequests.some((p) => {
    if (p.traderId !== traderId || p.status !== 'APPROVED') return false;
    if (p.durationDays && p.reviewedAt) {
      const exp = Date.parse(p.reviewedAt) + p.durationDays * 86400_000;
      if (exp < Date.now()) return false;
    }
    if (p.targetType === 'FULL_APP') return true;
    if (p.targetType === 'SECTION' && p.targetId === sectionId) return true;
    if (p.targetType === 'PACKAGE') {
      const pkg = state.packages.find((pk) => pk.id === p.targetId);
      if (pkg && (pkg.grantsFullAccess || pkg.unlockedSections.includes(sectionId))) return true;
    }
    return false;
  });
  if (hasApprovedPayment) {
    return {
      sectionId,
      allowed: true,
      effectiveMode: 'ACTIVE',
      reason: 'APPROVED_PAYMENT',
      lockMessage,
      priceUsd,
      paymentRequired: policy.paymentRequired,
      showPreview: policy.showPreview,
    };
  }

  // Priority 6: Active Paid Package
  if (ov?.activePackageId && isFutureOrNull(ov.activePackageExpiresAt)) {
    const pkg = state.packages.find((pk) => pk.id === ov.activePackageId && pk.enabled);
    if (pkg && (pkg.grantsFullAccess || pkg.unlockedSections.includes(sectionId))) {
      return {
        sectionId,
        allowed: true,
        effectiveMode: 'ACTIVE',
        reason: 'ACTIVE_PACKAGE',
        lockMessage,
        priceUsd,
        paymentRequired: policy.paymentRequired,
        showPreview: policy.showPreview,
      };
    }
  }

  // Priority 7: Free / VIP Role Rule
  const vipActive = vipMember?.status === 'active' && (!vipMember.expiresAt || isFutureOrNull(vipMember.expiresAt));
  if (policy.mode === 'ACTIVE') {
    if (policy.requiredTier === 'FREE') {
      return {
        sectionId,
        allowed: true,
        effectiveMode: 'ACTIVE',
        reason: 'GLOBAL_SECTION_ACTIVE',
        lockMessage,
        priceUsd,
        paymentRequired: policy.paymentRequired,
        showPreview: policy.showPreview,
      };
    }
    if ((policy.requiredTier === 'VIP' || policy.requiredTier === 'PAID') && vipActive) {
      return {
        sectionId,
        allowed: true,
        effectiveMode: 'ACTIVE',
        reason: 'VIP_ROLE_RULE',
        lockMessage,
        priceUsd,
        paymentRequired: policy.paymentRequired,
        showPreview: policy.showPreview,
      };
    }
  }

  // Priority 8: Global LOCK AH Fallback
  return {
    sectionId,
    allowed: false,
    effectiveMode: 'LOCK_AH',
    reason: 'GLOBAL_SECTION_LOCK_AH',
    lockMessage,
    priceUsd,
    paymentRequired: policy.paymentRequired,
    showPreview: policy.showPreview,
  };
}

export function buildRuntimeAccessPolicy(params: {
  traderId: string;
  isAdmin: boolean;
  vipMember?: VipMember | null;
  baseInstruments: MarketInstrument[];
}): RuntimeTerminalAccessPolicy {
  const sections: Record<string, SectionEvaluationResult> = {};
  for (const s of Object.values(state.sectionPolicies)) {
    sections[s.sectionId] = evaluateSectionAccess({
      traderId: params.traderId,
      sectionId: s.sectionId,
      isAdmin: params.isAdmin,
      vipMember: params.vipMember,
    });
  }
  const ov = state.userOverrides[params.traderId];
  const mergedInstruments = getMergedInstrumentsForRuntime(params.baseInstruments);
  const fullAppAccess = Boolean(ov?.fullAppAccess && isFutureOrNull(ov?.fullAppExpiresAt));
  const hasLockAhUnlock = Boolean(
    params.isAdmin ||
    fullAppAccess ||
    params.vipMember?.status === 'active'
  );

  const publishedCustomIndicators: PublishedCustomIndicatorRuntime[] = state.customIndicators
    .filter(
      (ind) =>
        ind.enabled &&
        ind.published &&
        ind.status === 'COMPILED' &&
        ind.securityIssues.length === 0 &&
        Boolean(ind.compiledJs?.trim())
    )
    .map((ind) => {
      const lockedForUser = ind.accessTier === 'LOCK_AH' && !hasLockAhUnlock;
      return {
        id: ind.id,
        key: ind.key,
        name: ind.name,
        description: ind.description,
        placement: ind.placement,
        compiledJs: lockedForUser ? '' : ind.compiledJs,
        compiledUiJs: lockedForUser ? '' : ind.compiledUiJs,
        tailwindClasses: ind.tailwindClasses,
        paramsSchema: ind.paramsSchema,
        defaultParams: ind.defaultParams,
        defaultStyle: ind.defaultStyle,
        version: ind.version,
        accessTier: ind.accessTier,
        lockedForUser,
        updatedAt: ind.updatedAt,
      };
    });

  const publishedCustomTools: PublishedCustomToolRuntime[] = state.customTools
    .filter(
      (tool) =>
        tool.enabled &&
        tool.published &&
        tool.status === 'COMPILED' &&
        tool.securityIssues.length === 0 &&
        Boolean(tool.compiledJs?.trim())
    )
    .map((tool) => {
      const lockedForUser = tool.accessTier === 'LOCK_AH' && !hasLockAhUnlock;
      return {
        id: tool.id,
        key: tool.key,
        name: tool.name,
        description: tool.description,
        category: tool.category,
        requiredPoints: tool.requiredPoints,
        compiledJs: lockedForUser ? '' : tool.compiledJs,
        compiledUiJs: lockedForUser ? '' : tool.compiledUiJs,
        tailwindClasses: tool.tailwindClasses,
        defaultStyle: tool.defaultStyle,
        version: tool.version,
        accessTier: tool.accessTier,
        lockedForUser,
        updatedAt: tool.updatedAt,
      };
    });

  const aiAccess = evaluateUserAiAccess({
    traderId: params.traderId,
    isAdmin: params.isAdmin,
    vipMember: params.vipMember,
  });

  return {
    maintenance: { ...state.maintenance },
    branding: { ...state.branding },
    suspended: Boolean(!params.isAdmin && ov?.suspended),
    suspendReason: ov?.suspendReason,
    fullAppAccess,
    fullAppExpiresAt: ov?.fullAppExpiresAt || null,
    activePackageId: ov?.activePackageId && isFutureOrNull(ov?.activePackageExpiresAt) ? ov.activePackageId : null,
    sections,
    paymentMethods: state.paymentMethods.filter((m) => m.enabled).sort((a, b) => a.sortOrder - b.sortOrder),
    packages: state.packages.filter((p) => p.enabled).sort((a, b) => a.sortOrder - b.sortOrder),
    announcements: state.announcements.filter((a) => a.active && isFutureOrNull(a.expiresAt)),
    toolsAndIndicators: {
      ...state.toolsAndIndicators,
      builtInToolConfigs: {
        ...buildDefaultBuiltInToolConfigs(state.toolsAndIndicators.updatedAt || nowIso()),
        ...(state.toolsAndIndicators.builtInToolConfigs || {}),
      },
      builtInIndicatorOverrides: {
        ...(state.toolsAndIndicators.builtInIndicatorOverrides || {}),
      },
    },
    publishedCustomIndicators,
    publishedCustomTools,
    instruments: mergedInstruments.filter((i) => i.enabled),
    officialProfile: getOfficialAdminProfile(),
    featurePermissions: getEffectiveFeaturePermissions({
      traderId: params.traderId,
      isAdmin: params.isAdmin,
      vipMember: params.vipMember,
    }),
    activeFeatureLocks: listFeatureLocksForUser(params.traderId),
    aiAccess,
    aiAccessConfig: getAiAccessConfig(),
    serverTimeMs: Date.now(),
  };
}

// =========================================================================
// BACKEND AI ACCESS ENGINE & ADMIN LOCK AI SYSTEM
// =========================================================================

const aiDailyUsageMap = new Map<string, { dateKey: string; count: number; lastRequestMs: number }>();

function pushAiAuditLog(entry: Omit<AiAccessAuditEntry, 'id' | 'timestamp'>): AiAccessAuditEntry {
  const rec: AiAccessAuditEntry = {
    id: `aia-${crypto.randomUUID().slice(0, 8)}`,
    ...entry,
    timestamp: nowIso(),
  };
  state.aiAccessAuditLogs.unshift(rec);
  if (state.aiAccessAuditLogs.length > 400) state.aiAccessAuditLogs.length = 400;
  scheduleSave();
  return rec;
}

export function getAiAccessConfig(): AiAccessControlConfig {
  return { ...state.aiAccessConfig };
}

export function listAiAccessAuditLogs(limit = 100): AiAccessAuditEntry[] {
  return state.aiAccessAuditLogs.slice(0, Math.max(1, Math.min(400, limit)));
}

export function updateGlobalAiAccessConfig(
  patch: Partial<AiAccessControlConfig>,
  adminUserId: string,
  reason?: string
): AiAccessControlConfig {
  const prevMode = state.aiAccessConfig.globalMode;
  const nextMode: GlobalAiAccessMode =
    patch.globalMode && ['FREE_FOR_EVERYONE', 'PAID_SUBSCRIPTION_REQUIRED', 'LOCK_AI_FOR_EVERYONE'].includes(patch.globalMode)
      ? patch.globalMode
      : prevMode;

  state.aiAccessConfig = {
    ...state.aiAccessConfig,
    ...patch,
    globalMode: nextMode,
    lockBannerMessage:
      typeof patch.lockBannerMessage === 'string'
        ? patch.lockBannerMessage.trim().slice(0, 400) || DEFAULT_AI_ACCESS_CONFIG.lockBannerMessage
        : state.aiAccessConfig.lockBannerMessage,
    subscriptionPromptMessage:
      typeof patch.subscriptionPromptMessage === 'string'
        ? patch.subscriptionPromptMessage.trim().slice(0, 400) || DEFAULT_AI_ACCESS_CONFIG.subscriptionPromptMessage
        : state.aiAccessConfig.subscriptionPromptMessage,
    allowFreeTrial:
      typeof patch.allowFreeTrial === 'boolean'
        ? patch.allowFreeTrial
        : state.aiAccessConfig.allowFreeTrial,
    defaultTrialDays:
      typeof patch.defaultTrialDays === 'number' && Number.isFinite(patch.defaultTrialDays)
        ? Math.max(1, Math.min(90, Math.round(patch.defaultTrialDays)))
        : state.aiAccessConfig.defaultTrialDays,
    updatedAt: nowIso(),
    updatedBy: adminUserId,
  };
  pushAiAuditLog({
    adminUserId,
    previousAccess: prevMode,
    newAccess: state.aiAccessConfig.globalMode,
    action: 'GLOBAL_AI_POLICY_UPDATED',
    reason: reason?.trim() || `Global AI mode set to ${state.aiAccessConfig.globalMode}`,
    scope: 'GLOBAL',
  });
  scheduleSave();
  return getAiAccessConfig();
}

export function evaluateUserAiAccess(params: {
  traderId: string;
  isAdmin: boolean;
  vipMember?: VipMember | null;
}): UserAiEvaluationResult {
  const cfg = state.aiAccessConfig;
  const ov = state.userOverrides[params.traderId];
  const ent = ov?.aiEntitlement;
  const userMode: UserAiAccessMode = ent?.mode || 'DEFAULT';
  const lastAiUsageAt = state.userAiUsageLastAt[params.traderId] || null;
  const evaluatedAt = nowIso();

  if (params.isAdmin) {
    return {
      allowed: true,
      effectiveStatus: 'FREE_FOR_ALL',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'Admin session bypass active.',
      message: 'Admin AI access active.',
      requiresSubscription: false,
      isGlobalEmergencyLock: false,
      isLifetimeFree: true,
      expiresAt: null,
      planName: 'Admin Master Key',
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  if (ov?.suspended) {
    return {
      allowed: false,
      effectiveStatus: 'LOCKED',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'USER_SUSPENDED',
      message: ov.suspendReason || 'Account suspended by Administrator.',
      requiresSubscription: false,
      isGlobalEmergencyLock: false,
      isLifetimeFree: false,
      expiresAt: null,
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  if (cfg.globalMode === 'LOCK_AI_FOR_EVERYONE') {
    return {
      allowed: false,
      effectiveStatus: 'LOCKED',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'LOCK_AI_FOR_EVERYONE',
      message: cfg.lockBannerMessage || DEFAULT_AI_ACCESS_CONFIG.lockBannerMessage,
      requiresSubscription: false,
      isGlobalEmergencyLock: true,
      isLifetimeFree: false,
      expiresAt: null,
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  if (userMode === 'LOCK_AI' || userMode === 'REVOKED') {
    return {
      allowed: false,
      effectiveStatus: 'LOCKED',
      globalMode: cfg.globalMode,
      userMode,
      reason: userMode,
      message:
        ent?.reason?.trim() ||
        'Your AI access has been locked by the Administrator. Manual charts & drawing tools remain open.',
      requiresSubscription: true,
      isGlobalEmergencyLock: false,
      isLifetimeFree: false,
      expiresAt: null,
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  if (userMode === 'LIFETIME_FREE') {
    return {
      allowed: true,
      effectiveStatus: 'LIFETIME_FREE',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'LIFETIME_FREE',
      message: ent?.reason?.trim() || 'Lifetime complimentary AI access granted by Administrator.',
      requiresSubscription: false,
      isGlobalEmergencyLock: false,
      isLifetimeFree: true,
      expiresAt: null,
      planName: 'Lifetime Free AI',
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  if (userMode === 'TEMPORARY_FREE') {
    const tempValid = isFutureOrNull(ent?.temporaryFreeExpiresAt);
    if (tempValid) {
      return {
        allowed: true,
        effectiveStatus: 'TEMPORARY_FREE',
        globalMode: cfg.globalMode,
        userMode,
        reason: 'TEMPORARY_FREE',
        message: ent?.reason?.trim() || 'Temporary complimentary AI access active.',
        requiresSubscription: false,
        isGlobalEmergencyLock: false,
        isLifetimeFree: false,
        expiresAt: ent?.temporaryFreeExpiresAt || null,
        planName: 'Temporary Free AI',
        lastAiUsageAt,
        evaluatedAt,
      };
    }
  }

  // Check active paid AI entitlement, Full App access, AI package, or active VIP
  if (userMode === 'PAID_SUBSCRIPTION' && isFutureOrNull(ent?.paidExpiresAt)) {
    return {
      allowed: true,
      effectiveStatus: 'PAID_ACTIVE',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'PAID_SUBSCRIPTION',
      message: `Active AI subscription: ${ent?.paidPlanName || 'Pro AI Access'}.`,
      requiresSubscription: false,
      isGlobalEmergencyLock: false,
      isLifetimeFree: false,
      expiresAt: ent?.paidExpiresAt || null,
      planName: ent?.paidPlanName || 'AI Subscription',
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  const fullAppActive = Boolean(ov?.fullAppAccess && isFutureOrNull(ov?.fullAppExpiresAt));
  if (fullAppActive) {
    return {
      allowed: true,
      effectiveStatus: 'PAID_ACTIVE',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'FULL_APP_ACCESS',
      message: 'Full AH TRADING access unlocks all AI engines.',
      requiresSubscription: false,
      isGlobalEmergencyLock: false,
      isLifetimeFree: ov?.fullAppExpiresAt == null,
      expiresAt: ov?.fullAppExpiresAt || null,
      planName: 'Full Terminal Access',
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  if (ov?.activePackageId && isFutureOrNull(ov?.activePackageExpiresAt)) {
    const pkg = state.packages.find((p) => p.id === ov.activePackageId);
    const pkgIncludesAi = Boolean(pkg && (pkg.grantsFullAccess || pkg.includesAi !== false));
    if (pkg && pkgIncludesAi && pkg.id !== 'pkg_free') {
      return {
        allowed: true,
        effectiveStatus: 'PAID_ACTIVE',
        globalMode: cfg.globalMode,
        userMode,
        reason: 'ACTIVE_PACKAGE',
        message: `AI unlocked via ${pkg.name}.`,
        requiresSubscription: false,
        isGlobalEmergencyLock: false,
        isLifetimeFree: ov.activePackageExpiresAt == null,
        expiresAt: ov.activePackageExpiresAt || null,
        planName: pkg.name,
        lastAiUsageAt,
        evaluatedAt,
      };
    }
  }

  const vipActive =
    params.vipMember?.status === 'active' &&
    (!params.vipMember.expiresAt || isFutureOrNull(params.vipMember.expiresAt));
  if (vipActive) {
    return {
      allowed: true,
      effectiveStatus: 'PAID_ACTIVE',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'VIP_ACTIVE',
      message: `AI unlocked via active VIP membership (${params.vipMember?.plan || 'VIP'}).`,
      requiresSubscription: false,
      isGlobalEmergencyLock: false,
      isLifetimeFree: params.vipMember?.plan === 'LIFETIME_VIP',
      expiresAt: params.vipMember?.expiresAt || null,
      planName: params.vipMember?.plan || 'VIP Access',
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  // Expired user entitlement under PAID_SUBSCRIPTION_REQUIRED
  if (
    (userMode === 'TEMPORARY_FREE' || userMode === 'PAID_SUBSCRIPTION') &&
    cfg.globalMode === 'PAID_SUBSCRIPTION_REQUIRED'
  ) {
    const expiredAt = userMode === 'TEMPORARY_FREE' ? ent?.temporaryFreeExpiresAt : ent?.paidExpiresAt;
    return {
      allowed: false,
      effectiveStatus: 'EXPIRED',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'ENTITLEMENT_EXPIRED',
      message:
        'Your AI access period has expired. Please subscribe or submit payment verification to restore AI features.',
      requiresSubscription: true,
      isGlobalEmergencyLock: false,
      isLifetimeFree: false,
      expiresAt: expiredAt || null,
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  if (cfg.globalMode === 'FREE_FOR_EVERYONE') {
    return {
      allowed: true,
      effectiveStatus: 'FREE_FOR_ALL',
      globalMode: cfg.globalMode,
      userMode,
      reason: 'FREE_FOR_EVERYONE',
      message: 'AI Trading Engine is currently unlocked for all traders.',
      requiresSubscription: false,
      isGlobalEmergencyLock: false,
      isLifetimeFree: false,
      expiresAt: null,
      lastAiUsageAt,
      evaluatedAt,
    };
  }

  return {
    allowed: false,
    effectiveStatus: 'SUBSCRIPTION_REQUIRED',
    globalMode: cfg.globalMode,
    userMode,
    reason: 'PAID_SUBSCRIPTION_REQUIRED',
    message: cfg.subscriptionPromptMessage || DEFAULT_AI_ACCESS_CONFIG.subscriptionPromptMessage,
    requiresSubscription: true,
    isGlobalEmergencyLock: false,
    isLifetimeFree: false,
    expiresAt: null,
    lastAiUsageAt,
    evaluatedAt,
  };
}

export function updateUserAiEntitlement(input: {
  traderId: string;
  targetUid?: string | null;
  mode: UserAiAccessMode;
  temporaryFreeExpiresAt?: string | null;
  paidExpiresAt?: string | null;
  paidPlanId?: string | null;
  paidPlanName?: string | null;
  verifiedPaymentId?: string | null;
  reason?: string;
  adminUserId: string;
  scope?: AiAccessAuditEntry['scope'];
}): { entitlement: UserAiEntitlement; audit: AiAccessAuditEntry } {
  const ov = getOrInitUserOverride(input.traderId);
  const previousMode = ov.aiEntitlement?.mode || 'DEFAULT';
  const now = nowIso();
  const next: UserAiEntitlement = {
    mode: input.mode,
    temporaryFreeExpiresAt:
      input.mode === 'TEMPORARY_FREE'
        ? input.temporaryFreeExpiresAt || new Date(Date.now() + 7 * 86400_000).toISOString()
        : input.temporaryFreeExpiresAt ?? ov.aiEntitlement?.temporaryFreeExpiresAt ?? null,
    paidExpiresAt:
      input.mode === 'PAID_SUBSCRIPTION'
        ? input.paidExpiresAt ?? null
        : ov.aiEntitlement?.paidExpiresAt ?? null,
    paidPlanId: input.paidPlanId ?? ov.aiEntitlement?.paidPlanId ?? null,
    paidPlanName: input.paidPlanName ?? ov.aiEntitlement?.paidPlanName ?? null,
    verifiedPaymentId: input.verifiedPaymentId ?? ov.aiEntitlement?.verifiedPaymentId ?? null,
    reason: input.reason?.trim().slice(0, 300),
    updatedAt: now,
    updatedBy: input.adminUserId,
  };
  ov.aiEntitlement = next;
  ov.updatedAt = now;
  const audit = pushAiAuditLog({
    adminUserId: input.adminUserId,
    targetTraderId: input.traderId,
    targetUid: input.targetUid || null,
    previousAccess: previousMode,
    newAccess: input.mode,
    action: `USER_AI_${input.mode}`,
    reason: input.reason?.trim() || `Updated AI entitlement to ${input.mode}`,
    scope: input.scope || 'INDIVIDUAL',
  });
  scheduleSave();
  return { entitlement: { ...next }, audit };
}

/**
 * Checks AI cooldown and daily usage limit ONLY AFTER AI access is already confirmed allowed.
 * Denied users MUST never reach this function so their quota is never consumed.
 */
export function consumeAllowedAiQuota(params: {
  traderId: string;
  isAdmin: boolean;
}): { ok: true } | { ok: false; retryAfterSec: number; error: string } {
  if (params.isAdmin) {
    state.userAiUsageLastAt[params.traderId] = nowIso();
    scheduleSave();
    return { ok: true };
  }

  const nowMs = Date.now();
  const dateKey = new Date(nowMs).toISOString().slice(0, 10);
  const cooldownSec = Math.max(0, Number(state.toolsAndIndicators.aiCooldownSeconds) || 0);
  const dailyLimit = Math.max(1, Number(state.toolsAndIndicators.aiDailyLimitPerUser) || 100);

  const cur = aiDailyUsageMap.get(params.traderId);
  const record =
    cur && cur.dateKey === dateKey
      ? cur
      : { dateKey, count: 0, lastRequestMs: 0 };

  if (cooldownSec > 0 && record.lastRequestMs > 0) {
    const elapsedSec = (nowMs - record.lastRequestMs) / 1000;
    if (elapsedSec < cooldownSec) {
      const waitSec = Math.max(1, Math.ceil(cooldownSec - elapsedSec));
      return {
        ok: false,
        retryAfterSec: waitSec,
        error: `AI request cooldown active. Please wait ${waitSec}s before running another AI scan.`,
      };
    }
  }

  if (record.count >= dailyLimit) {
    return {
      ok: false,
      retryAfterSec: 3600,
      error: `Daily AI request limit reached (${dailyLimit}/${dailyLimit}). Contact Admin to raise limit.`,
    };
  }

  record.count += 1;
  record.lastRequestMs = nowMs;
  aiDailyUsageMap.set(params.traderId, record);
  state.userAiUsageLastAt[params.traderId] = new Date(nowMs).toISOString();
  scheduleSave();
  return { ok: true };
}

export function trackSectionUsage(sectionId: string): void {
  state.sectionUsageCounts[sectionId] = (state.sectionUsageCounts[sectionId] || 0) + 1;
  scheduleSave();
}

export function getSectionUsageCounts(): Record<string, number> {
  return { ...state.sectionUsageCounts };
}

// Payment Methods CRUD
export function listPaymentMethods(): PaymentMethodRecord[] {
  return [...state.paymentMethods].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function upsertPaymentMethod(
  input: Partial<PaymentMethodRecord> & { name: string; accountNumberOrId: string }
): PaymentMethodRecord {
  const existing = input.id ? state.paymentMethods.find((m) => m.id === input.id) : undefined;
  if (existing) {
    Object.assign(existing, {
      ...input,
      id: existing.id,
      updatedAt: nowIso(),
    });
    scheduleSave();
    return { ...existing };
  }
  const created: PaymentMethodRecord = {
    id: `pm-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim().slice(0, 80),
    type: input.type || 'CUSTOM',
    accountTitle: (input.accountTitle || 'AH TRADING').trim().slice(0, 80),
    accountNumberOrId: input.accountNumberOrId.trim().slice(0, 120),
    networkOrBank: (input.networkOrBank || input.name).trim().slice(0, 120),
    defaultAmountUsd: Number.isFinite(Number(input.defaultAmountUsd)) ? Number(input.defaultAmountUsd) : 10,
    instructions: (input.instructions || '').trim().slice(0, 1000),
    enabled: input.enabled !== false,
    sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : state.paymentMethods.length + 1,
    updatedAt: nowIso(),
  };
  state.paymentMethods.push(created);
  scheduleSave();
  return created;
}

export function deletePaymentMethod(id: string): boolean {
  const idx = state.paymentMethods.findIndex((m) => m.id === id);
  if (idx === -1) return false;
  state.paymentMethods.splice(idx, 1);
  scheduleSave();
  return true;
}

// Payment Requests (LOCK AH Manual Verification Workflow)
export function listPaymentRequests(traderId?: string): PaymentRequestRecord[] {
  const list = traderId
    ? state.paymentRequests.filter((r) => r.traderId === traderId)
    : state.paymentRequests;
  return [...list];
}

export function hasDuplicateTransactionId(txId: string): PaymentRequestRecord | undefined {
  const normalized = txId.trim().toLowerCase();
  return state.paymentRequests.find(
    (r) => r.transactionId.trim().toLowerCase() === normalized && r.status !== 'REJECTED'
  );
}

export function createPaymentRequest(input: {
  traderId: string;
  displayName: string;
  userEmail?: string;
  targetType: 'FULL_APP' | 'PACKAGE' | 'SECTION';
  targetId: string;
  targetLabel: string;
  methodId: string;
  methodName: string;
  amountUsd: number;
  transactionId: string;
  senderAccount?: string;
  proofImageUrl?: string;
  notes?: string;
  durationDays?: number | null;
}): { ok: true; record: PaymentRequestRecord } | { ok: false; status: number; error: string } {
  const txClean = input.transactionId.trim();
  if (txClean.length < 4) {
    return { ok: false, status: 400, error: 'Valid Transaction ID (min 4 characters) is required.' };
  }
  const dup = hasDuplicateTransactionId(txClean);
  if (dup) {
    return {
      ok: false,
      status: 409,
      error: `Duplicate Transaction ID detected (already ${dup.status} in request ${dup.id}).`,
    };
  }
  const record: PaymentRequestRecord = {
    id: `pay-${crypto.randomUUID().slice(0, 8)}`,
    traderId: input.traderId,
    displayName: input.displayName.slice(0, 80),
    userEmail: input.userEmail?.slice(0, 160),
    targetType: input.targetType,
    targetId: input.targetId.slice(0, 80),
    targetLabel: input.targetLabel.slice(0, 120),
    methodId: input.methodId.slice(0, 80),
    methodName: input.methodName.slice(0, 80),
    amountUsd: Math.max(0, Number(input.amountUsd) || 10),
    transactionId: txClean.slice(0, 120),
    senderAccount: input.senderAccount?.trim().slice(0, 120),
    proofImageUrl: input.proofImageUrl?.trim().slice(0, 500),
    notes: input.notes?.trim().slice(0, 800),
    status: 'PENDING',
    durationDays: input.durationDays ?? 30,
    createdAt: nowIso(),
  };
  state.paymentRequests.unshift(record);
  scheduleSave();
  return { ok: true, record };
}

export function reviewPaymentRequest(params: {
  id: string;
  decision: 'APPROVED' | 'REJECTED';
  reviewedBy: string;
  reviewReason?: string;
}): PaymentRequestRecord | null {
  const rec = state.paymentRequests.find((r) => r.id === params.id);
  if (!rec) return null;
  rec.status = params.decision;
  rec.reviewedBy = params.reviewedBy;
  rec.reviewReason = params.reviewReason?.trim().slice(0, 400);
  rec.reviewedAt = nowIso();

  if (params.decision === 'APPROVED') {
    const ov = getOrInitUserOverride(rec.traderId);
    const expIso =
      rec.durationDays && rec.durationDays > 0
        ? new Date(Date.now() + rec.durationDays * 86400_000).toISOString()
        : null;

    if (rec.targetType === 'FULL_APP') {
      ov.fullAppAccess = true;
      ov.fullAppExpiresAt = expIso;
      updateUserAiEntitlement({
        traderId: rec.traderId,
        mode: 'PAID_SUBSCRIPTION',
        paidExpiresAt: expIso,
        paidPlanId: 'FULL_APP',
        paidPlanName: rec.targetLabel || 'Full AH TRADING Access',
        verifiedPaymentId: rec.id,
        reason: `Auto-unlocked via approved payment ${rec.id}`,
        adminUserId: params.reviewedBy,
        scope: 'PAYMENT',
      });
    } else if (rec.targetType === 'PACKAGE') {
      const pkg = state.packages.find((p) => p.id === rec.targetId);
      ov.activePackageId = rec.targetId;
      ov.activePackageExpiresAt =
        pkg?.durationDays && pkg.durationDays > 0
          ? new Date(Date.now() + pkg.durationDays * 86400_000).toISOString()
          : expIso;
      if (pkg?.grantsFullAccess) {
        ov.fullAppAccess = true;
        ov.fullAppExpiresAt = ov.activePackageExpiresAt;
      }
      if (!pkg || pkg.grantsFullAccess || pkg.includesAi !== false) {
        updateUserAiEntitlement({
          traderId: rec.traderId,
          mode: 'PAID_SUBSCRIPTION',
          paidExpiresAt: ov.activePackageExpiresAt || null,
          paidPlanId: pkg?.id || rec.targetId,
          paidPlanName: pkg?.name || rec.targetLabel,
          verifiedPaymentId: rec.id,
          reason: `Auto-unlocked via approved package payment ${rec.id}`,
          adminUserId: params.reviewedBy,
          scope: 'PAYMENT',
        });
      }
    } else if (rec.targetType === 'SECTION') {
      ov.sectionOverrides[rec.targetId] = 'UNLOCK';
      if (['assistant', 'analysis', 'signals', 'ai_access'].includes(rec.targetId)) {
        updateUserAiEntitlement({
          traderId: rec.traderId,
          mode: 'PAID_SUBSCRIPTION',
          paidExpiresAt: expIso,
          paidPlanId: rec.targetId,
          paidPlanName: rec.targetLabel || 'AH AI Access',
          verifiedPaymentId: rec.id,
          reason: `Auto-unlocked AI access via approved payment ${rec.id}`,
          adminUserId: params.reviewedBy,
          scope: 'PAYMENT',
        });
      }
    }
    ov.updatedAt = nowIso();
  }
  scheduleSave();
  return { ...rec };
}

// Packages CRUD
export function listPackages(): SubscriptionPackageRecord[] {
  return [...state.packages].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function upsertPackage(
  input: Partial<SubscriptionPackageRecord> & { name: string }
): SubscriptionPackageRecord {
  const existing = input.id ? state.packages.find((p) => p.id === input.id) : undefined;
  if (existing) {
    Object.assign(existing, {
      ...input,
      id: existing.id,
      updatedAt: nowIso(),
    });
    scheduleSave();
    return { ...existing };
  }
  const created: SubscriptionPackageRecord = {
    id: `pkg-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim().slice(0, 80),
    slug: (input.slug || input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 60),
    description: (input.description || '').slice(0, 400),
    priceUsd: Math.max(0, Number(input.priceUsd) || 0),
    durationDays: input.durationDays === null ? null : Math.max(1, Number(input.durationDays) || 30),
    grantsFullAccess: Boolean(input.grantsFullAccess),
    unlockedSections: Array.isArray(input.unlockedSections) ? input.unlockedSections : [],
    badgeText: input.badgeText?.slice(0, 30),
    enabled: input.enabled !== false,
    featured: Boolean(input.featured),
    sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : state.packages.length + 1,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  state.packages.push(created);
  scheduleSave();
  return created;
}

export function deletePackage(id: string): boolean {
  const idx = state.packages.findIndex((p) => p.id === id);
  if (idx === -1) return false;
  state.packages.splice(idx, 1);
  scheduleSave();
  return true;
}

// Dynamic Crypto Coins & Forex Pairs merged with base INSTRUMENTS
export function getMergedInstrumentsForRuntime(baseInstruments: MarketInstrument[]): DynamicInstrumentConfig[] {
  const out: DynamicInstrumentConfig[] = [];
  const seen = new Set<string>();
  for (const base of baseInstruments) {
    seen.add(base.symbol);
    const ov = state.instrumentOverrides[base.symbol];
    out.push({
      symbol: base.symbol,
      name: ov?.name || base.name,
      category: ov?.category || base.category,
      decimals: ov?.decimals ?? base.decimals,
      contractSize: ov?.contractSize ?? base.contractSize,
      pipSize: ov?.pipSize ?? base.pipSize,
      providerLabel: ov?.providerLabel || base.providerLabel,
      logoUrl: ov?.logoUrl ?? base.logoUrl,
      baseCurrency: ov?.baseCurrency ?? base.baseCurrency,
      quoteCurrency: ov?.quoteCurrency ?? base.quoteCurrency,
      exchange: ov?.exchange ?? base.exchange,
      enabled: ov ? ov.enabled : true,
      featured: ov ? ov.featured : ['XAUUSD', 'BTCUSD', 'ETHUSD', 'EURUSD', 'US100'].includes(base.symbol),
      accessTier: ov?.accessTier || 'FREE',
      spreadNote: ov?.spreadNote,
      defaultTimeframe: ov?.defaultTimeframe || '1H',
      isCustom: false,
      updatedAt: ov?.updatedAt || nowIso(),
    });
  }
  for (const custom of state.customInstruments) {
    if (seen.has(custom.symbol)) continue;
    out.push({ ...custom, isCustom: true });
  }
  return out;
}

export function upsertDynamicInstrument(
  baseInstruments: MarketInstrument[],
  input: Partial<DynamicInstrumentConfig> & { symbol: string }
): DynamicInstrumentConfig {
  const sym = input.symbol.trim().toUpperCase().slice(0, 20);
  const base = baseInstruments.find((i) => i.symbol === sym);
  const nextLogoUrl =
    input.logoUrl === ''
      ? undefined
      : input.logoUrl !== undefined
      ? input.logoUrl.trim()
      : undefined;
  if (base) {
    const existing = state.instrumentOverrides[sym];
    const resolvedLogoUrl =
      input.logoUrl === '' ? undefined : nextLogoUrl !== undefined ? nextLogoUrl : (existing?.logoUrl ?? base.logoUrl);
    const merged: DynamicInstrumentConfig = {
      symbol: sym,
      name: input.name?.trim() || existing?.name || base.name,
      category: input.category || existing?.category || base.category,
      decimals: input.decimals ?? existing?.decimals ?? base.decimals,
      contractSize: input.contractSize ?? existing?.contractSize ?? base.contractSize,
      pipSize: input.pipSize ?? existing?.pipSize ?? base.pipSize,
      providerLabel: input.providerLabel?.trim() || existing?.providerLabel || base.providerLabel,
      logoUrl: resolvedLogoUrl,
      baseCurrency:
        input.baseCurrency !== undefined
          ? input.baseCurrency.trim().toUpperCase() || undefined
          : existing?.baseCurrency ?? base.baseCurrency,
      quoteCurrency:
        input.quoteCurrency !== undefined
          ? input.quoteCurrency.trim().toUpperCase() || undefined
          : existing?.quoteCurrency ?? base.quoteCurrency,
      exchange:
        input.exchange !== undefined
          ? input.exchange.trim() || undefined
          : existing?.exchange ?? base.exchange,
      enabled: input.enabled ?? existing?.enabled ?? true,
      featured: input.featured ?? existing?.featured ?? false,
      accessTier: input.accessTier || existing?.accessTier || 'FREE',
      spreadNote: input.spreadNote ?? existing?.spreadNote,
      defaultTimeframe: input.defaultTimeframe || existing?.defaultTimeframe || '1H',
      isCustom: false,
      updatedAt: nowIso(),
    };
    state.instrumentOverrides[sym] = merged;
    scheduleSave();
    return merged;
  }

  const idx = state.customInstruments.findIndex((c) => c.symbol === sym);
  const existingCustom = idx >= 0 ? state.customInstruments[idx] : undefined;
  const resolvedCustomLogo =
    input.logoUrl === '' ? undefined : nextLogoUrl !== undefined ? nextLogoUrl : existingCustom?.logoUrl;
  const next: DynamicInstrumentConfig = {
    symbol: sym,
    name: input.name?.trim() || existingCustom?.name || sym,
    category: input.category || existingCustom?.category || 'CRYPTO',
    decimals: Number.isFinite(Number(input.decimals))
      ? Number(input.decimals)
      : existingCustom?.decimals ?? 2,
    contractSize: Number.isFinite(Number(input.contractSize))
      ? Number(input.contractSize)
      : existingCustom?.contractSize ?? 1,
    pipSize: Number.isFinite(Number(input.pipSize))
      ? Number(input.pipSize)
      : existingCustom?.pipSize ?? 0.01,
    providerLabel: input.providerLabel?.trim() || existingCustom?.providerLabel || 'Custom Admin Pair',
    logoUrl: resolvedCustomLogo,
    baseCurrency:
      input.baseCurrency !== undefined
        ? input.baseCurrency.trim().toUpperCase() || undefined
        : existingCustom?.baseCurrency,
    quoteCurrency:
      input.quoteCurrency !== undefined
        ? input.quoteCurrency.trim().toUpperCase() || undefined
        : existingCustom?.quoteCurrency,
    exchange:
      input.exchange !== undefined
        ? input.exchange.trim() || undefined
        : existingCustom?.exchange,
    enabled: input.enabled !== undefined ? input.enabled !== false : existingCustom?.enabled ?? true,
    featured: input.featured !== undefined ? Boolean(input.featured) : Boolean(existingCustom?.featured),
    accessTier: input.accessTier || existingCustom?.accessTier || 'FREE',
    spreadNote: input.spreadNote ?? existingCustom?.spreadNote,
    defaultTimeframe: input.defaultTimeframe || existingCustom?.defaultTimeframe || '1H',
    isCustom: true,
    updatedAt: nowIso(),
  };
  if (idx >= 0) {
    state.customInstruments[idx] = next;
  } else {
    state.customInstruments.push(next);
  }
  scheduleSave();
  return next;
}

export function deleteCustomInstrument(symbol: string): boolean {
  const sym = symbol.trim().toUpperCase();
  const idx = state.customInstruments.findIndex((c) => c.symbol === sym);
  if (idx === -1) return false;
  state.customInstruments.splice(idx, 1);
  scheduleSave();
  return true;
}

// Isolated Server-Only Market Provider Credentials (.data/.provider_credentials.json, mode 0600, excluded from backup downloads)
interface StoredProviderCredentialEntry {
  apiKey?: string;
  apiSecret?: string;
  accountId?: string;
  environment?: 'practice' | 'live' | 'mainnet' | 'testnet';
  customBaseUrl?: string;
  updatedAt?: string;
}

const providerCredentialsMap = new Map<string, StoredProviderCredentialEntry>();

function maskCredSecret(raw?: string): string | undefined {
  const clean = (raw || '').trim();
  if (!clean) return undefined;
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 3)}••••${clean.slice(-4)}`;
}

function loadProviderCredentialsFromDisk(): void {
  try {
    if (!fs.existsSync(PROVIDER_CREDS_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(PROVIDER_CREDS_PATH, 'utf8')) as Record<string, StoredProviderCredentialEntry>;
    if (!raw || typeof raw !== 'object') return;
    for (const [id, entry] of Object.entries(raw)) {
      if (entry && typeof entry === 'object') {
        providerCredentialsMap.set(id, entry);
      }
    }
  } catch {
    // ignore corrupt credentials file
  }
}

function saveProviderCredentialsToDisk(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const obj: Record<string, StoredProviderCredentialEntry> = {};
    for (const [id, entry] of providerCredentialsMap.entries()) {
      obj[id] = entry;
    }
    const tmp = `${PROVIDER_CREDS_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, PROVIDER_CREDS_PATH);
  } catch {
    // ignore disk errors
  }
}

loadProviderCredentialsFromDisk();

export function getProviderRuntimeCredentials(id: string): {
  apiKey: string;
  apiSecret: string;
  accountId: string;
  environment: 'practice' | 'live' | 'mainnet' | 'testnet';
  customBaseUrl: string;
  enabled: boolean;
} {
  const stored = providerCredentialsMap.get(id);
  const cfg = state.providerConfigs.find((p) => p.id === id);
  const enabled = cfg ? cfg.enabled !== false : true;

  let envKey = '';
  let envSecret = '';
  let envAcct = '';
  let envMode: 'practice' | 'live' | 'mainnet' | 'testnet' = 'live';

  if (id === 'oanda_ws') {
    envKey = process.env.OANDA_API_TOKEN?.trim() || '';
    envAcct = process.env.OANDA_ACCOUNT_ID?.trim() || '';
    envMode = (process.env.OANDA_ENV || 'practice').toLowerCase() === 'live' ? 'live' : 'practice';
  } else if (id === 'binance_rest' || id === 'binance_ws') {
    envKey = process.env.BINANCE_API_KEY?.trim() || '';
    envSecret = process.env.BINANCE_API_SECRET?.trim() || '';
    envMode = 'mainnet';
  }

  return {
    apiKey: stored?.apiKey?.trim() || envKey,
    apiSecret: stored?.apiSecret?.trim() || envSecret,
    accountId: stored?.accountId?.trim() || envAcct,
    environment: stored?.environment || cfg?.environment || envMode,
    customBaseUrl: (stored?.customBaseUrl || cfg?.customBaseUrl || '').trim(),
    enabled,
  };
}

function enrichProviderConfigForAdmin(p: MarketProviderAdminConfig): MarketProviderAdminConfig {
  const stored = providerCredentialsMap.get(p.id);
  const envConfigured = Boolean(
    (p.id === 'oanda_ws' && process.env.OANDA_API_TOKEN?.trim()) ||
    ((p.id === 'binance_rest' || p.id === 'binance_ws') && process.env.BINANCE_API_KEY?.trim()) ||
    (p.requiresEnvKey && process.env[p.requiresEnvKey]?.trim())
  );
  return {
    ...p,
    environment: stored?.environment || p.environment,
    customBaseUrl: stored?.customBaseUrl || p.customBaseUrl,
    hasApiKey: Boolean(stored?.apiKey?.trim()),
    apiKeyMasked: maskCredSecret(stored?.apiKey),
    hasApiSecret: Boolean(stored?.apiSecret?.trim()),
    apiSecretMasked: maskCredSecret(stored?.apiSecret),
    hasAccountId: Boolean(stored?.accountId?.trim()),
    accountIdMasked: maskCredSecret(stored?.accountId),
    envConfigured,
  };
}

// Providers, Tools, Announcements, Broadcasts, Tickets, Maintenance, Branding, Security, Backups
export function listProviderConfigs(): MarketProviderAdminConfig[] {
  return [...state.providerConfigs]
    .sort((a, b) => a.priority - b.priority)
    .map(enrichProviderConfigForAdmin);
}

export function getProviderConfigById(id: string): MarketProviderAdminConfig | null {
  const item = state.providerConfigs.find((p) => p.id === id);
  return item ? enrichProviderConfigForAdmin(item) : null;
}

export function updateProviderConfig(
  id: string,
  patch: Partial<MarketProviderAdminConfig> & {
    apiKey?: string;
    apiSecret?: string;
    accountId?: string;
    clearCredentials?: boolean;
  }
): MarketProviderAdminConfig | null {
  const item = state.providerConfigs.find((p) => p.id === id);
  if (!item) return null;

  const {
    apiKey,
    apiSecret,
    accountId,
    clearCredentials,
    hasApiKey: _hk,
    apiKeyMasked: _akm,
    hasApiSecret: _hs,
    apiSecretMasked: _asm,
    hasAccountId: _ha,
    accountIdMasked: _acm,
    envConfigured: _ec,
    ...safeMetaPatch
  } = patch;

  if (typeof safeMetaPatch.name === 'string' && safeMetaPatch.name.trim()) {
    item.name = safeMetaPatch.name.trim().slice(0, 80);
  }
  if (safeMetaPatch.assetScope && ['CRYPTO', 'FOREX', 'GOLD', 'MACRO'].includes(safeMetaPatch.assetScope)) {
    item.assetScope = safeMetaPatch.assetScope;
  }
  if (typeof safeMetaPatch.enabled === 'boolean') item.enabled = safeMetaPatch.enabled;
  if (typeof safeMetaPatch.priority === 'number' && Number.isFinite(safeMetaPatch.priority)) {
    item.priority = Math.max(1, Math.min(20, Math.round(safeMetaPatch.priority)));
  }
  if (typeof safeMetaPatch.adminNote === 'string') {
    item.adminNote = safeMetaPatch.adminNote.slice(0, 300);
  }
  if (safeMetaPatch.environment && ['practice', 'live', 'mainnet', 'testnet'].includes(safeMetaPatch.environment)) {
    item.environment = safeMetaPatch.environment;
  }
  if (typeof safeMetaPatch.customBaseUrl === 'string') {
    item.customBaseUrl = safeMetaPatch.customBaseUrl.trim().slice(0, 240);
  }
  item.updatedAt = nowIso();

  const existingCred = providerCredentialsMap.get(id) || {};
  if (clearCredentials) {
    providerCredentialsMap.delete(id);
    saveProviderCredentialsToDisk();
  } else if (
    apiKey !== undefined ||
    apiSecret !== undefined ||
    accountId !== undefined ||
    safeMetaPatch.environment !== undefined ||
    safeMetaPatch.customBaseUrl !== undefined
  ) {
    const nextCred: StoredProviderCredentialEntry = {
      ...existingCred,
      updatedAt: nowIso(),
    };
    if (typeof apiKey === 'string' && apiKey.trim()) nextCred.apiKey = apiKey.trim();
    if (typeof apiSecret === 'string' && apiSecret.trim()) nextCred.apiSecret = apiSecret.trim();
    if (typeof accountId === 'string' && accountId.trim()) nextCred.accountId = accountId.trim();
    if (safeMetaPatch.environment) nextCred.environment = safeMetaPatch.environment;
    if (typeof safeMetaPatch.customBaseUrl === 'string') {
      nextCred.customBaseUrl = safeMetaPatch.customBaseUrl.trim();
    }
    providerCredentialsMap.set(id, nextCred);
    saveProviderCredentialsToDisk();
  }

  scheduleSave();
  return enrichProviderConfigForAdmin(item);
}

export function createCustomProvider(input: {
  id?: string;
  name: string;
  assetScope: MarketProviderAdminConfig['assetScope'];
  priority?: number;
  adminNote?: string;
  environment?: MarketProviderAdminConfig['environment'];
  customBaseUrl?: string;
  apiKey?: string;
  apiSecret?: string;
  accountId?: string;
}): MarketProviderAdminConfig {
  const cleanName = input.name.trim().slice(0, 80);
  const slug = (input.id || cleanName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || `prov_${crypto.randomUUID().slice(0, 6)}`;
  const uniqueId = state.providerConfigs.some((p) => p.id === slug)
    ? `${slug}_${crypto.randomUUID().slice(0, 4)}`
    : slug;
  const created: MarketProviderAdminConfig = {
    id: uniqueId,
    name: cleanName,
    assetScope: input.assetScope,
    enabled: true,
    priority: typeof input.priority === 'number' && Number.isFinite(input.priority) ? Math.max(1, Math.min(20, Math.round(input.priority))) : 2,
    adminNote: (input.adminNote || 'Custom market data endpoint').trim().slice(0, 300),
    isCustom: true,
    environment: input.environment || 'live',
    customBaseUrl: (input.customBaseUrl || '').trim().slice(0, 240),
    updatedAt: nowIso(),
  };
  state.providerConfigs.push(created);

  if (input.apiKey?.trim() || input.apiSecret?.trim() || input.accountId?.trim() || created.customBaseUrl) {
    providerCredentialsMap.set(uniqueId, {
      apiKey: input.apiKey?.trim() || undefined,
      apiSecret: input.apiSecret?.trim() || undefined,
      accountId: input.accountId?.trim() || undefined,
      environment: created.environment,
      customBaseUrl: created.customBaseUrl || undefined,
      updatedAt: nowIso(),
    });
    saveProviderCredentialsToDisk();
  }
  scheduleSave();
  return enrichProviderConfigForAdmin(created);
}

export function deleteCustomProvider(id: string): boolean {
  const idx = state.providerConfigs.findIndex((p) => p.id === id && p.isCustom);
  if (idx === -1) return false;
  state.providerConfigs.splice(idx, 1);
  providerCredentialsMap.delete(id);
  saveProviderCredentialsToDisk();
  scheduleSave();
  return true;
}

export function recordProviderTestStatus(
  id: string,
  ok: boolean,
  message: string
): MarketProviderAdminConfig | null {
  const item = state.providerConfigs.find((p) => p.id === id);
  if (!item) return null;
  item.lastTestedAt = nowIso();
  item.lastTestStatus = ok ? 'OK' : 'ERROR';
  item.lastTestMessage = message.slice(0, 220);
  item.updatedAt = nowIso();
  scheduleSave();
  return enrichProviderConfigForAdmin(item);
}

export function isValidRuntimeTimeframe(rawTf: string): boolean {
  const norm = normalizeTimeframeLabel(rawTf);
  return Boolean(norm);
}

export function getAllowedTimeframesSet(): Set<string> {
  const set = new Set<string>(ALL_TIMEFRAMES);
  for (const tf of state.toolsAndIndicators.enabledTimeframes || []) {
    const norm = normalizeTimeframeLabel(tf);
    if (norm) set.add(norm);
  }
  for (const c of state.toolsAndIndicators.customTimeframes || []) {
    if (c?.tf) set.add(c.tf);
  }
  return set;
}

export function addCustomTimeframe(
  rawTf: string,
  labelInput?: string
): { controls: TradingToolsAndIndicatorsControl; addedTf: string } {
  const norm = normalizeTimeframeLabel(rawTf);
  if (!norm) {
    throw new Error('Invalid timeframe format. Use formats like 2m, 10m, 45m, 3H, 6H, 8H, 12H, 2D, 3D.');
  }
  const existingCustom = state.toolsAndIndicators.customTimeframes || [];
  const enabledSet = new Set(state.toolsAndIndicators.enabledTimeframes || ALL_TIMEFRAMES);
  enabledSet.add(norm);

  if (!ALL_TIMEFRAMES.includes(norm) && !existingCustom.some((c) => c.tf === norm)) {
    existingCustom.push({
      tf: norm,
      label: (labelInput || norm).trim().slice(0, 24) || norm,
      seconds: parseTimeframeToSeconds(norm),
      createdAt: nowIso(),
    });
  }

  state.toolsAndIndicators = {
    ...state.toolsAndIndicators,
    enabledTimeframes: Array.from(enabledSet).sort(
      (a, b) => parseTimeframeToSeconds(a) - parseTimeframeToSeconds(b)
    ),
    customTimeframes: existingCustom.sort((a, b) => a.seconds - b.seconds),
    updatedAt: nowIso(),
  };
  scheduleSave();
  return { controls: getToolsAndIndicatorsControl(), addedTf: norm };
}

export function deleteCustomTimeframe(rawTf: string): {
  controls: TradingToolsAndIndicatorsControl;
  removed: boolean;
} {
  const norm = normalizeTimeframeLabel(rawTf) || rawTf.trim();
  if (ALL_TIMEFRAMES.includes(norm)) {
    return { controls: getToolsAndIndicatorsControl(), removed: false };
  }
  const prevCustom = state.toolsAndIndicators.customTimeframes || [];
  const nextCustom = prevCustom.filter((c) => c.tf !== norm);
  if (nextCustom.length === prevCustom.length) {
    return { controls: getToolsAndIndicatorsControl(), removed: false };
  }
  const nextEnabled = (state.toolsAndIndicators.enabledTimeframes || []).filter((t) => t !== norm);
  state.toolsAndIndicators = {
    ...state.toolsAndIndicators,
    enabledTimeframes: nextEnabled.length > 0 ? nextEnabled : [...ALL_TIMEFRAMES],
    customTimeframes: nextCustom,
    defaultTimeframe:
      state.toolsAndIndicators.defaultTimeframe === norm ? '1H' : state.toolsAndIndicators.defaultTimeframe,
    updatedAt: nowIso(),
  };
  scheduleSave();
  return { controls: getToolsAndIndicatorsControl(), removed: true };
}

export function getToolsAndIndicatorsControl(): TradingToolsAndIndicatorsControl {
  return {
    ...state.toolsAndIndicators,
    customTimeframes: [...(state.toolsAndIndicators.customTimeframes || [])],
    builtInToolConfigs: {
      ...buildDefaultBuiltInToolConfigs(state.toolsAndIndicators.updatedAt || nowIso()),
      ...(state.toolsAndIndicators.builtInToolConfigs || {}),
    },
    builtInIndicatorOverrides: {
      ...(state.toolsAndIndicators.builtInIndicatorOverrides || {}),
    },
  };
}

export function updateToolsAndIndicatorsControl(patch: Partial<TradingToolsAndIndicatorsControl>): TradingToolsAndIndicatorsControl {
  const nextBuiltInTools: Record<string, BuiltInTradingToolConfig> = {
    ...buildDefaultBuiltInToolConfigs(nowIso()),
    ...(state.toolsAndIndicators.builtInToolConfigs || {}),
    ...(patch.builtInToolConfigs || {}),
  };
  const nextBuiltInIndOverrides = {
    ...(state.toolsAndIndicators.builtInIndicatorOverrides || {}),
    ...(patch.builtInIndicatorOverrides || {}),
  };

  // Keep disabledTools / lockedTools arrays synchronized when builtInToolConfigs updates
  const disabledToolsSet = new Set(patch.disabledTools ?? state.toolsAndIndicators.disabledTools);
  const lockedToolsSet = new Set(patch.lockedTools ?? state.toolsAndIndicators.lockedTools);
  if (patch.builtInToolConfigs) {
    for (const cfg of Object.values(patch.builtInToolConfigs)) {
      if (cfg.enabled === false) disabledToolsSet.add(cfg.id);
      else disabledToolsSet.delete(cfg.id);
      if (cfg.accessTier === 'LOCK_AH') lockedToolsSet.add(cfg.id);
      else lockedToolsSet.delete(cfg.id);
    }
  }

  state.toolsAndIndicators = {
    ...state.toolsAndIndicators,
    ...patch,
    disabledTools: Array.from(disabledToolsSet),
    lockedTools: Array.from(lockedToolsSet),
    builtInToolConfigs: nextBuiltInTools,
    builtInIndicatorOverrides: nextBuiltInIndOverrides,
    updatedAt: nowIso(),
  };
  scheduleSave();
  return getToolsAndIndicatorsControl();
}

export function listAnnouncements(): AnnouncementRecord[] {
  return [...state.announcements];
}

export function upsertAnnouncement(
  input: Partial<AnnouncementRecord> & { title: string; message: string; createdBy: string }
): AnnouncementRecord {
  const existing = input.id ? state.announcements.find((a) => a.id === input.id) : undefined;
  const cleanImageUrl =
    input.imageUrl === ''
      ? undefined
      : typeof input.imageUrl === 'string' && input.imageUrl.trim()
      ? input.imageUrl.trim().slice(0, 300)
      : undefined;
  if (existing) {
    Object.assign(existing, {
      ...input,
      id: existing.id,
      ...(input.imageUrl !== undefined ? { imageUrl: cleanImageUrl } : {}),
    });
    scheduleSave();
    return { ...existing };
  }
  const created: AnnouncementRecord = {
    id: `ann-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim().slice(0, 120),
    message: input.message.trim().slice(0, 800),
    severity: input.severity || 'GOLD',
    targetAudience: input.targetAudience || 'ALL',
    placement: input.placement || 'TOP_BANNER',
    active: input.active !== false,
    ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
    ctaLabel: input.ctaLabel?.slice(0, 40),
    ctaSection: input.ctaSection?.slice(0, 40),
    expiresAt: input.expiresAt || null,
    createdAt: nowIso(),
    createdBy: input.createdBy,
  };
  state.announcements.unshift(created);
  scheduleSave();
  return created;
}

export function deleteAnnouncement(id: string): boolean {
  const idx = state.announcements.findIndex((a) => a.id === id);
  if (idx === -1) return false;
  state.announcements.splice(idx, 1);
  scheduleSave();
  return true;
}

export function listBroadcasts(): AdminBroadcastNotification[] {
  return [...state.broadcasts];
}

export function createBroadcast(input: Omit<AdminBroadcastNotification, 'id' | 'createdAt'>): AdminBroadcastNotification {
  const rec: AdminBroadcastNotification = {
    id: `bcast-${crypto.randomUUID().slice(0, 8)}`,
    ...input,
    title: input.title.trim().slice(0, 140),
    detail: input.detail.trim().slice(0, 1000),
    createdAt: nowIso(),
  };
  state.broadcasts.unshift(rec);
  if (state.broadcasts.length > 100) state.broadcasts.length = 100;
  scheduleSave();
  return rec;
}

export function listSupportTickets(traderId?: string): SupportTicketRecord[] {
  const list = traderId ? state.supportTickets.filter((t) => t.traderId === traderId) : state.supportTickets;
  return [...list];
}

export function createSupportTicket(input: {
  traderId: string;
  displayName: string;
  email?: string;
  subject: string;
  message: string;
  category?: SupportTicketRecord['category'];
}): SupportTicketRecord {
  const t: SupportTicketRecord = {
    id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
    traderId: input.traderId,
    displayName: input.displayName.slice(0, 80),
    email: input.email?.slice(0, 160),
    subject: input.subject.trim().slice(0, 140),
    message: input.message.trim().slice(0, 2000),
    category: input.category || 'GENERAL',
    status: 'OPEN',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  state.supportTickets.unshift(t);
  scheduleSave();
  return t;
}

export function updateSupportTicket(
  id: string,
  patch: Partial<Pick<SupportTicketRecord, 'status' | 'adminReply' | 'repliedBy'>>
): SupportTicketRecord | null {
  const t = state.supportTickets.find((x) => x.id === id);
  if (!t) return null;
  Object.assign(t, patch, { updatedAt: nowIso() });
  scheduleSave();
  return { ...t };
}

export function getMaintenanceConfig(): MaintenanceConfig {
  return { ...state.maintenance };
}

export function updateMaintenanceConfig(patch: Partial<MaintenanceConfig>, updatedBy: string): MaintenanceConfig {
  state.maintenance = {
    ...state.maintenance,
    ...patch,
    updatedBy,
    updatedAt: nowIso(),
  };
  scheduleSave();
  return { ...state.maintenance };
}

export function getBrandingSettings(): PlatformBrandingSettings {
  return { ...state.branding };
}

export function updateBrandingSettings(patch: Partial<PlatformBrandingSettings>): PlatformBrandingSettings {
  state.branding = {
    ...state.branding,
    ...patch,
    updatedAt: nowIso(),
  };
  scheduleSave();
  return { ...state.branding };
}

export function getSecurityPolicy(): SecurityPolicyConfig {
  return { ...state.security };
}

export function updateSecurityPolicy(patch: Partial<SecurityPolicyConfig>): SecurityPolicyConfig {
  state.security = {
    ...state.security,
    ...patch,
    blockedIps: Array.isArray(patch.blockedIps) ? patch.blockedIps.map((x) => x.trim()).filter(Boolean) : state.security.blockedIps,
    updatedAt: nowIso(),
  };
  scheduleSave();
  return { ...state.security };
}

// Backups & Snapshots
export interface BackupMediaManifestEntry {
  filename: string;
  sha256: string;
  sizeBytes: number;
}

export interface BackupMediaFileEntry extends BackupMediaManifestEntry {
  base64: string;
}

interface BackupBundlePayload {
  platform?: string;
  version?: number;
  backupType?: 'FULL' | 'INCREMENTAL';
  parentBackupId?: string | null;
  trigger?: 'MANUAL' | 'SCHEDULED' | 'PRE_RESTORE';
  createdAt?: string;
  createdBy?: string;
  label?: string;
  bundleSha256?: string;
  mediaManifest?: BackupMediaManifestEntry[];
  mediaFiles?: BackupMediaFileEntry[];
  mainStore?: Record<string, unknown>;
  adminCenter?: Partial<AdminCenterPersistedState>;
}

function collectCurrentUploadMedia(): BackupMediaFileEntry[] {
  ensureUploadsDir();
  try {
    const entries = fs.readdirSync(SHARED_UPLOADS_DIR, { withFileTypes: true });
    const files: BackupMediaFileEntry[] = [];
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const safeName = path.basename(ent.name);
      if (!safeName || safeName === '.' || safeName === '..' || safeName.startsWith('.')) continue;
      const fullPath = path.join(SHARED_UPLOADS_DIR, safeName);
      const buf = fs.readFileSync(fullPath);
      files.push({
        filename: safeName,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        sizeBytes: buf.length,
        base64: buf.toString('base64'),
      });
    }
    files.sort((a, b) => a.filename.localeCompare(b.filename));
    return files;
  } catch {
    return [];
  }
}

function computeBackupBundleSha256(payload: {
  backupType: 'FULL' | 'INCREMENTAL';
  parentBackupId: string | null;
  mainStore: unknown;
  adminCenter: unknown;
  mediaFiles: BackupMediaFileEntry[];
  mediaManifest: BackupMediaManifestEntry[];
}): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        backupType: payload.backupType,
        parentBackupId: payload.parentBackupId,
        mainStore: payload.mainStore ?? null,
        adminCenter: payload.adminCenter ?? null,
        mediaFiles: payload.mediaFiles,
        mediaManifest: payload.mediaManifest,
      })
    )
    .digest('hex');
}

function resolveBaselineMediaHashesFromSnapshot(snapshotId: string): Map<string, string> | null {
  const visited = new Set<string>();
  const map = new Map<string, string>();
  const chain: BackupBundlePayload[] = [];
  let cursor: string | null = snapshotId;

  while (cursor && !visited.has(cursor) && chain.length < 32) {
    visited.add(cursor);
    const raw = readBackupSnapshotFile(cursor);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as BackupBundlePayload;
      chain.push(parsed);
      cursor = parsed.backupType === 'INCREMENTAL' && parsed.parentBackupId ? parsed.parentBackupId : null;
    } catch {
      return null;
    }
  }
  if (chain.length === 0) return null;
  // Walk from oldest ancestor to newest
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const item = chain[i];
    if (Array.isArray(item.mediaFiles)) {
      for (const f of item.mediaFiles) {
        if (f?.filename && f?.sha256) {
          map.set(f.filename, f.sha256);
        }
      }
    }
  }
  return map;
}

export function listBackupMetas(): BackupSnapshotMeta[] {
  return [...state.backupMetas];
}

export function createAdminBackupSnapshot(params: {
  label: string;
  createdBy: string;
  mainStorePayload: unknown;
  counts: BackupSnapshotMeta['counts'];
  backupType?: 'FULL' | 'INCREMENTAL';
  trigger?: 'MANUAL' | 'SCHEDULED' | 'PRE_RESTORE';
}): BackupSnapshotMeta {
  flushAdminStoreSync();
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  const id = `snap-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const allMedia = collectCurrentUploadMedia();
  const fullManifest: BackupMediaManifestEntry[] = allMedia.map(({ filename, sha256, sizeBytes }) => ({
    filename,
    sha256,
    sizeBytes,
  }));

  let effectiveType: 'FULL' | 'INCREMENTAL' = params.backupType === 'INCREMENTAL' ? 'INCREMENTAL' : 'FULL';
  let parentBackupId: string | null = null;
  let storedMediaFiles: BackupMediaFileEntry[] = allMedia;

  if (effectiveType === 'INCREMENTAL') {
    const parentCandidate = state.backupMetas.find((b) => readBackupSnapshotFile(b.id) !== null);
    const baselineHashes = parentCandidate ? resolveBaselineMediaHashesFromSnapshot(parentCandidate.id) : null;
    if (parentCandidate && baselineHashes) {
      parentBackupId = parentCandidate.id;
      storedMediaFiles = allMedia.filter((f) => baselineHashes.get(f.filename) !== f.sha256);
    } else {
      effectiveType = 'FULL';
    }
  }

  const normalizedMainStore = JSON.parse(JSON.stringify(params.mainStorePayload ?? null));
  const normalizedAdminCenter = JSON.parse(JSON.stringify(state));
  const bundleSha256 = computeBackupBundleSha256({
    backupType: effectiveType,
    parentBackupId,
    mainStore: normalizedMainStore,
    adminCenter: normalizedAdminCenter,
    mediaFiles: storedMediaFiles,
    mediaManifest: fullManifest,
  });

  const bundle: BackupBundlePayload = {
    platform: 'AH TRADING',
    version: 3,
    backupType: effectiveType,
    parentBackupId,
    trigger: params.trigger || 'MANUAL',
    createdAt: nowIso(),
    createdBy: params.createdBy,
    label: params.label,
    bundleSha256,
    mediaManifest: fullManifest,
    mediaFiles: storedMediaFiles,
    mainStore: normalizedMainStore,
    adminCenter: normalizedAdminCenter,
  };
  const json = JSON.stringify(bundle, null, 2);
  const filePath = path.join(BACKUPS_DIR, `${id}.json`);
  fs.writeFileSync(filePath, json, { encoding: 'utf8', mode: 0o600 });
  const totalMediaBytes = allMedia.reduce((acc, f) => acc + f.sizeBytes, 0);
  const meta: BackupSnapshotMeta = {
    id,
    label: params.label.slice(0, 80),
    createdBy: params.createdBy,
    createdAt: bundle.createdAt!,
    sizeBytes: Buffer.byteLength(json, 'utf8'),
    backupType: effectiveType,
    parentBackupId,
    bundleSha256,
    mediaFilesCount: allMedia.length,
    mediaBytes: totalMediaBytes,
    trigger: params.trigger || 'MANUAL',
    counts: params.counts,
  };
  state.backupMetas.unshift(meta);
  if (state.backupMetas.length > 40) state.backupMetas.length = 40;
  flushAdminStoreSync();
  return meta;
}

export function readBackupSnapshotFile(id: string): string | null {
  const safeId = path.basename(id).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  const filePath = path.join(BACKUPS_DIR, `${safeId}.json`);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8');
}

export function verifyAndResolveBackupPayload(
  rawBundle: Record<string, unknown>,
  depth = 0,
  visited = new Set<string>()
): {
  mainStore: Record<string, unknown> | null;
  adminCenter: Partial<AdminCenterPersistedState> | null;
  resolvedMediaFiles: BackupMediaFileEntry[];
  verifiedChecksum: boolean;
} {
  if (depth > 32) {
    throw new Error('Incremental backup parent chain exceeded maximum depth.');
  }
  const bundle = rawBundle as BackupBundlePayload;
  const hasChecksum = typeof bundle.bundleSha256 === 'string' && bundle.bundleSha256.length === 64;
  const mediaFiles = Array.isArray(bundle.mediaFiles) ? bundle.mediaFiles : [];
  const mediaManifest = Array.isArray(bundle.mediaManifest) ? bundle.mediaManifest : [];
  const backupType: 'FULL' | 'INCREMENTAL' = bundle.backupType === 'INCREMENTAL' ? 'INCREMENTAL' : 'FULL';
  const parentBackupId = typeof bundle.parentBackupId === 'string' ? bundle.parentBackupId : null;

  if (hasChecksum) {
    const expected = computeBackupBundleSha256({
      backupType,
      parentBackupId,
      mainStore: bundle.mainStore ?? null,
      adminCenter: bundle.adminCenter ?? null,
      mediaFiles,
      mediaManifest,
    });
    if (expected !== bundle.bundleSha256) {
      throw new Error('Backup integrity verification failed: SHA-256 checksum mismatch.');
    }
  }

  for (const file of mediaFiles) {
    if (!file || typeof file.filename !== 'string' || typeof file.base64 !== 'string') {
      throw new Error('Backup contains malformed media file entry.');
    }
    const buf = Buffer.from(file.base64, 'base64');
    if (file.sha256) {
      const actualHash = crypto.createHash('sha256').update(buf).digest('hex');
      if (actualHash !== file.sha256) {
        throw new Error(`Backup media integrity mismatch for file ${path.basename(file.filename)}.`);
      }
    }
  }

  const mergedMedia = new Map<string, BackupMediaFileEntry>();
  if (backupType === 'INCREMENTAL' && parentBackupId) {
    if (visited.has(parentBackupId)) {
      throw new Error('Circular parent reference detected in incremental backup chain.');
    }
    visited.add(parentBackupId);
    const parentRaw = readBackupSnapshotFile(parentBackupId);
    if (!parentRaw) {
      throw new Error(`Missing parent backup (${parentBackupId}) required for incremental restore.`);
    }
    const parentParsed = JSON.parse(parentRaw) as Record<string, unknown>;
    const resolvedParent = verifyAndResolveBackupPayload(parentParsed, depth + 1, visited);
    for (const f of resolvedParent.resolvedMediaFiles) {
      mergedMedia.set(f.filename, f);
    }
  }

  for (const f of mediaFiles) {
    const safeName = path.basename(f.filename);
    if (!safeName || safeName === '.' || safeName === '..') continue;
    mergedMedia.set(safeName, { ...f, filename: safeName });
  }

  // If manifest lists specific files for this point-in-time snapshot, restrict to manifest files when available
  let finalMedia = Array.from(mergedMedia.values());
  if (mediaManifest.length > 0) {
    const wanted = new Set(mediaManifest.map((m) => path.basename(m.filename)));
    finalMedia = finalMedia.filter((f) => wanted.has(f.filename));
  }

  return {
    mainStore: bundle.mainStore && typeof bundle.mainStore === 'object' ? bundle.mainStore : null,
    adminCenter: bundle.adminCenter && typeof bundle.adminCenter === 'object' ? bundle.adminCenter : null,
    resolvedMediaFiles: finalMedia,
    verifiedChecksum: hasChecksum,
  };
}

export function restoreMediaFilesFromResolvedBackup(mediaFiles: BackupMediaFileEntry[]): number {
  ensureUploadsDir();
  let restoredCount = 0;
  for (const file of mediaFiles) {
    const safeName = path.basename(file.filename).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!safeName || safeName === '.' || safeName === '..' || safeName.startsWith('.')) continue;
    const destPath = path.resolve(SHARED_UPLOADS_DIR, safeName);
    if (!destPath.startsWith(SHARED_UPLOADS_DIR + path.sep)) continue;
    const buf = Buffer.from(file.base64, 'base64');
    if (file.sha256) {
      const actualHash = crypto.createHash('sha256').update(buf).digest('hex');
      if (actualHash !== file.sha256) {
        throw new Error(`Media checksum failed while writing ${safeName}`);
      }
    }
    const tmpPath = `${destPath}.restore.tmp`;
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, destPath);
    restoredCount += 1;
  }
  return restoredCount;
}

export function ensureScheduledDailyBackup(params: {
  mainStorePayloadProvider: () => unknown;
  countsProvider: () => BackupSnapshotMeta['counts'];
}): BackupSnapshotMeta | null {
  try {
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const latest = state.backupMetas.find(
      (b) => (b.trigger === 'SCHEDULED' || b.backupType === 'FULL') && readBackupSnapshotFile(b.id) !== null
    );
    const latestMs = latest ? Date.parse(latest.createdAt) : 0;
    if (latest && Number.isFinite(latestMs) && Date.now() - latestMs < ONE_DAY_MS) {
      return null;
    }
    return createAdminBackupSnapshot({
      label: `Auto Daily Backup ${new Date().toISOString().slice(0, 10)}`,
      createdBy: 'SYSTEM_SCHEDULER',
      mainStorePayload: params.mainStorePayloadProvider(),
      counts: params.countsProvider(),
      backupType: 'FULL',
      trigger: 'SCHEDULED',
    });
  } catch {
    return null;
  }
}

export function restoreAdminCenterFromSnapshotJson(parsed: { adminCenter?: Partial<AdminCenterPersistedState> }): boolean {
  if (!parsed?.adminCenter || typeof parsed.adminCenter !== 'object') return false;
  const preservedMetas = [...state.backupMetas];
  const ac = parsed.adminCenter;
  if (ac.sectionPolicies) state.sectionPolicies = ac.sectionPolicies;
  if (Array.isArray(ac.paymentMethods) && ac.paymentMethods.length > 0) state.paymentMethods = ac.paymentMethods;
  if (Array.isArray(ac.paymentRequests)) state.paymentRequests = ac.paymentRequests;
  if (Array.isArray(ac.packages) && ac.packages.length > 0) state.packages = ac.packages;
  if (ac.userOverrides) state.userOverrides = ac.userOverrides;
  if (Array.isArray(ac.userGroups)) state.userGroups = ac.userGroups;
  if (ac.instrumentOverrides) state.instrumentOverrides = ac.instrumentOverrides;
  if (Array.isArray(ac.customInstruments)) state.customInstruments = ac.customInstruments;
  if (Array.isArray(ac.providerConfigs)) state.providerConfigs = ac.providerConfigs;
  if (ac.toolsAndIndicators) state.toolsAndIndicators = ac.toolsAndIndicators;
  if (Array.isArray(ac.customIndicators)) state.customIndicators = ac.customIndicators;
  if (Array.isArray(ac.customTools)) state.customTools = ac.customTools;
  if (Array.isArray(ac.announcements)) state.announcements = ac.announcements;
  if (Array.isArray(ac.syncedAnnouncements)) state.syncedAnnouncements = ac.syncedAnnouncements;
  if (ac.featureLocks && typeof ac.featureLocks === 'object') state.featureLocks = ac.featureLocks;
  if (ac.aiAccessConfig) state.aiAccessConfig = { ...DEFAULT_AI_ACCESS_CONFIG, ...ac.aiAccessConfig };
  if (Array.isArray(ac.aiAccessAuditLogs)) state.aiAccessAuditLogs = ac.aiAccessAuditLogs;
  if (ac.userAiUsageLastAt && typeof ac.userAiUsageLastAt === 'object') state.userAiUsageLastAt = ac.userAiUsageLastAt;
  if (ac.maintenance) state.maintenance = ac.maintenance;
  if (ac.branding) state.branding = ac.branding;
  if (ac.security) state.security = ac.security;

  // Preserve pre-restore & newly created backup metadata so rollback snapshots stay listed
  const seen = new Set<string>();
  const combinedMetas: BackupSnapshotMeta[] = [];
  for (const m of [...preservedMetas, ...(Array.isArray(ac.backupMetas) ? ac.backupMetas : [])]) {
    if (m && m.id && !seen.has(m.id)) {
      seen.add(m.id);
      combinedMetas.push(m);
    }
  }
  combinedMetas.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  state.backupMetas = combinedMetas.slice(0, 40);

  flushAdminStoreSync();
  return true;
}

export function getAdminStoreDiskSizeBytes(): number {
  try {
    const a = fs.existsSync(ADMIN_STORE_PATH) ? fs.statSync(ADMIN_STORE_PATH).size : 0;
    const m = fs.existsSync(path.join(DATA_DIR, 'store.json')) ? fs.statSync(path.join(DATA_DIR, 'store.json')).size : 0;
    return a + m;
  } catch {
    return 0;
  }
}

// User Groups CRUD
export function listUserGroups(): UserGroupRecord[] {
  return [...state.userGroups];
}

export function getGroupNamesForTrader(traderId: string): string[] {
  return state.userGroups
    .filter((g) => g.memberIds.includes(traderId))
    .map((g) => g.name);
}

export function upsertUserGroup(input: Partial<UserGroupRecord> & { name: string }): UserGroupRecord {
  const existing = input.id ? state.userGroups.find((g) => g.id === input.id) : undefined;
  const now = nowIso();
  if (existing) {
    existing.name = input.name.trim().slice(0, 60) || existing.name;
    if (typeof input.description === 'string') existing.description = input.description.trim().slice(0, 240);
    if (Array.isArray(input.memberIds)) {
      existing.memberIds = Array.from(new Set(input.memberIds.map((x) => String(x).trim()).filter(Boolean)));
    }
    if (typeof input.grantsFullAccess === 'boolean') existing.grantsFullAccess = input.grantsFullAccess;
    if (input.assignedPackageId !== undefined) existing.assignedPackageId = input.assignedPackageId || null;
    if (Array.isArray(input.unlockedSections)) existing.unlockedSections = input.unlockedSections.map(String);
    if (Array.isArray(input.lockedSections)) existing.lockedSections = input.lockedSections.map(String);
    if (typeof input.enabled === 'boolean') existing.enabled = input.enabled;
    existing.updatedAt = now;
    scheduleSave();
    return { ...existing };
  }
  const created: UserGroupRecord = {
    id: `grp-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim().slice(0, 60),
    description: typeof input.description === 'string' ? input.description.trim().slice(0, 240) : '',
    memberIds: Array.isArray(input.memberIds)
      ? Array.from(new Set(input.memberIds.map((x) => String(x).trim()).filter(Boolean)))
      : [],
    grantsFullAccess: Boolean(input.grantsFullAccess),
    assignedPackageId: input.assignedPackageId || null,
    unlockedSections: Array.isArray(input.unlockedSections) ? input.unlockedSections.map(String) : [],
    lockedSections: Array.isArray(input.lockedSections) ? input.lockedSections.map(String) : [],
    enabled: input.enabled !== false,
    createdAt: now,
    updatedAt: now,
  };
  state.userGroups.unshift(created);
  scheduleSave();
  return { ...created };
}

export function deleteUserGroup(id: string): boolean {
  const idx = state.userGroups.findIndex((g) => g.id === id);
  if (idx === -1) return false;
  state.userGroups.splice(idx, 1);
  scheduleSave();
  return true;
}

// Isolated Admin Panel Remember Sessions (kept strictly separate from trader sessions & backups)
const ADMIN_SESSIONS_PATH = path.join(DATA_DIR, '.admin_sessions.json');
interface AdminRememberSessionRecord {
  tokenHash: string;
  adminUserId: string;
  displayName: string;
  email: string;
  adminRole: AdminRoleId;
  permissions: AdminPermissionKey[];
  expiresAt: number;
  createdAt: string;
}
const adminRememberSessions = new Map<string, AdminRememberSessionRecord>();

function loadAdminRememberSessions(): void {
  try {
    if (!fs.existsSync(ADMIN_SESSIONS_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(ADMIN_SESSIONS_PATH, 'utf8')) as AdminRememberSessionRecord[];
    if (Array.isArray(raw)) {
      const now = Date.now();
      for (const rec of raw) {
        if (rec?.tokenHash && rec.expiresAt > now) {
          adminRememberSessions.set(rec.tokenHash, rec);
        }
      }
    }
  } catch {
    // Ignore unreadable cache
  }
}

function saveAdminRememberSessions(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const now = Date.now();
    const list = Array.from(adminRememberSessions.values()).filter((r) => r.expiresAt > now);
    fs.writeFileSync(ADMIN_SESSIONS_PATH, JSON.stringify(list), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Ignore disk write failure
  }
}

loadAdminRememberSessions();

export function issueAdminRememberToken(input: {
  adminUserId: string;
  displayName: string;
  email: string;
  adminRole: AdminRoleId;
  permissions: AdminPermissionKey[];
  ttlMs?: number;
}): string {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  adminRememberSessions.set(tokenHash, {
    tokenHash,
    adminUserId: input.adminUserId,
    displayName: input.displayName,
    email: input.email,
    adminRole: input.adminRole,
    permissions: [...input.permissions],
    expiresAt: Date.now() + (input.ttlMs ?? 7 * 24 * 60 * 60 * 1000),
    createdAt: nowIso(),
  });
  saveAdminRememberSessions();
  return rawToken;
}

export function verifyAndRotateAdminRememberToken(rawToken: string): {
  adminUserId: string;
  displayName: string;
  email: string;
  adminRole: AdminRoleId;
  permissions: AdminPermissionKey[];
  newRawToken: string;
} | null {
  if (!rawToken || rawToken.length < 16) return null;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const existing = adminRememberSessions.get(tokenHash);
  if (!existing) return null;
  adminRememberSessions.delete(tokenHash);
  if (existing.expiresAt <= Date.now()) {
    saveAdminRememberSessions();
    return null;
  }

  // Re-verify active status from staff directory when not root
  if (existing.adminUserId !== 'adm-root-super') {
    const staff = getAdminStaffById(existing.adminUserId);
    if (!staff || staff.status !== 'ACTIVE') {
      saveAdminRememberSessions();
      return null;
    }
    existing.adminRole = staff.role;
    existing.permissions = [...staff.permissions];
    existing.displayName = staff.name;
    existing.email = staff.email;
  }

  const newRawToken = issueAdminRememberToken({
    adminUserId: existing.adminUserId,
    displayName: existing.displayName,
    email: existing.email,
    adminRole: existing.adminRole,
    permissions: existing.permissions,
  });

  return {
    adminUserId: existing.adminUserId,
    displayName: existing.displayName,
    email: existing.email,
    adminRole: existing.adminRole,
    permissions: existing.permissions,
    newRawToken,
  };
}

export function revokeAdminRememberToken(rawToken: string): boolean {
  if (!rawToken) return false;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const removed = adminRememberSessions.delete(tokenHash);
  if (removed) saveAdminRememberSessions();
  return removed;
}

// =========================================================================
// CUSTOM INDICATORS CRUD & VERSION CONTROL (Module 19)
// =========================================================================

function slugifyKey(raw: string, prefix: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return base || `${prefix}_${Date.now().toString(36)}`;
}

export function listCustomIndicators(): CustomIndicatorRecord[] {
  return [...state.customIndicators].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getCustomIndicatorById(id: string): CustomIndicatorRecord | null {
  return state.customIndicators.find((i) => i.id === id) || null;
}

export function upsertCustomIndicator(input: {
  id?: string;
  key?: string;
  name: string;
  description?: string;
  placement?: 'OVERLAY' | 'PANE';
  tsSource: string;
  reactSource: string;
  tailwindClasses?: string;
  compiledJs?: string;
  compiledUiJs?: string;
  paramsSchema?: IndicatorParamSchemaItem[];
  defaultParams?: Record<string, number | boolean | string>;
  defaultStyle?: Partial<IndicatorStyleConfig>;
  enabled?: boolean;
  published?: boolean;
  accessTier?: 'FREE' | 'LOCK_AH';
  lastCompileDiagnostics?: CodeDiagnosticItem[];
  securityIssues?: string[];
  lastTestedAt?: string;
  lastTestSummary?: string;
  actor: string;
  versionNote?: string;
}): CustomIndicatorRecord {
  const now = nowIso();
  const existing = input.id ? state.customIndicators.find((i) => i.id === input.id) : undefined;
  const compiledOk =
    Boolean(input.compiledJs?.trim()) &&
    Boolean(input.compiledUiJs?.trim()) &&
    (input.securityIssues?.length ?? 0) === 0 &&
    !(input.lastCompileDiagnostics || []).some((d) => d.severity === 'error');

  if (input.published && !compiledOk) {
    throw new Error('Cannot publish indicator without clean TypeScript, React, and Security validation.');
  }

  const normalizedStyle: IndicatorStyleConfig = {
    ...DEFAULT_GOLDEN_STYLE,
    ...(existing?.defaultStyle || {}),
    ...(input.defaultStyle || {}),
    color: input.defaultStyle?.color || existing?.defaultStyle?.color || '#D4AF37',
  };

  if (existing) {
    const codeChanged =
      existing.tsSource !== input.tsSource ||
      existing.reactSource !== input.reactSource ||
      existing.compiledJs !== (input.compiledJs ?? existing.compiledJs);

    const nextVersion = codeChanged ? existing.version + 1 : existing.version;
    const nextHistory = codeChanged
      ? [
          {
            version: existing.version,
            savedAt: existing.updatedAt,
            savedBy: input.actor,
            note: input.versionNote || `v${existing.version} snapshot before v${nextVersion}`,
            tsSource: existing.tsSource,
            reactSource: existing.reactSource,
            tailwindClasses: existing.tailwindClasses,
            compiledJs: existing.compiledJs,
            compiledUiJs: existing.compiledUiJs,
            paramsSchema: existing.paramsSchema,
            defaultParams: existing.defaultParams,
            defaultStyle: existing.defaultStyle,
          },
          ...existing.versionHistory,
        ].slice(0, 20)
      : existing.versionHistory;

    const nextEnabled = input.enabled !== undefined ? input.enabled : existing.enabled;
    const nextStatus: CustomIndicatorRecord['status'] = !nextEnabled
      ? 'DISABLED'
      : compiledOk
      ? 'COMPILED'
      : (input.lastCompileDiagnostics || []).some((d) => d.severity === 'error')
      ? 'ERROR'
      : 'DRAFT';

    Object.assign(existing, {
      name: input.name.trim().slice(0, 80) || existing.name,
      description: (input.description ?? existing.description).trim().slice(0, 500),
      placement: input.placement || existing.placement,
      tsSource: input.tsSource,
      reactSource: input.reactSource,
      tailwindClasses: input.tailwindClasses ?? existing.tailwindClasses,
      compiledJs: compiledOk ? input.compiledJs || '' : codeChanged ? '' : existing.compiledJs,
      compiledUiJs: compiledOk ? input.compiledUiJs || '' : codeChanged ? '' : existing.compiledUiJs,
      paramsSchema: Array.isArray(input.paramsSchema) ? input.paramsSchema : existing.paramsSchema,
      defaultParams: input.defaultParams || existing.defaultParams,
      defaultStyle: normalizedStyle,
      version: nextVersion,
      versionHistory: nextHistory,
      status: nextStatus,
      enabled: nextEnabled,
      published: input.published !== undefined ? (compiledOk && input.published) : (compiledOk ? existing.published : false),
      accessTier: input.accessTier || existing.accessTier,
      lastCompileDiagnostics: input.lastCompileDiagnostics ?? existing.lastCompileDiagnostics,
      securityIssues: input.securityIssues ?? existing.securityIssues,
      ...(compiledOk ? { lastCompiledAt: now } : {}),
      ...(input.lastTestedAt ? { lastTestedAt: input.lastTestedAt } : {}),
      ...(input.lastTestSummary ? { lastTestSummary: input.lastTestSummary } : {}),
      updatedAt: now,
    });
    scheduleSave();
    return { ...existing };
  }

  let keyBase = slugifyKey(input.key || input.name, 'ah_ind');
  if (state.customIndicators.some((i) => i.key === keyBase)) {
    keyBase = `${keyBase}_${crypto.randomUUID().slice(0, 4)}`;
  }

  const created: CustomIndicatorRecord = {
    id: `cind-${crypto.randomUUID().slice(0, 10)}`,
    key: keyBase,
    name: input.name.trim().slice(0, 80) || 'Untitled Indicator',
    description: (input.description || '').trim().slice(0, 500),
    placement: input.placement || 'OVERLAY',
    tsSource: input.tsSource,
    reactSource: input.reactSource,
    tailwindClasses: input.tailwindClasses || '',
    compiledJs: compiledOk ? input.compiledJs || '' : '',
    compiledUiJs: compiledOk ? input.compiledUiJs || '' : '',
    paramsSchema: Array.isArray(input.paramsSchema) ? input.paramsSchema : [],
    defaultParams: input.defaultParams || {},
    defaultStyle: normalizedStyle,
    version: 1,
    versionHistory: [],
    status: input.enabled === false ? 'DISABLED' : compiledOk ? 'COMPILED' : 'DRAFT',
    enabled: input.enabled !== false,
    published: Boolean(compiledOk && input.published),
    accessTier: input.accessTier || 'FREE',
    lastCompileDiagnostics: input.lastCompileDiagnostics || [],
    securityIssues: input.securityIssues || [],
    ...(compiledOk ? { lastCompiledAt: now } : {}),
    ...(input.lastTestedAt ? { lastTestedAt: input.lastTestedAt } : {}),
    ...(input.lastTestSummary ? { lastTestSummary: input.lastTestSummary } : {}),
    createdAt: now,
    updatedAt: now,
  };
  state.customIndicators.unshift(created);
  scheduleSave();
  return { ...created };
}

export function patchCustomIndicatorMeta(
  id: string,
  patch: Partial<Pick<CustomIndicatorRecord, 'enabled' | 'published' | 'accessTier' | 'name' | 'description' | 'defaultStyle' | 'defaultParams' | 'paramsSchema' | 'lastTestedAt' | 'lastTestSummary'>>
): CustomIndicatorRecord | null {
  const existing = state.customIndicators.find((i) => i.id === id);
  if (!existing) return null;
  if (
    patch.published === true &&
    (!existing.compiledJs?.trim() ||
      !existing.compiledUiJs?.trim() ||
      existing.securityIssues.length > 0 ||
      existing.status === 'ERROR')
  ) {
    throw new Error('Indicator must pass TypeScript compilation and security checks before publishing.');
  }
  const nextEnabled = patch.enabled !== undefined ? patch.enabled : existing.enabled;
  Object.assign(existing, {
    ...patch,
    defaultStyle: patch.defaultStyle
      ? { ...existing.defaultStyle, ...patch.defaultStyle }
      : existing.defaultStyle,
    status: !nextEnabled
      ? 'DISABLED'
      : existing.compiledJs?.trim() && existing.securityIssues.length === 0
      ? 'COMPILED'
      : 'DRAFT',
    published:
      nextEnabled === false
        ? existing.published
        : patch.published !== undefined
        ? patch.published
        : existing.published,
    updatedAt: nowIso(),
  });
  scheduleSave();
  return { ...existing };
}

export function duplicateCustomIndicator(id: string): CustomIndicatorRecord | null {
  const src = state.customIndicators.find((i) => i.id === id);
  if (!src) return null;
  const now = nowIso();
  const copy: CustomIndicatorRecord = {
    ...JSON.parse(JSON.stringify(src)),
    id: `cind-${crypto.randomUUID().slice(0, 10)}`,
    key: `${src.key}_copy_${crypto.randomUUID().slice(0, 4)}`,
    name: `${src.name} (Copy)`,
    published: false,
    version: 1,
    versionHistory: [],
    createdAt: now,
    updatedAt: now,
  };
  state.customIndicators.unshift(copy);
  scheduleSave();
  return { ...copy };
}

export function rollbackCustomIndicatorVersion(
  id: string,
  targetVersion: number,
  actor: string
): CustomIndicatorRecord | null {
  const existing = state.customIndicators.find((i) => i.id === id);
  if (!existing) return null;
  const snap = existing.versionHistory.find((v) => v.version === targetVersion);
  if (!snap) return null;

  const now = nowIso();
  const nextVer = existing.version + 1;
  const archiveCurrent = {
    version: existing.version,
    savedAt: existing.updatedAt,
    savedBy: actor,
    note: `Backup before rollback to v${targetVersion}`,
    tsSource: existing.tsSource,
    reactSource: existing.reactSource,
    tailwindClasses: existing.tailwindClasses,
    compiledJs: existing.compiledJs,
    compiledUiJs: existing.compiledUiJs,
    paramsSchema: existing.paramsSchema,
    defaultParams: existing.defaultParams,
    defaultStyle: existing.defaultStyle,
  };

  Object.assign(existing, {
    tsSource: snap.tsSource,
    reactSource: snap.reactSource,
    tailwindClasses: snap.tailwindClasses,
    compiledJs: snap.compiledJs,
    compiledUiJs: snap.compiledUiJs,
    paramsSchema: snap.paramsSchema,
    defaultParams: snap.defaultParams,
    defaultStyle: snap.defaultStyle,
    version: nextVer,
    versionHistory: [archiveCurrent, ...existing.versionHistory].slice(0, 20),
    status: snap.compiledJs ? 'COMPILED' : 'DRAFT',
    lastCompileDiagnostics: [],
    securityIssues: [],
    updatedAt: now,
  });
  scheduleSave();
  return { ...existing };
}

export function deleteCustomIndicator(id: string): boolean {
  const before = state.customIndicators.length;
  state.customIndicators = state.customIndicators.filter((i) => i.id !== id);
  const removed = state.customIndicators.length < before;
  if (removed) scheduleSave();
  return removed;
}

// =========================================================================
// CUSTOM TRADING TOOLS CRUD & VERSION CONTROL (Module 20)
// =========================================================================

export function listCustomTradingTools(): CustomTradingToolRecord[] {
  return [...state.customTools].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getCustomTradingToolById(id: string): CustomTradingToolRecord | null {
  return state.customTools.find((t) => t.id === id) || null;
}

export function upsertCustomTradingTool(input: {
  id?: string;
  key?: string;
  name: string;
  description?: string;
  category?: CustomTradingToolRecord['category'];
  requiredPoints?: 1 | 2 | 3;
  tsSource: string;
  reactSource: string;
  tailwindClasses?: string;
  compiledJs?: string;
  compiledUiJs?: string;
  defaultStyle?: Partial<TradingToolStyleDefaultAdmin>;
  enabled?: boolean;
  published?: boolean;
  accessTier?: 'FREE' | 'LOCK_AH';
  lastCompileDiagnostics?: CodeDiagnosticItem[];
  securityIssues?: string[];
  lastTestedAt?: string;
  lastTestSummary?: string;
  actor: string;
  versionNote?: string;
}): CustomTradingToolRecord {
  const now = nowIso();
  const existing = input.id ? state.customTools.find((t) => t.id === input.id) : undefined;
  const compiledOk =
    Boolean(input.compiledJs?.trim()) &&
    Boolean(input.compiledUiJs?.trim()) &&
    (input.securityIssues?.length ?? 0) === 0 &&
    !(input.lastCompileDiagnostics || []).some((d) => d.severity === 'error');

  if (input.published && !compiledOk) {
    throw new Error('Cannot publish trading tool without clean TypeScript, React, and Security validation.');
  }

  const normalizedStyle: TradingToolStyleDefaultAdmin = {
    ...DEFAULT_GOLDEN_TOOL_STYLE,
    ...(existing?.defaultStyle || {}),
    ...(input.defaultStyle || {}),
    color: input.defaultStyle?.color || existing?.defaultStyle?.color || '#D4AF37',
  };

  if (existing) {
    const codeChanged =
      existing.tsSource !== input.tsSource ||
      existing.reactSource !== input.reactSource ||
      existing.compiledJs !== (input.compiledJs ?? existing.compiledJs);

    const nextVersion = codeChanged ? existing.version + 1 : existing.version;
    const nextHistory = codeChanged
      ? [
          {
            version: existing.version,
            savedAt: existing.updatedAt,
            savedBy: input.actor,
            note: input.versionNote || `v${existing.version} snapshot before v${nextVersion}`,
            tsSource: existing.tsSource,
            reactSource: existing.reactSource,
            tailwindClasses: existing.tailwindClasses,
            compiledJs: existing.compiledJs,
            compiledUiJs: existing.compiledUiJs,
            defaultStyle: existing.defaultStyle,
          },
          ...existing.versionHistory,
        ].slice(0, 20)
      : existing.versionHistory;

    const nextEnabled = input.enabled !== undefined ? input.enabled : existing.enabled;
    const nextStatus: CustomTradingToolRecord['status'] = !nextEnabled
      ? 'DISABLED'
      : compiledOk
      ? 'COMPILED'
      : (input.lastCompileDiagnostics || []).some((d) => d.severity === 'error')
      ? 'ERROR'
      : 'DRAFT';

    Object.assign(existing, {
      name: input.name.trim().slice(0, 80) || existing.name,
      description: (input.description ?? existing.description).trim().slice(0, 500),
      category: input.category || existing.category,
      requiredPoints: input.requiredPoints || existing.requiredPoints,
      tsSource: input.tsSource,
      reactSource: input.reactSource,
      tailwindClasses: input.tailwindClasses ?? existing.tailwindClasses,
      compiledJs: compiledOk ? input.compiledJs || '' : codeChanged ? '' : existing.compiledJs,
      compiledUiJs: compiledOk ? input.compiledUiJs || '' : codeChanged ? '' : existing.compiledUiJs,
      defaultStyle: normalizedStyle,
      version: nextVersion,
      versionHistory: nextHistory,
      status: nextStatus,
      enabled: nextEnabled,
      published: input.published !== undefined ? (compiledOk && input.published) : (compiledOk ? existing.published : false),
      accessTier: input.accessTier || existing.accessTier,
      lastCompileDiagnostics: input.lastCompileDiagnostics ?? existing.lastCompileDiagnostics,
      securityIssues: input.securityIssues ?? existing.securityIssues,
      ...(compiledOk ? { lastCompiledAt: now } : {}),
      ...(input.lastTestedAt ? { lastTestedAt: input.lastTestedAt } : {}),
      ...(input.lastTestSummary ? { lastTestSummary: input.lastTestSummary } : {}),
      updatedAt: now,
    });
    scheduleSave();
    return { ...existing };
  }

  let keyBase = slugifyKey(input.key || input.name, 'ctool');
  if (state.customTools.some((t) => t.key === keyBase)) {
    keyBase = `${keyBase}_${crypto.randomUUID().slice(0, 4)}`;
  }

  const created: CustomTradingToolRecord = {
    id: `ctool-${crypto.randomUUID().slice(0, 10)}`,
    key: keyBase,
    name: input.name.trim().slice(0, 80) || 'Untitled Trading Tool',
    description: (input.description || '').trim().slice(0, 500),
    category: input.category || 'CUSTOM',
    requiredPoints: input.requiredPoints || 2,
    tsSource: input.tsSource,
    reactSource: input.reactSource,
    tailwindClasses: input.tailwindClasses || '',
    compiledJs: compiledOk ? input.compiledJs || '' : '',
    compiledUiJs: compiledOk ? input.compiledUiJs || '' : '',
    defaultStyle: normalizedStyle,
    version: 1,
    versionHistory: [],
    status: input.enabled === false ? 'DISABLED' : compiledOk ? 'COMPILED' : 'DRAFT',
    enabled: input.enabled !== false,
    published: Boolean(compiledOk && input.published),
    accessTier: input.accessTier || 'FREE',
    lastCompileDiagnostics: input.lastCompileDiagnostics || [],
    securityIssues: input.securityIssues || [],
    ...(compiledOk ? { lastCompiledAt: now } : {}),
    ...(input.lastTestedAt ? { lastTestedAt: input.lastTestedAt } : {}),
    ...(input.lastTestSummary ? { lastTestSummary: input.lastTestSummary } : {}),
    createdAt: now,
    updatedAt: now,
  };
  state.customTools.unshift(created);
  scheduleSave();
  return { ...created };
}

export function patchCustomTradingToolMeta(
  id: string,
  patch: Partial<Pick<CustomTradingToolRecord, 'enabled' | 'published' | 'accessTier' | 'name' | 'description' | 'defaultStyle' | 'category' | 'requiredPoints'>>
): CustomTradingToolRecord | null {
  const existing = state.customTools.find((t) => t.id === id);
  if (!existing) return null;
  if (
    patch.published === true &&
    (!existing.compiledJs?.trim() ||
      !existing.compiledUiJs?.trim() ||
      existing.securityIssues.length > 0 ||
      existing.status === 'ERROR')
  ) {
    throw new Error('Trading tool must pass TypeScript compilation and security checks before publishing.');
  }
  const nextEnabled = patch.enabled !== undefined ? patch.enabled : existing.enabled;
  Object.assign(existing, {
    ...patch,
    defaultStyle: patch.defaultStyle
      ? { ...existing.defaultStyle, ...patch.defaultStyle }
      : existing.defaultStyle,
    status: !nextEnabled
      ? 'DISABLED'
      : existing.compiledJs?.trim() && existing.securityIssues.length === 0
      ? 'COMPILED'
      : 'DRAFT',
    published:
      nextEnabled === false
        ? existing.published
        : patch.published !== undefined
        ? patch.published
        : existing.published,
    updatedAt: nowIso(),
  });
  scheduleSave();
  return { ...existing };
}

export function duplicateCustomTradingTool(id: string): CustomTradingToolRecord | null {
  const src = state.customTools.find((t) => t.id === id);
  if (!src) return null;
  const now = nowIso();
  const copy: CustomTradingToolRecord = {
    ...JSON.parse(JSON.stringify(src)),
    id: `ctool-${crypto.randomUUID().slice(0, 10)}`,
    key: `${src.key}_copy_${crypto.randomUUID().slice(0, 4)}`,
    name: `${src.name} (Copy)`,
    published: false,
    version: 1,
    versionHistory: [],
    createdAt: now,
    updatedAt: now,
  };
  state.customTools.unshift(copy);
  scheduleSave();
  return { ...copy };
}

export function rollbackCustomTradingToolVersion(
  id: string,
  targetVersion: number,
  actor: string
): CustomTradingToolRecord | null {
  const existing = state.customTools.find((t) => t.id === id);
  if (!existing) return null;
  const snap = existing.versionHistory.find((v) => v.version === targetVersion);
  if (!snap) return null;
  const now = nowIso();
  const nextVer = existing.version + 1;
  const archiveCurrent = {
    version: existing.version,
    savedAt: existing.updatedAt,
    savedBy: actor,
    note: `Backup before rollback to v${targetVersion}`,
    tsSource: existing.tsSource,
    reactSource: existing.reactSource,
    tailwindClasses: existing.tailwindClasses,
    compiledJs: existing.compiledJs,
    compiledUiJs: existing.compiledUiJs,
    defaultStyle: existing.defaultStyle,
  };
  Object.assign(existing, {
    tsSource: snap.tsSource,
    reactSource: snap.reactSource,
    tailwindClasses: snap.tailwindClasses,
    compiledJs: snap.compiledJs,
    compiledUiJs: snap.compiledUiJs,
    defaultStyle: snap.defaultStyle,
    version: nextVer,
    versionHistory: [archiveCurrent, ...existing.versionHistory].slice(0, 20),
    status: snap.compiledJs ? 'COMPILED' : 'DRAFT',
    lastCompileDiagnostics: [],
    securityIssues: [],
    updatedAt: now,
  });
  scheduleSave();
  return { ...existing };
}

export function deleteCustomTradingTool(id: string): boolean {
  const before = state.customTools.length;
  state.customTools = state.customTools.filter((t) => t.id !== id);
  const removed = state.customTools.length < before;
  if (removed) scheduleSave();
  return removed;
}

// ==========================================
// TRACK 3: GRANULAR FEATURE LOCKS & SYNCED GLOBAL ANNOUNCEMENTS
// ==========================================

const ALL_FEATURE_TARGETS: FeatureLockTarget[] = [
  'profileEdit',
  'profileAvatar',
  'profileDisplayName',
  'tradersPost',
  'tradersComment',
  'tradersLike',
  'tradersImageUpload',
  'tradersImageDownload',
];

function pruneExpiredFeatureLocksForUser(traderId: string): FeatureLockRule[] {
  const list = state.featureLocks[traderId] || [];
  const now = Date.now();
  const active = list.filter((r) => {
    if (r.mode === 'PERM_LOCK') return true;
    if (!r.expiresAt) return true;
    const ms = Date.parse(r.expiresAt);
    return Number.isFinite(ms) && ms > now;
  });
  if (active.length !== list.length) {
    if (active.length === 0) delete state.featureLocks[traderId];
    else state.featureLocks[traderId] = active;
    scheduleSave();
  }
  return active;
}

export function listFeatureLocksForUser(traderId: string): FeatureLockRule[] {
  return pruneExpiredFeatureLocksForUser(traderId).map((r) => ({ ...r }));
}

export function setFeatureLock(input: {
  traderId: string;
  feature: FeatureLockTarget;
  mode: FeatureLockMode;
  reason: string;
  expiresAt?: string | null;
  lockedBy: string;
}): { previousRule: FeatureLockRule | null; rule: FeatureLockRule } {
  const list = pruneExpiredFeatureLocksForUser(input.traderId);
  const idx = list.findIndex((r) => r.feature === input.feature);
  const previousRule = idx !== -1 ? { ...list[idx] } : null;
  const now = nowIso();
  const rule: FeatureLockRule = {
    id: previousRule?.id || `flk-${crypto.randomUUID().slice(0, 8)}`,
    traderId: input.traderId,
    feature: input.feature,
    mode: input.mode,
    reason: input.reason.trim().slice(0, 300) || `Locked (${input.mode}) by Administrator.`,
    expiresAt: input.mode === 'TEMP_LOCK' ? (input.expiresAt || new Date(Date.now() + 24 * 3600_000).toISOString()) : null,
    lockedBy: input.lockedBy,
    createdAt: previousRule?.createdAt || now,
    updatedAt: now,
  };
  const next = list.filter((r) => r.feature !== input.feature);
  next.unshift(rule);
  state.featureLocks[input.traderId] = next;
  scheduleSave();
  return { previousRule, rule: { ...rule } };
}

export function removeFeatureLock(traderId: string, feature: FeatureLockTarget): FeatureLockRule | null {
  const list = pruneExpiredFeatureLocksForUser(traderId);
  const idx = list.findIndex((r) => r.feature === feature);
  if (idx === -1) return null;
  const [removed] = list.splice(idx, 1);
  if (list.length === 0) delete state.featureLocks[traderId];
  else state.featureLocks[traderId] = list;
  scheduleSave();
  return { ...removed };
}

/**
 * Strict precedence:
 * 1) Explicit Owner Lock (Temp/Perm per-feature lock overrides any UNLOCK/FULL_ACCESS)
 * 2) Section-level Per-User Override ('USER_OVERRIDE_LOCK' / 'USER_OVERRIDE_HIDDEN' / 'USER_OVERRIDE_UNLOCK')
 * 3) Global Default Section Policy ('GLOBAL_SECTION_LOCK_AH' / 'GLOBAL_SECTION_HIDDEN' / 'ACTIVE')
 */
export function getEffectiveFeaturePermissions(params: {
  traderId: string;
  isAdmin: boolean;
  vipMember?: VipMember | null;
}): EffectiveUserFeatureState {
  const activeLocks = pruneExpiredFeatureLocksForUser(params.traderId);
  const profileSection = evaluateSectionAccess({
    traderId: params.traderId,
    sectionId: 'profile',
    isAdmin: params.isAdmin,
    vipMember: params.vipMember,
  });
  const tradersSection = evaluateSectionAccess({
    traderId: params.traderId,
    sectionId: 'vip',
    isAdmin: params.isAdmin,
    vipMember: params.vipMember,
  });

  const out = {} as EffectiveUserFeatureState;
  for (const feat of ALL_FEATURE_TARGETS) {
    const ownerLock = activeLocks.find((r) => r.feature === feat);
    if (ownerLock) {
      out[feat] = {
        feature: feat,
        locked: true,
        mode: ownerLock.mode,
        reason: ownerLock.reason,
        expiresAt: ownerLock.expiresAt ?? null,
        resolvedBy: 'OWNER_LOCK',
      };
      continue;
    }

    const parentEval = feat.startsWith('profile') ? profileSection : tradersSection;
    if (!parentEval.allowed) {
      const byOverride =
        parentEval.reason === 'USER_OVERRIDE_LOCK' || parentEval.reason === 'USER_OVERRIDE_HIDDEN';
      out[feat] = {
        feature: feat,
        locked: true,
        reason: parentEval.lockMessage,
        resolvedBy: byOverride ? 'USER_OVERRIDE' : 'GLOBAL_DEFAULT',
      };
      continue;
    }

    out[feat] = {
      feature: feat,
      locked: false,
      resolvedBy: 'ALLOWED',
    };
  }
  return out;
}

export function listSyncedAnnouncements(): SyncedAnnouncementRecord[] {
  return [...state.syncedAnnouncements];
}

export function getSyncedAnnouncementById(announcementId: string): SyncedAnnouncementRecord | null {
  const found = state.syncedAnnouncements.find((a) => a.announcementId === announcementId);
  return found ? { ...found } : null;
}

export function saveSyncedAnnouncementRecord(record: SyncedAnnouncementRecord): SyncedAnnouncementRecord {
  const idx = state.syncedAnnouncements.findIndex((a) => a.announcementId === record.announcementId);
  if (idx !== -1) {
    state.syncedAnnouncements[idx] = { ...record };
  } else {
    state.syncedAnnouncements.unshift({ ...record });
  }
  if (state.syncedAnnouncements.length > 150) state.syncedAnnouncements.length = 150;
  scheduleSave();
  return { ...record };
}

export function removeSyncedAnnouncementRecord(announcementId: string): SyncedAnnouncementRecord | null {
  const idx = state.syncedAnnouncements.findIndex((a) => a.announcementId === announcementId);
  if (idx === -1) return null;
  const [removed] = state.syncedAnnouncements.splice(idx, 1);
  scheduleSave();
  return { ...removed };
}

