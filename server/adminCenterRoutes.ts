import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express } from 'express';
import {
  ADMIN_REMEMBER_COOKIE_NAME,
  type AuthedRequest,
  checkRateLimit,
  clearAdminRememberCookie,
  clearAuthFailures,
  getClientIp,
  parseCookies,
  recordAuthFailure,
  requireAdminPermission,
  requireAdminSession,
  requireSession,
  setAdminRememberCookie,
  signSessionToken,
  verifyAdminPasscode,
} from './auth.ts';
import {
  addAuditLog,
  clearUserAvatarUrl,
  createSyncedUserNotifications,
  deleteNotificationsForAnnouncement,
  deleteSignalRecord,
  deleteTradersMediaById,
  deleteTradersPost,
  deleteTradersPostByAnnouncementId,
  deleteTradersPostComment,
  exportFullMainStoreState,
  findVipMemberByIdentity,
  getActiveCustomAiProvider,
  getAdminSettings,
  getAnnouncementEngagementStats,
  getLatestSelfAuditSnapshot,
  getOfficialAdminProfile,
  getOrAssignAhUid,
  getSafeUserActivityForInspector,
  getSignalById,
  getTraderAccountById,
  getUserProfile,
  importFullMainStoreState,
  listActiveRememberSessionTraders,
  listAuditLogs,
  listCommentsByUser,
  listJournalEntries,
  listLikesByUser,
  listPriceAlerts,
  listSignals,
  listTraderAccounts,
  listTradersMediaForUser,
  listTradersPosts,
  listTradersPostsByUser,
  listVipMembers,
  listVipMessages,
  revokeAllRememberTokensForTrader,
  toggleTradersPostPin,
  updateNotificationsForAnnouncement,
  updateOfficialAdminProfile,
  updateSignal,
  updateTraderAccountRecord,
  updateVipMember,
  upsertAnnouncementTradersPost,
} from './store.ts';
import { getAiHealthSummary, getGeminiSecretStatus, testBuiltinGeminiConnection } from './aiService.ts';
import {
  endGlobalMeeting,
  getMeetingIceConfig,
  getPublicMeetingConfig,
  getPublicMeetingState,
  kickMeetingParticipant,
  listMeetingHistory,
  setMeetingMemberRuleAdmin,
  startGlobalMeeting,
  updateMeetingConfigAdmin,
  updateMeetingCredentialsAdmin,
} from './meetingManager.ts';
import {
  addCustomTimeframe,
  authenticateAdminStaffPasscode,
  buildRuntimeAccessPolicy,
  clearDiagnosticLogs,
  createAdminBackupSnapshot,
  createBroadcast,
  createCustomProvider,
  createPaymentRequest,
  createSupportTicket,
  deleteAdminStaff,
  deleteAnnouncement,
  deleteCustomIndicator,
  deleteCustomInstrument,
  deleteCustomProvider,
  deleteCustomTimeframe,
  deleteCustomTradingTool,
  deletePackage,
  deletePaymentMethod,
  deleteUserGroup,
  duplicateCustomIndicator,
  duplicateCustomTradingTool,
  ensureScheduledDailyBackup,
  evaluateSectionAccess,
  evaluateUserAiAccess,
  getAdminStoreDiskSizeBytes,
  getAiAccessConfig,
  getBrandingSettings,
  getCustomIndicatorById,
  getCustomTradingToolById,
  getEffectiveFeaturePermissions,
  getGroupNamesForTrader,
  getMaintenanceConfig,
  getMergedInstrumentsForRuntime,
  getProviderConfigById,
  getProviderRuntimeCredentials,
  getSectionUsageCounts,
  getSecurityPolicy,
  getSyncedAnnouncementById,
  getToolsAndIndicatorsControl,
  isIpBlocked,
  issueAdminRememberToken,
  listAdminStaff,
  listAiAccessAuditLogs,
  listAnnouncements,
  listBackupMetas,
  listBroadcasts,
  listCustomIndicators,
  listCustomTradingTools,
  listDiagnostics,
  listFeatureLocksForUser,
  listPackages,
  listPaymentMethods,
  listPaymentRequests,
  listProviderConfigs,
  listSectionPolicies,
  listSupportTickets,
  listSyncedAnnouncements,
  listUserGroups,
  listUserOverrides,
  patchCustomIndicatorMeta,
  patchCustomTradingToolMeta,
  pushDiagnosticLog,
  readBackupSnapshotFile,
  recordProviderTestStatus,
  removeFeatureLock,
  removeSyncedAnnouncementRecord,
  resolveDiagnosticLog,
  restoreAdminCenterFromSnapshotJson,
  restoreMediaFilesFromResolvedBackup,
  reviewPaymentRequest,
  revokeAdminRememberToken,
  rollbackCustomIndicatorVersion,
  rollbackCustomTradingToolVersion,
  ROLE_PERMISSION_PRESETS,
  verifyAndResolveBackupPayload,
  saveSyncedAnnouncementRecord,
  setFeatureLock,
  setSectionGlobalDefaultMode,
  setUserSectionOverride,
  trackSectionUsage,
  updateBrandingSettings,
  updateGlobalAiAccessConfig,
  updateMaintenanceConfig,
  updateProviderConfig,
  updateSectionPolicy,
  updateSecurityPolicy,
  updateSupportTicket,
  updateToolsAndIndicatorsControl,
  updateUserAiEntitlement,
  updateUserOverride,
  upsertAdminStaff,
  upsertAnnouncement,
  upsertCustomIndicator,
  upsertCustomTradingTool,
  upsertDynamicInstrument,
  upsertPackage,
  upsertPaymentMethod,
  upsertUserGroup,
  verifyAndRotateAdminRememberToken,
} from './adminCenterStore.ts';
import {
  compileCustomIndicatorBundle,
  compileCustomToolBundle,
  DEFAULT_CUSTOM_INDICATOR_TS,
  DEFAULT_CUSTOM_INDICATOR_TSX,
  DEFAULT_CUSTOM_TOOL_TS,
  DEFAULT_CUSTOM_TOOL_TSX,
  testCompiledIndicatorInSandbox,
  testCompiledToolInSandbox,
} from './customCodeCompiler.ts';
import {
  getExnessIntegrationStatus,
  getMarketCandles,
  getMarketFeedHealth,
  INSTRUMENTS,
  warmCoreQuotesBackground,
} from './marketData.ts';
import {
  safeDeleteUploadFile,
  strictImageUpload,
  verifyImageMagicBytes,
} from './mediaUpload.ts';
import type {
  AdminPermissionKey,
  AdminRoleId,
  AdminUserInspectionPayload,
  AdminUserSummary,
  FeatureLockTarget,
  SectionAccessDefaultMode,
  SectionEvaluationResult,
} from '../src/types/admin.ts';
import type {
  SyncedAnnouncementCategory,
  SyncedAnnouncementRecord,
  Timeframe,
} from '../src/types/trading.ts';

interface AdminCenterRoutesDeps {
  broadcastWs: (event: unknown) => void;
  broadcastAdminWs: (event: unknown) => void;
  getWsClientCount: () => number;
}

