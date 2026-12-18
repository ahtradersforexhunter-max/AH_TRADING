import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  GlobalMeetingState,
  MeetingAccessMode,
  MeetingConnectionStatus,
  MeetingHistoryRecord,
  MeetingHostChangeEntry,
  MeetingMicState,
  MeetingParticipant,
  MeetingSecurityMode,
  MeetingUserAccessResult,
  VipMember,
} from '../src/types/trading.ts';
import type { MeetingAdminConfigPublic } from '../src/types/admin.ts';

const DATA_DIR = path.resolve(process.env.AH_DATA_DIR || path.resolve(process.cwd(), '.data'));
const MEETING_STORE_PATH = path.join(DATA_DIR, 'meeting_store.json');

interface MeetingParticipantInternal extends MeetingParticipant {
  joinedOrder: number;
}

interface ActiveMeetingInternal {
  meetingId: string;
  title: string;
  createdByTraderId: string;
  createdByUid: string;
  createdByName: string;
  hostTraderId: string | null;
  hostUid: string | null;
  hostName: string | null;
  startedAt: string;
  participants: Map<string, MeetingParticipantInternal>;
  historyParticipants: Map<
    string,
    {
      traderId: string;
      ahUid: string;
      displayName: string;
      joinedAt: string;
      leftAt?: string;
    }
  >;
  peakParticipants: number;
  hostChanges: MeetingHostChangeEntry[];
  joinSeq: number;
}

interface PersistedMeetingConfig {
  enabled: boolean;
  title: string;
  accessMode: MeetingAccessMode;
  securityMode: MeetingSecurityMode;
  selectedAllowUids: string[];
  uidOverrides: Record<string, 'ALLOW' | 'LOCK'>;
  staffPasswordHash?: string;
  roomPasswordHash?: string;
  updatedAt: string;
  updatedBy?: string;
}

