import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminSettings,
  AuditLogEntry,
  BacktestResult,
  ChartLayout,
  ChartTemplate,
  CustomAiProviderSummary,
  JournalEntry,
  OfficialAdminProfile,
  PaperAccountState,
  PriceAlert,
  SelfAuditReport,
  SentimentAlertRule,
  SentimentHistoryPoint,
  SentimentHistoryTimeframe,
  SyncedAnnouncementCategory,
  TradeSignal,
  TradersMediaRecord,
  TradersPost,
  TradersPostCategory,
  TradersPostComment,
  UserCustomStrategy,
  UserNotificationRecord,
  UserProfileData,
  VipMember,
  VipMessage,
} from '../src/types/trading.ts';
import { getExnessIntegrationStatus } from './marketData.ts';
import {
  generateRememberToken,
  getPinConfiguredAt,
  hashRememberToken,
  REMEMBER_TTL_MS,
} from './auth.ts';

// Authoritative server-side runtime state persisted to .data/store.json (never fabricated demo data).
// Real signals, journal entries, alerts, VIP messages, and layouts created by users
// are shared across traders and synchronized with Firebase Firestore when signed in.

import { currentOwner, isVisible } from './userScope.ts';

const DATA_DIR = path.resolve(process.env.AH_DATA_DIR || path.resolve(process.cwd(), '.data'));
const STORE_PATH = path.join(DATA_DIR, 'store.json');

export interface CustomAiProviderRecord {
  id: string;
  name: string;
  protocol: 'openai' | 'anthropic' | 'gemini';
  baseUrl: string;
  modelId: string;
  apiKey: string;
  createdAt: string;
}

export interface TraderAccountRecord {
  traderId: string;
  ahUid?: string;
  accountKey: string;
  firebaseUid?: string;
  email?: string;
  displayName: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface RememberTokenRecord {
  tokenHash: string;
  traderId: string;
  role: 'TRADER' | 'ADMIN';
  displayName: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string;
}

interface StoredUserProfileMeta {
  bio: string;
  avatarUrl: string;
  updatedAt: string;
}

export interface UserWorkspacePreferences {
  traderId: string;
  themeMode?: 'dark' | 'light';
  indicators?: Record<string, unknown>;
  indicatorSettings?: Record<string, unknown>;
  chartSettings?: Record<string, unknown>;
  voiceSettings?: Record<string, unknown>;
  defaultSymbol?: string;
  defaultTimeframe?: string;
  migratedFromLocalAt?: string;
  updatedAt: string;
}

const tradeSignals: TradeSignal[] = [];
const journalEntries: JournalEntry[] = [];
const priceAlerts: PriceAlert[] = [];
const chartLayouts: ChartLayout[] = [];
const chartTemplates: ChartTemplate[] = [];
const vipMessages: VipMessage[] = [];
const vipMembers = new Map<string, VipMember>();
const traderAccounts = new Map<string, TraderAccountRecord>();
const userProfiles = new Map<string, StoredUserProfileMeta>();
const userWorkspaces = new Map<string, UserWorkspacePreferences>();
const tradersPosts: TradersPost[] = [];
const tradersMedia: TradersMediaRecord[] = [];
const userNotifications: UserNotificationRecord[] = [];
const rememberTokens = new Map<string, RememberTokenRecord>();
const auditLogs: AuditLogEntry[] = [];
const customAiProviders: CustomAiProviderRecord[] = [];
let activeCustomProviderId: string | null = null;
const userStrategies = new Map<string, UserCustomStrategy>();
const backtestHistory: BacktestResult[] = [];
const paperAccounts = new Map<string, PaperAccountState>();
const sentimentHistoryStore = new Map<string, SentimentHistoryPoint[]>();
const sentimentAlerts: SentimentAlertRule[] = [];
let lastAuditSnapshot: SelfAuditReport | null = null;

let signalCounter = 1000;
let ahUidCounter = 0;

let officialAdminProfile: OfficialAdminProfile = {
  displayName: 'AH TRADING Official',
  avatarUrl: '',
  description: 'Official Institutional Signals, Market Updates & Verified Administration Notices.',
  badgeLabel: 'OFFICIAL AH TRADING',
  updatedAt: new Date().toISOString(),
};

const ALLOWED_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
];

const adminSettings: AdminSettings = {
  aiModel: 'gemini-4-hydrogen',
  aiThinkingLevel: 'MEDIUM',
  aiSystemNotes: '',
  autoVipOnJoin: true,
  ictAnalystEnabled: true,
  ictDefaultRiskPct: '0.5% - 1.0%',
  ictRequireKillzone: true,
  ictSystemAddendum: '',
  pinConfiguredAt: new Date().toISOString(),
  exnessConfigured: false,
  exnessStatusMessage: '',
};

function maskSecretKey(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

function formatSequentialAhUid(seq: number): string {
  return `AH100-${String(Math.max(1, Math.floor(seq))).padStart(6, '0')}`;
}

function parseAhUidNumber(uid?: string): number {
  if (!uid) return 0;
  const m = /^AH100-(\d+)$/i.exec(uid.trim());
  return m ? Number(m[1]) || 0 : 0;
}

function collectUsedAhUids(): Set<string> {
  const used = new Set<string>();
  for (const acc of traderAccounts.values()) {
    if (acc.ahUid) used.add(acc.ahUid.trim().toUpperCase());
  }
  for (const member of vipMembers.values()) {
    if (member.ahUid) used.add(member.ahUid.trim().toUpperCase());
  }
  return used;
}

function allocateUniqueAhUid(): string {
  const used = collectUsedAhUids();
  for (const uid of used) {
    const n = parseAhUidNumber(uid);
    if (n > ahUidCounter) ahUidCounter = n;
  }
  let candidate = '';
  do {
    ahUidCounter += 1;
    candidate = formatSequentialAhUid(ahUidCounter);
  } while (used.has(candidate.toUpperCase()));
  return candidate;
}

function backfillMissingAhUids(): void {
  const used = collectUsedAhUids();
  for (const uid of used) {
    const n = parseAhUidNumber(uid);
    if (n > ahUidCounter) ahUidCounter = n;
  }
  const missing = Array.from(traderAccounts.values())
    .filter((a) => !a.ahUid)
    .sort((a, b) => Date.parse(a.createdAt || '0') - Date.parse(b.createdAt || '0'));
  for (const acc of missing) {
    acc.ahUid = allocateUniqueAhUid();
  }
  for (const acc of traderAccounts.values()) {
    const member = vipMembers.get(acc.traderId);
    if (member && acc.ahUid && member.ahUid !== acc.ahUid) {
      member.ahUid = acc.ahUid;
    }
  }
}

function loadPersistedStore(): void {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as {
      signalCounter?: number;
      ahUidCounter?: number;
      tradeSignals?: TradeSignal[];
      journalEntries?: JournalEntry[];
      priceAlerts?: PriceAlert[];
      chartLayouts?: ChartLayout[];
      chartTemplates?: ChartTemplate[];
      vipMessages?: VipMessage[];
      vipMembers?: Array<[string, VipMember]>;
      traderAccounts?: Array<[string, TraderAccountRecord]>;
      userProfiles?: Array<[string, StoredUserProfileMeta]>;
      userWorkspaces?: Array<[string, UserWorkspacePreferences]>;
      tradersPosts?: TradersPost[];
      tradersMedia?: TradersMediaRecord[];
      userNotifications?: UserNotificationRecord[];
      officialAdminProfile?: OfficialAdminProfile;
      rememberTokens?: Array<[string, RememberTokenRecord]>;
      auditLogs?: AuditLogEntry[];
      customAiProviders?: CustomAiProviderRecord[];
      activeCustomProviderId?: string | null;
      userStrategies?: Array<[string, UserCustomStrategy]>;
      backtestHistory?: BacktestResult[];
      paperAccounts?: Array<[string, PaperAccountState]>;
      sentimentHistory?: Array<[string, SentimentHistoryPoint[]]>;
      sentimentAlerts?: SentimentAlertRule[];
      lastAuditSnapshot?: SelfAuditReport | null;
      adminSettings?: Partial<
        Pick<
          AdminSettings,
          | 'aiModel'
          | 'aiThinkingLevel'
          | 'aiSystemNotes'
          | 'autoVipOnJoin'
          | 'ictAnalystEnabled'
          | 'ictDefaultRiskPct'
          | 'ictRequireKillzone'
          | 'ictSystemAddendum'
        >
      >;
    };
    if (typeof raw.signalCounter === 'number' && raw.signalCounter >= 1000) {
      signalCounter = raw.signalCounter;
    }
    if (typeof raw.ahUidCounter === 'number' && raw.ahUidCounter >= 0) {
      ahUidCounter = raw.ahUidCounter;
    }
    if (Array.isArray(raw.tradeSignals)) tradeSignals.push(...raw.tradeSignals.filter((s) => s && s.id));
    if (Array.isArray(raw.journalEntries)) journalEntries.push(...raw.journalEntries);
    if (Array.isArray(raw.priceAlerts)) priceAlerts.push(...raw.priceAlerts);
    if (Array.isArray(raw.chartLayouts)) chartLayouts.push(...raw.chartLayouts);
    if (Array.isArray(raw.chartTemplates)) chartTemplates.push(...raw.chartTemplates);
    if (Array.isArray(raw.vipMessages)) vipMessages.push(...raw.vipMessages);
    if (Array.isArray(raw.tradersPosts)) {
      tradersPosts.push(...raw.tradersPosts.filter((p) => p && p.id));
    }
    if (Array.isArray(raw.tradersMedia)) {
      tradersMedia.push(...raw.tradersMedia.filter((m) => m && m.id));
    }
    if (Array.isArray(raw.userNotifications)) {
      userNotifications.push(...raw.userNotifications.filter((n) => n && n.id).slice(0, 4000));
    }
    if (raw.officialAdminProfile && typeof raw.officialAdminProfile.displayName === 'string') {
      officialAdminProfile = {
        ...officialAdminProfile,
        ...raw.officialAdminProfile,
      };
    }
    if (Array.isArray(raw.userProfiles)) {
      for (const [k, v] of raw.userProfiles) {
        if (k && v) userProfiles.set(k, v);
      }
    }
    if (Array.isArray(raw.userWorkspaces)) {
      for (const [k, v] of raw.userWorkspaces) {
        if (k && v && v.traderId) userWorkspaces.set(k, v);
      }
    }
    if (Array.isArray(raw.auditLogs)) auditLogs.push(...raw.auditLogs.slice(0, 500));
    if (Array.isArray(raw.customAiProviders)) {
      customAiProviders.push(...raw.customAiProviders.filter((p) => p && p.id && p.apiKey));
    }
    if (typeof raw.activeCustomProviderId === 'string' || raw.activeCustomProviderId === null) {
      activeCustomProviderId = raw.activeCustomProviderId;
    }
    for (const [k, v] of raw.userStrategies || []) userStrategies.set(k, v);
    if (Array.isArray(raw.backtestHistory)) {
      backtestHistory.push(...raw.backtestHistory);
    }
    for (const [k, v] of raw.paperAccounts || []) paperAccounts.set(k, v);
    if (Array.isArray(raw.vipMembers)) {
      for (const [k, v] of raw.vipMembers) {
        if (k && v) vipMembers.set(k, v);
      }
    }
    if (Array.isArray(raw.traderAccounts)) {
      for (const [k, v] of raw.traderAccounts) {
        if (k && v && v.traderId) traderAccounts.set(k, v);
      }
    }
    if (Array.isArray(raw.rememberTokens)) {
      const nowMs = Date.now();
      for (const [k, v] of raw.rememberTokens) {
        if (k && v && v.tokenHash && v.traderId) {
          const expMs = Date.parse(v.expiresAt);
          if (Number.isFinite(expMs) && expMs > nowMs) {
            rememberTokens.set(k, v);
          }
        }
      }
    }
    if (Array.isArray(raw.sentimentHistory)) {
      for (const [k, list] of raw.sentimentHistory) {
        if (k && Array.isArray(list)) {
          sentimentHistoryStore.set(k, list.slice(-500));
        }
      }
    }
    if (Array.isArray(raw.sentimentAlerts)) {
      sentimentAlerts.push(...raw.sentimentAlerts.filter((a) => a && a.id && a.symbol));
    }
    if (raw.lastAuditSnapshot && typeof raw.lastAuditSnapshot.generatedAt === 'string') {
      lastAuditSnapshot = raw.lastAuditSnapshot;
    }
    if (raw.adminSettings) {
      if (raw.adminSettings.aiModel && ALLOWED_GEMINI_MODELS.includes(raw.adminSettings.aiModel)) {
        adminSettings.aiModel = raw.adminSettings.aiModel;
      }
      if (raw.adminSettings.aiThinkingLevel && ['LOW', 'MEDIUM', 'HIGH'].includes(raw.adminSettings.aiThinkingLevel)) {
        adminSettings.aiThinkingLevel = raw.adminSettings.aiThinkingLevel;
      }
      if (typeof raw.adminSettings.aiSystemNotes === 'string') {
        adminSettings.aiSystemNotes = raw.adminSettings.aiSystemNotes;
      }
      if (typeof raw.adminSettings.autoVipOnJoin === 'boolean') {
        adminSettings.autoVipOnJoin = raw.adminSettings.autoVipOnJoin;
      }
      if (typeof raw.adminSettings.ictAnalystEnabled === 'boolean') {
        adminSettings.ictAnalystEnabled = raw.adminSettings.ictAnalystEnabled;
      }
      if (typeof raw.adminSettings.ictDefaultRiskPct === 'string') {
        adminSettings.ictDefaultRiskPct = raw.adminSettings.ictDefaultRiskPct.slice(0, 32);
      }
      if (typeof raw.adminSettings.ictRequireKillzone === 'boolean') {
        adminSettings.ictRequireKillzone = raw.adminSettings.ictRequireKillzone;
      }
      if (typeof raw.adminSettings.ictSystemAddendum === 'string') {
        adminSettings.ictSystemAddendum = raw.adminSettings.ictSystemAddendum.slice(0, 1200);
      }
    }
    backfillMissingAhUids();
  } catch {
    // Start cleanly if persisted store is unreadable
  }
}