export function registerAdminCenterRoutes(app: Express, deps: AdminCenterRoutesDeps): void {
  const { broadcastWs, broadcastAdminWs, getWsClientCount } = deps;

  const actorLabel = (req: AuthedRequest): string =>
    req.session?.adminUserId || req.session?.sub || 'ADMIN';

  const buildCombinedUsersList = (): AdminUserSummary[] => {
    const accounts = listTraderAccounts();
    const vipList = listVipMembers();
    const overrides = listUserOverrides();
    const payments = listPaymentRequests();
    const activeTokens = new Set(listActiveRememberSessionTraders());

    const byId = new Map<string, AdminUserSummary>();

    for (const acc of accounts) {
      const vip = vipList.find((m) => m.id === acc.traderId) || null;
      const ov = overrides[acc.traderId] || null;
      const profile = getUserProfile(acc.traderId);
      const locks = listFeatureLocksForUser(acc.traderId);
      const pkg = ov?.activePackageId
        ? listPackages().find((p) => p.id === ov.activePackageId) || null
        : null;
      byId.set(acc.traderId, {
        traderId: acc.traderId,
        ahUid: profile.ahUid,
        displayName: acc.displayName || vip?.displayName || 'AH Trader',
        email: acc.email || vip?.email,
        firebaseUid: acc.firebaseUid,
        avatarUrl: profile.avatarUrl || undefined,
        bio: profile.bio || undefined,
        vipMember: vip ? { ...vip, ahUid: profile.ahUid } : null,
        override: ov,
        activeFeatureLocksCount: locks.length,
        activePackageName: pkg?.name || null,
        groupNames: getGroupNamesForTrader(acc.traderId),
        pendingPaymentsCount: payments.filter(
          (p) => p.traderId === acc.traderId && p.status === 'PENDING'
        ).length,
        approvedPaymentsTotalUsd: payments
          .filter((p) => p.traderId === acc.traderId && p.status === 'APPROVED')
          .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0),
        createdAt: acc.createdAt,
        lastLoginAt: acc.lastLoginAt,
        hasActiveSession: activeTokens.has(acc.traderId),
        aiAccess: evaluateUserAiAccess({ traderId: acc.traderId, isAdmin: false, vipMember: vip }),
      });
    }

    for (const vip of vipList) {
      if (byId.has(vip.id)) continue;
      const ov = overrides[vip.id] || null;
      const ahUid = getOrAssignAhUid(vip.id);
      const profile = getUserProfile(vip.id);
      const locks = listFeatureLocksForUser(vip.id);
      const pkg = ov?.activePackageId
        ? listPackages().find((p) => p.id === ov.activePackageId) || null
        : null;
      byId.set(vip.id, {
        traderId: vip.id,
        ahUid,
        displayName: vip.displayName || 'VIP Trader',
        email: vip.email,
        avatarUrl: profile.avatarUrl || undefined,
        bio: profile.bio || undefined,
        vipMember: { ...vip, ahUid },
        override: ov,
        activeFeatureLocksCount: locks.length,
        activePackageName: pkg?.name || null,
        groupNames: getGroupNamesForTrader(vip.id),
        pendingPaymentsCount: payments.filter(
          (p) => p.traderId === vip.id && p.status === 'PENDING'
        ).length,
        approvedPaymentsTotalUsd: payments
          .filter((p) => p.traderId === vip.id && p.status === 'APPROVED')
          .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0),
        createdAt: vip.joinedAt,
        lastLoginAt: vip.joinedAt,
        hasActiveSession: activeTokens.has(vip.id),
        aiAccess: evaluateUserAiAccess({ traderId: vip.id, isAdmin: false, vipMember: vip }),
      });
    }

    return Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.lastLoginAt) - Date.parse(a.lastLoginAt)
    );
  };

  // ============================================================================
  // STANDALONE SEPARATE ADMIN PANEL AUTHENTICATION (/api/admin-panel/*)
  // Does NOT require customer PIN or user-panel session.
  // ============================================================================

  app.post('/api/admin-panel/login', (req, res) => {
    const ip = getClientIp(req);
    if (isIpBlocked(ip)) {
      res.status(403).json({ error: 'Access denied from this IP address.' });
      return;
    }
    const key = `admin-panel:${ip}`;
    const limit = checkRateLimit(key);
    if (!limit.allowed) {
      res.status(429).json({ error: `Rate limited. Try again in ${limit.retryAfterSec}s.` });
      return;
    }

    const emailInput = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!passcode) {
      res.status(400).json({ error: 'Administrator passcode is required.' });
      return;
    }

    const isMaster = verifyAdminPasscode(passcode);
    const staffMatch = !isMaster ? authenticateAdminStaffPasscode(passcode) : null;

    if (!isMaster && !staffMatch) {
      const failure = recordAuthFailure(key);
      pushDiagnosticLog('SECURITY', 'WARN', `Failed Separate Admin Panel login from IP ${ip}`);
      res.status(401).json({ error: 'Invalid administrator credentials.', remainingAttempts: failure.remaining });
      return;
    }

    if (staffMatch && emailInput && staffMatch.email.toLowerCase() !== emailInput) {
      const failure = recordAuthFailure(key);
      pushDiagnosticLog('SECURITY', 'WARN', `Admin email/passcode mismatch from IP ${ip} (${emailInput})`);
      res.status(401).json({ error: 'Administrator email and passcode do not match.', remainingAttempts: failure.remaining });
      return;
    }

    clearAuthFailures(key);

    const adminUserId = isMaster ? 'adm-root-super' : staffMatch!.id;
    const displayName = isMaster ? 'AH Master Admin' : staffMatch!.name;
    const adminEmail = isMaster ? emailInput || 'bissnusscreator2@gmail.com' : staffMatch!.email;
    const adminRole = isMaster ? ('SUPER_ADMIN' as const) : staffMatch!.role;
    const permissions = isMaster ? [...ROLE_PERMISSION_PRESETS.SUPER_ADMIN] : [...staffMatch!.permissions];

    const sessionData = {
      sub: `admin:${adminUserId}`,
      role: 'ADMIN' as const,
      displayName,
      adminUserId,
      adminRole,
      permissions,
    };

    const token = signSessionToken(sessionData);

    if (rememberMe) {
      const rememberRaw = issueAdminRememberToken({
        adminUserId,
        displayName,
        email: adminEmail,
        adminRole,
        permissions,
      });
      setAdminRememberCookie(req, res, rememberRaw);
    }

    addAuditLog(
      adminUserId,
      'ADMIN_PANEL_LOGIN',
      'separate_admin_panel',
      `Admin authenticated (${adminRole}) via /admin`
    );

    res.json({
      token,
      session: {
        ...sessionData,
        email: adminEmail,
      },
    });
  });

  app.post('/api/admin-panel/restore', (req, res) => {
    const ip = getClientIp(req);
    if (isIpBlocked(ip)) {
      clearAdminRememberCookie(req, res);
      res.status(403).json({ authenticated: false, error: 'Access denied from this IP address.' });
      return;
    }
    const cookies = parseCookies(req);
    const rawCookie = cookies[ADMIN_REMEMBER_COOKIE_NAME];
    if (!rawCookie) {
      res.json({ authenticated: false });
      return;
    }
    const verified = verifyAndRotateAdminRememberToken(rawCookie);
    if (!verified) {
      clearAdminRememberCookie(req, res);
      res.json({ authenticated: false });
      return;
    }

    setAdminRememberCookie(req, res, verified.newRawToken);
    const sessionData = {
      sub: `admin:${verified.adminUserId}`,
      role: 'ADMIN' as const,
      displayName: verified.displayName,
      adminUserId: verified.adminUserId,
      adminRole: verified.adminRole,
      permissions: verified.permissions,
    };
    const token = signSessionToken(sessionData);
    res.json({
      authenticated: true,
      token,
      session: {
        ...sessionData,
        email: verified.email,
      },
    });
  });

  app.post('/api/admin-panel/logout', (req, res) => {
    const cookies = parseCookies(req);
    const rawCookie = cookies[ADMIN_REMEMBER_COOKIE_NAME];
    if (rawCookie) {
      revokeAdminRememberToken(rawCookie);
    }
    clearAdminRememberCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/admin-panel/session', requireAdminSession, (req: AuthedRequest, res) => {
    res.json({ session: req.session });
  });

  // ============================================================================
  // TRADER RUNTIME POLICY, LOCK AH PAYMENTS & SUPPORT ENDPOINTS
  // ============================================================================

  app.get('/api/terminal/access-policy', requireSession, (req: AuthedRequest, res) => {
    const traderId = req.session!.sub;
    const isAdmin = req.session?.role === 'ADMIN';
    const vipMember = findVipMemberByIdentity(traderId);
    const policy = buildRuntimeAccessPolicy({
      traderId,
      isAdmin,
      vipMember,
      baseInstruments: INSTRUMENTS,
    });
    const myPayments = listPaymentRequests(traderId).slice(0, 25);
    const recentBroadcasts = listBroadcasts().slice(0, 20);
    res.json({
      policy,
      myPayments,
      broadcasts: recentBroadcasts,
      sessionRole: req.session?.role,
      adminRole: req.session?.adminRole,
      permissions: req.session?.permissions,
    });
  });

  app.post('/api/terminal/track-usage', requireSession, (req: AuthedRequest, res) => {
    const sectionId = typeof req.body?.sectionId === 'string' ? req.body.sectionId.trim() : '';
    if (sectionId) {
      trackSectionUsage(sectionId.slice(0, 60));
    }
    res.json({ ok: true });
  });

  app.post('/api/terminal/report-error', requireSession, (req: AuthedRequest, res) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`client_err:${req.session!.sub}:${ip}`);
    if (!limit.allowed) {
      res.status(429).json({ error: 'Too many error reports.' });
      return;
    }
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Error message is required.' });
      return;
    }
    const severity = req.body?.severity === 'WARN' ? 'WARN' : req.body?.severity === 'INFO' ? 'INFO' : 'ERROR';
    const context = typeof req.body?.context === 'string' ? req.body.context.trim() : undefined;
    const stack = typeof req.body?.stack === 'string' ? req.body.stack.trim() : undefined;
    const entry = pushDiagnosticLog(
      'CLIENT',
      severity,
      message,
      `${req.session?.displayName || req.session?.sub}${context ? ` · ${context}` : ''}`,
      stack
    );
    res.status(201).json({ ok: true, id: entry.id });
  });

  app.get('/api/payments/my-requests', requireSession, (req: AuthedRequest, res) => {
    res.json({ requests: listPaymentRequests(req.session!.sub) });
  });

  app.post('/api/payments/submit', requireSession, (req: AuthedRequest, res) => {
    const b = req.body || {};
    const targetType =
      b.targetType === 'FULL_APP' || b.targetType === 'PACKAGE' || b.targetType === 'SECTION'
        ? b.targetType
        : 'FULL_APP';
    const targetId = String(b.targetId || (targetType === 'FULL_APP' ? 'FULL_APP' : '')).trim();
    if (!targetId) {
      res.status(400).json({ error: 'Target plan or section ID is required.' });
      return;
    }

    const methods = listPaymentMethods().filter((m) => m.enabled);
    const method = methods.find((m) => m.id === String(b.methodId || '')) || methods[0];
    if (!method) {
      res.status(400).json({ error: 'No enabled payment method configured. Contact Admin.' });
      return;
    }

    const account = getTraderAccountById(req.session!.sub);
    const vip = findVipMemberByIdentity(req.session!.sub);
    let targetLabel = String(b.targetLabel || targetId).trim();
    let amountUsd = Number(b.amountUsd);
    let durationDays: number | null = 30;

    if (targetType === 'PACKAGE') {
      const pkg = listPackages().find((p) => p.id === targetId && p.enabled);
      if (!pkg) {
        res.status(404).json({ error: 'Selected package not found or disabled.' });
        return;
      }
      targetLabel = pkg.name;
      amountUsd = pkg.priceUsd;
      durationDays = pkg.durationDays;
    } else if (targetType === 'SECTION') {
      const sec = listSectionPolicies().find((s) => s.sectionId === targetId);
      targetLabel = sec ? `Unlock ${sec.label}` : `Unlock ${targetId}`;
      amountUsd = sec?.priceUsd ?? method.defaultAmountUsd ?? 10;
      durationDays = 30;
    } else {
      targetLabel = 'FULL AH TRADING ACCESS';
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        amountUsd = method.defaultAmountUsd || 10;
      }
    }

    const result = createPaymentRequest({
      traderId: req.session!.sub,
      displayName: account?.displayName || req.session!.displayName || 'AH Trader',
      userEmail: account?.email || vip.email || (typeof b.userEmail === 'string' ? b.userEmail : undefined),
      targetType,
      targetId,
      targetLabel,
      methodId: method.id,
      methodName: method.name,
      amountUsd: Number.isFinite(amountUsd) && amountUsd > 0 ? amountUsd : 10,
      transactionId: String(b.transactionId || ''),
      senderAccount: typeof b.senderAccount === 'string' ? b.senderAccount : undefined,
      proofImageUrl: typeof b.proofImageUrl === 'string' ? b.proofImageUrl : undefined,
      notes: typeof b.notes === 'string' ? b.notes : undefined,
      durationDays,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    addAuditLog(
      req.session!.sub,
      'PAYMENT_SUBMITTED',
      result.record.id,
      `${result.record.methodName} $${result.record.amountUsd} · TxID=${result.record.transactionId} (${result.record.targetLabel})`
    );
    pushDiagnosticLog(
      'PAYMENT',
      'INFO',
      `New LOCK AH payment request from ${result.record.displayName} via ${result.record.methodName} ($${result.record.amountUsd})`,
      `TxID: ${result.record.transactionId}`
    );
    broadcastAdminWs({ type: 'payment:submitted', payload: result.record });
    res.status(201).json({ request: result.record });
  });

  app.get('/api/support/my-tickets', requireSession, (req: AuthedRequest, res) => {
    res.json({ tickets: listSupportTickets(req.session!.sub) });
  });

  app.post('/api/support/tickets', requireSession, (req: AuthedRequest, res) => {
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!subject || !message) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }
    const account = getTraderAccountById(req.session!.sub);
    const ticket = createSupportTicket({
      traderId: req.session!.sub,
      displayName: account?.displayName || req.session!.displayName || 'AH Trader',
      email: account?.email,
      subject,
      message,
      category: ['PAYMENT', 'ACCESS', 'TECHNICAL', 'GENERAL'].includes(req.body?.category)
        ? req.body.category
        : 'GENERAL',
    });
    addAuditLog(req.session!.sub, 'SUPPORT_TICKET_CREATED', ticket.id, ticket.subject);
    broadcastAdminWs({ type: 'support:created', payload: ticket });
    res.status(201).json({ ticket });
  });

  // ============================================================================
  // MASTER ADMIN CONTROL CENTER ENDPOINTS (/api/admin-center/*)
  // ============================================================================

  app.get('/api/admin-center/overview', requireAdminPermission('overview.view'), (_req, res) => {
    const users = buildCombinedUsersList();
    const payments = listPaymentRequests();
    const sections = listSectionPolicies();
    const signals = listSignals();
    const tickets = listSupportTickets();
    const approvedPayments = payments.filter((p) => p.status === 'APPROVED');
    const pendingPayments = payments.filter((p) => p.status === 'PENDING');
    const totalRevenueUsd = approvedPayments.reduce((s, p) => s + (Number(p.amountUsd) || 0), 0);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayRevenueUsd = approvedPayments
      .filter((p) => (p.reviewedAt || p.createdAt).startsWith(todayStr))
      .reduce((s, p) => s + (Number(p.amountUsd) || 0), 0);

    res.json({
      kpis: {
        totalUsers: users.length,
        activeSessions: listActiveRememberSessionTraders().length,
        wsConnectedClients: getWsClientCount(),
        vipActiveUsers: users.filter((u) => u.vipMember?.status === 'active').length,
        fullAccessUsers: users.filter((u) => u.override?.fullAppAccess).length,
        suspendedUsers: users.filter((u) => u.override?.suspended).length,
        pendingPaymentsCount: pendingPayments.length,
        approvedPaymentsCount: approvedPayments.length,
        rejectedPaymentsCount: payments.filter((p) => p.status === 'REJECTED').length,
        totalRevenueUsd,
        todayRevenueUsd,
        activeSectionsCount: sections.filter((s) => s.mode === 'ACTIVE').length,
        lockedSectionsCount: sections.filter((s) => s.mode === 'LOCK_AH').length,
        hiddenSectionsCount: sections.filter((s) => s.mode === 'HIDDEN').length,
        totalSignals: signals.length,
        activeSignals: signals.filter((s) => ['ACTIVE', 'TP1_HIT', 'TP2_HIT'].includes(s.status)).length,
        openSupportTickets: tickets.filter((t) => t.status === 'OPEN').length,
      },
      maintenance: getMaintenanceConfig(),
      branding: getBrandingSettings(),
      feedHealth: getMarketFeedHealth(),
      adminSettings: getAdminSettings(),
      recentPayments: payments.slice(0, 10),
      recentAuditLogs: listAuditLogs().slice(0, 25),
      recentDiagnostics: listDiagnostics().slice(0, 25),
      health: {
        uptimeSec: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        diskStoreBytes: getAdminStoreDiskSizeBytes(),
        geminiConfigured: getGeminiSecretStatus().geminiKeyPresent,
        aiHealth: getAiHealthSummary(),
        exness: getExnessIntegrationStatus(),
      },
    });
  });

  app.get('/api/admin-center/analytics', requireAdminPermission('analytics.view'), (_req, res) => {
    const payments = listPaymentRequests();
    const signals = listSignals();
    const journal = listJournalEntries();
    const users = buildCombinedUsersList();

    const byMethod: Record<string, { count: number; totalUsd: number }> = {};
    for (const p of payments.filter((x) => x.status === 'APPROVED')) {
      if (!byMethod[p.methodName]) byMethod[p.methodName] = { count: 0, totalUsd: 0 };
      byMethod[p.methodName].count += 1;
      byMethod[p.methodName].totalUsd += Number(p.amountUsd) || 0;
    }

    const signalStatusBreakdown: Record<string, number> = {};
    for (const s of signals) {
      signalStatusBreakdown[s.status] = (signalStatusBreakdown[s.status] || 0) + 1;
    }

    res.json({
      sectionUsage: getSectionUsageCounts(),
      revenueByMethod: byMethod,
      paymentsSummary: {
        total: payments.length,
        pending: payments.filter((p) => p.status === 'PENDING').length,
        approved: payments.filter((p) => p.status === 'APPROVED').length,
        rejected: payments.filter((p) => p.status === 'REJECTED').length,
      },
      signalStatusBreakdown,
      journalCount: journal.length,
      usersCount: users.length,
      activeSessions: listActiveRememberSessionTraders().length,
      wsClients: getWsClientCount(),
      instrumentsCount: getMergedInstrumentsForRuntime(INSTRUMENTS).filter((i) => i.enabled).length,
    });
  });

  app.get('/api/admin-center/search', requireAdminPermission('overview.view'), (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (!q) {
      res.json({ users: [], payments: [], sections: [], instruments: [], packages: [], signals: [], auditLogs: [] });
      return;
    }
    const users = buildCombinedUsersList()
      .filter(
        (u) =>
          u.displayName.toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          u.traderId.toLowerCase().includes(q)
      )
      .slice(0, 15);
    const payments = listPaymentRequests()
      .filter(
        (p) =>
          p.transactionId.toLowerCase().includes(q) ||
          p.displayName.toLowerCase().includes(q) ||
          p.methodName.toLowerCase().includes(q) ||
          p.targetLabel.toLowerCase().includes(q)
      )
      .slice(0, 15);
    const sections = listSectionPolicies().filter(
      (s) => s.label.toLowerCase().includes(q) || s.sectionId.toLowerCase().includes(q)
    );
    const instruments = getMergedInstrumentsForRuntime(INSTRUMENTS)
      .filter((i) => i.symbol.toLowerCase().includes(q) || i.name.toLowerCase().includes(q))
      .slice(0, 15);
    const packages = listPackages().filter((p) => p.name.toLowerCase().includes(q));
    const signals = listSignals()
      .filter((s) => s.symbol.toLowerCase().includes(q) || s.tradeCode.toLowerCase().includes(q))
      .slice(0, 15);
    const auditLogs = listAuditLogs()
      .filter(
        (l) =>
          l.action.toLowerCase().includes(q) ||
          l.target.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q)
      )
      .slice(0, 15);

    res.json({ users, payments, sections, instruments, packages, signals, auditLogs });
  });

  // 05 & 06: Terminal Sections & Lock AH
  app.get('/api/admin-center/sections', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({
      sections: listSectionPolicies(),
      usage: getSectionUsageCounts(),
    });
  });

  app.patch('/api/admin-center/sections/:sectionId', requireAdminPermission('terminal.control'), (req: AuthedRequest, res) => {
    const prev = listSectionPolicies().find((s) => s.sectionId === req.params.sectionId);
    const updated = updateSectionPolicy(req.params.sectionId, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Section ID not found.' });
      return;
    }
    addAuditLog(
      actorLabel(req),
      'SECTION_POLICY_UPDATED',
      updated.sectionId,
      `Mode=${updated.mode} Tier=${updated.requiredTier} Price=$${updated.priceUsd}`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: updated.sectionId,
        previousSetting: prev ? `${prev.mode}/${prev.requiredTier}` : undefined,
        newSetting: `${updated.mode}/${updated.requiredTier}`,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'section', sectionId: updated.sectionId } });
    res.json({ section: updated });
  });

  app.post('/api/admin-center/sections/:sectionId/default-mode', requireAdminPermission('terminal.control'), (req: AuthedRequest, res) => {
    const defaultMode = req.body?.defaultMode as SectionAccessDefaultMode;
    if (!['FREE_ALL', 'PAID_ONLY', 'DISABLED'].includes(defaultMode)) {
      res.status(400).json({ error: 'defaultMode must be FREE_ALL, PAID_ONLY, or DISABLED.' });
      return;
    }
    const prev = listSectionPolicies().find((s) => s.sectionId === req.params.sectionId);
    const updated = setSectionGlobalDefaultMode(req.params.sectionId, defaultMode);
    if (!updated) {
      res.status(404).json({ error: 'Section ID not found.' });
      return;
    }
    addAuditLog(
      actorLabel(req),
      'SECTION_DEFAULT_MODE_CHANGED',
      updated.sectionId,
      `Global section default set to ${defaultMode}`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: updated.sectionId,
        previousSetting: prev ? `${prev.mode}/${prev.requiredTier}` : undefined,
        newSetting: defaultMode,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'section', sectionId: updated.sectionId } });
    res.json({ section: updated, sections: listSectionPolicies() });
  });

  // 07: Payment Verification Queue
  app.get('/api/admin-center/payments', requireAdminPermission('payments.view'), (_req, res) => {
    res.json({ payments: listPaymentRequests() });
  });

  app.post('/api/admin-center/payments/:id/review', requireAdminPermission('payments.verify'), (req: AuthedRequest, res) => {
    const decision = req.body?.decision === 'REJECTED' ? 'REJECTED' : req.body?.decision === 'APPROVED' ? 'APPROVED' : null;
    if (!decision) {
      res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
      return;
    }
    const reviewed = reviewPaymentRequest({
      id: req.params.id,
      decision,
      reviewedBy: actorLabel(req),
      reviewReason: typeof req.body?.reviewReason === 'string' ? req.body.reviewReason : undefined,
    });
    if (!reviewed) {
      res.status(404).json({ error: 'Payment request not found.' });
      return;
    }

    if (decision === 'APPROVED') {
      const vipPlan =
        reviewed.targetType === 'FULL_APP' && reviewed.durationDays === null
          ? 'LIFETIME_VIP'
          : 'MONTHLY_VIP';
      const expiresAt =
        reviewed.durationDays && reviewed.durationDays > 0
          ? new Date(Date.now() + reviewed.durationDays * 86400_000).toISOString()
          : undefined;
      updateVipMember(reviewed.traderId, {
        status: 'active',
        plan: vipPlan,
        amountUsd: reviewed.amountUsd,
        paymentRef: reviewed.transactionId,
        expiresAt,
      });
    }

    addAuditLog(
      actorLabel(req),
      `PAYMENT_${decision}`,
      reviewed.id,
      `${reviewed.displayName} · ${reviewed.methodName} $${reviewed.amountUsd} · ${reviewed.targetLabel}`
    );
    pushDiagnosticLog(
      'PAYMENT',
      decision === 'APPROVED' ? 'INFO' : 'WARN',
      `Payment ${reviewed.id} ${decision} by ${actorLabel(req)} (${reviewed.targetLabel})`,
      reviewed.reviewReason
    );
    broadcastWs({
      type: 'payment:reviewed',
      payload: reviewed,
    });
    broadcastWs({
      type: 'admin:policy_updated',
      payload: { scope: 'payment', traderId: reviewed.traderId },
    });
    res.json({ payment: reviewed });
  });

  // 08: Payment Methods & Bank Settings
  app.get('/api/admin-center/payment-methods', requireAdminPermission('payments.view'), (_req, res) => {
    res.json({ methods: listPaymentMethods() });
  });

  app.post('/api/admin-center/payment-methods', requireAdminPermission('payment_methods.manage'), (req: AuthedRequest, res) => {
    const b = req.body || {};
    if (!b.name || !b.accountNumberOrId) {
      res.status(400).json({ error: 'Method name and account number/ID are required.' });
      return;
    }
    const method = upsertPaymentMethod(b);
    addAuditLog(actorLabel(req), 'PAYMENT_METHOD_SAVED', method.id, `${method.name} (${method.accountNumberOrId})`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'payment_methods' } });
    res.status(201).json({ method });
  });

  app.patch('/api/admin-center/payment-methods/:id', requireAdminPermission('payment_methods.manage'), (req: AuthedRequest, res) => {
    const existing = listPaymentMethods().find((m) => m.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Payment method not found.' });
      return;
    }
    const method = upsertPaymentMethod({ ...existing, ...(req.body || {}), id: existing.id });
    addAuditLog(actorLabel(req), 'PAYMENT_METHOD_UPDATED', method.id, `${method.name} enabled=${method.enabled}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'payment_methods' } });
    res.json({ method });
  });

  app.delete('/api/admin-center/payment-methods/:id', requireAdminPermission('payment_methods.manage'), (req: AuthedRequest, res) => {
    const ok = deletePaymentMethod(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Payment method not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'PAYMENT_METHOD_DELETED', req.params.id, 'Removed payment method');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'payment_methods' } });
    res.json({ ok: true });
  });

  // 09: Subscription Packages
  app.get('/api/admin-center/packages', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({ packages: listPackages() });
  });

  app.post('/api/admin-center/packages', requireAdminPermission('packages.manage'), (req: AuthedRequest, res) => {
    if (!req.body?.name) {
      res.status(400).json({ error: 'Package name is required.' });
      return;
    }
    const pkg = upsertPackage(req.body);
    addAuditLog(actorLabel(req), 'PACKAGE_SAVED', pkg.id, `${pkg.name} ($${pkg.priceUsd})`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'packages' } });
    res.status(201).json({ package: pkg });
  });

  app.patch('/api/admin-center/packages/:id', requireAdminPermission('packages.manage'), (req: AuthedRequest, res) => {
    const existing = listPackages().find((p) => p.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Package not found.' });
      return;
    }
    const pkg = upsertPackage({ ...existing, ...(req.body || {}), id: existing.id });
    addAuditLog(actorLabel(req), 'PACKAGE_UPDATED', pkg.id, `${pkg.name} ($${pkg.priceUsd})`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'packages' } });
    res.json({ package: pkg });
  });

  app.delete('/api/admin-center/packages/:id', requireAdminPermission('packages.manage'), (req: AuthedRequest, res) => {
    const ok = deletePackage(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Package not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'PACKAGE_DELETED', req.params.id, 'Removed package');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'packages' } });
    res.json({ ok: true });
  });

  // 10-14: Users, Full App Access, Bulk Actions, Section Overrides
  app.get('/api/admin-center/users', requireAdminPermission('users.view'), (_req, res) => {
    res.json({ users: buildCombinedUsersList() });
  });

  app.patch('/api/admin-center/users/:traderId/access', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const traderId = req.params.traderId;
    const b = req.body || {};

    if (typeof b.displayName === 'string' || typeof b.email === 'string') {
      updateTraderAccountRecord(traderId, {
        ...(typeof b.displayName === 'string' ? { displayName: b.displayName } : {}),
        ...(typeof b.email === 'string' ? { email: b.email } : {}),
      });
    }

    const overridePatch: Record<string, unknown> = {};
    if (typeof b.fullAppAccess === 'boolean') overridePatch.fullAppAccess = b.fullAppAccess;
    if (b.fullAppExpiresAt !== undefined) overridePatch.fullAppExpiresAt = b.fullAppExpiresAt;
    if (b.activePackageId !== undefined) overridePatch.activePackageId = b.activePackageId;
    if (b.activePackageExpiresAt !== undefined) overridePatch.activePackageExpiresAt = b.activePackageExpiresAt;
    if (typeof b.suspended === 'boolean') overridePatch.suspended = b.suspended;
    if (typeof b.suspendReason === 'string') overridePatch.suspendReason = b.suspendReason;
    if (typeof b.adminNotes === 'string') overridePatch.adminNotes = b.adminNotes;

    const updatedOverride = updateUserOverride(traderId, overridePatch);

    if (b.vipStatus || b.vipPlan) {
      updateVipMember(traderId, {
        ...(b.vipStatus ? { status: b.vipStatus } : {}),
        ...(b.vipPlan ? { plan: b.vipPlan } : {}),
      });
    }

    if (b.suspended === true) {
      revokeAllRememberTokensForTrader(traderId);
      broadcastWs({ type: 'session:revoked', payload: { traderId, reason: updatedOverride.suspendReason || 'Suspended by Admin' } });
    }

    addAuditLog(actorLabel(req), 'USER_ACCESS_UPDATED', traderId, JSON.stringify(overridePatch));
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'user', traderId } });
    res.json({ override: updatedOverride, users: buildCombinedUsersList().filter((u) => u.traderId === traderId) });
  });

  app.post('/api/admin-center/users/:traderId/section-override', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const sectionId = String(req.body?.sectionId || '').trim();
    const action = req.body?.action;
    if (!sectionId || !['UNLOCK', 'LOCK_AH', 'HIDDEN', 'CLEAR', 'FREE', 'PAID', 'LOCKED'].includes(action)) {
      res.status(400).json({ error: 'Valid sectionId and action (UNLOCK|LOCK_AH|HIDDEN|CLEAR|FREE|PAID|LOCKED) are required.' });
      return;
    }
    const prevOverride = listUserOverrides()[req.params.traderId]?.sectionOverrides?.[sectionId] || 'INHERIT';
    const updated = setUserSectionOverride(req.params.traderId, sectionId, action);
    const uid = getOrAssignAhUid(req.params.traderId);
    addAuditLog(
      actorLabel(req),
      'USER_SECTION_OVERRIDE',
      req.params.traderId,
      `${sectionId} -> ${action}`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: uid,
        targetObjectId: sectionId,
        previousSetting: String(prevOverride),
        newSetting: action,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'user', traderId: req.params.traderId } });
    res.json({ override: updated });
  });

  // 14c: Super Admin 6-Tab User Inspector & Granular Feature Locks
  app.get('/api/admin-center/users/:traderId/inspect', requireAdminPermission('users.view'), (req: AuthedRequest, res) => {
    const traderId = req.params.traderId;
    const profile = getUserProfile(traderId);
    const ov = listUserOverrides()[traderId] || null;
    const featureLocks = listFeatureLocksForUser(traderId);
    const vipMember = findVipMemberByIdentity(traderId);
    const effectiveFeatures = getEffectiveFeaturePermissions({
      traderId,
      isAdmin: false,
      vipMember,
    });
    const sectionPermissions: Record<string, SectionEvaluationResult> = {};
    for (const sec of listSectionPolicies()) {
      sectionPermissions[sec.sectionId] = evaluateSectionAccess({
        traderId,
        sectionId: sec.sectionId,
        isAdmin: false,
        vipMember,
      });
    }
    const posts = listTradersPostsByUser(traderId);
    const uploadedImages = listTradersMediaForUser(traderId);
    const likes = listLikesByUser(traderId);
    const comments = listCommentsByUser(traderId);
    const safeRaw = getSafeUserActivityForInspector(traderId);
    const payments = listPaymentRequests();
    const pendingPaymentsCount = payments.filter((p) => p.traderId === traderId && p.status === 'PENDING').length;
    const approvedPaymentsTotalUsd = payments
      .filter((p) => p.traderId === traderId && p.status === 'APPROVED')
      .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0);

    const inspection: AdminUserInspectionPayload = {
      profile,
      override: ov,
      aiAccess: evaluateUserAiAccess({
        traderId,
        isAdmin: false,
        vipMember: findVipMemberByIdentity(traderId),
      }),
      aiAccessConfig: getAiAccessConfig(),
      featureLocks,
      effectiveFeatures,
      sectionPermissions,
      posts,
      uploadedImages,
      likes,
      comments,
      safeActivity: {
        ...safeRaw,
        postsCount: posts.length,
        uploadedImagesCount: uploadedImages.length,
        likesCount: likes.length,
        commentsCount: comments.length,
        pendingPaymentsCount,
        approvedPaymentsTotalUsd,
      },
    };
    res.json({ inspection });
  });

  app.post('/api/admin-center/users/:traderId/feature-locks', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const traderId = req.params.traderId;
    const feature = String(req.body?.feature || '') as FeatureLockTarget;
    const validFeatures: FeatureLockTarget[] = [
      'profileEdit',
      'profileAvatar',
      'profileDisplayName',
      'tradersPost',
      'tradersComment',
      'tradersLike',
      'tradersImageUpload',
      'tradersImageDownload',
    ];
    if (!validFeatures.includes(feature)) {
      res.status(400).json({ error: 'Invalid feature target.' });
      return;
    }
    const mode = req.body?.mode === 'TEMP_LOCK' ? 'TEMP_LOCK' : 'PERM_LOCK';
    const reason = String(req.body?.reason || '').trim() || `Restricted (${mode}) by Administrator.`;
    let expiresAt: string | null = null;
    if (mode === 'TEMP_LOCK') {
      if (typeof req.body?.expiresAt === 'string' && Number.isFinite(Date.parse(req.body.expiresAt))) {
        expiresAt = new Date(Date.parse(req.body.expiresAt)).toISOString();
      } else {
        const hours = Math.max(0.01, Math.min(24 * 365, Number(req.body?.durationHours) || 24));
        expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();
      }
    }
    const { previousRule, rule } = setFeatureLock({
      traderId,
      feature,
      mode,
      reason,
      expiresAt,
      lockedBy: actorLabel(req),
    });
    const uid = getOrAssignAhUid(traderId);
    addAuditLog(
      actorLabel(req),
      'USER_FEATURE_LOCKED',
      uid,
      `${feature} -> ${mode}${expiresAt ? ` until ${expiresAt}` : ''}`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: uid,
        targetObjectId: feature,
        previousSetting: previousRule ? `${previousRule.mode} (${previousRule.reason})` : 'UNLOCKED',
        newSetting: `${mode}${expiresAt ? ` (${expiresAt})` : ''}`,
        reason,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'feature_lock', traderId } });
    broadcastWs({ type: 'profile:updated', payload: { traderId } });
    res.status(201).json({
      rule,
      featureLocks: listFeatureLocksForUser(traderId),
      effectiveFeatures: getEffectiveFeaturePermissions({
        traderId,
        isAdmin: false,
        vipMember: findVipMemberByIdentity(traderId),
      }),
    });
  });

  app.delete('/api/admin-center/users/:traderId/feature-locks/:feature', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const traderId = req.params.traderId;
    const feature = req.params.feature as FeatureLockTarget;
    const removed = removeFeatureLock(traderId, feature);
    if (!removed) {
      res.status(404).json({ error: 'Feature lock not found for this user.' });
      return;
    }
    const uid = getOrAssignAhUid(traderId);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Unlocked by Administrator';
    addAuditLog(
      actorLabel(req),
      'USER_FEATURE_UNLOCKED',
      uid,
      `Unlocked ${feature}`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: uid,
        targetObjectId: feature,
        previousSetting: `${removed.mode} (${removed.reason})`,
        newSetting: 'UNLOCKED',
        reason,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'feature_lock', traderId } });
    broadcastWs({ type: 'profile:updated', payload: { traderId } });
    res.json({
      ok: true,
      featureLocks: listFeatureLocksForUser(traderId),
      effectiveFeatures: getEffectiveFeaturePermissions({
        traderId,
        isAdmin: false,
        vipMember: findVipMemberByIdentity(traderId),
      }),
    });
  });

  app.delete('/api/admin-center/users/:traderId/avatar', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const traderId = req.params.traderId;
    const { profile, removedUrl } = clearUserAvatarUrl(traderId);
    if (removedUrl) safeDeleteUploadFile(removedUrl);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Avatar removed by Super Admin';
    addAuditLog(
      actorLabel(req),
      'ADMIN_USER_AVATAR_REMOVED',
      profile.ahUid,
      `Cleared profile avatar for ${profile.ahUid}`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: profile.ahUid,
        targetObjectId: traderId,
        previousSetting: removedUrl || 'NONE',
        newSetting: 'CLEARED',
        reason,
      }
    );
    broadcastWs({ type: 'profile:updated', payload: { traderId, profile } });
    res.json({ profile });
  });

  app.get('/api/admin-center/traders/posts', requireAdminPermission('comms.manage'), (_req, res) => {
    res.json({ posts: listTradersPosts() });
  });

  app.delete('/api/admin-center/traders/posts/:postId', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const removed = deleteTradersPost(req.params.postId);
    if (!removed) {
      res.status(404).json({ error: 'TRADERS post not found.' });
      return;
    }
    if (removed.imageUrl) {
      safeDeleteUploadFile(removed.imageUrl);
    }
    if (removed.mediaId) {
      deleteTradersMediaById(removed.mediaId);
    }
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : 'Deleted by Master Admin moderation';
    addAuditLog(
      actorLabel(req),
      'ADMIN_TRADERS_POST_DELETED',
      removed.authorUid,
      `Deleted post ${removed.id} by ${removed.authorName} (${removed.authorUid})`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: removed.authorUid,
        targetObjectId: removed.id,
        previousSetting: removed.text.slice(0, 120),
        newSetting: 'DELETED',
        reason,
      }
    );
    broadcastWs({ type: 'traders:post_deleted', payload: { postId: removed.id, authorId: removed.authorId } });
    res.json({ ok: true, postId: removed.id });
  });

  app.post('/api/admin-center/traders/posts/:postId/pin', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const updated = toggleTradersPostPin(req.params.postId);
    if (!updated) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    addAuditLog(
      actorLabel(req),
      'ADMIN_TRADERS_POST_PIN_TOGGLED',
      updated.authorUid,
      `Post ${updated.id} pinned=${updated.pinned}`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: updated.authorUid,
        targetObjectId: updated.id,
        newSetting: `pinned=${updated.pinned}`,
      }
    );
    broadcastWs({ type: 'traders:post_updated', payload: updated });
    res.json({ post: updated });
  });

  app.delete('/api/admin-center/traders/posts/:postId/comments/:commentId', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const result = deleteTradersPostComment(req.params.postId, req.params.commentId);
    if (!result) {
      res.status(404).json({ error: 'Comment or post not found.' });
      return;
    }
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : 'Comment removed by Admin';
    addAuditLog(
      actorLabel(req),
      'ADMIN_TRADERS_COMMENT_DELETED',
      result.removed.authorUid,
      `Deleted comment ${result.removed.id} on post ${req.params.postId}`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: result.removed.authorUid,
        targetObjectId: result.removed.id,
        previousSetting: result.removed.text.slice(0, 120),
        newSetting: 'DELETED',
        reason,
      }
    );
    broadcastWs({ type: 'traders:post_updated', payload: result.post });
    res.json({ ok: true, post: result.post });
  });

  app.delete('/api/admin-center/traders/media/:mediaId', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const removed = deleteTradersMediaById(req.params.mediaId);
    if (!removed) {
      res.status(404).json({ error: 'Uploaded image record not found.' });
      return;
    }
    safeDeleteUploadFile(removed.url);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Media removed by Admin';
    addAuditLog(
      actorLabel(req),
      'ADMIN_TRADERS_MEDIA_DELETED',
      removed.ownerUid,
      `Removed image ${removed.filename} (${removed.ownerUid})`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: removed.ownerUid,
        targetObjectId: removed.id,
        previousSetting: removed.url,
        newSetting: 'DELETED',
        reason,
      }
    );
    broadcastWs({ type: 'traders:post_deleted', payload: { mediaId: removed.id } });
    res.json({ ok: true, media: removed });
  });

  app.post('/api/admin-center/users/:traderId/force-logout', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const revokedCount = revokeAllRememberTokensForTrader(req.params.traderId);
    addAuditLog(actorLabel(req), 'FORCE_LOGOUT_USER', req.params.traderId, `Revoked ${revokedCount} persistent tokens`);
    broadcastWs({ type: 'session:revoked', payload: { traderId: req.params.traderId, reason: 'Session terminated by Administrator.' } });
    res.json({ ok: true, revokedCount });
  });

  // 14b: User Groups Management
  app.get('/api/admin-center/groups', requireAdminPermission('users.view'), (_req, res) => {
    res.json({ groups: listUserGroups() });
  });

  app.post('/api/admin-center/groups', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Group name is required.' });
      return;
    }
    const group = upsertUserGroup({ ...(req.body || {}), name });
    addAuditLog(actorLabel(req), 'USER_GROUP_SAVED', group.id, `${group.name} (${group.memberIds.length} members)`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'groups' } });
    res.status(201).json({ group, groups: listUserGroups() });
  });

  app.patch('/api/admin-center/groups/:id', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const existing = listUserGroups().find((g) => g.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'User group not found.' });
      return;
    }
    const group = upsertUserGroup({ ...existing, ...(req.body || {}), id: existing.id, name: String(req.body?.name || existing.name) });
    addAuditLog(actorLabel(req), 'USER_GROUP_UPDATED', group.id, `${group.name} (${group.memberIds.length} members)`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'groups' } });
    res.json({ group, groups: listUserGroups() });
  });

  app.delete('/api/admin-center/groups/:id', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
    const ok = deleteUserGroup(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'User group not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'USER_GROUP_DELETED', req.params.id, 'Removed user group');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'groups' } });
    res.json({ ok: true, groups: listUserGroups() });
  });

  app.post('/api/admin-center/users/bulk', requireAdminPermission('users.bulk'), (req: AuthedRequest, res) => {
    const traderIds = Array.isArray(req.body?.traderIds) ? req.body.traderIds.map(String) : [];
    const action = String(req.body?.action || '');
    if (traderIds.length === 0 || !action) {
      res.status(400).json({ error: 'Select at least one user and a bulk action.' });
      return;
    }
    let affected = 0;
    for (const id of traderIds) {
      affected += 1;
      if (action === 'GRANT_FULL_ACCESS') {
        const days = Number(req.body?.durationDays);
        updateUserOverride(id, {
          fullAppAccess: true,
          fullAppExpiresAt: Number.isFinite(days) && days > 0 ? new Date(Date.now() + days * 86400_000).toISOString() : null,
        });
      } else if (action === 'REVOKE_FULL_ACCESS') {
        updateUserOverride(id, { fullAppAccess: false, fullAppExpiresAt: null });
      } else if (action === 'ASSIGN_PACKAGE' && req.body?.packageId) {
        const pkg = listPackages().find((p) => p.id === String(req.body.packageId));
        if (pkg) {
          const exp = pkg.durationDays ? new Date(Date.now() + pkg.durationDays * 86400_000).toISOString() : null;
          updateUserOverride(id, {
            activePackageId: pkg.id,
            activePackageExpiresAt: exp,
            ...(pkg.grantsFullAccess ? { fullAppAccess: true, fullAppExpiresAt: exp } : {}),
          });
        }
      } else if (action === 'SUSPEND') {
        updateUserOverride(id, { suspended: true, suspendReason: String(req.body?.reason || 'Bulk suspended by Admin') });
        revokeAllRememberTokensForTrader(id);
        broadcastWs({ type: 'session:revoked', payload: { traderId: id, reason: 'Suspended by Admin' } });
      } else if (action === 'UNSUSPEND') {
        updateUserOverride(id, { suspended: false, suspendReason: '' });
      } else if (action === 'UNLOCK_SECTION' && req.body?.sectionId) {
        setUserSectionOverride(id, String(req.body.sectionId), 'UNLOCK');
      } else if (action === 'LOCK_SECTION' && req.body?.sectionId) {
        setUserSectionOverride(id, String(req.body.sectionId), 'LOCK_AH');
      } else if (action === 'FORCE_LOGOUT') {
        revokeAllRememberTokensForTrader(id);
        broadcastWs({ type: 'session:revoked', payload: { traderId: id, reason: 'Bulk logout by Admin' } });
      }
    }
    addAuditLog(actorLabel(req), 'BULK_USER_ACTION', `${affected} users`, action);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'bulk_users' } });
    res.json({ ok: true, affected });
  });

  // 36: Admin LOCK AI Control Center
  app.get('/api/admin-center/ai-access', requireAdminPermission('lock.manage'), (_req, res) => {
    res.json({
      config: getAiAccessConfig(),
      auditLogs: listAiAccessAuditLogs(150),
    });
  });

  app.patch('/api/admin-center/ai-access', requireAdminPermission('lock.manage'), (req: AuthedRequest, res) => {
    const b = req.body || {};
    const validModes = ['FREE_FOR_EVERYONE', 'PAID_SUBSCRIPTION_REQUIRED', 'LOCK_AI_FOR_EVERYONE'];
    if (b.globalMode !== undefined && !validModes.includes(String(b.globalMode))) {
      res.status(400).json({ error: 'Invalid globalMode value.' });
      return;
    }
    const prevMode = getAiAccessConfig().globalMode;
    const reason = typeof b.reason === 'string' ? b.reason.trim() : undefined;
    const config = updateGlobalAiAccessConfig(
      {
        ...(b.globalMode !== undefined ? { globalMode: b.globalMode } : {}),
        ...(typeof b.lockBannerMessage === 'string' ? { lockBannerMessage: b.lockBannerMessage } : {}),
        ...(typeof b.subscriptionPromptMessage === 'string' ? { subscriptionPromptMessage: b.subscriptionPromptMessage } : {}),
        ...(typeof b.allowFreeTrial === 'boolean' ? { allowFreeTrial: b.allowFreeTrial } : {}),
        ...(b.defaultTrialDays !== undefined ? { defaultTrialDays: Number(b.defaultTrialDays) } : {}),
      },
      actorLabel(req),
      reason
    );
    addAuditLog(
      actorLabel(req),
      'GLOBAL_AI_ACCESS_UPDATED',
      'AI_ENGINE',
      `Global AI mode set to ${config.globalMode}`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: 'AI_ACCESS_GLOBAL',
        previousSetting: prevMode,
        newSetting: config.globalMode,
        reason,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'ai_access', globalMode: config.globalMode } });
    res.json({
      config,
      auditLogs: listAiAccessAuditLogs(150),
    });
  });

  app.get('/api/admin-center/ai-access/users', requireAdminPermission('lock.manage'), (req, res) => {
    const rawQ = String(req.query.q || '').trim().toLowerCase();
    const allUsers = buildCombinedUsersList();
    const filtered = !rawQ
      ? allUsers
      : allUsers.filter(
          (u) =>
            u.ahUid.toLowerCase().includes(rawQ) ||
            u.traderId.toLowerCase().includes(rawQ) ||
            (u.displayName || '').toLowerCase().includes(rawQ) ||
            (u.email || '').toLowerCase().includes(rawQ)
        );
    res.json({
      users: filtered.slice(0, 120),
      total: filtered.length,
    });
  });

  app.put('/api/admin-center/ai-access/users/:traderId', requireAdminPermission('lock.manage'), (req: AuthedRequest, res) => {
    const traderId = req.params.traderId;
    const validModes = ['DEFAULT', 'LIFETIME_FREE', 'PAID_SUBSCRIPTION', 'LOCK_AI', 'TEMPORARY_FREE', 'REVOKED'];
    const mode = String(req.body?.mode || '');
    if (!validModes.includes(mode)) {
      res.status(400).json({ error: 'Invalid AI entitlement mode.' });
      return;
    }

    let temporaryFreeExpiresAt: string | null | undefined = undefined;
    if (mode === 'TEMPORARY_FREE') {
      if (typeof req.body?.temporaryFreeExpiresAt === 'string' && Number.isFinite(Date.parse(req.body.temporaryFreeExpiresAt))) {
        temporaryFreeExpiresAt = new Date(Date.parse(req.body.temporaryFreeExpiresAt)).toISOString();
      } else if (req.body?.durationHours !== undefined && Number(req.body.durationHours) > 0) {
        const hrs = Math.max(0.25, Math.min(24 * 3650, Number(req.body.durationHours)));
        temporaryFreeExpiresAt = new Date(Date.now() + hrs * 3600_000).toISOString();
      } else {
        const days = Math.max(1, Math.min(3650, Number(req.body?.durationDays) || 7));
        temporaryFreeExpiresAt = new Date(Date.now() + days * 86400_000).toISOString();
      }
    }

    let paidExpiresAt: string | null | undefined = undefined;
    if (mode === 'PAID_SUBSCRIPTION') {
      if (req.body?.paidExpiresAt === null) {
        paidExpiresAt = null;
      } else if (typeof req.body?.paidExpiresAt === 'string' && Number.isFinite(Date.parse(req.body.paidExpiresAt))) {
        paidExpiresAt = new Date(Date.parse(req.body.paidExpiresAt)).toISOString();
      } else if (req.body?.durationDays !== undefined && Number(req.body.durationDays) > 0) {
        const days = Math.max(1, Math.min(3650, Number(req.body.durationDays)));
        paidExpiresAt = new Date(Date.now() + days * 86400_000).toISOString();
      } else {
        paidExpiresAt = new Date(Date.now() + 30 * 86400_000).toISOString();
      }
    }

    const profile = getUserProfile(traderId);
    const { entitlement, audit } = updateUserAiEntitlement({
      traderId,
      targetUid: profile.ahUid,
      mode: mode as 'DEFAULT' | 'LIFETIME_FREE' | 'PAID_SUBSCRIPTION' | 'LOCK_AI' | 'TEMPORARY_FREE' | 'REVOKED',
      temporaryFreeExpiresAt,
      paidExpiresAt,
      paidPlanName: typeof req.body?.paidPlanName === 'string' ? req.body.paidPlanName : undefined,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      adminUserId: actorLabel(req),
      scope: 'INDIVIDUAL',
    });
    const evaluation = evaluateUserAiAccess({
      traderId,
      isAdmin: false,
      vipMember: findVipMemberByIdentity(traderId),
    });

    addAuditLog(
      actorLabel(req),
      `AI_ACCESS_${mode}`,
      profile.ahUid,
      `${profile.ahUid} (${traderId}) AI mode -> ${mode}`,
      {
        adminUserId: actorLabel(req),
        targetUserUid: profile.ahUid,
        targetObjectId: traderId,
        previousSetting: audit.previousAccess,
        newSetting: mode,
        reason: audit.reason,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'ai_access', traderId } });
    broadcastWs({ type: 'profile:updated', payload: { traderId } });
    res.json({
      entitlement,
      audit,
      aiAccess: evaluation,
      auditLogs: listAiAccessAuditLogs(150),
    });
  });

  app.post('/api/admin-center/ai-access/bulk', requireAdminPermission('lock.manage'), (req: AuthedRequest, res) => {
    const traderIds = Array.isArray(req.body?.traderIds) ? req.body.traderIds.map(String) : [];
    const validModes = ['DEFAULT', 'LIFETIME_FREE', 'PAID_SUBSCRIPTION', 'LOCK_AI', 'TEMPORARY_FREE', 'REVOKED'];
    const mode = String(req.body?.mode || '');
    if (traderIds.length === 0 || !validModes.includes(mode)) {
      res.status(400).json({ error: 'Select at least one trader and a valid AI mode.' });
      return;
    }
    const days = Math.max(1, Math.min(3650, Number(req.body?.durationDays) || 7));
    const tempExp = mode === 'TEMPORARY_FREE' ? new Date(Date.now() + days * 86400_000).toISOString() : undefined;
    const paidExp = mode === 'PAID_SUBSCRIPTION' ? new Date(Date.now() + days * 86400_000).toISOString() : undefined;
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : `Bulk LOCK AI update -> ${mode}`;

    for (const id of traderIds) {
      const profile = getUserProfile(id);
      updateUserAiEntitlement({
        traderId: id,
        targetUid: profile.ahUid,
        mode: mode as 'DEFAULT' | 'LIFETIME_FREE' | 'PAID_SUBSCRIPTION' | 'LOCK_AI' | 'TEMPORARY_FREE' | 'REVOKED',
        temporaryFreeExpiresAt: tempExp,
        paidExpiresAt: paidExp,
        reason,
        adminUserId: actorLabel(req),
        scope: 'INDIVIDUAL',
      });
    }
    addAuditLog(actorLabel(req), 'BULK_AI_ACCESS_UPDATED', `${traderIds.length} users`, `${mode}: ${reason}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'ai_access' } });
    res.json({ ok: true, affected: traderIds.length, auditLogs: listAiAccessAuditLogs(150) });
  });

  // 15 & 16: Crypto Coins & Forex Pairs CRUD
  app.get('/api/admin-center/instruments', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({ instruments: getMergedInstrumentsForRuntime(INSTRUMENTS) });
  });

  app.post('/api/admin-center/instruments', requireAdminPermission('markets.manage'), (req: AuthedRequest, res) => {
    const sym = String(req.body?.symbol || '').trim().toUpperCase();
    if (!sym || sym.length < 3) {
      res.status(400).json({ error: 'Valid instrument symbol is required.' });
      return;
    }
    const inst = upsertDynamicInstrument(INSTRUMENTS, { ...req.body, symbol: sym });
    addAuditLog(actorLabel(req), 'INSTRUMENT_SAVED', inst.symbol, `${inst.category} enabled=${inst.enabled}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'instruments' } });
    res.status(201).json({ instrument: inst, instruments: getMergedInstrumentsForRuntime(INSTRUMENTS) });
  });

  app.patch('/api/admin-center/instruments/:symbol', requireAdminPermission('markets.manage'), (req: AuthedRequest, res) => {
    const inst = upsertDynamicInstrument(INSTRUMENTS, {
      ...(req.body || {}),
      symbol: req.params.symbol,
    });
    addAuditLog(actorLabel(req), 'INSTRUMENT_UPDATED', inst.symbol, `enabled=${inst.enabled} featured=${inst.featured}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'instruments' } });
    res.json({ instrument: inst, instruments: getMergedInstrumentsForRuntime(INSTRUMENTS) });
  });

  app.delete('/api/admin-center/instruments/:symbol', requireAdminPermission('markets.manage'), (req: AuthedRequest, res) => {
    const existing = getMergedInstrumentsForRuntime(INSTRUMENTS).find(
      (i) => i.symbol === req.params.symbol.trim().toUpperCase()
    );
    const ok = deleteCustomInstrument(req.params.symbol);
    if (!ok) {
      res.status(400).json({ error: 'Built-in core instruments cannot be deleted (disable instead).' });
      return;
    }
    if (existing?.logoUrl) safeDeleteUploadFile(existing.logoUrl);
    addAuditLog(actorLabel(req), 'INSTRUMENT_DELETED', req.params.symbol, 'Deleted custom instrument');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'instruments' } });
    res.json({ ok: true, instruments: getMergedInstrumentsForRuntime(INSTRUMENTS) });
  });

  app.post(
    '/api/admin-center/instruments/:symbol/logo',
    requireAdminPermission('markets.manage'),
    strictImageUpload.single('file'),
    (req: AuthedRequest, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Symbol logo image (PNG/JPEG/WEBP, max 5MB) is required.' });
        return;
      }
      if (!verifyImageMagicBytes(req.file.path, req.file.mimetype)) {
        safeDeleteUploadFile(`/uploads/${req.file.filename}`);
        res.status(400).json({ error: 'Uploaded logo failed image signature verification.' });
        return;
      }
      const sym = String(req.params.symbol || '').trim().toUpperCase().slice(0, 20);
      if (!sym) {
        safeDeleteUploadFile(`/uploads/${req.file.filename}`);
        res.status(400).json({ error: 'Valid symbol is required.' });
        return;
      }
      const prev = getMergedInstrumentsForRuntime(INSTRUMENTS).find((i) => i.symbol === sym);
      const logoUrl = `/uploads/${req.file.filename}`;
      const inst = upsertDynamicInstrument(INSTRUMENTS, { symbol: sym, logoUrl });
      if (prev?.logoUrl && prev.logoUrl !== logoUrl) {
        safeDeleteUploadFile(prev.logoUrl);
      }
      addAuditLog(actorLabel(req), 'INSTRUMENT_LOGO_UPDATED', sym, `Uploaded custom symbol logo`, {
        adminUserId: actorLabel(req),
        targetObjectId: sym,
        previousSetting: prev?.logoUrl || 'DEFAULT_SVG',
        newSetting: logoUrl,
      });
      broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'instruments' } });
      res.json({ instrument: inst, logoUrl, instruments: getMergedInstrumentsForRuntime(INSTRUMENTS) });
    }
  );

  app.delete('/api/admin-center/instruments/:symbol/logo', requireAdminPermission('markets.manage'), (req: AuthedRequest, res) => {
    const sym = String(req.params.symbol || '').trim().toUpperCase().slice(0, 20);
    const prev = getMergedInstrumentsForRuntime(INSTRUMENTS).find((i) => i.symbol === sym);
    if (!prev) {
      res.status(404).json({ error: 'Instrument not found.' });
      return;
    }
    const inst = upsertDynamicInstrument(INSTRUMENTS, { symbol: sym, logoUrl: '' });
    if (prev.logoUrl) safeDeleteUploadFile(prev.logoUrl);
    addAuditLog(actorLabel(req), 'INSTRUMENT_LOGO_REMOVED', sym, 'Restored default vector/flag logo');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'instruments' } });
    res.json({ instrument: inst, instruments: getMergedInstrumentsForRuntime(INSTRUMENTS) });
  });

  // 17: Market Data Providers
  app.get('/api/admin-center/providers', requireAdminPermission('health.view'), (_req, res) => {
    res.json({
      providers: listProviderConfigs(),
      liveHealth: getMarketFeedHealth(),
    });
  });

  app.post('/api/admin-center/providers', requireAdminPermission('providers.manage'), (req: AuthedRequest, res) => {
    const b = req.body || {};
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Provider name is required.' });
      return;
    }
    const assetScope = ['CRYPTO', 'FOREX', 'GOLD', 'MACRO'].includes(b.assetScope) ? b.assetScope : 'CRYPTO';
    const customBaseUrl = typeof b.customBaseUrl === 'string' ? b.customBaseUrl.trim() : '';
    if (customBaseUrl && !/^https?:\/\/|^wss?:\/\//i.test(customBaseUrl)) {
      res.status(400).json({ error: 'Custom base URL must start with http://, https://, ws://, or wss://.' });
      return;
    }
    const provider = createCustomProvider({
      name,
      assetScope,
      priority: typeof b.priority === 'number' ? b.priority : 2,
      adminNote: typeof b.adminNote === 'string' ? b.adminNote : undefined,
      environment: ['practice', 'live', 'mainnet', 'testnet'].includes(b.environment) ? b.environment : 'live',
      customBaseUrl,
      apiKey: typeof b.apiKey === 'string' ? b.apiKey : undefined,
      apiSecret: typeof b.apiSecret === 'string' ? b.apiSecret : undefined,
      accountId: typeof b.accountId === 'string' ? b.accountId : undefined,
    });
    addAuditLog(actorLabel(req), 'PROVIDER_CREATED', provider.id, `Added custom provider "${provider.name}" (${provider.assetScope})`);
    res.status(201).json({ provider, providers: listProviderConfigs() });
  });

  app.patch('/api/admin-center/providers/:id', requireAdminPermission('providers.manage'), (req: AuthedRequest, res) => {
    const b = req.body || {};
    if (typeof b.customBaseUrl === 'string' && b.customBaseUrl.trim() && !/^https?:\/\/|^wss?:\/\//i.test(b.customBaseUrl.trim())) {
      res.status(400).json({ error: 'Custom base URL must start with http://, https://, ws://, or wss://.' });
      return;
    }
    const updated = updateProviderConfig(req.params.id, b);
    if (!updated) {
      res.status(404).json({ error: 'Provider config not found.' });
      return;
    }
    const credNote = b.clearCredentials
      ? ' credentialsCleared=true'
      : b.apiKey || b.apiSecret || b.accountId
      ? ' credentialsUpdated=true'
      : '';
    addAuditLog(actorLabel(req), 'PROVIDER_UPDATED', updated.id, `enabled=${updated.enabled} priority=${updated.priority}${credNote}`);
    res.json({ provider: updated });
  });

  app.delete('/api/admin-center/providers/:id', requireAdminPermission('providers.manage'), (req: AuthedRequest, res) => {
    const ok = deleteCustomProvider(req.params.id);
    if (!ok) {
      res.status(400).json({ error: 'Built-in core providers cannot be deleted (disable or clear credentials instead).' });
      return;
    }
    addAuditLog(actorLabel(req), 'PROVIDER_DELETED', req.params.id, 'Removed custom market provider');
    res.json({ ok: true, providers: listProviderConfigs() });
  });

  app.post('/api/admin-center/providers/:id/test', requireAdminPermission('providers.manage'), async (req: AuthedRequest, res) => {
    const cfg = getProviderConfigById(req.params.id);
    if (!cfg) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    const creds = getProviderRuntimeCredentials(cfg.id);
    const t0 = Date.now();
    let ok = false;
    let msg = '';
    try {
      if (cfg.id === 'oanda_ws') {
        if (creds.apiKey) {
          const base = creds.customBaseUrl && /^https?:\/\//i.test(creds.customBaseUrl)
            ? creds.customBaseUrl.replace(/\/+$/, '')
            : creds.environment === 'live'
            ? 'https://api-fxtrade.oanda.com'
            : 'https://api-fxpractice.oanda.com';
          const endpoint = creds.accountId
            ? `${base}/v3/accounts/${encodeURIComponent(creds.accountId)}/summary`
            : `${base}/v3/instruments/XAU_USD/candles?granularity=H1&count=2&price=M`;
          const r = await fetch(endpoint, {
            headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(7000),
          });
          if (!r.ok) throw new Error(`OANDA v20 HTTP ${r.status}`);
          ok = true;
          msg = `OANDA v20 (${creds.environment}) authenticated in ${Date.now() - t0}ms.`;
        } else {
          const c = await getMarketCandles('XAUUSD', '1H');
          ok = c.candles.length > 0;
          msg = `OANDA Public Stream reachable (${c.candles.length} XAUUSD bars, ${Date.now() - t0}ms). Add API token for v20 REST.`;
        }
      } else if (cfg.id === 'binance_rest' || cfg.id === 'binance_ws') {
        const base = creds.customBaseUrl && /^https?:\/\//i.test(creds.customBaseUrl)
          ? creds.customBaseUrl.replace(/\/+$/, '')
          : creds.environment === 'testnet'
          ? 'https://testnet.binance.vision'
          : 'https://api.binance.com';
        const headers: Record<string, string> = { 'User-Agent': 'AH-TRADING/1.0' };
        if (creds.apiKey) headers['X-MBX-APIKEY'] = creds.apiKey;
        const r = await fetch(`${base}/api/v3/time`, { headers, signal: AbortSignal.timeout(6000) });
        if (!r.ok) throw new Error(`Binance HTTP ${r.status}`);
        ok = true;
        msg = `Binance ${creds.environment} reachable (${Date.now() - t0}ms)${creds.apiKey ? ' with API key header' : ''}.`;
      } else if (cfg.id === 'forexfactory_cal') {
        const url = creds.customBaseUrl && /^https?:\/\//i.test(creds.customBaseUrl)
          ? creds.customBaseUrl
          : 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
        const r = await fetch(url, { headers: { 'User-Agent': 'AH-TRADING/1.0' }, signal: AbortSignal.timeout(6000) });
        if (!r.ok) throw new Error(`Calendar HTTP ${r.status}`);
        ok = true;
        msg = `Economic calendar endpoint responded in ${Date.now() - t0}ms.`;
      } else if (cfg.id === 'yahoo_fallback') {
        const base = creds.customBaseUrl && /^https?:\/\//i.test(creds.customBaseUrl)
          ? creds.customBaseUrl.replace(/\/+$/, '')
          : 'https://query1.finance.yahoo.com';
        const r = await fetch(`${base}/v8/finance/chart/EURUSD=X?interval=1h&range=1d`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(6000),
        });
        if (!r.ok) throw new Error(`Spot Fallback HTTP ${r.status}`);
        ok = true;
        msg = `Spot Fallback feed responded in ${Date.now() - t0}ms.`;
      } else {
        if (!creds.customBaseUrl) {
          throw new Error('Set a Custom Base URL to test this provider.');
        }
        if (/^https?:\/\//i.test(creds.customBaseUrl)) {
          const headers: Record<string, string> = { 'User-Agent': 'AH-TRADING/1.0' };
          if (creds.apiKey) headers.Authorization = `Bearer ${creds.apiKey}`;
          const r = await fetch(creds.customBaseUrl, { headers, signal: AbortSignal.timeout(6000) });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          ok = true;
          msg = `Custom endpoint HTTP ${r.status} in ${Date.now() - t0}ms.`;
        } else {
          ok = true;
          msg = `WebSocket endpoint saved (${creds.customBaseUrl}).`;
        }
      }
    } catch (err) {
      ok = false;
      msg = err instanceof Error ? err.message : 'Provider connection test failed';
      pushDiagnosticLog('FEED', 'ERROR', `Provider test failed (${cfg.name}): ${msg}`, cfg.id);
    }
    const updated = recordProviderTestStatus(cfg.id, ok, msg);
    addAuditLog(actorLabel(req), 'PROVIDER_TESTED', cfg.id, `${ok ? 'OK' : 'ERROR'}: ${msg}`);
    res.json({ ok, message: msg, provider: updated, liveHealth: getMarketFeedHealth() });
  });

  app.post('/api/admin-center/providers/test-refresh', requireAdminPermission('providers.manage'), async (req: AuthedRequest, res) => {
    await warmCoreQuotesBackground().catch(() => undefined);
    addAuditLog(actorLabel(req), 'PROVIDERS_REFRESHED', 'market_feed', 'Triggered manual core quote warmup');
    res.json({ liveHealth: getMarketFeedHealth() });
  });

  // 18-20: Charts, Timeframes, Indicators & Trading Tools Control
  app.get('/api/admin-center/tools-controls', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({ controls: getToolsAndIndicatorsControl() });
  });

  app.patch('/api/admin-center/tools-controls', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const controls = updateToolsAndIndicatorsControl(req.body || {});
    addAuditLog(actorLabel(req), 'TOOLS_CONTROLS_UPDATED', 'chart_tools', `timeframes=${controls.enabledTimeframes.length}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'tools' } });
    res.json({ controls });
  });

  app.post('/api/admin-center/timeframes', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const rawTf = typeof req.body?.tf === 'string' ? req.body.tf : '';
    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
    try {
      const { controls, addedTf } = addCustomTimeframe(rawTf, label);
      addAuditLog(actorLabel(req), 'TIMEFRAME_ADDED', addedTf, `Added timeframe ${addedTf}`);
      broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'tools', addedTf } });
      res.status(201).json({ controls, addedTf });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid timeframe' });
    }
  });

  app.delete('/api/admin-center/timeframes/:tf', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const { controls, removed } = deleteCustomTimeframe(req.params.tf);
    if (!removed) {
      res.status(400).json({ error: 'Built-in timeframes cannot be deleted (toggle off instead).' });
      return;
    }
    addAuditLog(actorLabel(req), 'TIMEFRAME_DELETED', req.params.tf, `Removed custom timeframe ${req.params.tf}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'tools' } });
    res.json({ ok: true, controls });
  });

  // 19: Master Indicators Control Center (Custom TypeScript + React Indicators)
  app.get('/api/admin-center/custom-indicators', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({
      indicators: listCustomIndicators(),
      templates: {
        tsSource: DEFAULT_CUSTOM_INDICATOR_TS,
        reactSource: DEFAULT_CUSTOM_INDICATOR_TSX,
      },
    });
  });

  app.post('/api/admin-center/custom-indicators/compile', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const tsSource = String(req.body?.tsSource || '');
    const reactSource = String(req.body?.reactSource || '');
    const result = compileCustomIndicatorBundle({ tsSource, reactSource });
    if (!result.ok) {
      res.status(400).json({
        ...result,
        ok: false,
        error: result.diagnostics.find((d) => d.severity === 'error')?.message || 'TypeScript / Security compilation failed.',
      });
      return;
    }
    res.json(result);
  });

  app.post('/api/admin-center/custom-indicators/test', requireAdminPermission('tools.manage'), async (req: AuthedRequest, res) => {
    try {
      const symbol = String(req.body?.symbol || 'XAUUSD').toUpperCase();
      const timeframe = String(req.body?.timeframe || '1H') as Timeframe;
      const tsSource = String(req.body?.tsSource || '');
      const reactSource = String(req.body?.reactSource || '');

      const compileRes = compileCustomIndicatorBundle({ tsSource, reactSource });
      if (!compileRes.ok) {
        res.status(400).json({
          ok: false,
          error: compileRes.diagnostics.find((d) => d.severity === 'error')?.message || 'Compilation failed prior to test execution.',
          compile: compileRes,
        });
        return;
      }

      const feed = await getMarketCandles(symbol, timeframe);
      if (!feed.candles || feed.candles.length === 0) {
        res.status(502).json({
          ok: false,
          error: `No market candles available for ${symbol} (${timeframe}).`,
        });
        return;
      }

      const defaultStyle = {
        color: '#D4AF37',
        secondaryColor: '#F5D76E',
        lineThickness: 2 as const,
        lineStyle: 'solid' as const,
        opacity: 1,
        backgroundColor: '#D4AF37',
        backgroundOpacity: 0.12,
        showLabels: true,
        labelText: '',
        visible: true,
        ...(req.body?.defaultStyle || {}),
      };

      const testRes = testCompiledIndicatorInSandbox({
        compiledJs: compileRes.compiledJs,
        symbol,
        timeframe,
        candles: feed.candles,
        indicatorParams: req.body?.defaultParams || {},
        style: defaultStyle,
      });

      if (!testRes.ok) {
        res.status(400).json({
          ok: false,
          error: testRes.error || 'Runtime error during sandbox test execution.',
          compile: compileRes,
          durationMs: testRes.durationMs,
        });
        return;
      }

      res.json({
        ok: true,
        compile: compileRes,
        durationMs: testRes.durationMs,
        output: testRes.output,
        candlesSample: feed.candles.slice(-180),
        dataSource: feed.source,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Test execution failed.',
      });
    }
  });

  app.post('/api/admin-center/custom-indicators', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Indicator name is required.' });
      return;
    }
    const tsSource = String(req.body?.tsSource || '');
    const reactSource = String(req.body?.reactSource || '');
    const wantPublish = Boolean(req.body?.published);
    const compileRes = compileCustomIndicatorBundle({ tsSource, reactSource });

    if (wantPublish && !compileRes.ok) {
      res.status(400).json({
        error: compileRes.diagnostics.find((d) => d.severity === 'error')?.message || 'Compilation & security validation must succeed before publishing.',
        compile: compileRes,
      });
      return;
    }

    try {
      const saved = upsertCustomIndicator({
        id: req.body?.id ? String(req.body.id) : undefined,
        key: req.body?.key ? String(req.body.key) : undefined,
        name,
        description: String(req.body?.description || ''),
        placement: req.body?.placement === 'PANE' ? 'PANE' : 'OVERLAY',
        tsSource,
        reactSource,
        tailwindClasses: String(req.body?.tailwindClasses || ''),
        compiledJs: compileRes.ok ? compileRes.compiledJs : '',
        compiledUiJs: compileRes.ok ? compileRes.compiledUiJs : '',
        paramsSchema: Array.isArray(req.body?.paramsSchema) ? req.body.paramsSchema : [],
        defaultParams: req.body?.defaultParams && typeof req.body.defaultParams === 'object' ? req.body.defaultParams : {},
        defaultStyle: req.body?.defaultStyle && typeof req.body.defaultStyle === 'object' ? req.body.defaultStyle : undefined,
        enabled: req.body?.enabled !== false,
        published: wantPublish && compileRes.ok,
        accessTier: req.body?.accessTier === 'LOCK_AH' ? 'LOCK_AH' : 'FREE',
        lastCompileDiagnostics: compileRes.diagnostics,
        securityIssues: compileRes.securityIssues,
        lastTestedAt: req.body?.lastTestedAt ? String(req.body.lastTestedAt) : undefined,
        lastTestSummary: req.body?.lastTestSummary ? String(req.body.lastTestSummary) : undefined,
        actor: actorLabel(req),
        versionNote: req.body?.versionNote ? String(req.body.versionNote) : undefined,
      });
      addAuditLog(actorLabel(req), 'CUSTOM_INDICATOR_SAVED', saved.key, `v${saved.version} published=${saved.published}`);
      broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'indicators' } });
      res.json({ indicator: saved, compile: compileRes });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save custom indicator.' });
    }
  });

  app.patch('/api/admin-center/custom-indicators/:id', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    try {
      const updated = patchCustomIndicatorMeta(req.params.id, req.body || {});
      if (!updated) {
        res.status(404).json({ error: 'Custom indicator not found.' });
        return;
      }
      addAuditLog(actorLabel(req), 'CUSTOM_INDICATOR_UPDATED', updated.key, `enabled=${updated.enabled} published=${updated.published}`);
      broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'indicators' } });
      res.json({ indicator: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update custom indicator.' });
    }
  });

  app.post('/api/admin-center/custom-indicators/:id/duplicate', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const copy = duplicateCustomIndicator(req.params.id);
    if (!copy) {
      res.status(404).json({ error: 'Custom indicator not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'CUSTOM_INDICATOR_DUPLICATED', copy.key, `from=${req.params.id}`);
    res.json({ indicator: copy });
  });

  app.post('/api/admin-center/custom-indicators/:id/rollback', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const targetVersion = Number(req.body?.version);
    if (!Number.isFinite(targetVersion) || targetVersion < 1) {
      res.status(400).json({ error: 'Valid target version number is required.' });
      return;
    }
    const rolled = rollbackCustomIndicatorVersion(req.params.id, targetVersion, actorLabel(req));
    if (!rolled) {
      res.status(404).json({ error: 'Indicator or target version snapshot not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'CUSTOM_INDICATOR_ROLLBACK', rolled.key, `rolledBackTo=v${targetVersion} now=v${rolled.version}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'indicators' } });
    res.json({ indicator: rolled });
  });

  app.delete('/api/admin-center/custom-indicators/:id', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const existing = getCustomIndicatorById(req.params.id);
    const removed = deleteCustomIndicator(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Custom indicator not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'CUSTOM_INDICATOR_DELETED', existing?.key || req.params.id, 'Deleted by Admin');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'indicators' } });
    res.json({ ok: true });
  });

  // 20: Trading Tools Control Center (20 Default Tools + Custom TypeScript/React Tools)
  app.get('/api/admin-center/trading-tools', requireAdminPermission('overview.view'), (_req, res) => {
    const controls = getToolsAndIndicatorsControl();
    res.json({
      builtInToolConfigs: controls.builtInToolConfigs || {},
      customTools: listCustomTradingTools(),
      templates: {
        tsSource: DEFAULT_CUSTOM_TOOL_TS,
        reactSource: DEFAULT_CUSTOM_TOOL_TSX,
      },
    });
  });

  app.post('/api/admin-center/trading-tools/compile', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const tsSource = String(req.body?.tsSource || '');
    const reactSource = String(req.body?.reactSource || '');
    const result = compileCustomToolBundle({ tsSource, reactSource });
    if (!result.ok) {
      res.status(400).json({
        ...result,
        ok: false,
        error: result.diagnostics.find((d) => d.severity === 'error')?.message || 'Tool TypeScript / Security validation failed.',
      });
      return;
    }
    res.json(result);
  });

  app.post('/api/admin-center/trading-tools/test', requireAdminPermission('tools.manage'), async (req: AuthedRequest, res) => {
    try {
      const symbol = String(req.body?.symbol || 'XAUUSD').toUpperCase();
      const timeframe = String(req.body?.timeframe || '1H') as Timeframe;
      const tsSource = String(req.body?.tsSource || '');
      const reactSource = String(req.body?.reactSource || '');

      const compileRes = compileCustomToolBundle({ tsSource, reactSource });
      if (!compileRes.ok) {
        res.status(400).json({
          ok: false,
          error: compileRes.diagnostics.find((d) => d.severity === 'error')?.message || 'Compilation failed before tool test.',
          compile: compileRes,
        });
        return;
      }

      const feed = await getMarketCandles(symbol, timeframe);
      const candles = feed.candles || [];
      const inst = INSTRUMENTS.find((i) => i.symbol === symbol);
      const decimals = inst?.decimals ?? 2;

      let points = Array.isArray(req.body?.points) ? req.body.points : [];
      if (points.length < 2 && candles.length >= 20) {
        const p1 = candles[candles.length - 18];
        const p2 = candles[candles.length - 4];
        points = [
          { time: p1.time, price: p1.low },
          { time: p2.time, price: p2.high },
        ];
      }

      const defaultStyle = {
        color: '#D4AF37',
        thickness: 2 as const,
        lineStyle: 'solid' as const,
        fillOpacity: 0.14,
        extendLeft: false,
        extendRight: false,
        showLabels: true,
        lockedByDefault: false,
        ...(req.body?.defaultStyle || {}),
      };

      const testRes = testCompiledToolInSandbox({
        compiledJs: compileRes.compiledJs,
        symbol,
        timeframe,
        decimals,
        points,
        style: defaultStyle,
        label: String(req.body?.name || 'AH Custom Tool'),
      });

      if (!testRes.ok) {
        res.status(400).json({
          ok: false,
          error: testRes.error || 'Tool sandbox runtime error.',
          compile: compileRes,
          durationMs: testRes.durationMs,
        });
        return;
      }

      res.json({
        ok: true,
        compile: compileRes,
        durationMs: testRes.durationMs,
        commandCount: testRes.commandCount,
        commands: testRes.commands,
        candlesSample: candles.slice(-80),
        samplePoints: points,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Tool test failed.',
      });
    }
  });

  app.post('/api/admin-center/trading-tools', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Tool name is required.' });
      return;
    }
    const tsSource = String(req.body?.tsSource || '');
    const reactSource = String(req.body?.reactSource || '');
    const wantPublish = Boolean(req.body?.published);
    const compileRes = compileCustomToolBundle({ tsSource, reactSource });

    if (wantPublish && !compileRes.ok) {
      res.status(400).json({
        error: compileRes.diagnostics.find((d) => d.severity === 'error')?.message || 'Tool must pass TypeScript and security validation before publishing.',
        compile: compileRes,
      });
      return;
    }

    try {
      const saved = upsertCustomTradingTool({
        id: req.body?.id ? String(req.body.id) : undefined,
        key: req.body?.key ? String(req.body.key) : undefined,
        name,
        description: String(req.body?.description || ''),
        category: req.body?.category || 'CUSTOM',
        requiredPoints: req.body?.requiredPoints === 1 ? 1 : req.body?.requiredPoints === 3 ? 3 : 2,
        tsSource,
        reactSource,
        tailwindClasses: String(req.body?.tailwindClasses || ''),
        compiledJs: compileRes.ok ? compileRes.compiledJs : '',
        compiledUiJs: compileRes.ok ? compileRes.compiledUiJs : '',
        defaultStyle: req.body?.defaultStyle && typeof req.body.defaultStyle === 'object' ? req.body.defaultStyle : undefined,
        enabled: req.body?.enabled !== false,
        published: wantPublish && compileRes.ok,
        accessTier: req.body?.accessTier === 'LOCK_AH' ? 'LOCK_AH' : 'FREE',
        lastCompileDiagnostics: compileRes.diagnostics,
        securityIssues: compileRes.securityIssues,
        lastTestedAt: req.body?.lastTestedAt ? String(req.body.lastTestedAt) : undefined,
        lastTestSummary: req.body?.lastTestSummary ? String(req.body.lastTestSummary) : undefined,
        actor: actorLabel(req),
        versionNote: req.body?.versionNote ? String(req.body.versionNote) : undefined,
      });
      addAuditLog(actorLabel(req), 'CUSTOM_TOOL_SAVED', saved.key, `v${saved.version} published=${saved.published}`);
      broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'tools' } });
      res.json({ tool: saved, compile: compileRes });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save trading tool.' });
    }
  });

  app.patch('/api/admin-center/trading-tools/:id', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    try {
      const updated = patchCustomTradingToolMeta(req.params.id, req.body || {});
      if (!updated) {
        res.status(404).json({ error: 'Custom trading tool not found.' });
        return;
      }
      addAuditLog(actorLabel(req), 'CUSTOM_TOOL_UPDATED', updated.key, `enabled=${updated.enabled} published=${updated.published}`);
      broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'tools' } });
      res.json({ tool: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update trading tool.' });
    }
  });

  app.post('/api/admin-center/trading-tools/:id/duplicate', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const copy = duplicateCustomTradingTool(req.params.id);
    if (!copy) {
      res.status(404).json({ error: 'Custom trading tool not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'CUSTOM_TOOL_DUPLICATED', copy.key, `from=${req.params.id}`);
    res.json({ tool: copy });
  });

  app.post('/api/admin-center/trading-tools/:id/rollback', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const targetVersion = Number(req.body?.version);
    if (!Number.isFinite(targetVersion) || targetVersion < 1) {
      res.status(400).json({ error: 'Valid target version number is required.' });
      return;
    }
    const rolled = rollbackCustomTradingToolVersion(req.params.id, targetVersion, actorLabel(req));
    if (!rolled) {
      res.status(404).json({ error: 'Trading tool or target version snapshot not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'CUSTOM_TOOL_ROLLBACK', rolled.key, `rolledBackTo=v${targetVersion} now=v${rolled.version}`);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'tools' } });
    res.json({ tool: rolled });
  });

  app.delete('/api/admin-center/trading-tools/:id', requireAdminPermission('tools.manage'), (req: AuthedRequest, res) => {
    const existing = getCustomTradingToolById(req.params.id);
    const removed = deleteCustomTradingTool(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Custom trading tool not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'CUSTOM_TOOL_DELETED', existing?.key || req.params.id, 'Deleted by Admin');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'tools' } });
    res.json({ ok: true });
  });

  // 22: Signals Management
  app.get('/api/admin-center/signals', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({ signals: listSignals() });
  });

  app.patch('/api/admin-center/signals/:id', requireAdminPermission('signals.manage'), (req: AuthedRequest, res) => {
    const existing = getSignalById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Signal not found.' });
      return;
    }
    const updated = updateSignal(req.params.id, req.body || {});
    if (updated) {
      addAuditLog(actorLabel(req), 'ADMIN_SIGNAL_UPDATED', updated.tradeCode, `status=${updated.status}`);
      broadcastWs({ type: 'signal:updated', payload: updated });
    }
    res.json({ signal: updated });
  });

  app.delete('/api/admin-center/signals/:id', requireAdminPermission('signals.manage'), (req: AuthedRequest, res) => {
    const ok = deleteSignalRecord(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Signal not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'ADMIN_SIGNAL_DELETED', req.params.id, 'Signal deleted by Admin');
    broadcastWs({ type: 'signal:deleted', payload: { id: req.params.id } });
    res.json({ ok: true });
  });

  // 23-25: Announcements, In-App Broadcasts, Support Center
  app.get('/api/admin-center/announcements', requireAdminPermission('comms.manage'), (_req, res) => {
    res.json({ announcements: listAnnouncements() });
  });

  app.post('/api/admin-center/announcements', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }
    const announcement = upsertAnnouncement({
      ...(req.body || {}),
      title,
      message,
      createdBy: actorLabel(req),
    });
    addAuditLog(actorLabel(req), 'ANNOUNCEMENT_SAVED', announcement.id, announcement.title);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'announcements' } });
    res.status(201).json({ announcement });
  });

  app.delete('/api/admin-center/announcements/:id', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const ok = deleteAnnouncement(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'ANNOUNCEMENT_DELETED', req.params.id, 'Removed announcement');
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'announcements' } });
    res.json({ ok: true });
  });

  // 23b: Official AH TRADING Admin Profile & Atomic Synchronized Global Announcements
  app.get('/api/admin-center/official-profile', requireAdminPermission('comms.manage'), (_req, res) => {
    res.json({ officialProfile: getOfficialAdminProfile() });
  });

  app.patch('/api/admin-center/official-profile', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const prev = getOfficialAdminProfile();
    const updated = updateOfficialAdminProfile(
      {
        ...(typeof req.body?.displayName === 'string' ? { displayName: req.body.displayName } : {}),
        ...(typeof req.body?.avatarUrl === 'string' ? { avatarUrl: req.body.avatarUrl } : {}),
        ...(typeof req.body?.description === 'string' ? { description: req.body.description } : {}),
        ...(typeof req.body?.badgeLabel === 'string' ? { badgeLabel: req.body.badgeLabel } : {}),
      },
      actorLabel(req)
    );
    addAuditLog(
      actorLabel(req),
      'OFFICIAL_ADMIN_PROFILE_UPDATED',
      'OFFICIAL_AH_ADMIN',
      `Updated Official Profile (${updated.displayName})`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: 'OFFICIAL_AH_ADMIN',
        previousSetting: `${prev.displayName} | ${prev.badgeLabel}`,
        newSetting: `${updated.displayName} | ${updated.badgeLabel}`,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'official_profile' } });
    res.json({ officialProfile: updated });
  });

  app.post('/api/admin-center/official-profile/avatar', requireAdminPermission('comms.manage'), strictImageUpload.single('file'), (req: AuthedRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Official Admin avatar image (PNG/JPEG/WEBP, max 5MB) is required.' });
      return;
    }
    if (!verifyImageMagicBytes(req.file.path, req.file.mimetype)) {
      safeDeleteUploadFile(`/uploads/${req.file.filename}`);
      res.status(400).json({ error: 'Uploaded file failed image signature verification.' });
      return;
    }
    const prev = getOfficialAdminProfile();
    const avatarUrl = `/uploads/${req.file.filename}`;
    const updated = updateOfficialAdminProfile({ avatarUrl }, actorLabel(req));
    if (prev.avatarUrl && prev.avatarUrl !== avatarUrl) {
      safeDeleteUploadFile(prev.avatarUrl);
    }
    addAuditLog(
      actorLabel(req),
      'OFFICIAL_ADMIN_AVATAR_UPDATED',
      'OFFICIAL_AH_ADMIN',
      `Updated Official Admin Avatar`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: 'OFFICIAL_AH_ADMIN',
        previousSetting: prev.avatarUrl || 'NONE',
        newSetting: avatarUrl,
      }
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'official_profile' } });
    res.json({ officialProfile: updated });
  });

  app.get('/api/admin-center/synced-announcements', requireAdminPermission('comms.manage'), (_req, res) => {
    const items = listSyncedAnnouncements().map((item) => ({
      ...item,
      stats: getAnnouncementEngagementStats(item.announcementId),
    }));
    res.json({ syncedAnnouncements: items, officialProfile: getOfficialAdminProfile() });
  });

  app.post(
    '/api/admin-center/announcements/image',
    requireAdminPermission('comms.manage'),
    strictImageUpload.single('file'),
    (req: AuthedRequest, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Announcement image (PNG/JPEG/WEBP, max 5MB) is required.' });
        return;
      }
      if (!verifyImageMagicBytes(req.file.path, req.file.mimetype)) {
        safeDeleteUploadFile(`/uploads/${req.file.filename}`);
        res.status(400).json({ error: 'Uploaded file failed image signature verification.' });
        return;
      }
      const url = `/uploads/${req.file.filename}`;
      addAuditLog(actorLabel(req), 'ANNOUNCEMENT_IMAGE_UPLOADED', 'ANNOUNCEMENT_MEDIA', url);
      res.status(201).json({ url, mimeType: req.file.mimetype, sizeBytes: req.file.size });
    }
  );

  app.post('/api/admin-center/synced-announcements', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!title || !message) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }
    const validCategories: SyncedAnnouncementCategory[] = ['UPDATE', 'ALERT', 'SIGNAL', 'MAINTENANCE', 'FEATURE', 'GENERAL'];
    const category: SyncedAnnouncementCategory = validCategories.includes(req.body?.category)
      ? req.body.category
      : 'GENERAL';
    const severity = ['INFO', 'GOLD', 'WARNING', 'CRITICAL'].includes(req.body?.severity)
      ? req.body.severity
      : 'GOLD';
    const targetAudience = ['ALL', 'FREE', 'PAID', 'VIP'].includes(req.body?.targetAudience)
      ? req.body.targetAudience
      : 'ALL';
    const pinInTraders = req.body?.pinInTraders !== false;
    const showTopBanner = req.body?.showTopBanner !== false;
    const rawImageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const imageUrl = rawImageUrl.startsWith('/uploads/') ? rawImageUrl.slice(0, 300) : undefined;

    const announcementId = `ann-${crypto.randomUUID().slice(0, 10)}`;
    const deepLinkUrl = `/?tab=vip&ann=${announcementId}`;
    const now = new Date().toISOString();

    const tradersPost = upsertAnnouncementTradersPost({
      announcementId,
      title,
      text: message,
      category,
      pinned: pinInTraders,
      ...(imageUrl ? { imageUrl } : {}),
    });

    let bannerId: string | null = null;
    if (showTopBanner) {
      const banner = upsertAnnouncement({
        id: announcementId,
        title: `[${category}] ${title}`,
        message,
        severity,
        targetAudience,
        placement: 'TOP_BANNER',
        active: true,
        ...(imageUrl ? { imageUrl } : {}),
        ctaLabel: 'Open in TRADERS',
        ctaSection: `vip:${announcementId}`,
        createdBy: actorLabel(req),
      });
      bannerId = banner.id;
    }

    const record: SyncedAnnouncementRecord = {
      announcementId,
      title: title.slice(0, 140),
      message: message.slice(0, 4000),
      category,
      severity,
      targetAudience,
      pinInTraders,
      showTopBanner,
      active: true,
      ...(imageUrl ? { imageUrl } : {}),
      tradersPostId: tradersPost.id,
      bannerId,
      deepLinkUrl,
      createdAt: now,
      updatedAt: now,
      createdBy: actorLabel(req),
    };
    saveSyncedAnnouncementRecord(record);

    const createdNotifs = createSyncedUserNotifications({
      announcementId,
      title: `[${category}] ${title}`,
      detail: message,
      category,
      severity,
      targetAudience,
      ...(imageUrl ? { imageUrl } : {}),
      deepLinkUrl,
    });

    addAuditLog(
      actorLabel(req),
      'SYNCED_ANNOUNCEMENT_PUBLISHED',
      announcementId,
      `[${category}] ${title} -> ${createdNotifs.length} notifications + TRADERS post ${tradersPost.id}${imageUrl ? ' (with image)' : ''}`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: announcementId,
        newSetting: `${category}:${title}`,
      }
    );

    broadcastWs({
      type: 'announcement:synced',
      payload: {
        announcement: record,
        tradersPost,
        officialProfile: getOfficialAdminProfile(),
        deliveredCount: createdNotifs.length,
      },
    });
    broadcastWs({ type: 'traders:post_created', payload: tradersPost });
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'announcements' } });

    res.status(201).json({
      announcement: {
        ...record,
        stats: getAnnouncementEngagementStats(announcementId),
      },
      tradersPost,
      deliveredCount: createdNotifs.length,
    });
  });

  app.patch('/api/admin-center/synced-announcements/:announcementId', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const existing = getSyncedAnnouncementById(req.params.announcementId);
    if (!existing) {
      res.status(404).json({ error: 'Synchronized announcement not found.' });
      return;
    }
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : existing.title;
    const message = typeof req.body?.message === 'string' && req.body.message.trim() ? req.body.message.trim() : existing.message;
    const validCategories: SyncedAnnouncementCategory[] = ['UPDATE', 'ALERT', 'SIGNAL', 'MAINTENANCE', 'FEATURE', 'GENERAL'];
    const category: SyncedAnnouncementCategory = validCategories.includes(req.body?.category)
      ? req.body.category
      : existing.category;
    const pinInTraders = req.body?.pinInTraders !== undefined ? Boolean(req.body.pinInTraders) : existing.pinInTraders;
    const active = req.body?.active !== undefined ? Boolean(req.body.active) : existing.active;
    let nextImageUrl: string | undefined = existing.imageUrl;
    if (req.body?.imageUrl === '' || req.body?.imageUrl === null) {
      nextImageUrl = undefined;
    } else if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim().startsWith('/uploads/')) {
      nextImageUrl = req.body.imageUrl.trim().slice(0, 300);
    }

    const tradersPost = upsertAnnouncementTradersPost({
      announcementId: existing.announcementId,
      title,
      text: message,
      category,
      pinned: pinInTraders,
      ...(req.body?.imageUrl !== undefined ? { imageUrl: nextImageUrl || null } : {}),
    });

    if (existing.bannerId) {
      upsertAnnouncement({
        id: existing.bannerId,
        title: `[${category}] ${title}`,
        message,
        active,
        ...(req.body?.imageUrl !== undefined ? { imageUrl: nextImageUrl || '' } : {}),
        createdBy: actorLabel(req),
      });
    }

    updateNotificationsForAnnouncement(existing.announcementId, {
      title: `[${category}] ${title}`,
      detail: message,
      category,
      ...(req.body?.imageUrl !== undefined ? { imageUrl: nextImageUrl || null } : {}),
    });

    const updated: SyncedAnnouncementRecord = {
      ...existing,
      title,
      message,
      category,
      pinInTraders,
      active,
      ...(nextImageUrl ? { imageUrl: nextImageUrl } : { imageUrl: undefined }),
      updatedAt: new Date().toISOString(),
    };
    saveSyncedAnnouncementRecord(updated);
    if (existing.imageUrl && existing.imageUrl !== nextImageUrl) {
      safeDeleteUploadFile(existing.imageUrl);
    }

    addAuditLog(
      actorLabel(req),
      'SYNCED_ANNOUNCEMENT_UPDATED',
      updated.announcementId,
      `Updated synced announcement [${category}] ${title}`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: updated.announcementId,
        previousSetting: `${existing.category}:${existing.title}`,
        newSetting: `${updated.category}:${updated.title}`,
      }
    );

    broadcastWs({ type: 'traders:post_updated', payload: tradersPost });
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'announcements' } });
    res.json({
      announcement: {
        ...updated,
        stats: getAnnouncementEngagementStats(updated.announcementId),
      },
      tradersPost,
    });
  });

  app.delete('/api/admin-center/synced-announcements/:announcementId', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const removed = removeSyncedAnnouncementRecord(req.params.announcementId);
    if (!removed) {
      res.status(404).json({ error: 'Synchronized announcement not found.' });
      return;
    }
    const deletedPostId = deleteTradersPostByAnnouncementId(removed.announcementId);
    if (removed.bannerId) {
      deleteAnnouncement(removed.bannerId);
    }
    if (removed.imageUrl) {
      safeDeleteUploadFile(removed.imageUrl);
    }
    const deletedNotifications = deleteNotificationsForAnnouncement(removed.announcementId);
    addAuditLog(
      actorLabel(req),
      'SYNCED_ANNOUNCEMENT_DELETED',
      removed.announcementId,
      `Deleted synced announcement across all channels (${deletedNotifications} user notifications removed)`,
      {
        adminUserId: actorLabel(req),
        targetObjectId: removed.announcementId,
        previousSetting: `${removed.category}:${removed.title}`,
        newSetting: 'DELETED',
      }
    );
    if (deletedPostId) {
      broadcastWs({ type: 'traders:post_deleted', payload: { postId: deletedPostId, announcementId: removed.announcementId } });
    }
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'announcements' } });
    res.json({ ok: true, deletedPostId, deletedNotifications });
  });

  app.get('/api/admin-center/broadcasts', requireAdminPermission('comms.manage'), (_req, res) => {
    res.json({ broadcasts: listBroadcasts() });
  });

  app.post('/api/admin-center/broadcasts', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const detail = String(req.body?.detail || '').trim();
    if (!title || !detail) {
      res.status(400).json({ error: 'Notification title and message are required.' });
      return;
    }
    const broadcast = createBroadcast({
      title,
      detail,
      level: ['info', 'success', 'warning'].includes(req.body?.level) ? req.body.level : 'info',
      targetAudience: ['ALL', 'FREE', 'PAID', 'VIP'].includes(req.body?.targetAudience || req.body?.target)
        ? (req.body?.targetAudience || req.body?.target)
        : 'ALL',
      sentBy: actorLabel(req),
    });
    addAuditLog(actorLabel(req), 'NOTIFICATION_BROADCAST', broadcast.id, broadcast.title);
    broadcastWs({ type: 'admin:notification', payload: broadcast });
    res.status(201).json({ broadcast });
  });

  app.get('/api/admin-center/support-tickets', requireAdminPermission('comms.manage'), (_req, res) => {
    res.json({ tickets: listSupportTickets() });
  });

  app.patch('/api/admin-center/support-tickets/:id', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const updated = updateSupportTicket(req.params.id, {
      ...(req.body?.status ? { status: req.body.status } : {}),
      ...(typeof req.body?.adminReply === 'string' ? { adminReply: req.body.adminReply, repliedBy: actorLabel(req) } : {}),
    });
    if (!updated) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'SUPPORT_TICKET_UPDATED', updated.id, `status=${updated.status}`);
    broadcastAdminWs({ type: 'support:updated', payload: updated });
    res.json({ ticket: updated });
  });

  // 24b: Global Voice Meeting Room Management
  app.get('/api/admin-center/meeting', requireAdminPermission('comms.manage'), (_req, res) => {
    res.json({
      state: getPublicMeetingState(),
      config: getPublicMeetingConfig(),
      history: listMeetingHistory(),
      iceConfig: getMeetingIceConfig(),
    });
  });

  app.patch('/api/admin-center/meeting/config', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const actor = actorLabel(req);
    const result = updateMeetingConfigAdmin(
      {
        ...(typeof req.body?.enabled === 'boolean' ? { enabled: req.body.enabled } : {}),
        ...(typeof req.body?.title === 'string' ? { title: req.body.title } : {}),
        ...(req.body?.accessMode ? { accessMode: req.body.accessMode } : {}),
        ...(req.body?.securityMode ? { securityMode: req.body.securityMode } : {}),
      },
      actor
    );
    addAuditLog(
      actor,
      'MEETING_CONFIG_UPDATED',
      'GLOBAL_MEETING',
      `enabled=${result.config.enabled} access=${result.config.accessMode} security=${result.config.securityMode}`
    );
    if (result.endedLiveRoom) {
      broadcastWs({ type: 'meeting:ended', payload: { endedByUid: 'ADMIN', endedByName: actor } });
    }
    broadcastWs({ type: 'meeting:state', payload: result.state });
    res.json({ config: result.config, state: result.state });
  });

  app.post('/api/admin-center/meeting/credentials', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const actor = actorLabel(req);
    const result = updateMeetingCredentialsAdmin(
      {
        staffPassword: typeof req.body?.staffPassword === 'string' ? req.body.staffPassword : undefined,
        roomPassword: typeof req.body?.roomPassword === 'string' ? req.body.roomPassword : undefined,
        clearStaff: Boolean(req.body?.clearStaff),
        clearRoom: Boolean(req.body?.clearRoom),
      },
      actor
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error, config: result.config });
      return;
    }
    addAuditLog(actor, 'MEETING_CREDENTIALS_UPDATED', 'GLOBAL_MEETING', 'Updated meeting room password protection hashes');
    broadcastWs({ type: 'meeting:state', payload: getPublicMeetingState() });
    res.json({ config: result.config, state: getPublicMeetingState() });
  });

  app.post('/api/admin-center/meeting/member-rule', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const actor = actorLabel(req);
    const target = String(req.body?.targetUidOrTraderId || '').trim();
    const rule = req.body?.rule;
    if (!target || !['ALLOW', 'LOCK', 'SELECTED', 'CLEAR'].includes(rule)) {
      res.status(400).json({ error: 'Target UID/TraderId and valid rule (ALLOW/LOCK/SELECTED/CLEAR) are required.' });
      return;
    }
    const config = setMeetingMemberRuleAdmin({ targetUidOrTraderId: target, rule }, actor);
    addAuditLog(actor, 'MEETING_MEMBER_RULE', target.toUpperCase(), `Applied rule=${rule}`);
    res.json({ config, state: getPublicMeetingState() });
  });

  app.post('/api/admin-center/meeting/start', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const traderId = req.session!.sub;
    const profile = getUserProfile(traderId);
    const result = startGlobalMeeting({
      traderId,
      ahUid: profile.ahUid,
      displayName: profile.displayName || req.session!.displayName,
      avatarUrl: profile.avatarUrl,
      isAdmin: true,
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      joinAsParticipant: Boolean(req.body?.joinAsParticipant),
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error, state: result.state });
      return;
    }
    addAuditLog(actorLabel(req), 'ADMIN_MEETING_STARTED', result.state.meetingId || 'MEETING', result.state.title);
    broadcastWs({ type: 'meeting:state', payload: result.state });
    res.status(201).json({ state: result.state, history: listMeetingHistory() });
  });

  app.post('/api/admin-center/meeting/end', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const traderId = req.session!.sub;
    const profile = getUserProfile(traderId);
    const result = endGlobalMeeting({
      traderId,
      ahUid: profile.ahUid,
      displayName: profile.displayName || req.session!.displayName,
      isAdmin: true,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : 'Force-ended by Super Admin',
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error, state: result.state });
      return;
    }
    addAuditLog(actorLabel(req), 'ADMIN_MEETING_ENDED', profile.ahUid, 'Force-ended live meeting room');
    broadcastWs({ type: 'meeting:ended', payload: { endedByUid: profile.ahUid, endedByName: profile.displayName } });
    broadcastWs({ type: 'meeting:state', payload: result.state });
    res.json({ ok: true, state: result.state, history: listMeetingHistory() });
  });

  app.post('/api/admin-center/meeting/kick', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
    const targetTraderId = String(req.body?.targetTraderId || '').trim();
    if (!targetTraderId) {
      res.status(400).json({ error: 'targetTraderId is required.' });
      return;
    }
    const actor = actorLabel(req);
    const kicked = kickMeetingParticipant(targetTraderId, actor);
    if (!kicked.ok) {
      res.status(404).json({ error: 'Participant not found in live meeting.' });
      return;
    }
    addAuditLog(actor, 'MEETING_PARTICIPANT_REMOVED', kicked.kickedUid || targetTraderId, 'Removed from live meeting');
    broadcastWs({ type: 'meeting:kicked', payload: { targetTraderId, reason: `Removed by ${actor}` } });
    broadcastWs({ type: 'meeting:state', payload: kicked.state });
    res.json({ ok: true, state: kicked.state });
  });

  // 26 & 27: App Branding & Maintenance Mode
  app.get('/api/admin-center/branding', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({ branding: getBrandingSettings() });
  });

  app.patch('/api/admin-center/branding', requireAdminPermission('settings.manage'), (req: AuthedRequest, res) => {
    const branding = updateBrandingSettings(req.body || {});
    addAuditLog(actorLabel(req), 'BRANDING_UPDATED', 'platform_branding', branding.platformName);
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'branding' } });
    res.json({ branding });
  });

  app.get('/api/admin-center/maintenance', requireAdminPermission('overview.view'), (_req, res) => {
    res.json({ maintenance: getMaintenanceConfig() });
  });

  app.patch('/api/admin-center/maintenance', requireAdminPermission('maintenance.manage'), (req: AuthedRequest, res) => {
    const maintenance = updateMaintenanceConfig(req.body || {}, actorLabel(req));
    addAuditLog(
      actorLabel(req),
      maintenance.enabled ? 'MAINTENANCE_ENABLED' : 'MAINTENANCE_DISABLED',
      'global',
      maintenance.message
    );
    broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'maintenance' } });
    res.json({ maintenance });
  });

  // 28 & 29: Security Policy & RBAC Staff Management
  app.get('/api/admin-center/security', requireAdminPermission('security.manage'), (_req, res) => {
    res.json({ security: getSecurityPolicy() });
  });

  app.patch('/api/admin-center/security', requireAdminPermission('security.manage'), (req: AuthedRequest, res) => {
    const security = updateSecurityPolicy(req.body || {});
    addAuditLog(actorLabel(req), 'SECURITY_POLICY_UPDATED', 'security', `blockedIps=${security.blockedIps.length}`);
    res.json({ security });
  });

  app.get('/api/admin-center/staff', requireAdminPermission('roles.manage'), (_req, res) => {
    res.json({ staff: listAdminStaff(), rolePresets: ROLE_PERMISSION_PRESETS });
  });

  app.post('/api/admin-center/staff', requireAdminPermission('roles.manage'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim();
    const role = (Object.keys(ROLE_PERMISSION_PRESETS).includes(req.body?.role)
      ? req.body.role
      : 'READ_ONLY_ANALYST') as AdminRoleId;
    if (!name || !email) {
      res.status(400).json({ error: 'Staff name and email are required.' });
      return;
    }
    const permissions = Array.isArray(req.body?.permissions)
      ? (req.body.permissions as AdminPermissionKey[])
      : undefined;
    const saved = upsertAdminStaff({
      id: typeof req.body?.id === 'string' ? req.body.id : undefined,
      name,
      email,
      role,
      permissions,
      status: req.body?.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      passcode: typeof req.body?.passcode === 'string' ? req.body.passcode : undefined,
    });
    addAuditLog(actorLabel(req), 'ADMIN_STAFF_SAVED', saved.id, `${saved.name} (${saved.role})`);
    res.status(201).json({ staffMember: saved, staff: listAdminStaff() });
  });

  app.delete('/api/admin-center/staff/:id', requireAdminPermission('roles.manage'), (req: AuthedRequest, res) => {
    const ok = deleteAdminStaff(req.params.id);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete root Super Admin or staff record not found.' });
      return;
    }
    addAuditLog(actorLabel(req), 'ADMIN_STAFF_DELETED', req.params.id, 'Removed admin staff member');
    res.json({ ok: true, staff: listAdminStaff() });
  });

  // 30-32: Diagnostics, Audit Logs & System Health
  app.get('/api/admin-center/diagnostics', requireAdminPermission('logs.view'), (_req, res) => {
    res.json({ diagnostics: listDiagnostics() });
  });

  app.patch('/api/admin-center/diagnostics/:id', requireAdminPermission('logs.view'), (req: AuthedRequest, res) => {
    const resolved = req.body?.resolved !== false;
    const updated = resolveDiagnosticLog(req.params.id, actorLabel(req), resolved);
    if (!updated) {
      res.status(404).json({ error: 'Diagnostic log entry not found.' });
      return;
    }
    res.json({ diagnostic: updated, diagnostics: listDiagnostics() });
  });

  app.delete('/api/admin-center/diagnostics', requireAdminPermission('logs.view'), (req: AuthedRequest, res) => {
    const mode = req.query.mode === 'ALL' ? 'ALL' : 'RESOLVED';
    const removedCount = clearDiagnosticLogs(mode);
    addAuditLog(actorLabel(req), 'DIAGNOSTICS_CLEARED', mode, `Cleared ${removedCount} diagnostic entries`);
    res.json({ ok: true, removedCount, diagnostics: listDiagnostics() });
  });

  app.get('/api/admin-center/audit-logs', requireAdminPermission('logs.view'), (_req, res) => {
    res.json({ logs: listAuditLogs() });
  });

  const buildLiveHealthPayload = (aiProbe?: Awaited<ReturnType<typeof testBuiltinGeminiConnection>> | null) => {
    const feedHealth = getMarketFeedHealth();
    const adminCfg = getAdminSettings();
    const activeCustom = getActiveCustomAiProvider();
    const aiHealth = getAiHealthSummary();
    const secretStatus = getGeminiSecretStatus();
    const geminiConfigured = secretStatus.geminiKeyPresent;
    const meetingState = getPublicMeetingState();
    const ice = getMeetingIceConfig();
    const lastAudit = getLatestSelfAuditSnapshot();
    const checkedAt = new Date().toISOString();

    const aiStatus = activeCustom
      ? aiHealth.lastVerification.verified && !aiHealth.lastVerification.ok
        ? 'OFFLINE'
        : aiHealth.verifiedConnected
        ? 'CONNECTED'
        : 'CONFIGURED'
      : aiProbe
      ? aiProbe.ok
        ? 'CONNECTED'
        : 'OFFLINE'
      : !geminiConfigured
      ? 'UNCONFIGURED'
      : aiHealth.verifiedConnected
      ? 'CONNECTED'
      : aiHealth.lastVerification.verified && !aiHealth.lastVerification.ok
      ? 'OFFLINE'
      : 'STANDBY';

    const subsystems = [
      {
        id: 'ai_engine',
        name: 'AI Analysis & Model Authentication',
        status: aiStatus,
        detail: activeCustom
          ? `Active Custom Engine: ${activeCustom.name} (${activeCustom.modelId})`
          : aiProbe
          ? `${aiProbe.message}${aiProbe.guidance ? ` — ${aiProbe.guidance}` : ''}`
          : aiHealth.lastVerification.verified
          ? `${aiHealth.lastVerification.message}${aiHealth.lastVerification.category ? ` [${aiHealth.lastVerification.category}]` : ''}`
          : `${secretStatus.diagnosticsMessage} ${secretStatus.guidance}`,
        checkedAt,
      },
      {
        id: 'market_feeds',
        name: 'Market Data Feeds & WebSockets',
        status:
          feedHealth.connectedCount >= 2
            ? 'HEALTHY'
            : feedHealth.connectedCount >= 1
            ? 'DEGRADED'
            : 'OFFLINE',
        detail: `${feedHealth.overallStatus} (${feedHealth.connectedCount}/${feedHealth.totalCount} providers connected)`,
        checkedAt,
      },
      {
        id: 'meeting_room',
        name: 'Global WebRTC Voice Meeting Room',
        status: !meetingState.enabled ? 'DEGRADED' : 'HEALTHY',
        detail: `${meetingState.status} · ${meetingState.totalActiveCount} participants · Access=${meetingState.accessMode} · Security=${meetingState.securityMode} · TURN=${ice.turnConfigured ? 'Configured' : 'STUN-only'}`,
        checkedAt,
      },
      {
        id: 'ws_realtime',
        name: 'WebSocket Signaling & Tick Hub',
        status: 'HEALTHY',
        detail: `${getWsClientCount()} active WebSocket client(s) attached to /ws`,
        checkedAt,
      },
      {
        id: 'storage_audit',
        name: 'Persistent Disk Store & Self-Audit',
        status: 'HEALTHY',
        detail: `Admin store ${(getAdminStoreDiskSizeBytes() / 1024).toFixed(1)} KB${lastAudit ? ` · Last self-audit ${lastAudit.generatedAt}` : ''}`,
        checkedAt,
      },
    ];

    return {
      uptimeSec: Math.floor(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      diskStoreBytes: getAdminStoreDiskSizeBytes(),
      wsClients: getWsClientCount(),
      feedHealth,
      geminiConfigured,
      aiHealth,
      activeAiEngine: activeCustom
        ? { type: 'CUSTOM', name: activeCustom.name, modelId: activeCustom.modelId, protocol: activeCustom.protocol }
        : {
            type: 'BUILTIN_GEMINI',
            modelId: adminCfg.aiModel,
            configured: geminiConfigured,
            verifiedConnected: aiHealth.verifiedConnected,
            conflictingGoogleKey: secretStatus.conflictingGoogleKey,
          },
      meeting: {
        status: meetingState.status,
        enabled: meetingState.enabled,
        participantsCount: meetingState.totalActiveCount,
        turnConfigured: ice.turnConfigured,
        iceServerCount: ice.iceServers.length,
      },
      lastAuditAt: lastAudit?.generatedAt || null,
      exness: getExnessIntegrationStatus(),
      nodeVersion: process.version,
      subsystems,
      ...(aiProbe ? { aiProbe } : {}),
      timestamp: checkedAt,
    };
  };

  app.get('/api/admin-center/health', requireAdminPermission('health.view'), (_req, res) => {
    res.json(buildLiveHealthPayload());
  });

  app.post('/api/admin-center/health/probe', requireAdminPermission('health.view'), async (req: AuthedRequest, res) => {
    const verifyAi = req.body?.verifyAi !== false;
    const aiProbe = verifyAi ? await testBuiltinGeminiConnection() : null;
    addAuditLog(
      actorLabel(req),
      'HEALTH_PROBE_RUN',
      'SYSTEM_HEALTH',
      aiProbe ? `AI probe ok=${aiProbe.ok} (${aiProbe.category || 'OK'})` : 'Telemetry probe executed'
    );
    res.json(buildLiveHealthPayload(aiProbe));
  });

  // 33: Backups & Recovery
  const getBackupCounts = () => ({
    signals: listSignals().length,
    members: Math.max(listTraderAccounts().length, listVipMembers().length),
    payments: listPaymentRequests().length,
    packages: listPackages().length,
    auditLogs: listAuditLogs().length,
  });

  // Ensure daily scheduled image-inclusive backup without delaying startup
  setTimeout(() => {
    ensureScheduledDailyBackup({
      mainStorePayloadProvider: () => exportFullMainStoreState(),
      countsProvider: getBackupCounts,
    });
  }, 5000).unref();
  setInterval(() => {
    ensureScheduledDailyBackup({
      mainStorePayloadProvider: () => exportFullMainStoreState(),
      countsProvider: getBackupCounts,
    });
  }, 24 * 60 * 60 * 1000).unref();

  app.get('/api/admin-center/backups', requireAdminPermission('backup.manage'), (_req, res) => {
    res.json({ backups: listBackupMetas() });
  });

  app.post('/api/admin-center/backups', requireAdminPermission('backup.manage'), (req: AuthedRequest, res) => {
    const backupType: 'FULL' | 'INCREMENTAL' =
      String(req.body?.backupType || '').toUpperCase() === 'INCREMENTAL' ? 'INCREMENTAL' : 'FULL';
    const label = String(
      req.body?.label || `${backupType === 'INCREMENTAL' ? 'Incremental' : 'Full'} Snapshot ${new Date().toISOString().slice(0, 16)}`
    ).trim();
    const meta = createAdminBackupSnapshot({
      label,
      createdBy: actorLabel(req),
      mainStorePayload: exportFullMainStoreState(),
      backupType,
      trigger: 'MANUAL',
      counts: getBackupCounts(),
    });
    addAuditLog(
      actorLabel(req),
      'BACKUP_CREATED',
      meta.id,
      `${meta.backupType || 'FULL'} ${meta.label} (${meta.sizeBytes} bytes, ${meta.mediaFilesCount ?? 0} media, sha256=${(meta.bundleSha256 || '').slice(0, 12)})`
    );
    res.status(201).json({ backup: meta });
  });

  app.get('/api/admin-center/backups/:id/download', requireAdminPermission('backup.manage'), (req, res) => {
    const raw = readBackupSnapshotFile(req.params.id);
    if (!raw) {
      res.status(404).json({ error: 'Backup snapshot file not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.id}.json"`);
    res.send(raw);
  });

  app.post('/api/admin-center/backups/restore', requireAdminPermission('backup.manage'), (req: AuthedRequest, res) => {
    if (req.session?.adminRole !== 'SUPER_ADMIN') {
      res.status(403).json({
        error: 'Owner (SUPER_ADMIN) role required to restore platform backups.',
      });
      return;
    }

    const snapshotId = typeof req.body?.snapshotId === 'string' ? req.body.snapshotId : '';
    let parsed: Record<string, unknown> | null = null;
    if (snapshotId) {
      const raw = readBackupSnapshotFile(snapshotId);
      if (!raw) {
        res.status(404).json({ error: 'Backup snapshot file not found.' });
        return;
      }
      try {
        parsed = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        res.status(400).json({ error: 'Stored backup snapshot JSON is corrupted.' });
        return;
      }
    } else if (req.body?.snapshot && typeof req.body.snapshot === 'object') {
      parsed = req.body.snapshot as Record<string, unknown>;
    }
    if (!parsed) {
      res.status(400).json({ error: 'Provide snapshotId or valid snapshot JSON bundle.' });
      return;
    }

    let resolved: ReturnType<typeof verifyAndResolveBackupPayload>;
    try {
      resolved = verifyAndResolveBackupPayload(parsed);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Backup integrity verification failed.',
      });
      return;
    }

    // Create automatic pre-restore safety snapshot before modifying state
    const preRestoreSnap = createAdminBackupSnapshot({
      label: `Auto Pre-Restore Snapshot (${snapshotId || 'uploaded_json'})`,
      createdBy: actorLabel(req),
      mainStorePayload: exportFullMainStoreState(),
      backupType: 'FULL',
      trigger: 'PRE_RESTORE',
      counts: getBackupCounts(),
    });

    try {
      let restoredMediaCount = 0;
      if (resolved.mainStore) {
        importFullMainStoreState(resolved.mainStore);
      }
      if (resolved.adminCenter) {
        restoreAdminCenterFromSnapshotJson({ adminCenter: resolved.adminCenter });
      }
      if (resolved.resolvedMediaFiles.length > 0) {
        restoredMediaCount = restoreMediaFilesFromResolvedBackup(resolved.resolvedMediaFiles);
      }
      addAuditLog(
        actorLabel(req),
        'BACKUP_RESTORED',
        snapshotId || 'uploaded_json',
        `Restored state + ${restoredMediaCount} media files (preRestore=${preRestoreSnap.id}, verifiedChecksum=${resolved.verifiedChecksum})`
      );
      broadcastWs({ type: 'admin:policy_updated', payload: { scope: 'restore' } });
      res.json({
        ok: true,
        preRestoreSnapshotId: preRestoreSnap.id,
        restoredMediaCount,
        verifiedChecksum: resolved.verifiedChecksum,
      });
    } catch (err) {
      // Roll back from pre-restore snapshot on unexpected restore failure
      const rollbackRaw = readBackupSnapshotFile(preRestoreSnap.id);
      if (rollbackRaw) {
        try {
          const rollbackParsed = verifyAndResolveBackupPayload(JSON.parse(rollbackRaw) as Record<string, unknown>);
          if (rollbackParsed.mainStore) importFullMainStoreState(rollbackParsed.mainStore);
          if (rollbackParsed.adminCenter) restoreAdminCenterFromSnapshotJson({ adminCenter: rollbackParsed.adminCenter });
          if (rollbackParsed.resolvedMediaFiles.length > 0) {
            restoreMediaFilesFromResolvedBackup(rollbackParsed.resolvedMediaFiles);
          }
        } catch {
          // Best-effort rollback
        }
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Restore failed; rolled back to pre-restore snapshot.',
        preRestoreSnapshotId: preRestoreSnap.id,
      });
    }
  });

  // 35: Firebase Integration Metadata & Rules Viewer
  app.get('/api/admin-center/firebase-meta', requireAdminPermission('settings.manage'), (_req, res) => {
    const rootDir = process.cwd();
    let firestoreRulesText = '';
    let blueprintCollections: Array<{ path: string; description: string }> = [];

    try {
      const rulesPath = path.join(rootDir, 'firestore.rules');
      if (fs.existsSync(rulesPath)) {
        firestoreRulesText = fs.readFileSync(rulesPath, 'utf8');
      }
    } catch {
      firestoreRulesText = '';
    }

    try {
      const bpPath = path.join(rootDir, 'firebase-blueprint.json');
      if (fs.existsSync(bpPath)) {
        const parsed = JSON.parse(fs.readFileSync(bpPath, 'utf8')) as {
          firestore?: Record<string, { description?: string }>;
        };
        if (parsed.firestore && typeof parsed.firestore === 'object') {
          blueprintCollections = Object.entries(parsed.firestore).map(([colPath, meta]) => ({
            path: colPath,
            description: meta?.description || '',
          }));
        }
      }
    } catch {
      blueprintCollections = [];
    }

    res.json({
      firestoreRulesText,
      blueprintCollections,
      syncReadyCounts: {
        sectionPolicies: listSectionPolicies().length,
        packages: listPackages().length,
        announcements: listAnnouncements().length,
        payments: listPaymentRequests().length,
        customIndicators: listCustomIndicators().length,
        customTools: listCustomTradingTools().length,
      },
    });
  });
}