interface PersistedMeetingStore {
  config: PersistedMeetingConfig;
  history: MeetingHistoryRecord[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function hashMeetingPassword(raw: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyMeetingPassword(raw: string, storedHash?: string): boolean {
  if (!raw || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const [, salt, hex] = parts;
    const expected = Buffer.from(hex, 'hex');
    const actual = crypto.scryptSync(raw, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

const DEFAULT_CONFIG: PersistedMeetingConfig = {
  enabled: true,
  title: 'AH TRADERS Global Voice Room',
  accessMode: 'FREE_ALL',
  securityMode: 'ALL_USERS',
  selectedAllowUids: [],
  uidOverrides: {},
  updatedAt: nowIso(),
};

let storeState: PersistedMeetingStore = {
  config: { ...DEFAULT_CONFIG },
  history: [],
};

let activeMeeting: ActiveMeetingInternal | null = null;
let lastEndedAt: string | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function loadMeetingStore(): void {
  try {
    if (!fs.existsSync(MEETING_STORE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(MEETING_STORE_PATH, 'utf8')) as Partial<PersistedMeetingStore>;
    if (raw.config && typeof raw.config === 'object') {
      storeState.config = {
        ...DEFAULT_CONFIG,
        ...raw.config,
        selectedAllowUids: Array.isArray(raw.config.selectedAllowUids)
          ? raw.config.selectedAllowUids.filter((x): x is string => typeof x === 'string')
          : [],
        uidOverrides:
          raw.config.uidOverrides && typeof raw.config.uidOverrides === 'object'
            ? raw.config.uidOverrides
            : {},
      };
    }
    if (Array.isArray(raw.history)) {
      storeState.history = raw.history.slice(0, 100);
    }
  } catch {
    // Start cleanly
  }
}

function scheduleMeetingStoreSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${MEETING_STORE_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(storeState, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, MEETING_STORE_PATH);
    } catch {
      // Non-fatal
    }
  }, 150);
}

loadMeetingStore();

export function getMeetingIceConfig(): {
  iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
  turnConfigured: boolean;
} {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrl = process.env.TURN_URL?.trim();
  if (turnUrl) {
    const entry: { urls: string; username?: string; credential?: string } = { urls: turnUrl };
    if (process.env.TURN_USERNAME?.trim()) entry.username = process.env.TURN_USERNAME.trim();
    if (process.env.TURN_CREDENTIAL?.trim()) entry.credential = process.env.TURN_CREDENTIAL.trim();
    iceServers.push(entry);
  }
  return {
    iceServers,
    turnConfigured: Boolean(turnUrl),
  };
}

export function getPublicMeetingConfig(): MeetingAdminConfigPublic {
  const cfg = storeState.config;
  return {
    enabled: cfg.enabled,
    title: cfg.title,
    accessMode: cfg.accessMode,
    securityMode: cfg.securityMode,
    selectedAllowUids: [...cfg.selectedAllowUids],
    uidOverrides: { ...cfg.uidOverrides },
    staffPasswordConfigured: Boolean(cfg.staffPasswordHash),
    roomPasswordConfigured: Boolean(cfg.roomPasswordHash),
    updatedAt: cfg.updatedAt,
    updatedBy: cfg.updatedBy,
  };
}

export function getPublicMeetingState(): GlobalMeetingState {
  const cfg = storeState.config;
  const participants: MeetingParticipant[] = activeMeeting
    ? Array.from(activeMeeting.participants.values())
        .sort((a, b) => a.joinedOrder - b.joinedOrder)
        .map(({ joinedOrder: _jo, ...rest }) => ({ ...rest }))
    : [];

  return {
    status: activeMeeting ? 'LIVE' : 'OFFLINE',
    meetingId: activeMeeting?.meetingId || null,
    title: activeMeeting?.title || cfg.title,
    enabled: cfg.enabled,
    accessMode: cfg.accessMode,
    securityMode: cfg.securityMode,
    staffPasswordConfigured: Boolean(cfg.staffPasswordHash),
    roomPasswordConfigured: Boolean(cfg.roomPasswordHash),
    createdByTraderId: activeMeeting?.createdByTraderId || null,
    createdByUid: activeMeeting?.createdByUid || null,
    createdByName: activeMeeting?.createdByName || null,
    hostTraderId: activeMeeting?.hostTraderId || null,
    hostUid: activeMeeting?.hostUid || null,
    hostName: activeMeeting?.hostName || null,
    startedAt: activeMeeting?.startedAt || null,
    endedAt: activeMeeting ? null : lastEndedAt,
    participants,
    totalActiveCount: participants.length,
    architectureSummary:
      'Single Global Shared Two-Way WebRTC Voice Room · Real YOUR PROFILE Synced Identity · Backend Access & Password Gate',
  };
}

export function listMeetingHistory(): MeetingHistoryRecord[] {
  return [...storeState.history];
}

export function evaluateMeetingUserAccess(params: {
  traderId: string;
  ahUid: string;
  isAdmin: boolean;
  vipMember?: VipMember | null;
}): MeetingUserAccessResult {
  const cfg = storeState.config;
  const uidUpper = (params.ahUid || '').toUpperCase();
  const override = cfg.uidOverrides[uidUpper] || cfg.uidOverrides[params.traderId];
  const explicitlyLocked = override === 'LOCK';
  const complimentaryFree = override === 'ALLOW';
  const inSelected =
    cfg.selectedAllowUids.includes(uidUpper) || cfg.selectedAllowUids.includes(params.traderId);

  const requiresPassword =
    !params.isAdmin &&
    !complimentaryFree &&
    (cfg.securityMode === 'STAFF_ONLY' || cfg.securityMode === 'ROOM_PASSWORD');
  const passwordType: MeetingUserAccessResult['passwordType'] = !requiresPassword
    ? 'NONE'
    : cfg.securityMode === 'STAFF_ONLY'
    ? 'STAFF_PASSWORD'
    : 'ROOM_PASSWORD';

  if (params.isAdmin) {
    return {
      allowed: true,
      accessMode: cfg.accessMode,
      securityMode: cfg.securityMode,
      requiresPassword: false,
      passwordType: 'NONE',
      complimentaryFree: true,
      explicitlyLocked: false,
    };
  }

  if (!cfg.enabled || cfg.accessMode === 'LOCKED_DISABLED') {
    return {
      allowed: false,
      reason: 'Meeting Room is currently disabled or locked by administration.',
      accessMode: cfg.accessMode,
      securityMode: cfg.securityMode,
      requiresPassword,
      passwordType,
      complimentaryFree,
      explicitlyLocked,
    };
  }

  if (explicitlyLocked) {
    return {
      allowed: false,
      reason: 'Your account UID has been restricted from joining the Meeting Room.',
      accessMode: cfg.accessMode,
      securityMode: cfg.securityMode,
      requiresPassword,
      passwordType,
      complimentaryFree: false,
      explicitlyLocked: true,
    };
  }

  if (params.vipMember?.status === 'blocked') {
    return {
      allowed: false,
      reason: 'Your community account is blocked by administration.',
      accessMode: cfg.accessMode,
      securityMode: cfg.securityMode,
      requiresPassword,
      passwordType,
      complimentaryFree: false,
      explicitlyLocked: true,
    };
  }

  if (complimentaryFree) {
    return {
      allowed: true,
      accessMode: cfg.accessMode,
      securityMode: cfg.securityMode,
      requiresPassword: false,
      passwordType: 'NONE',
      complimentaryFree: true,
      explicitlyLocked: false,
    };
  }

  if (cfg.accessMode === 'SELECTED_USERS' && !inSelected) {
    return {
      allowed: false,
      reason: 'Meeting Room access is restricted to selected approved user UIDs.',
      accessMode: cfg.accessMode,
      securityMode: cfg.securityMode,
      requiresPassword,
      passwordType,
      complimentaryFree: false,
      explicitlyLocked: false,
    };
  }

  if (cfg.accessMode === 'PAID_ONLY' && params.vipMember?.status !== 'active') {
    return {
      allowed: false,
      reason: 'Meeting Room requires an active Paid/VIP subscription or complimentary UID access.',
      accessMode: cfg.accessMode,
      securityMode: cfg.securityMode,
      requiresPassword,
      passwordType,
      complimentaryFree: false,
      explicitlyLocked: false,
    };
  }

  return {
    allowed: true,
    accessMode: cfg.accessMode,
    securityMode: cfg.securityMode,
    requiresPassword,
    passwordType,
    complimentaryFree: false,
    explicitlyLocked: false,
  };
}

function verifyJoinCredentials(
  access: MeetingUserAccessResult,
  password?: string
): { ok: boolean; reason?: string } {
  if (!access.requiresPassword) return { ok: true };
  const cfg = storeState.config;
  const clean = (password || '').trim();
  if (access.passwordType === 'STAFF_PASSWORD') {
    if (!cfg.staffPasswordHash) {
      return {
        ok: false,
        reason: 'Staff-only meeting password has not been configured by Super Admin yet.',
      };
    }
    if (!verifyMeetingPassword(clean, cfg.staffPasswordHash)) {
      return { ok: false, reason: 'Invalid Staff Meeting Password.' };
    }
    return { ok: true };
  }
  if (access.passwordType === 'ROOM_PASSWORD') {
    if (!cfg.roomPasswordHash) {
      return {
        ok: false,
        reason: 'Meeting Room password has not been configured by Super Admin yet.',
      };
    }
    if (!verifyMeetingPassword(clean, cfg.roomPasswordHash)) {
      return { ok: false, reason: 'Incorrect Meeting Room password.' };
    }
    return { ok: true };
  }
  return { ok: true };
}

function promoteNextHostLocked(reason: string): void {
  if (!activeMeeting) return;
  const prevUid = activeMeeting.hostUid || undefined;
  const prevName = activeMeeting.hostName || undefined;
  const remaining = Array.from(activeMeeting.participants.values()).sort(
    (a, b) => a.joinedOrder - b.joinedOrder
  );
  if (remaining.length === 0) {
    activeMeeting.hostTraderId = null;
    activeMeeting.hostUid = null;
    activeMeeting.hostName = null;
    return;
  }
  const next = remaining[0];
  for (const p of remaining) {
    p.isHost = p.traderId === next.traderId;
  }
  activeMeeting.hostTraderId = next.traderId;
  activeMeeting.hostUid = next.ahUid;
  activeMeeting.hostName = next.displayName;
  activeMeeting.hostChanges.push({
    at: nowIso(),
    fromUid: prevUid,
    fromName: prevName,
    toUid: next.ahUid,
    toName: next.displayName,
    reason,
  });
}

function archiveAndClearMeeting(endedByUid: string, endedByName: string, endReason: string): void {
  if (!activeMeeting) return;
  const endedAt = nowIso();
  lastEndedAt = endedAt;
  const startedMs = Date.parse(activeMeeting.startedAt);
  const durationSec = Number.isFinite(startedMs)
    ? Math.max(0, Math.round((Date.now() - startedMs) / 1000))
    : 0;
  for (const rec of activeMeeting.historyParticipants.values()) {
    if (!rec.leftAt) rec.leftAt = endedAt;
  }
  const historyItem: MeetingHistoryRecord = {
    meetingId: activeMeeting.meetingId,
    title: activeMeeting.title,
    startedAt: activeMeeting.startedAt,
    endedAt,
    durationSec,
    createdByTraderId: activeMeeting.createdByTraderId,
    createdByUid: activeMeeting.createdByUid,
    createdByName: activeMeeting.createdByName,
    finalHostUid: activeMeeting.hostUid,
    finalHostName: activeMeeting.hostName,
    endedByUid,
    endedByName,
    endReason,
    peakParticipants: activeMeeting.peakParticipants,
    totalJoinedCount: activeMeeting.historyParticipants.size,
    participants: Array.from(activeMeeting.historyParticipants.values()),
    hostChanges: [...activeMeeting.hostChanges],
  };
  storeState.history.unshift(historyItem);
  if (storeState.history.length > 100) storeState.history.length = 100;
  activeMeeting = null;
  scheduleMeetingStoreSave();
}

export function startGlobalMeeting(params: {
  traderId: string;
  ahUid: string;
  displayName: string;
  avatarUrl?: string;
  isAdmin: boolean;
  vipMember?: VipMember | null;
  title?: string;
  password?: string;
  joinAsParticipant?: boolean;
}): { ok: boolean; statusCode: number; error?: string; state: GlobalMeetingState } {
  if (activeMeeting) {
    return {
      ok: false,
      statusCode: 409,
      error: 'Global Meeting Room is already LIVE. Join the active meeting instead of creating a duplicate.',
      state: getPublicMeetingState(),
    };
  }

  const access = evaluateMeetingUserAccess({
    traderId: params.traderId,
    ahUid: params.ahUid,
    isAdmin: params.isAdmin,
    vipMember: params.vipMember,
  });
  if (!access.allowed) {
    return {
      ok: false,
      statusCode: 403,
      error: access.reason || 'Meeting Room access denied.',
      state: getPublicMeetingState(),
    };
  }

  const credCheck = verifyJoinCredentials(access, params.password);
  if (!credCheck.ok) {
    return {
      ok: false,
      statusCode: 403,
      error: credCheck.reason || 'Meeting Room password required.',
      state: getPublicMeetingState(),
    };
  }

  const cleanTitle = (params.title || storeState.config.title || 'AH TRADERS Global Voice Room')
    .trim()
    .slice(0, 90);
  const startedAt = nowIso();
  const meetingId = `MTG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const joinAsHost = params.joinAsParticipant !== false;

  activeMeeting = {
    meetingId,
    title: cleanTitle,
    createdByTraderId: params.traderId,
    createdByUid: params.ahUid,
    createdByName: params.displayName,
    hostTraderId: joinAsHost ? params.traderId : null,
    hostUid: joinAsHost ? params.ahUid : null,
    hostName: joinAsHost ? params.displayName : null,
    startedAt,
    participants: new Map(),
    historyParticipants: new Map(),
    peakParticipants: joinAsHost ? 1 : 0,
    hostChanges: [],
    joinSeq: 0,
  };

  if (joinAsHost) {
    activeMeeting.joinSeq += 1;
    activeMeeting.participants.set(params.traderId, {
      traderId: params.traderId,
      ahUid: params.ahUid,
      displayName: params.displayName,
      ...(params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
      isHost: true,
      isAdmin: params.isAdmin,
      micState: 'MIC_MUTED',
      connectionStatus: 'CONNECTING',
      speaking: false,
      joinedAt: startedAt,
      lastSeenAt: startedAt,
      joinedOrder: activeMeeting.joinSeq,
    });
    activeMeeting.historyParticipants.set(params.traderId, {
      traderId: params.traderId,
      ahUid: params.ahUid,
      displayName: params.displayName,
      joinedAt: startedAt,
    });
  }

  return { ok: true, statusCode: 201, state: getPublicMeetingState() };
}

export function joinGlobalMeeting(params: {
  traderId: string;
  ahUid: string;
  displayName: string;
  avatarUrl?: string;
  isAdmin: boolean;
  vipMember?: VipMember | null;
  password?: string;
  connectionStatus?: MeetingConnectionStatus;
  micState?: MeetingMicState;
}): { ok: boolean; statusCode: number; error?: string; state: GlobalMeetingState } {
  if (!activeMeeting) {
    return {
      ok: false,
      statusCode: 404,
      error: 'Meeting Room is currently OFFLINE. Start the meeting first.',
      state: getPublicMeetingState(),
    };
  }

  const access = evaluateMeetingUserAccess({
    traderId: params.traderId,
    ahUid: params.ahUid,
    isAdmin: params.isAdmin,
    vipMember: params.vipMember,
  });
  if (!access.allowed) {
    return {
      ok: false,
      statusCode: 403,
      error: access.reason || 'Meeting Room access denied.',
      state: getPublicMeetingState(),
    };
  }

  const existing = activeMeeting.participants.get(params.traderId);
  if (!existing) {
    const credCheck = verifyJoinCredentials(access, params.password);
    if (!credCheck.ok) {
      return {
        ok: false,
        statusCode: 403,
        error: credCheck.reason || 'Invalid Meeting Room credentials.',
        state: getPublicMeetingState(),
      };
    }
  }

  const now = nowIso();
  if (existing) {
    existing.displayName = params.displayName;
    if (params.avatarUrl !== undefined) existing.avatarUrl = params.avatarUrl || undefined;
    existing.isAdmin = params.isAdmin;
    if (params.connectionStatus) existing.connectionStatus = params.connectionStatus;
    if (params.micState) existing.micState = params.micState;
    existing.lastSeenAt = now;
  } else {
    activeMeeting.joinSeq += 1;
    const becomeHost = !activeMeeting.hostTraderId;
    if (becomeHost) {
      activeMeeting.hostTraderId = params.traderId;
      activeMeeting.hostUid = params.ahUid;
      activeMeeting.hostName = params.displayName;
    }
    activeMeeting.participants.set(params.traderId, {
      traderId: params.traderId,
      ahUid: params.ahUid,
      displayName: params.displayName,
      ...(params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
      isHost: becomeHost || activeMeeting.hostTraderId === params.traderId,
      isAdmin: params.isAdmin,
      micState: params.micState || 'MIC_MUTED',
      connectionStatus: params.connectionStatus || 'CONNECTING',
      speaking: false,
      joinedAt: now,
      lastSeenAt: now,
      joinedOrder: activeMeeting.joinSeq,
    });
    if (!activeMeeting.historyParticipants.has(params.traderId)) {
      activeMeeting.historyParticipants.set(params.traderId, {
        traderId: params.traderId,
        ahUid: params.ahUid,
        displayName: params.displayName,
        joinedAt: now,
      });
    } else {
      const prevHist = activeMeeting.historyParticipants.get(params.traderId)!;
      prevHist.leftAt = undefined;
    }
    activeMeeting.peakParticipants = Math.max(
      activeMeeting.peakParticipants,
      activeMeeting.participants.size
    );
  }

  return { ok: true, statusCode: 200, state: getPublicMeetingState() };
}

export function leaveGlobalMeeting(
  traderId: string,
  reason = 'Participant left meeting'
): { left: boolean; ended: boolean; state: GlobalMeetingState } {
  if (!activeMeeting) {
    return { left: false, ended: false, state: getPublicMeetingState() };
  }
  const existing = activeMeeting.participants.get(traderId);
  if (!existing) {
    return { left: false, ended: false, state: getPublicMeetingState() };
  }

  const now = nowIso();
  activeMeeting.participants.delete(traderId);
  const histRec = activeMeeting.historyParticipants.get(traderId);
  if (histRec) histRec.leftAt = now;

  if (activeMeeting.participants.size === 0) {
    archiveAndClearMeeting(existing.ahUid, existing.displayName, `${reason} (last participant exited)`);
    return { left: true, ended: true, state: getPublicMeetingState() };
  }

  if (activeMeeting.hostTraderId === traderId) {
    promoteNextHostLocked(reason);
  }
  return { left: true, ended: false, state: getPublicMeetingState() };
}

export function endGlobalMeeting(params: {
  traderId: string;
  ahUid: string;
  displayName: string;
  isAdmin: boolean;
  reason?: string;
}): { ok: boolean; statusCode: number; error?: string; state: GlobalMeetingState } {
  if (!activeMeeting) {
    return {
      ok: false,
      statusCode: 404,
      error: 'No active Global Meeting Room to end.',
      state: getPublicMeetingState(),
    };
  }

  const isHost = activeMeeting.hostTraderId === params.traderId;
  if (!params.isAdmin && !isHost) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Only the Meeting Host or Super Admin can end the live meeting.',
      state: getPublicMeetingState(),
    };
  }

  archiveAndClearMeeting(
    params.ahUid,
    params.displayName,
    params.reason || (params.isAdmin && !isHost ? 'Ended by Super Admin' : 'Ended by Meeting Host')
  );
  return { ok: true, statusCode: 200, state: getPublicMeetingState() };
}

export function updateMeetingParticipantState(params: {
  traderId: string;
  micState?: MeetingMicState;
  connectionStatus?: MeetingConnectionStatus;
  speaking?: boolean;
}): { updated: boolean; state: GlobalMeetingState } {
  if (!activeMeeting) {
    return { updated: false, state: getPublicMeetingState() };
  }
  const p = activeMeeting.participants.get(params.traderId);
  if (!p) {
    return { updated: false, state: getPublicMeetingState() };
  }
  if (params.micState) p.micState = params.micState;
  if (params.connectionStatus) p.connectionStatus = params.connectionStatus;
  if (typeof params.speaking === 'boolean') p.speaking = params.speaking;
  p.lastSeenAt = nowIso();
  return { updated: true, state: getPublicMeetingState() };
}

export function kickMeetingParticipant(
  targetTraderId: string,
  adminLabel: string
): { ok: boolean; kickedUid?: string; state: GlobalMeetingState } {
  if (!activeMeeting) {
    return { ok: false, state: getPublicMeetingState() };
  }
  const target = activeMeeting.participants.get(targetTraderId);
  if (!target) {
    return { ok: false, state: getPublicMeetingState() };
  }
  const kickedUid = target.ahUid;
  leaveGlobalMeeting(targetTraderId, `Removed by ${adminLabel}`);
  return { ok: true, kickedUid, state: getPublicMeetingState() };
}

export function isParticipantInMeeting(traderId: string): boolean {
  return Boolean(activeMeeting && activeMeeting.participants.has(traderId));
}

export function updateMeetingConfigAdmin(
  patch: Partial<{
    enabled: boolean;
    title: string;
    accessMode: MeetingAccessMode;
    securityMode: MeetingSecurityMode;
  }>,
  actor: string
): { config: MeetingAdminConfigPublic; endedLiveRoom: boolean; state: GlobalMeetingState } {
  const cfg = storeState.config;
  if (typeof patch.enabled === 'boolean') cfg.enabled = patch.enabled;
  if (typeof patch.title === 'string' && patch.title.trim()) {
    cfg.title = patch.title.trim().slice(0, 90);
    if (activeMeeting) activeMeeting.title = cfg.title;
  }
  if (
    patch.accessMode &&
    ['FREE_ALL', 'PAID_ONLY', 'SELECTED_USERS', 'LOCKED_DISABLED'].includes(patch.accessMode)
  ) {
    cfg.accessMode = patch.accessMode;
  }
  if (
    patch.securityMode &&
    ['ALL_USERS', 'STAFF_ONLY', 'ROOM_PASSWORD'].includes(patch.securityMode)
  ) {
    cfg.securityMode = patch.securityMode;
  }
  cfg.updatedAt = nowIso();
  cfg.updatedBy = actor;
  scheduleMeetingStoreSave();

  let endedLiveRoom = false;
  if ((!cfg.enabled || cfg.accessMode === 'LOCKED_DISABLED') && activeMeeting) {
    archiveAndClearMeeting('ADMIN', actor, 'Meeting Room locked/disabled by Super Admin');
    endedLiveRoom = true;
  }

  return {
    config: getPublicMeetingConfig(),
    endedLiveRoom,
    state: getPublicMeetingState(),
  };
}

export function updateMeetingCredentialsAdmin(
  input: { staffPassword?: string; roomPassword?: string; clearStaff?: boolean; clearRoom?: boolean },
  actor: string
): { ok: boolean; error?: string; config: MeetingAdminConfigPublic } {
  const cfg = storeState.config;
  if (input.clearStaff) {
    delete cfg.staffPasswordHash;
  } else if (typeof input.staffPassword === 'string' && input.staffPassword.trim()) {
    if (input.staffPassword.trim().length < 4) {
      return {
        ok: false,
        error: 'Staff password must be at least 4 characters.',
        config: getPublicMeetingConfig(),
      };
    }
    cfg.staffPasswordHash = hashMeetingPassword(input.staffPassword.trim());
  }

  if (input.clearRoom) {
    delete cfg.roomPasswordHash;
  } else if (typeof input.roomPassword === 'string' && input.roomPassword.trim()) {
    if (input.roomPassword.trim().length < 4) {
      return {
        ok: false,
        error: 'Meeting room password must be at least 4 characters.',
        config: getPublicMeetingConfig(),
      };
    }
    cfg.roomPasswordHash = hashMeetingPassword(input.roomPassword.trim());
  }

  cfg.updatedAt = nowIso();
  cfg.updatedBy = actor;
  scheduleMeetingStoreSave();
  return { ok: true, config: getPublicMeetingConfig() };
}

export function setMeetingMemberRuleAdmin(
  input: {
    targetUidOrTraderId: string;
    rule: 'ALLOW' | 'LOCK' | 'SELECTED' | 'CLEAR';
  },
  actor: string
): MeetingAdminConfigPublic {
  const cfg = storeState.config;
  const clean = input.targetUidOrTraderId.trim().toUpperCase();
  if (!clean) return getPublicMeetingConfig();

  if (input.rule === 'CLEAR') {
    delete cfg.uidOverrides[clean];
    cfg.selectedAllowUids = cfg.selectedAllowUids.filter((u) => u.toUpperCase() !== clean);
  } else if (input.rule === 'SELECTED') {
    if (!cfg.selectedAllowUids.includes(clean)) cfg.selectedAllowUids.push(clean);
    delete cfg.uidOverrides[clean];
  } else if (input.rule === 'ALLOW') {
    cfg.uidOverrides[clean] = 'ALLOW';
    if (!cfg.selectedAllowUids.includes(clean)) cfg.selectedAllowUids.push(clean);
  } else if (input.rule === 'LOCK') {
    cfg.uidOverrides[clean] = 'LOCK';
    cfg.selectedAllowUids = cfg.selectedAllowUids.filter((u) => u.toUpperCase() !== clean);
  }

  cfg.updatedAt = nowIso();
  cfg.updatedBy = actor;
  scheduleMeetingStoreSave();
  return getPublicMeetingConfig();
}