function buildStorePayloadJson(): string {
  const nowMs = Date.now();
  for (const [hash, rec] of rememberTokens.entries()) {
    const expMs = Date.parse(rec.expiresAt);
    if (!Number.isFinite(expMs) || expMs <= nowMs) {
      rememberTokens.delete(hash);
    }
  }
  return JSON.stringify({
    signalCounter,
    ahUidCounter,
    tradeSignals: tradeSignals.slice(0, 20000),
    journalEntries: journalEntries.slice(0, 20000),
    priceAlerts: priceAlerts.slice(0, 10000),
    chartLayouts: chartLayouts.slice(0, 10000),
    chartTemplates: chartTemplates.slice(0, 5000),
    vipMessages: vipMessages.slice(-300),
    vipMembers: Array.from(vipMembers.entries()),
    traderAccounts: Array.from(traderAccounts.entries()).slice(0, 1000),
    userProfiles: Array.from(userProfiles.entries()).slice(0, 1000),
    userWorkspaces: Array.from(userWorkspaces.entries()).slice(0, 1000),
    tradersPosts: tradersPosts.slice(0, 500),
    tradersMedia: tradersMedia.slice(0, 800),
    userNotifications: userNotifications.slice(0, 4000),
    officialAdminProfile,
    rememberTokens: Array.from(rememberTokens.entries()).slice(-500),
    auditLogs: auditLogs.slice(0, 500),
    customAiProviders: customAiProviders.slice(0, 25),
    activeCustomProviderId,
    userStrategies: Array.from(userStrategies.entries()),
    backtestHistory: backtestHistory,
    paperAccounts: Array.from(paperAccounts.entries()),
    sentimentHistory: Array.from(sentimentHistoryStore.entries()).slice(0, 80).map(([k, list]) => [k, list.slice(-500)]),
    sentimentAlerts: sentimentAlerts,
    lastAuditSnapshot,
    adminSettings: {
      aiModel: adminSettings.aiModel,
      aiThinkingLevel: adminSettings.aiThinkingLevel,
      aiSystemNotes: adminSettings.aiSystemNotes,
      autoVipOnJoin: adminSettings.autoVipOnJoin,
      ictAnalystEnabled: adminSettings.ictAnalystEnabled,
      ictDefaultRiskPct: adminSettings.ictDefaultRiskPct,
      ictRequireKillzone: adminSettings.ictRequireKillzone,
      ictSystemAddendum: adminSettings.ictSystemAddendum,
    },
  });
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let persistWriting = false;
let persistDirty = false;

async function writeStoreAtomically(): Promise<void> {
  if (persistWriting) {
    persistDirty = true;
    return;
  }
  persistWriting = true;
  try {
    do {
      persistDirty = false;
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.tmp`;
      await fs.promises.writeFile(tmpPath, buildStorePayloadJson(), 'utf8');
      await fs.promises.rename(tmpPath, STORE_PATH);
    } while (persistDirty);
  } catch {
    // Non-fatal persistence error
  } finally {
    persistWriting = false;
  }
}

export function flushStoreSync(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, buildStorePayloadJson(), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Non-fatal persistence error on shutdown
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void writeStoreAtomically();
  }, 400);
}

loadPersistedStore();

export function listCustomAiProviderSummaries(): CustomAiProviderSummary[] {
  return customAiProviders.map((p) => ({
    id: p.id,
    name: p.name,
    protocol: p.protocol,
    baseUrl: p.baseUrl,
    modelId: p.modelId,
    keyMasked: maskSecretKey(p.apiKey),
    active: activeCustomProviderId === p.id,
    createdAt: p.createdAt,
  }));
}

export function getActiveCustomAiProvider(): CustomAiProviderRecord | null {
  if (!activeCustomProviderId) return null;
  return customAiProviders.find((p) => p.id === activeCustomProviderId) || null;
}

export function getCustomAiProviderById(providerId: string): CustomAiProviderRecord | null {
  return customAiProviders.find((p) => p.id === providerId) || null;
}

export function addCustomAiProvider(input: {
  name: string;
  protocol: 'openai' | 'anthropic' | 'gemini';
  baseUrl: string;
  modelId: string;
  apiKey: string;
  activate?: boolean;
}): CustomAiProviderSummary {
  const created: CustomAiProviderRecord = {
    id: crypto.randomUUID(),
    name: input.name.trim().slice(0, 60),
    protocol: input.protocol,
    baseUrl: input.baseUrl.trim().slice(0, 240),
    modelId: input.modelId.trim().slice(0, 100),
    apiKey: input.apiKey.trim(),
    createdAt: new Date().toISOString(),
  };
  customAiProviders.unshift(created);
  if (input.activate !== false) {
    activeCustomProviderId = created.id;
  }
  schedulePersist();
  return {
    id: created.id,
    name: created.name,
    protocol: created.protocol,
    baseUrl: created.baseUrl,
    modelId: created.modelId,
    keyMasked: maskSecretKey(created.apiKey),
    active: activeCustomProviderId === created.id,
    createdAt: created.createdAt,
  };
}

export function setActiveCustomAiProvider(providerId: string | null): boolean {
  if (providerId === null || providerId === 'builtin-gemini') {
    activeCustomProviderId = null;
    schedulePersist();
    return true;
  }
  const found = customAiProviders.find((p) => p.id === providerId);
  if (!found) return false;
  activeCustomProviderId = found.id;
  schedulePersist();
  return true;
}

export function deleteCustomAiProvider(providerId: string): boolean {
  const idx = customAiProviders.findIndex((p) => p.id === providerId);
  if (idx === -1) return false;
  customAiProviders.splice(idx, 1);
  if (activeCustomProviderId === providerId) {
    activeCustomProviderId = null;
  }
  schedulePersist();
  return true;
}

export function getUserCustomStrategy(): UserCustomStrategy | null {
  const saved = userStrategies.get(currentOwner() || '');
  return saved ? { ...saved } : null;
}

export function saveUserCustomStrategy(input: {
  name?: string;
  rules: string;
  appliedToChart?: boolean;
}): UserCustomStrategy {
  const cleanRules = input.rules.trim().slice(0, 2000);
  const cleanName = (input.name || 'My Custom Strategy').trim().slice(0, 80) || 'My Custom Strategy';
  const next: UserCustomStrategy = {
    id: crypto.randomUUID(),
    name: cleanName,
    rules: cleanRules,
    appliedToChart: input.appliedToChart !== false,
    updatedAt: new Date().toISOString(),
  };
  next.ownerId = currentOwner();
  userStrategies.set(currentOwner() || '', next);
  schedulePersist();
  return { ...next };
}

export function deleteUserCustomStrategy(): boolean {
  const had = userStrategies.delete(currentOwner() || '');
  schedulePersist();
  return had;
}

export function getAdminSettings(): AdminSettings {
  const exness = getExnessIntegrationStatus();
  adminSettings.pinConfiguredAt = getPinConfiguredAt();
  adminSettings.exnessConfigured = exness.configured;
  adminSettings.exnessStatusMessage = exness.message;
  return {
    ...adminSettings,
    activeCustomProviderId,
    customProviders: listCustomAiProviderSummaries(),
  };
}

export function updateAdminSettings(
  patch: Partial<
    Pick<
      AdminSettings,
      | 'aiModel'
      | 'aiThinkingLevel'
      | 'aiSystemNotes'
      | 'autoVipOnJoin'
      | 'ictAnalystEnabled'
      | 'ictDefaultRiskPct'
      | 'ictRequireKillzone'
      | 'ictSystemAddendum'
    >
  >
): AdminSettings {
  if (patch.aiModel && ALLOWED_GEMINI_MODELS.includes(patch.aiModel)) {
    adminSettings.aiModel = patch.aiModel;
  }
  if (patch.aiThinkingLevel && ['LOW', 'MEDIUM', 'HIGH'].includes(patch.aiThinkingLevel)) {
    adminSettings.aiThinkingLevel = patch.aiThinkingLevel;
  }
  if (typeof patch.aiSystemNotes === 'string') {
    adminSettings.aiSystemNotes = patch.aiSystemNotes.slice(0, 600);
  }
  if (typeof patch.autoVipOnJoin === 'boolean') {
    adminSettings.autoVipOnJoin = patch.autoVipOnJoin;
  }
  if (typeof patch.ictAnalystEnabled === 'boolean') {
    adminSettings.ictAnalystEnabled = patch.ictAnalystEnabled;
  }
  if (typeof patch.ictDefaultRiskPct === 'string') {
    adminSettings.ictDefaultRiskPct = patch.ictDefaultRiskPct.trim().slice(0, 32) || '0.5% - 1.0%';
  }
  if (typeof patch.ictRequireKillzone === 'boolean') {
    adminSettings.ictRequireKillzone = patch.ictRequireKillzone;
  }
  if (typeof patch.ictSystemAddendum === 'string') {
    adminSettings.ictSystemAddendum = patch.ictSystemAddendum.slice(0, 1200);
  }
  schedulePersist();
  return getAdminSettings();
}

export interface AuditLogMeta {
  adminUserId?: string;
  targetUserUid?: string;
  targetObjectId?: string;
  previousSetting?: string;
  newSetting?: string;
  reason?: string;
}

export function addAuditLog(
  actor: string,
  action: string,
  target: string,
  details: string,
  meta?: AuditLogMeta
): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: crypto.randomUUID(),
    actor,
    action,
    target,
    details,
    createdAt: new Date().toISOString(),
    ownerId: currentOwner(),
    ...(meta?.adminUserId ? { adminUserId: meta.adminUserId } : {}),
    ...(meta?.targetUserUid ? { targetUserUid: meta.targetUserUid } : {}),
    ...(meta?.targetObjectId ? { targetObjectId: meta.targetObjectId } : {}),
    ...(meta?.previousSetting !== undefined ? { previousSetting: String(meta.previousSetting).slice(0, 300) } : {}),
    ...(meta?.newSetting !== undefined ? { newSetting: String(meta.newSetting).slice(0, 300) } : {}),
    ...(meta?.reason ? { reason: meta.reason.slice(0, 400) } : {}),
  };
  auditLogs.unshift(entry);
  if (auditLogs.length > 500) auditLogs.pop();
  schedulePersist();
  return entry;
}

export function listAuditLogs(): AuditLogEntry[] {
  return auditLogs.filter(isVisible);
}

export function createSavedSignal(
  payload: Omit<TradeSignal, 'id' | 'tradeCode' | 'version' | 'createdAt' | 'updatedAt'>
): TradeSignal {
  signalCounter += 1;
  const now = new Date().toISOString();
  const signal: TradeSignal = {
    ...payload,
    ownerId: currentOwner(),
    id: crypto.randomUUID(),
    tradeCode: `AH-TRD-${signalCounter}`,
    version: 1,
    createdAt: now,
    updatedAt: now,
    saved: true,
  };
  tradeSignals.unshift(signal);
  schedulePersist();
  return signal;
}

export function listSignals(): TradeSignal[] {
  return tradeSignals.filter(isVisible);
}

export function getSignalById(id: string): TradeSignal | undefined {
  return tradeSignals.find((s) => s.id === id && isVisible(s));
}

export function findActiveSignalForSetup(symbol: string, timeframe?: string): TradeSignal | undefined {
  const cleanSym = symbol.toUpperCase();
  return tradeSignals.find(
    (s) =>
      isVisible(s) &&
      s.symbol === cleanSym &&
      (!timeframe || s.timeframe === timeframe) &&
      s.direction !== 'NO_TRADE' &&
      (s.status === 'ACTIVE' || s.status === 'TP1_HIT' || s.status === 'TP2_HIT')
  );
}

export function getLastSignalForSetup(symbol: string, timeframe?: string): TradeSignal | undefined {
  const cleanSym = symbol.toUpperCase();
  return tradeSignals.find((s) => isVisible(s) && s.symbol === cleanSym && (!timeframe || s.timeframe === timeframe));
}

const TERMINAL_SIGNAL_STATUSES = new Set(['SL_HIT', 'TP3_HIT', 'CLOSED', 'INVALIDATED']);

export function updateSignal(id: string, patch: Partial<TradeSignal>): TradeSignal | null {
  const idx = tradeSignals.findIndex((s) => s.id === id && isVisible(s));
  if (idx === -1) return null;
  const current = tradeSignals[idx];
  if (current.isImmutableOutcome || TERMINAL_SIGNAL_STATUSES.has(current.status)) {
    return current;
  }
  const becomingTerminal = Boolean(patch.status && TERMINAL_SIGNAL_STATUSES.has(patch.status));
  const next: TradeSignal = {
    ...current,
    ...patch,
    ownerId: current.ownerId,
    ...(becomingTerminal ? { isImmutableOutcome: true } : {}),
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  };
  tradeSignals[idx] = next;
  schedulePersist();
  return next;
}

export function hasJournalForSignal(signalId: string): boolean {
  return journalEntries.some((j) => j.signalId === signalId);
}

export function findJournalBySignalId(signalId: string): JournalEntry | undefined {
  return journalEntries.find((j) => j.signalId === signalId);
}

export function listJournalEntries(): JournalEntry[] {
  return journalEntries.filter(isVisible);
}

export function addJournalEntry(entry: Omit<JournalEntry, 'id' | 'createdAt'>): JournalEntry {
  const item: JournalEntry = {
    ...entry,
    ownerId: currentOwner() ?? entry.ownerId,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  journalEntries.unshift(item);
  schedulePersist();
  return item;
}

export function updateJournalEntry(id: string, patch: Partial<JournalEntry>): JournalEntry | null {
  const idx = journalEntries.findIndex((j) => j.id === id && isVisible(j));
  if (idx === -1) return null;
  journalEntries[idx] = { ...journalEntries[idx], ...patch, ownerId: journalEntries[idx].ownerId };
  schedulePersist();
  return journalEntries[idx];
}

export function deleteJournalEntry(id: string): boolean {
  const idx = journalEntries.findIndex((j) => j.id === id && isVisible(j));
  if (idx === -1) return false;
  journalEntries.splice(idx, 1);
  schedulePersist();
  return true;
}

export function listPriceAlerts(): PriceAlert[] {
  return priceAlerts.filter(isVisible);
}

export function addPriceAlert(alert: Omit<PriceAlert, 'id' | 'status' | 'createdAt'>): PriceAlert {
  const item: PriceAlert = {
    ...alert,
    ownerId: currentOwner(),
    id: crypto.randomUUID(),
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  };
  priceAlerts.unshift(item);
  schedulePersist();
  return item;
}

export function updatePriceAlert(id: string, patch: Partial<PriceAlert>): PriceAlert | null {
  const idx = priceAlerts.findIndex((a) => a.id === id && isVisible(a));
  if (idx === -1) return null;
  priceAlerts[idx] = { ...priceAlerts[idx], ...patch, ownerId: priceAlerts[idx].ownerId };
  schedulePersist();
  return priceAlerts[idx];
}

export function deletePriceAlert(id: string): boolean {
  const idx = priceAlerts.findIndex((a) => a.id === id && isVisible(a));
  if (idx === -1) return false;
  priceAlerts.splice(idx, 1);
  schedulePersist();
  return true;
}

export function listChartLayouts(): ChartLayout[] {
  return chartLayouts.filter(isVisible);
}

export function createChartLayoutUnique(
  layout: Omit<ChartLayout, 'id' | 'updatedAt'>
): { layout?: ChartLayout; duplicate?: boolean } {
  const cleanName = String(layout.name || '').trim().slice(0, 60);
  if (!cleanName) return {};
  const existing = chartLayouts.find((l) => isVisible(l) && l.name.trim().toLowerCase() === cleanName.toLowerCase());
  if (existing) {
    return { duplicate: true };
  }
  const now = new Date().toISOString();
  const created: ChartLayout = {
    ...layout,
    ownerId: currentOwner(),
    name: cleanName,
    layoutScope: layout.layoutScope === 'SELECTED_TOOL' ? 'SELECTED_TOOL' : 'COMPLETE_CHART',
    id: crypto.randomUUID(),
    updatedAt: now,
  };
  chartLayouts.unshift(created);
  schedulePersist();
  return { layout: created };
}

export function updateChartLayout(
  id: string,
  patch: Partial<Omit<ChartLayout, 'id' | 'updatedAt'>>
): { layout?: ChartLayout; duplicate?: boolean; notFound?: boolean } {
  const idx = chartLayouts.findIndex((l) => l.id === id && isVisible(l));
  if (idx === -1) return { notFound: true };
  if (patch.name !== undefined) {
    const cleanName = String(patch.name).trim().slice(0, 60);
    if (!cleanName) return {};
    const conflict = chartLayouts.find(
      (l) => isVisible(l) && l.id !== id && l.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (conflict) return { duplicate: true };
    patch = { ...patch, name: cleanName };
  }
  const now = new Date().toISOString();
  chartLayouts[idx] = {
    ...chartLayouts[idx],
    ...patch,
    ownerId: chartLayouts[idx].ownerId,
    updatedAt: now,
  };
  schedulePersist();
  return { layout: chartLayouts[idx] };
}

export function saveChartLayout(layout: Omit<ChartLayout, 'id' | 'updatedAt'>): ChartLayout {
  const cleanName = String(layout.name || '').trim().slice(0, 60) || 'Untitled Layout';
  const existingIdx = chartLayouts.findIndex((l) => isVisible(l) && l.name.trim().toLowerCase() === cleanName.toLowerCase());
  const now = new Date().toISOString();
  if (existingIdx !== -1) {
    chartLayouts[existingIdx] = { ...chartLayouts[existingIdx], ...layout, name: cleanName, updatedAt: now };
    schedulePersist();
    return chartLayouts[existingIdx];
  }
  const created: ChartLayout = {
    ...layout,
    ownerId: currentOwner(),
    name: cleanName,
    id: crypto.randomUUID(),
    updatedAt: now,
  };
  chartLayouts.unshift(created);
  schedulePersist();
  return created;
}

export function deleteChartLayout(id: string): boolean {
  const idx = chartLayouts.findIndex((l) => l.id === id && isVisible(l));
  if (idx === -1) return false;
  chartLayouts.splice(idx, 1);
  schedulePersist();
  return true;
}

export function listChartTemplates(): ChartTemplate[] {
  return chartTemplates.filter(isVisible);
}

export function saveChartTemplate(tpl: Omit<ChartTemplate, 'id' | 'updatedAt'>): ChartTemplate {
  const existingIdx = chartTemplates.findIndex((t) => isVisible(t) && t.name.toLowerCase() === tpl.name.toLowerCase());
  const now = new Date().toISOString();
  if (existingIdx !== -1) {
    chartTemplates[existingIdx] = { ...chartTemplates[existingIdx], ...tpl, updatedAt: now };
    schedulePersist();
    return chartTemplates[existingIdx];
  }
  const created: ChartTemplate = {
    ...tpl,
    ownerId: currentOwner(),
    id: crypto.randomUUID(),
    updatedAt: now,
  };
  chartTemplates.unshift(created);
  schedulePersist();
  return created;
}

export function deleteChartTemplate(id: string): boolean {
  const idx = chartTemplates.findIndex((t) => t.id === id && isVisible(t));
  if (idx === -1) return false;
  chartTemplates.splice(idx, 1);
  schedulePersist();
  return true;
}

export function getOrCreateVipMember(id: string, displayName: string, email?: string): VipMember {
  const existing = vipMembers.get(id);
  if (existing) {
    let changed = false;
    const cleanName = (displayName || '').trim();
    if (cleanName && cleanName !== 'AH Trader' && existing.displayName !== cleanName) {
      existing.displayName = cleanName;
      changed = true;
    } else if (!existing.displayName && cleanName) {
      existing.displayName = cleanName;
      changed = true;
    }
    if (email && !existing.email) {
      existing.email = email;
      changed = true;
    }
    // Check expiration
    if (existing.status === 'active' && existing.expiresAt && new Date(existing.expiresAt).getTime() < Date.now()) {
      existing.status = 'expired';
      changed = true;
    }
    if (changed) schedulePersist();
    return existing;
  }
  const created: VipMember = {
    id,
    displayName: (displayName || '').trim() || 'AH Trader',
    email,
    plan: 'FREE',
    status: 'none',
    amountUsd: 0,
    joinedAt: new Date().toISOString(),
  };
  vipMembers.set(id, created);
  schedulePersist();
  return created;
}

export function listVipMembers(): VipMember[] {
  return Array.from(vipMembers.values());
}

export function updateVipMember(id: string, patch: Partial<VipMember>): VipMember | null {
  const m = vipMembers.get(id);
  if (!m) return null;
  const updated = { ...m, ...patch };
  vipMembers.set(id, updated);
  schedulePersist();
  return updated;
}

export function removeVipMember(id: string): boolean {
  const ok = vipMembers.delete(id);
  if (ok) schedulePersist();
  return ok;
}

export function listVipMessages(): VipMessage[] {
  return [...vipMessages];
}

export function addVipMessage(msg: Omit<VipMessage, 'id' | 'pinned' | 'reactions' | 'createdAt'>): VipMessage {
  const item: VipMessage = {
    ...msg,
    id: crypto.randomUUID(),
    pinned: false,
    reactions: {},
    createdAt: new Date().toISOString(),
  };
  vipMessages.push(item);
  if (vipMessages.length > 300) vipMessages.shift();
  schedulePersist();
  return item;
}

export function toggleVipReaction(messageId: string, emoji: string, userId: string): VipMessage | null {
  const msg = vipMessages.find((m) => m.id === messageId);
  if (!msg) return null;
  const list = msg.reactions[emoji] || [];
  if (list.includes(userId)) {
    msg.reactions[emoji] = list.filter((u) => u !== userId);
    if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
  } else {
    msg.reactions[emoji] = [...list, userId];
  }
  schedulePersist();
  return msg;
}

export function toggleVipPin(messageId: string): VipMessage | null {
  const msg = vipMessages.find((m) => m.id === messageId);
  if (!msg) return null;
  msg.pinned = !msg.pinned;
  schedulePersist();
  return msg;
}

export function deleteVipMessage(messageId: string): boolean {
  const idx = vipMessages.findIndex((m) => m.id === messageId);
  if (idx === -1) return false;
  vipMessages.splice(idx, 1);
  schedulePersist();
  return true;
}

export function listBacktestHistory(): BacktestResult[] {
  return backtestHistory.filter(isVisible);
}

export function getBacktestResultById(id: string): BacktestResult | undefined {
  return backtestHistory.find((b) => b.id === id && isVisible(b));
}

export function saveBacktestResult(result: BacktestResult): BacktestResult {
  result.ownerId = currentOwner();
  backtestHistory.unshift(result);
  const mine = backtestHistory.filter((b) => b.ownerId === result.ownerId);
  if (mine.length > 25) backtestHistory.splice(backtestHistory.indexOf(mine[mine.length - 1]), 1);
  schedulePersist();
  return result;
}

export function deleteBacktestResult(id: string): boolean {
  const idx = backtestHistory.findIndex((b) => b.id === id && isVisible(b));
  if (idx === -1) return false;
  backtestHistory.splice(idx, 1);
  schedulePersist();
  return true;
}

export function getPersistedPaperState(): PaperAccountState | null {
  return paperAccounts.get(currentOwner() || '') || null;
}

export function savePersistedPaperState(state: PaperAccountState): void {
  state.ownerId = currentOwner();
  paperAccounts.set(currentOwner() || '', state);
  schedulePersist();
}

export function listPaperOwners(): string[] {
  return Array.from(paperAccounts.keys()).filter(Boolean);
}

const SENTIMENT_WINDOW_MS: Record<SentimentHistoryTimeframe, number> = {
  '1H': 3600_000,
  '4H': 4 * 3600_000,
  '12H': 12 * 3600_000,
  '24H': 24 * 3600_000,
  '7D': 7 * 86400_000,
  '30D': 30 * 86400_000,
};

export function appendSentimentHistoryPoint(
  key: string,
  point: SentimentHistoryPoint,
  minIntervalMs = 5 * 60_000
): SentimentHistoryPoint[] {
  const existing = sentimentHistoryStore.get(key) || [];
  const last = existing[existing.length - 1];
  const pointMs = Date.parse(point.timestamp) || Date.now();
  const lastMs = last ? Date.parse(last.timestamp) : 0;

  if (!last || !Number.isFinite(lastMs) || pointMs - lastMs >= minIntervalMs) {
    existing.push(point);
    if (existing.length > 500) {
      existing.splice(0, existing.length - 500);
    }
    sentimentHistoryStore.set(key, existing);
    schedulePersist();
  } else {
    // Update the most recent bucket in-memory so score stays current without spamming disk
    existing[existing.length - 1] = point;
    sentimentHistoryStore.set(key, existing);
  }
  return [...existing];
}

export function getSentimentHistorySeries(
  key: string,
  timeframe: SentimentHistoryTimeframe = '24H'
): SentimentHistoryPoint[] {
  const list = sentimentHistoryStore.get(key) || [];
  if (list.length === 0) return [];
  const cutoff = Date.now() - (SENTIMENT_WINDOW_MS[timeframe] || 24 * 3600_000);
  const filtered = list.filter((pt) => {
    const ms = Date.parse(pt.timestamp);
    return Number.isFinite(ms) && ms >= cutoff;
  });
  return filtered.length > 0 ? filtered : list.slice(-24);
}

export function listSentimentAlerts(): SentimentAlertRule[] {
  return sentimentAlerts.filter(isVisible);
}

export function createSentimentAlert(
  input: Omit<SentimentAlertRule, 'id' | 'active' | 'createdAt'>
): SentimentAlertRule {
  const created: SentimentAlertRule = {
    ...input,
    ownerId: currentOwner(),
    id: crypto.randomUUID(),
    active: true,
    createdAt: new Date().toISOString(),
  };
  sentimentAlerts.unshift(created);
  schedulePersist();
  return created;
}

export function updateSentimentAlert(
  id: string,
  patch: Partial<SentimentAlertRule>
): SentimentAlertRule | null {
  const idx = sentimentAlerts.findIndex((a) => a.id === id && isVisible(a));
  if (idx === -1) return null;
  sentimentAlerts[idx] = { ...sentimentAlerts[idx], ...patch, ownerId: sentimentAlerts[idx].ownerId };
  schedulePersist();
  return sentimentAlerts[idx];
}

export function deleteSentimentAlert(id: string): boolean {
  const idx = sentimentAlerts.findIndex((a) => a.id === id && isVisible(a));
  if (idx === -1) return false;
  sentimentAlerts.splice(idx, 1);
  schedulePersist();
  return true;
}

const VIP_STATUS_RANK: Record<VipMember['status'], number> = {
  blocked: 5,
  active: 4,
  pending: 3,
  muted: 2,
  expired: 1,
  none: 0,
};

const VIP_PLAN_RANK: Record<VipMember['plan'], number> = {
  LIFETIME_VIP: 4,
  QUARTERLY_VIP: 3,
  MONTHLY_VIP: 2,
  FREE: 1,
};

function mergeHigherVipMembership(target: VipMember, source: VipMember): VipMember {
  // Normalize expiration on source first
  let srcStatus = source.status;
  if (srcStatus === 'active' && source.expiresAt && Date.parse(source.expiresAt) < Date.now()) {
    srcStatus = 'expired';
  }
  let tgtStatus = target.status;
  if (tgtStatus === 'active' && target.expiresAt && Date.parse(target.expiresAt) < Date.now()) {
    tgtStatus = 'expired';
  }

  const pickSourceStatus = VIP_STATUS_RANK[srcStatus] > VIP_STATUS_RANK[tgtStatus];
  const pickSourcePlan = VIP_PLAN_RANK[source.plan] > VIP_PLAN_RANK[target.plan];

  const merged: VipMember = {
    ...target,
    displayName:
      target.displayName && target.displayName !== 'AH Trader'
        ? target.displayName
        : source.displayName || target.displayName,
    email: target.email || source.email,
    status: pickSourceStatus ? srcStatus : tgtStatus,
    plan: pickSourcePlan || pickSourceStatus ? source.plan : target.plan,
    amountUsd: Math.max(target.amountUsd || 0, source.amountUsd || 0),
    paymentRef: target.paymentRef || source.paymentRef,
    expiresAt:
      (pickSourcePlan ? source.plan : target.plan) === 'LIFETIME_VIP'
        ? undefined
        : target.expiresAt && source.expiresAt
        ? Date.parse(source.expiresAt) > Date.parse(target.expiresAt)
          ? source.expiresAt
          : target.expiresAt
        : target.expiresAt || source.expiresAt,
  };
  return merged;
}

export function findVipMemberByIdentity(
  traderId: string,
  firebaseUid?: string,
  email?: string
): VipMember {
  const account = traderAccounts.get(traderId);
  const cleanUid = (firebaseUid || account?.firebaseUid || '').trim();
  const cleanEmail = (email || account?.email || '').trim().toLowerCase();
  const displayName = account?.displayName || 'AH Trader';

  let primary = getOrCreateVipMember(traderId, displayName, cleanEmail || undefined);

  const candidates: VipMember[] = [];
  if (cleanUid) {
    const byUid = vipMembers.get(cleanUid);
    if (byUid && byUid.id !== traderId) candidates.push(byUid);
    for (const acc of traderAccounts.values()) {
      if (acc.firebaseUid === cleanUid && acc.traderId !== traderId) {
        const m = vipMembers.get(acc.traderId);
        if (m) candidates.push(m);
      }
    }
  }
  if (cleanEmail) {
    for (const m of vipMembers.values()) {
      if (m.id !== traderId && m.email && m.email.trim().toLowerCase() === cleanEmail) {
        candidates.push(m);
      }
    }
  }

  let updated = primary;
  for (const cand of candidates) {
    updated = mergeHigherVipMembership(updated, cand);
  }
  if (JSON.stringify(updated) !== JSON.stringify(primary)) {
    vipMembers.set(traderId, updated);
    schedulePersist();
  }
  return updated;
}

export function resolveOrCreateTraderAccount(input: {
  accountKey?: string;
  firebaseUid?: string;
  email?: string;
  displayName?: string;
}): TraderAccountRecord {
  const nowIso = new Date().toISOString();
  const cleanKey = (input.accountKey || '').trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 120);
  const cleanUid = (input.firebaseUid || '').trim().slice(0, 128);
  const cleanEmail = (input.email || '').trim().toLowerCase().slice(0, 160);
  const cleanName = (input.displayName || '').trim().slice(0, 80);

  let found: TraderAccountRecord | undefined;
  if (cleanUid) {
    for (const acc of traderAccounts.values()) {
      if (acc.firebaseUid === cleanUid) {
        found = acc;
        break;
      }
    }
  }
  if (!found && cleanKey) {
    for (const acc of traderAccounts.values()) {
      if (acc.accountKey === cleanKey) {
        found = acc;
        break;
      }
    }
  }
  if (found) {
    let assignedNewUid = false;
    found.lastLoginAt = nowIso;
    if (!found.ahUid) {
      found.ahUid = allocateUniqueAhUid();
      assignedNewUid = true;
    }
    if (cleanKey && (!found.accountKey || found.accountKey.startsWith('ip-'))) {
      found.accountKey = cleanKey;
    }
    if (cleanUid && !found.firebaseUid) found.firebaseUid = cleanUid;
    if (cleanEmail && !found.email) found.email = cleanEmail;
    if (cleanName && cleanName !== 'AH Trader') found.displayName = cleanName;
    const vip = findVipMemberByIdentity(found.traderId, found.firebaseUid, found.email);
    vip.ahUid = found.ahUid;
    if (assignedNewUid) {
      flushStoreSync();
    } else {
      schedulePersist();
    }
    return found;
  }

  const seed = cleanUid || cleanKey || 'shared-terminal-device';
  const traderId = `trader-${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16)}`;
  const existingById = traderAccounts.get(traderId);
  if (existingById) {
    let assignedNewUid = false;
    existingById.lastLoginAt = nowIso;
    if (!existingById.ahUid) {
      existingById.ahUid = allocateUniqueAhUid();
      assignedNewUid = true;
    }
    if (cleanUid && !existingById.firebaseUid) existingById.firebaseUid = cleanUid;
    if (cleanEmail && !existingById.email) existingById.email = cleanEmail;
    if (cleanName && cleanName !== 'AH Trader') existingById.displayName = cleanName;
    const vip = findVipMemberByIdentity(existingById.traderId, existingById.firebaseUid, existingById.email);
    vip.ahUid = existingById.ahUid;
    if (assignedNewUid) {
      flushStoreSync();
    } else {
      schedulePersist();
    }
    return existingById;
  }

  const ahUid = allocateUniqueAhUid();
  const created: TraderAccountRecord = {
    traderId,
    ahUid,
    accountKey: cleanKey || seed,
    firebaseUid: cleanUid || undefined,
    email: cleanEmail || undefined,
    displayName: cleanName || 'AH Trader',
    createdAt: nowIso,
    lastLoginAt: nowIso,
  };
  traderAccounts.set(traderId, created);
  const vip = findVipMemberByIdentity(traderId, created.firebaseUid, created.email);
  vip.ahUid = ahUid;
  flushStoreSync();
  return created;
}

export function issueRememberToken(input: {
  traderId: string;
  role: 'TRADER' | 'ADMIN';
  displayName: string;
  ttlMs?: number;
}): { rawToken: string; expiresAt: string } {
  const ttlMs = input.ttlMs ?? REMEMBER_TTL_MS;
  const rawToken = generateRememberToken();
  const tokenHash = hashRememberToken(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  // Cap remember tokens per trader to 25 (prune oldest)
  const forTrader = Array.from(rememberTokens.values())
    .filter((t) => t.traderId === input.traderId)
    .sort((a, b) => Date.parse(a.lastUsedAt) - Date.parse(b.lastUsedAt));
  while (forTrader.length >= 25) {
    const oldest = forTrader.shift();
    if (oldest) rememberTokens.delete(oldest.tokenHash);
  }

  rememberTokens.set(tokenHash, {
    tokenHash,
    traderId: input.traderId,
    role: input.role,
    displayName: input.displayName || 'AH Trader',
    createdAt: nowIso,
    expiresAt,
    lastUsedAt: nowIso,
  });
  schedulePersist();
  return { rawToken, expiresAt };
}

export function verifyAndRotateRememberToken(rawToken: string): {
  traderId: string;
  role: 'TRADER' | 'ADMIN';
  displayName: string;
  newRawToken: string;
  expiresAt: string;
} | null {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 16) return null;
  const tokenHash = hashRememberToken(rawToken);
  const existing = rememberTokens.get(tokenHash);
  if (!existing) return null;
  const expMs = Date.parse(existing.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= Date.now()) {
    rememberTokens.delete(tokenHash);
    schedulePersist();
    return null;
  }

  // Rotate token on restore for replay protection
  rememberTokens.delete(tokenHash);
  const rotated = issueRememberToken({
    traderId: existing.traderId,
    role: existing.role,
    displayName: existing.displayName,
  });

  const account = traderAccounts.get(existing.traderId);
  if (account) {
    account.lastLoginAt = new Date().toISOString();
    schedulePersist();
  }

  return {
    traderId: existing.traderId,
    role: existing.role,
    displayName: account?.displayName || existing.displayName,
    newRawToken: rotated.rawToken,
    expiresAt: rotated.expiresAt,
  };
}

export function revokeRememberToken(rawToken: string): boolean {
  if (!rawToken || typeof rawToken !== 'string') return false;
  const tokenHash = hashRememberToken(rawToken);
  const deleted = rememberTokens.delete(tokenHash);
  if (deleted) schedulePersist();
  return deleted;
}

export function revokeAllRememberTokensForTrader(traderId: string): number {
  let count = 0;
  for (const [hash, rec] of rememberTokens.entries()) {
    if (rec.traderId === traderId) {
      rememberTokens.delete(hash);
      count += 1;
    }
  }
  if (count > 0) schedulePersist();
  return count;
}

export function linkFirebaseToTrader(input: {
  traderId: string;
  firebaseUid: string;
  email?: string;
  displayName?: string;
}): VipMember {
  const cleanUid = input.firebaseUid.trim().slice(0, 128);
  const cleanEmail = input.email?.trim().toLowerCase().slice(0, 160);
  const cleanName = input.displayName?.trim().slice(0, 80);
  const nowIso = new Date().toISOString();

  let account = traderAccounts.get(input.traderId);
  let assignedUid = false;
  if (!account) {
    account = {
      traderId: input.traderId,
      ahUid: allocateUniqueAhUid(),
      accountKey: cleanUid || input.traderId,
      firebaseUid: cleanUid,
      email: cleanEmail,
      displayName: cleanName || 'AH Trader',
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };
    traderAccounts.set(input.traderId, account);
    assignedUid = true;
  } else {
    if (!account.ahUid) {
      account.ahUid = allocateUniqueAhUid();
      assignedUid = true;
    }
    account.firebaseUid = cleanUid || account.firebaseUid;
    if (cleanEmail) account.email = cleanEmail;
    if (cleanName && cleanName !== 'AH Trader') account.displayName = cleanName;
    account.lastLoginAt = nowIso;
  }

  const mergedMember = findVipMemberByIdentity(input.traderId, cleanUid, cleanEmail);
  mergedMember.ahUid = account.ahUid;
  // Propagate active status back to any duplicate records sharing the same UID/email
  for (const acc of traderAccounts.values()) {
    if (acc.traderId !== input.traderId && acc.firebaseUid === cleanUid) {
      const m = vipMembers.get(acc.traderId);
      if (m) {
        vipMembers.set(acc.traderId, mergeHigherVipMembership(m, mergedMember));
      }
    }
  }
  if (assignedUid) {
    flushStoreSync();
  } else {
    schedulePersist();
  }
  return mergedMember;
}

export function listTraderAccounts(): TraderAccountRecord[] {
  return Array.from(traderAccounts.values()).map((a) => ({ ...a }));
}

export function getTraderAccountById(traderId: string): TraderAccountRecord | null {
  const acc = traderAccounts.get(traderId);
  return acc ? { ...acc } : null;
}

export function updateTraderAccountRecord(
  traderId: string,
  patch: Partial<Pick<TraderAccountRecord, 'displayName' | 'email'>>
): TraderAccountRecord | null {
  const acc = traderAccounts.get(traderId);
  if (!acc) return null;
  if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
    acc.displayName = patch.displayName.trim().slice(0, 80);
  }
  if (typeof patch.email === 'string') {
    acc.email = patch.email.trim().toLowerCase().slice(0, 160) || undefined;
  }
  const member = vipMembers.get(traderId);
  if (member) {
    if (patch.displayName && patch.displayName.trim()) member.displayName = acc.displayName;
    if (patch.email) member.email = acc.email;
  }
  schedulePersist();
  return { ...acc };
}

export function listActiveRememberSessionTraders(): string[] {
  const nowMs = Date.now();
  const ids = new Set<string>();
  for (const rec of rememberTokens.values()) {
    if (Date.parse(rec.expiresAt) > nowMs) ids.add(rec.traderId);
  }
  return Array.from(ids);
}

export function deleteSignalRecord(id: string): boolean {
  const idx = tradeSignals.findIndex((s) => s.id === id && isVisible(s));
  if (idx === -1) return false;
  tradeSignals.splice(idx, 1);
  schedulePersist();
  return true;
}

export function exportFullMainStoreState(): Record<string, unknown> {
  return JSON.parse(buildStorePayloadJson()) as Record<string, unknown>;
}

export function importFullMainStoreState(raw: Record<string, unknown>): boolean {
  if (!raw || typeof raw !== 'object') return false;
  if (typeof raw.signalCounter === 'number') signalCounter = raw.signalCounter;
  if (typeof raw.ahUidCounter === 'number' && raw.ahUidCounter >= 0) {
    ahUidCounter = raw.ahUidCounter;
  }
  if (Array.isArray(raw.tradeSignals)) {
    tradeSignals.length = 0;
    tradeSignals.push(...(raw.tradeSignals as TradeSignal[]));
  }
  if (Array.isArray(raw.journalEntries)) {
    journalEntries.length = 0;
    journalEntries.push(...(raw.journalEntries as JournalEntry[]));
  }
  if (Array.isArray(raw.priceAlerts)) {
    priceAlerts.length = 0;
    priceAlerts.push(...(raw.priceAlerts as PriceAlert[]));
  }
  if (Array.isArray(raw.chartLayouts)) {
    chartLayouts.length = 0;
    chartLayouts.push(...(raw.chartLayouts as ChartLayout[]));
  }
  if (Array.isArray(raw.chartTemplates)) {
    chartTemplates.length = 0;
    chartTemplates.push(...(raw.chartTemplates as ChartTemplate[]));
  }
  if (Array.isArray(raw.vipMessages)) {
    vipMessages.length = 0;
    vipMessages.push(...(raw.vipMessages as VipMessage[]));
  }
  if (Array.isArray(raw.vipMembers)) {
    vipMembers.clear();
    for (const [k, v] of raw.vipMembers as Array<[string, VipMember]>) {
      if (k && v) vipMembers.set(k, v);
    }
  }
  if (Array.isArray(raw.traderAccounts)) {
    traderAccounts.clear();
    for (const [k, v] of raw.traderAccounts as Array<[string, TraderAccountRecord]>) {
      if (k && v) traderAccounts.set(k, v);
    }
  }
  if (Array.isArray(raw.userProfiles)) {
    userProfiles.clear();
    for (const [k, v] of raw.userProfiles as Array<[string, StoredUserProfileMeta]>) {
      if (k && v) userProfiles.set(k, v);
    }
  }
  if (Array.isArray(raw.userWorkspaces)) {
    userWorkspaces.clear();
    for (const [k, v] of raw.userWorkspaces as Array<[string, UserWorkspacePreferences]>) {
      if (k && v && v.traderId) userWorkspaces.set(k, v);
    }
  }
  if (Array.isArray(raw.tradersPosts)) {
    tradersPosts.length = 0;
    tradersPosts.push(...(raw.tradersPosts as TradersPost[]));
  }
  if (Array.isArray(raw.tradersMedia)) {
    tradersMedia.length = 0;
    tradersMedia.push(...(raw.tradersMedia as TradersMediaRecord[]));
  }
  if (Array.isArray(raw.userNotifications)) {
    userNotifications.length = 0;
    userNotifications.push(...(raw.userNotifications as UserNotificationRecord[]).slice(0, 4000));
  }
  if (raw.officialAdminProfile && typeof raw.officialAdminProfile === 'object') {
    officialAdminProfile = {
      ...officialAdminProfile,
      ...(raw.officialAdminProfile as OfficialAdminProfile),
    };
  }
  if (Array.isArray(raw.customAiProviders)) {
    customAiProviders.length = 0;
    customAiProviders.push(...(raw.customAiProviders as CustomAiProviderRecord[]).filter((p) => p && p.id && p.apiKey));
  }
  if (typeof raw.activeCustomProviderId === 'string' || raw.activeCustomProviderId === null) {
    activeCustomProviderId = raw.activeCustomProviderId;
  }
  if (Array.isArray(raw.userStrategies)) {
    userStrategies.clear();
    for (const [k, v] of raw.userStrategies as Array<[string, UserCustomStrategy]>) userStrategies.set(k, v);
  }
  if (Array.isArray(raw.backtestHistory)) {
    backtestHistory.length = 0;
    backtestHistory.push(...(raw.backtestHistory as BacktestResult[]));
  }
  if (Array.isArray(raw.paperAccounts)) {
    paperAccounts.clear();
    for (const [k, v] of raw.paperAccounts as Array<[string, PaperAccountState]>) paperAccounts.set(k, v);
  }
  if (Array.isArray(raw.sentimentHistory)) {
    sentimentHistoryStore.clear();
    for (const [k, list] of raw.sentimentHistory as Array<[string, SentimentHistoryPoint[]]>) {
      if (k && Array.isArray(list)) sentimentHistoryStore.set(k, list.slice(-500));
    }
  }
  if (Array.isArray(raw.sentimentAlerts)) {
    sentimentAlerts.length = 0;
    sentimentAlerts.push(...(raw.sentimentAlerts as SentimentAlertRule[]));
  }
  if (Array.isArray(raw.auditLogs)) {
    auditLogs.length = 0;
    auditLogs.push(...(raw.auditLogs as AuditLogEntry[]).slice(0, 500));
  }
  if (raw.lastAuditSnapshot && typeof raw.lastAuditSnapshot === 'object') {
    lastAuditSnapshot = raw.lastAuditSnapshot as SelfAuditReport;
  }
  backfillMissingAhUids();
  flushStoreSync();
  return true;
}

export function getUserWorkspace(traderId: string): UserWorkspacePreferences | null {
  const existing = userWorkspaces.get(traderId);
  return existing ? { ...existing } : null;
}

export function mergeSaveUserWorkspace(
  traderId: string,
  patch: Partial<Omit<UserWorkspacePreferences, 'traderId' | 'updatedAt'>>
): UserWorkspacePreferences {
  const prev = userWorkspaces.get(traderId);
  const now = new Date().toISOString();
  const next: UserWorkspacePreferences = {
    traderId,
    themeMode: patch.themeMode === 'light' || patch.themeMode === 'dark' ? patch.themeMode : prev?.themeMode,
    indicators:
      patch.indicators && typeof patch.indicators === 'object'
        ? { ...(prev?.indicators || {}), ...patch.indicators }
        : prev?.indicators,
    indicatorSettings:
      patch.indicatorSettings && typeof patch.indicatorSettings === 'object'
        ? { ...(prev?.indicatorSettings || {}), ...patch.indicatorSettings }
        : prev?.indicatorSettings,
    chartSettings:
      patch.chartSettings && typeof patch.chartSettings === 'object'
        ? { ...(prev?.chartSettings || {}), ...patch.chartSettings }
        : prev?.chartSettings,
    voiceSettings:
      patch.voiceSettings && typeof patch.voiceSettings === 'object'
        ? { ...(prev?.voiceSettings || {}), ...patch.voiceSettings }
        : prev?.voiceSettings,
    defaultSymbol:
      typeof patch.defaultSymbol === 'string' && patch.defaultSymbol.trim()
        ? patch.defaultSymbol.trim().slice(0, 20)
        : prev?.defaultSymbol,
    defaultTimeframe:
      typeof patch.defaultTimeframe === 'string' && patch.defaultTimeframe.trim()
        ? patch.defaultTimeframe.trim().slice(0, 12)
        : prev?.defaultTimeframe,
    migratedFromLocalAt:
      typeof patch.migratedFromLocalAt === 'string'
        ? prev?.migratedFromLocalAt || patch.migratedFromLocalAt
        : prev?.migratedFromLocalAt,
    updatedAt: now,
  };
  userWorkspaces.set(traderId, next);
  schedulePersist();
  return { ...next };
}

export function saveSelfAuditSnapshot(report: SelfAuditReport): SelfAuditReport {
  lastAuditSnapshot = report;
  schedulePersist();
  return report;
}

export function getLatestSelfAuditSnapshot(): SelfAuditReport | null {
  return lastAuditSnapshot;
}

// ==========================================
// TRACK 3: AH UID, PROFILES, TRADERS FEED, OFFICIAL ADMIN & NOTIFICATIONS
// ==========================================

export function getOrAssignAhUid(traderId: string): string {
  const existing = traderAccounts.get(traderId);
  if (existing) {
    if (!existing.ahUid) {
      existing.ahUid = allocateUniqueAhUid();
      const member = vipMembers.get(traderId);
      if (member) member.ahUid = existing.ahUid;
      flushStoreSync();
    }
    return existing.ahUid;
  }
  const created = resolveOrCreateTraderAccount({ accountKey: traderId, displayName: 'AH Trader' });
  return created.ahUid || allocateUniqueAhUid();
}

export function isReservedOfficialName(name: string): boolean {
  const normalized = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return false;
  const officialNormalized = officialAdminProfile.displayName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (normalized === officialNormalized) return true;
  return (
    normalized === 'official ah trading' ||
    normalized === 'ah trading official' ||
    normalized === 'ah trading admin' ||
    normalized === 'master admin' ||
    normalized === 'ah trading' ||
    normalized.includes('official ah trading')
  );
}

export function getOfficialAdminProfile(): OfficialAdminProfile {
  return { ...officialAdminProfile };
}

export function updateOfficialAdminProfile(
  patch: Partial<Pick<OfficialAdminProfile, 'displayName' | 'avatarUrl' | 'description' | 'badgeLabel'>>,
  adminActor: string
): OfficialAdminProfile {
  const now = new Date().toISOString();
  officialAdminProfile = {
    ...officialAdminProfile,
    ...(typeof patch.displayName === 'string' && patch.displayName.trim()
      ? { displayName: patch.displayName.trim().slice(0, 60) }
      : {}),
    ...(typeof patch.avatarUrl === 'string' ? { avatarUrl: patch.avatarUrl.trim().slice(0, 300) } : {}),
    ...(typeof patch.description === 'string'
      ? { description: patch.description.trim().slice(0, 400) }
      : {}),
    ...(typeof patch.badgeLabel === 'string' && patch.badgeLabel.trim()
      ? { badgeLabel: patch.badgeLabel.trim().slice(0, 40) }
      : {}),
    updatedAt: now,
    updatedBy: adminActor,
  };
  // Keep official admin posts synchronized with updated name & avatar
  for (const post of tradersPosts) {
    if (post.isOfficialAdmin) {
      post.authorName = officialAdminProfile.displayName;
      post.authorAvatarUrl = officialAdminProfile.avatarUrl || undefined;
      post.officialBadgeLabel = officialAdminProfile.badgeLabel;
    }
    for (const c of post.comments) {
      if (c.isOfficialAdmin) {
        c.authorName = officialAdminProfile.displayName;
        c.authorAvatarUrl = officialAdminProfile.avatarUrl || undefined;
      }
    }
  }
  schedulePersist();
  return getOfficialAdminProfile();
}

export function getUserProfile(traderId: string): UserProfileData {
  let acc = traderAccounts.get(traderId);
  if (!acc) {
    acc = resolveOrCreateTraderAccount({ accountKey: traderId, displayName: 'AH Trader' });
  }
  const ahUid = getOrAssignAhUid(acc.traderId);
  const meta = userProfiles.get(acc.traderId);
  const vip = getOrCreateVipMember(acc.traderId, acc.displayName, acc.email);
  return {
    traderId: acc.traderId,
    ahUid,
    displayName: acc.displayName || 'AH Trader',
    email: acc.email,
    bio: meta?.bio || '',
    avatarUrl: meta?.avatarUrl || '',
    vipStatus: vip.status,
    vipPlan: vip.plan,
    createdAt: acc.createdAt,
    lastLoginAt: acc.lastLoginAt,
    updatedAt: meta?.updatedAt || acc.lastLoginAt || acc.createdAt,
  };
}

export function updateUserProfile(
  traderId: string,
  patch: { displayName?: string; bio?: string }
): UserProfileData {
  const existingAcc = traderAccounts.get(traderId) || resolveOrCreateTraderAccount({ accountKey: traderId });
  const ahUid = getOrAssignAhUid(existingAcc.traderId);
  const now = new Date().toISOString();
  if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
    const cleanName = patch.displayName.trim().slice(0, 80);
    existingAcc.displayName = cleanName;
    const member = vipMembers.get(existingAcc.traderId);
    if (member) member.displayName = cleanName;
    for (const post of tradersPosts) {
      if (!post.isOfficialAdmin && post.authorId === existingAcc.traderId) {
        post.authorName = cleanName;
      }
      for (const c of post.comments) {
        if (!c.isOfficialAdmin && c.authorId === existingAcc.traderId) {
          c.authorName = cleanName;
        }
      }
    }
  }
  const prevMeta = userProfiles.get(existingAcc.traderId) || { bio: '', avatarUrl: '', updatedAt: now };
  const nextMeta: StoredUserProfileMeta = {
    bio: typeof patch.bio === 'string' ? patch.bio.trim().slice(0, 320) : prevMeta.bio,
    avatarUrl: prevMeta.avatarUrl,
    updatedAt: now,
  };
  userProfiles.set(existingAcc.traderId, nextMeta);
  // Keep ahUid synchronized
  existingAcc.ahUid = ahUid;
  schedulePersist();
  return getUserProfile(existingAcc.traderId);
}

export function updateUserAvatarUrl(traderId: string, avatarUrl: string): { profile: UserProfileData; previousAvatarUrl: string } {
  const acc = traderAccounts.get(traderId) || resolveOrCreateTraderAccount({ accountKey: traderId });
  const now = new Date().toISOString();
  const prevMeta = userProfiles.get(acc.traderId) || { bio: '', avatarUrl: '', updatedAt: now };
  const previousAvatarUrl = prevMeta.avatarUrl;
  userProfiles.set(acc.traderId, {
    bio: prevMeta.bio,
    avatarUrl: avatarUrl.trim().slice(0, 300),
    updatedAt: now,
  });
  for (const post of tradersPosts) {
    if (!post.isOfficialAdmin && post.authorId === acc.traderId) {
      post.authorAvatarUrl = avatarUrl.trim().slice(0, 300) || undefined;
    }
    for (const c of post.comments) {
      if (!c.isOfficialAdmin && c.authorId === acc.traderId) {
        c.authorAvatarUrl = avatarUrl.trim().slice(0, 300) || undefined;
      }
    }
  }
  schedulePersist();
  return { profile: getUserProfile(acc.traderId), previousAvatarUrl };
}

export function clearUserAvatarUrl(traderId: string): { profile: UserProfileData; removedUrl: string } {
  return (() => {
    const res = updateUserAvatarUrl(traderId, '');
    return { profile: res.profile, removedUrl: res.previousAvatarUrl };
  })();
}

export function registerTradersMedia(input: {
  ownerId: string;
  filename: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  sizeBytes: number;
  url: string;
  postId?: string;
}): TradersMediaRecord {
  const ownerUid = getOrAssignAhUid(input.ownerId);
  const record: TradersMediaRecord = {
    id: crypto.randomUUID(),
    ownerId: input.ownerId,
    ownerUid,
    postId: input.postId,
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    url: input.url,
    createdAt: new Date().toISOString(),
  };
  tradersMedia.unshift(record);
  if (tradersMedia.length > 800) tradersMedia.pop();
  schedulePersist();
  return { ...record };
}

export function getTradersMediaById(mediaId: string): TradersMediaRecord | null {
  const found = tradersMedia.find((m) => m.id === mediaId);
  return found ? { ...found } : null;
}

export function listTradersMediaForUser(traderId: string): TradersMediaRecord[] {
  return tradersMedia.filter((m) => m.ownerId === traderId).map((m) => ({ ...m }));
}

export function deleteTradersMediaById(mediaId: string): TradersMediaRecord | null {
  const idx = tradersMedia.findIndex((m) => m.id === mediaId);
  if (idx === -1) return null;
  const [removed] = tradersMedia.splice(idx, 1);
  // Clear matching imageUrl on any post referencing this media
  for (const p of tradersPosts) {
    if (p.mediaId === mediaId || p.imageUrl === removed.url) {
      p.imageUrl = undefined;
      p.mediaId = undefined;
      p.imageMimeType = undefined;
      p.updatedAt = new Date().toISOString();
    }
  }
  schedulePersist();
  return { ...removed };
}

export function listTradersPosts(): TradersPost[] {
  return [...tradersPosts]
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    })
    .map((p) => ({
      ...p,
      likes: [...p.likes],
      comments: p.comments.map((c) => ({ ...c })),
    }));
}

export function getTradersPostById(postId: string): TradersPost | null {
  const p = tradersPosts.find((item) => item.id === postId);
  if (!p) return null;
  return {
    ...p,
    likes: [...p.likes],
    comments: p.comments.map((c) => ({ ...c })),
  };
}

export function listTradersPostsByUser(traderId: string): TradersPost[] {
  return tradersPosts
    .filter((p) => p.authorId === traderId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((p) => ({
      ...p,
      likes: [...p.likes],
      comments: p.comments.map((c) => ({ ...c })),
    }));
}

export function listLikesByUser(traderId: string): Array<{
  postId: string;
  postAuthorUid: string;
  postAuthorName: string;
  postSnippet: string;
  postCreatedAt: string;
}> {
  return tradersPosts
    .filter((p) => p.likes.includes(traderId))
    .map((p) => ({
      postId: p.id,
      postAuthorUid: p.authorUid,
      postAuthorName: p.authorName,
      postSnippet: (p.title ? `${p.title}: ` : '') + p.text.slice(0, 120),
      postCreatedAt: p.createdAt,
    }));
}

export function listCommentsByUser(
  traderId: string
): Array<TradersPostComment & { postSnippet: string; postAuthorName: string }> {
  const results: Array<TradersPostComment & { postSnippet: string; postAuthorName: string }> = [];
  for (const p of tradersPosts) {
    for (const c of p.comments) {
      if (c.authorId === traderId) {
        results.push({
          ...c,
          postSnippet: (p.title ? `${p.title}: ` : '') + p.text.slice(0, 100),
          postAuthorName: p.authorName,
        });
      }
    }
  }
  return results.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function createTradersPost(input: {
  authorId: string;
  isOfficialAdmin?: boolean;
  category?: TradersPostCategory;
  announcementCategory?: SyncedAnnouncementCategory;
  announcementId?: string;
  title?: string;
  text: string;
  imageUrl?: string;
  mediaId?: string;
  imageMimeType?: string;
  pinned?: boolean;
}): TradersPost {
  const now = new Date().toISOString();
  const isOfficial = Boolean(input.isOfficialAdmin);
  const profile = isOfficial ? null : getUserProfile(input.authorId);
  const post: TradersPost = {
    id: crypto.randomUUID(),
    authorId: isOfficial ? 'OFFICIAL_AH_ADMIN' : input.authorId,
    authorUid: isOfficial ? 'AH-OFFICIAL' : profile!.ahUid,
    authorName: isOfficial ? officialAdminProfile.displayName : profile!.displayName,
    authorAvatarUrl: isOfficial
      ? officialAdminProfile.avatarUrl || undefined
      : profile!.avatarUrl || undefined,
    isOfficialAdmin: isOfficial,
    officialBadgeLabel: isOfficial ? officialAdminProfile.badgeLabel : undefined,
    category: input.category || 'DISCUSSION',
    ...(input.announcementCategory ? { announcementCategory: input.announcementCategory } : {}),
    ...(input.announcementId ? { announcementId: input.announcementId } : {}),
    ...(input.title ? { title: input.title.trim().slice(0, 140) } : {}),
    text: input.text.trim().slice(0, 4000),
    ...(input.imageUrl ? { imageUrl: input.imageUrl.trim().slice(0, 300) } : {}),
    ...(input.mediaId ? { mediaId: input.mediaId } : {}),
    ...(input.imageMimeType ? { imageMimeType: input.imageMimeType } : {}),
    pinned: Boolean(input.pinned),
    likes: [],
    comments: [],
    createdAt: now,
    updatedAt: now,
  };
  if (input.mediaId) {
    const m = tradersMedia.find((item) => item.id === input.mediaId);
    if (m) m.postId = post.id;
  }
  tradersPosts.unshift(post);
  if (tradersPosts.length > 500) tradersPosts.pop();
  schedulePersist();
  return getTradersPostById(post.id)!;
}

export function upsertAnnouncementTradersPost(input: {
  announcementId: string;
  title: string;
  text: string;
  category: SyncedAnnouncementCategory;
  pinned: boolean;
  imageUrl?: string | null;
}): TradersPost {
  const existing = tradersPosts.find((p) => p.announcementId === input.announcementId);
  const now = new Date().toISOString();
  if (existing) {
    existing.title = input.title.trim().slice(0, 140);
    existing.text = input.text.trim().slice(0, 4000);
    existing.announcementCategory = input.category;
    existing.pinned = input.pinned;
    if (input.imageUrl !== undefined) {
      existing.imageUrl = input.imageUrl ? input.imageUrl.trim().slice(0, 300) : undefined;
    }
    existing.authorName = officialAdminProfile.displayName;
    existing.authorAvatarUrl = officialAdminProfile.avatarUrl || undefined;
    existing.officialBadgeLabel = officialAdminProfile.badgeLabel;
    existing.updatedAt = now;
    schedulePersist();
    return getTradersPostById(existing.id)!;
  }
  return createTradersPost({
    authorId: 'OFFICIAL_AH_ADMIN',
    isOfficialAdmin: true,
    category: 'ANNOUNCEMENT',
    announcementCategory: input.category,
    announcementId: input.announcementId,
    title: input.title,
    text: input.text,
    ...(input.imageUrl ? { imageUrl: input.imageUrl.trim().slice(0, 300) } : {}),
    pinned: input.pinned,
  });
}

export function deleteTradersPostByAnnouncementId(announcementId: string): string | null {
  const idx = tradersPosts.findIndex((p) => p.announcementId === announcementId);
  if (idx === -1) return null;
  const [removed] = tradersPosts.splice(idx, 1);
  schedulePersist();
  return removed.id;
}

export function toggleTradersPostLike(postId: string, traderId: string): TradersPost | null {
  const post = tradersPosts.find((p) => p.id === postId);
  if (!post) return null;
  if (post.likes.includes(traderId)) {
    post.likes = post.likes.filter((id) => id !== traderId);
  } else {
    post.likes = [...post.likes, traderId];
  }
  post.updatedAt = new Date().toISOString();
  schedulePersist();
  return getTradersPostById(post.id);
}

export function addTradersPostComment(input: {
  postId: string;
  authorId: string;
  isOfficialAdmin?: boolean;
  text: string;
}): { post: TradersPost; comment: TradersPostComment } | null {
  const post = tradersPosts.find((p) => p.id === input.postId);
  if (!post) return null;
  const isOfficial = Boolean(input.isOfficialAdmin);
  const profile = isOfficial ? null : getUserProfile(input.authorId);
  const comment: TradersPostComment = {
    id: crypto.randomUUID(),
    postId: post.id,
    authorId: isOfficial ? 'OFFICIAL_AH_ADMIN' : input.authorId,
    authorUid: isOfficial ? 'AH-OFFICIAL' : profile!.ahUid,
    authorName: isOfficial ? officialAdminProfile.displayName : profile!.displayName,
    authorAvatarUrl: isOfficial
      ? officialAdminProfile.avatarUrl || undefined
      : profile!.avatarUrl || undefined,
    isOfficialAdmin: isOfficial,
    text: input.text.trim().slice(0, 1200),
    createdAt: new Date().toISOString(),
  };
  post.comments.push(comment);
  post.updatedAt = comment.createdAt;
  schedulePersist();
  return { post: getTradersPostById(post.id)!, comment: { ...comment } };
}

export function deleteTradersPostComment(postId: string, commentId: string): { post: TradersPost; removed: TradersPostComment } | null {
  const post = tradersPosts.find((p) => p.id === postId);
  if (!post) return null;
  const idx = post.comments.findIndex((c) => c.id === commentId);
  if (idx === -1) return null;
  const [removed] = post.comments.splice(idx, 1);
  post.updatedAt = new Date().toISOString();
  schedulePersist();
  return { post: getTradersPostById(post.id)!, removed: { ...removed } };
}

export function toggleTradersPostPin(postId: string): TradersPost | null {
  const post = tradersPosts.find((p) => p.id === postId);
  if (!post) return null;
  post.pinned = !post.pinned;
  post.updatedAt = new Date().toISOString();
  schedulePersist();
  return getTradersPostById(post.id);
}

export function deleteTradersPost(postId: string): TradersPost | null {
  const idx = tradersPosts.findIndex((p) => p.id === postId);
  if (idx === -1) return null;
  const [removed] = tradersPosts.splice(idx, 1);
  schedulePersist();
  return { ...removed };
}

export function createSyncedUserNotifications(input: {
  announcementId: string;
  title: string;
  detail: string;
  category: SyncedAnnouncementCategory;
  severity: 'INFO' | 'GOLD' | 'WARNING' | 'CRITICAL';
  targetAudience: 'ALL' | 'FREE' | 'PAID' | 'VIP';
  deepLinkUrl: string;
  imageUrl?: string;
}): UserNotificationRecord[] {
  const level: UserNotificationRecord['level'] =
    input.severity === 'CRITICAL' || input.severity === 'WARNING'
      ? 'warning'
      : input.severity === 'GOLD'
      ? 'success'
      : 'info';
  const now = new Date().toISOString();
  const createdList: UserNotificationRecord[] = [];
  for (const acc of traderAccounts.values()) {
    const vip = vipMembers.get(acc.traderId);
    const isPaidOrVip = Boolean(vip && vip.status === 'active' && vip.plan !== 'FREE');
    if (input.targetAudience === 'PAID' || input.targetAudience === 'VIP') {
      if (!isPaidOrVip) continue;
    } else if (input.targetAudience === 'FREE') {
      if (isPaidOrVip) continue;
    }
    const rec: UserNotificationRecord = {
      id: crypto.randomUUID(),
      traderId: acc.traderId,
      announcementId: input.announcementId,
      title: input.title,
      detail: input.detail,
      category: input.category,
      level,
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      deepLinkUrl: input.deepLinkUrl,
      read: false,
      clicked: false,
      createdAt: now,
    };
    userNotifications.unshift(rec);
    createdList.push(rec);
  }
  if (userNotifications.length > 4000) {
    userNotifications.length = 4000;
  }
  schedulePersist();
  return createdList;
}

export function updateNotificationsForAnnouncement(
  announcementId: string,
  patch: { title?: string; detail?: string; category?: SyncedAnnouncementCategory; imageUrl?: string | null }
): number {
  let count = 0;
  for (const n of userNotifications) {
    if (n.announcementId === announcementId) {
      if (patch.title) n.title = patch.title;
      if (patch.detail) n.detail = patch.detail;
      if (patch.category) n.category = patch.category;
      if (patch.imageUrl !== undefined) {
        n.imageUrl = patch.imageUrl || undefined;
      }
      count += 1;
    }
  }
  if (count > 0) schedulePersist();
  return count;
}

export function deleteNotificationsForAnnouncement(announcementId: string): number {
  let removed = 0;
  for (let i = userNotifications.length - 1; i >= 0; i -= 1) {
    if (userNotifications[i].announcementId === announcementId) {
      userNotifications.splice(i, 1);
      removed += 1;
    }
  }
  if (removed > 0) schedulePersist();
  return removed;
}

export function listNotificationsForUser(traderId: string): UserNotificationRecord[] {
  return userNotifications
    .filter((n) => n.traderId === traderId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 120)
    .map((n) => ({ ...n }));
}

export function markNotificationRead(notificationId: string, traderId: string): UserNotificationRecord | null {
  const n = userNotifications.find((item) => item.id === notificationId && item.traderId === traderId);
  if (!n) return null;
  if (!n.read) {
    n.read = true;
    n.readAt = new Date().toISOString();
    schedulePersist();
  }
  return { ...n };
}

export function markNotificationClicked(notificationId: string, traderId: string): UserNotificationRecord | null {
  const n = userNotifications.find((item) => item.id === notificationId && item.traderId === traderId);
  if (!n) return null;
  const now = new Date().toISOString();
  n.read = true;
  if (!n.readAt) n.readAt = now;
  n.clicked = true;
  if (!n.clickedAt) n.clickedAt = now;
  schedulePersist();
  return { ...n };
}

export function markAllNotificationsReadForUser(traderId: string): number {
  let count = 0;
  const now = new Date().toISOString();
  for (const n of userNotifications) {
    if (n.traderId === traderId && !n.read) {
      n.read = true;
      n.readAt = now;
      count += 1;
    }
  }
  if (count > 0) schedulePersist();
  return count;
}

export function clearNotificationsForUser(traderId: string): number {
  let count = 0;
  for (let i = userNotifications.length - 1; i >= 0; i -= 1) {
    if (userNotifications[i].traderId === traderId) {
      userNotifications.splice(i, 1);
      count += 1;
    }
  }
  if (count > 0) schedulePersist();
  return count;
}

export function getAnnouncementEngagementStats(announcementId: string): {
  deliveredCount: number;
  readCount: number;
  clickedCount: number;
} {
  let deliveredCount = 0;
  let readCount = 0;
  let clickedCount = 0;
  for (const n of userNotifications) {
    if (n.announcementId === announcementId) {
      deliveredCount += 1;
      if (n.read) readCount += 1;
      if (n.clicked) clickedCount += 1;
    }
  }
  return { deliveredCount, readCount, clickedCount };
}

export function getSafeUserActivityForInspector(traderId: string): {
  ahUid: string;
  traderId: string;
  accountKeyMasked: string;
  firebaseLinked: boolean;
  hasActiveSession: boolean;
  createdAt: string;
  lastLoginAt: string;
  recentAuditEvents: AuditLogEntry[];
} {
  const acc = traderAccounts.get(traderId) || resolveOrCreateTraderAccount({ accountKey: traderId });
  const ahUid = getOrAssignAhUid(acc.traderId);
  const activeSessions = new Set(listActiveRememberSessionTraders());
  const recentAuditEvents = auditLogs
    .filter(
      (a) =>
        a.target === acc.traderId ||
        a.target === ahUid ||
        a.targetUserUid === ahUid ||
        a.actor === acc.traderId
    )
    .slice(0, 30);
  return {
    ahUid,
    traderId: acc.traderId,
    accountKeyMasked: maskSecretKey(acc.accountKey || acc.traderId),
    firebaseLinked: Boolean(acc.firebaseUid),
    hasActiveSession: activeSessions.has(acc.traderId),
    createdAt: acc.createdAt,
    lastLoginAt: acc.lastLoginAt,
    recentAuditEvents,
  };
}

