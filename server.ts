import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  BacktestConfig,
  Candle,
  JournalEntry,
  LiveCandleUpdate,
  MarketTick,
  SentimentAlertRule,
  SentimentHistoryTimeframe,
  Timeframe,
  TradeSignal,
  UniversalIndicatorCategory,
} from './src/types/trading.ts';
import {
  type AuthedRequest,
  checkRateLimit,
  claimAdminPasscode,
  clearAuthFailures,
  clearRememberCookie,
  extractBearerToken,
  getClientIp,
  isAdminSetupRequired,
  parseCookies,
  REMEMBER_COOKIE_NAME,
  recordAuthFailure,
  requireAdminPermission,
  requireAdminSession,
  requireSession,
  setRememberCookie,
  signSessionToken,
  updateAccessPin,
  verifyAccessPin,
  verifyAdminPasscode,
  verifySessionToken,
} from './server/auth.ts';
import {
  addAuditLog,
  addCustomAiProvider,
  addJournalEntry,
  addPriceAlert,
  addVipMessage,
  clearNotificationsForUser,
  createChartLayoutUnique,
  createSavedSignal,
  createTradersPost,
  deleteBacktestResult,
  deleteChartLayout,
  deleteChartTemplate,
  deleteCustomAiProvider,
  deleteJournalEntry,
  deletePriceAlert,
  deleteSentimentAlert,
  deleteTradersMediaById,
  deleteTradersPost,
  deleteUserCustomStrategy,
  deleteVipMessage,
  findJournalBySignalId,
  findVipMemberByIdentity,
  flushStoreSync,
  getAdminSettings,
  getBacktestResultById,
  getCustomAiProviderById,
  getOfficialAdminProfile,
  getOrAssignAhUid,
  getOrCreateVipMember,
  getSignalById,
  getTradersMediaById,
  getTradersPostById,
  getUserCustomStrategy,
  getUserProfile,
  getUserWorkspace,
  isReservedOfficialName,
  issueRememberToken,
  linkFirebaseToTrader,
  listAuditLogs,
  listBacktestHistory,
  listChartLayouts,
  listChartTemplates,
  listJournalEntries,
  listNotificationsForUser,
  listPriceAlerts,
  listSentimentAlerts,
  listSignals,
  listTradersPosts,
  listVipMembers,
  listVipMessages,
  markAllNotificationsReadForUser,
  markNotificationClicked,
  markNotificationRead,
  mergeSaveUserWorkspace,
  registerTradersMedia,
  removeVipMember,
  resolveOrCreateTraderAccount,
  revokeAllRememberTokensForTrader,
  revokeRememberToken,
  saveChartLayout,
  saveChartTemplate,
  saveSelfAuditSnapshot,
  saveUserCustomStrategy,
  setActiveCustomAiProvider,
  toggleTradersPostLike,
  toggleVipPin,
  toggleVipReaction,
  addTradersPostComment,
  updateAdminSettings,
  updateChartLayout,
  updateJournalEntry,
  updatePriceAlert,
  updateSentimentAlert,
  updateSignal,
  updateUserAvatarUrl,
  updateUserProfile,
  updateVipMember,
  verifyAndRotateRememberToken,
  createSentimentAlert,
  listPaperOwners,
} from './server/store.ts';
import { currentOwner, runAsOwner } from './server/userScope.ts';
import {
  authenticateAdminStaffPasscode,
  consumeAllowedAiQuota,
  evaluateSectionAccess,
  evaluateUserAiAccess,
  flushAdminStoreSync,
  getAiAccessConfig,
  getEffectiveFeaturePermissions,
  isIpBlocked,
  isTraderSuspended,
  isValidRuntimeTimeframe,
  listFeatureLocksForUser,
  pushDiagnosticLog,
  ROLE_PERMISSION_PRESETS,
} from './server/adminCenterStore.ts';
import {
  ALLOWED_IMAGE_MIME,
  resolveSafeUploadFile,
  safeDeleteUploadFile,
  strictImageUpload,
  verifyImageMagicBytes,
} from './server/mediaUpload.ts';
import { normalizeTimeframeLabel } from './src/lib/timezones.ts';
import { registerAdminCenterRoutes } from './server/adminCenterRoutes.ts';
import {
  BINANCE_SYMBOL_MAP,
  getAllMarketQuotes,
  getEconomicCalendar,
  getEffectiveInstruments,
  getExnessIntegrationStatus,
  getFreshLiveTick,
  getLatestCachedTick,
  getMarketCandles,
  getMarketFeedHealth,
  getMarketQuote,
  INSTRUMENTS,
  resolveMarketSymbol,
  startBinanceTickStream,
  warmCoreQuotesBackground,
} from './server/marketData.ts';
import {
  getOandaLiveCandles,
  isOandaWsConnected,
  OANDA_TV_SYMBOL_MAP,
  startOandaRealtimeStream,
} from './server/oandaRealtimeFeed.ts';
import {
  analyzeTechnicalSnapshot,
  evaluatePendingCandleCloseSignal,
  evaluateSignalWithManagement,
  scanBestMultiAssetOpportunities,
} from './server/taEngine.ts';
import {
  acknowledgeUserStrategy,
  generateSelfAuditReport,
  generateStructuredTradeSetup,
  getAiHealthSummary,
  getGeminiSecretStatus,
  runConversationalTradingChat,
  runPaperPerformanceSuite,
  testBuiltinGeminiConnection,
  testCustomAiProvider,
} from './server/aiService.ts';
import {
  endGlobalMeeting,
  evaluateMeetingUserAccess,
  getMeetingIceConfig,
  getPublicMeetingState,
  isParticipantInMeeting,
  joinGlobalMeeting,
  leaveGlobalMeeting,
  startGlobalMeeting,
  updateMeetingParticipantState,
} from './server/meetingManager.ts';
import { getMarketIntelligence } from './server/marketIntelligence.ts';
import {
  getForexLiquidityHeatmap,
  getSupportedForexHeatmapPairs,
  FOREX_HEATMAP_TIMEFRAMES,
} from './server/forexLiquidity.ts';
import {
  compareSentimentAssets,
  getSentimentAnalysis,
  normalizeSentimentTimeframe,
} from './server/sentimentService.ts';
import { runSmartSemanticSearch } from './server/semanticSearch.ts';
import { runBacktestSimulation } from './server/backtestEngine.ts';
import {
  closePaperPosition,
  executeSignalAsPaperTrade,
  getPaperAccountState,
  maybeAutoExecutePaperSignal,
  modifyPaperPosition,
  placeManualPaperOrder,
  processPaperMarketTick,
  processPaperQuotes,
  resetPaperAccount,
  updatePaperConfig,
} from './server/paperTradingEngine.ts';
import {
  getUniversalIndicatorRegistry,
  registerCustomUniversalIndicator,
  setUniversalIndicatorEnabled,
  updateUniversalIndicatorParams,
} from './server/universalIndicators.ts';

void (0 as unknown as Candle | undefined);

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(process.env.AH_UPLOADS_DIR || path.resolve(process.cwd(), 'uploads'));
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

process.on('uncaughtException', (err) => {
  console.error('[AH TRADING] Prevented uncaughtException crash:', err?.message || err);
  pushDiagnosticLog('SERVER', 'ERROR', `uncaughtException: ${err?.message || err}`);
});

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  console.error('[AH TRADING] Prevented unhandledRejection crash:', msg);
  pushDiagnosticLog('SERVER', 'ERROR', `unhandledRejection: ${msg}`);
});

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function collectFilesRecursively(dir: string, baseDir: string): Array<{ relPath: string; data: Buffer }> {
  const out: Array<{ relPath: string; data: Buffer }> = [];
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'build' || entry.name === '.gradle') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFilesRecursively(full, baseDir));
    } else if (entry.isFile()) {
      const relPath = path.relative(baseDir, full).replace(/\\/g, '/');
      out.push({ relPath, data: fs.readFileSync(full) });
    }
  }
  return out;
}

function createZipFromDirectory(dir: string, prefixFolder: string): Buffer {
  const files = collectFilesRecursively(dir, dir);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(`${prefixFolder}/${file.relPath}`, 'utf8');
    const data = file.data;
    const sum = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(2048, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(sum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(2048, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(sum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDir, eocd]);
}

const ALLOWED_MIME: Record<string, { ext: string; mediaType: 'image' | 'video' }> = {
  'image/jpeg': { ext: '.jpg', mediaType: 'image' },
  'image/png': { ext: '.png', mediaType: 'image' },
  'image/webp': { ext: '.webp', mediaType: 'image' },
  'video/mp4': { ext: '.mp4', mediaType: 'video' },
  'video/webm': { ext: '.webm', mediaType: 'video' },
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const meta = ALLOWED_MIME[file.mimetype];
      const ext = meta ? meta.ext : '.bin';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported media format. Allowed: JPG, PNG, WEBP, MP4, WEBM.'));
    }
  },
});

function computeAiJournalMetrics(signal: TradeSignal, exitOrLivePrice?: number) {
  const inst = INSTRUMENTS.find((i) => i.symbol === signal.symbol) || INSTRUMENTS[0];
  const refLot = 0.1;
  const riskDist = Math.abs(signal.entry - signal.stopLoss);
  const calcDiff = (px: number) => (signal.direction === 'LONG' ? px - signal.entry : signal.entry - px);

  let partialTp1Hit = signal.status === 'TP1_HIT' || signal.status === 'TP2_HIT' || signal.status === 'TP3_HIT';
  let partialTp2Hit = signal.status === 'TP2_HIT' || signal.status === 'TP3_HIT';
  let exitPrice = exitOrLivePrice ?? signal.candleClosingPrice ?? signal.entry;
  let realizedDiff = 0;
  let outcome: JournalEntry['outcome'] = 'OPEN';

  if (signal.status === 'SL_HIT') {
    exitPrice = signal.stopLoss;
    realizedDiff = -riskDist;
    outcome = 'LOSS';
  } else if (signal.status === 'TP1_HIT') {
    exitPrice = signal.tp1;
    realizedDiff = calcDiff(signal.tp1) * 0.4;
    outcome = 'OPEN';
  } else if (signal.status === 'TP2_HIT') {
    exitPrice = signal.tp2;
    realizedDiff = calcDiff(signal.tp1) * 0.4 + calcDiff(signal.tp2) * 0.35;
    outcome = 'OPEN';
  } else if (signal.status === 'TP3_HIT') {
    exitPrice = signal.tp3;
    realizedDiff = calcDiff(signal.tp1) * 0.4 + calcDiff(signal.tp2) * 0.35 + calcDiff(signal.tp3) * 0.25;
    outcome = 'WIN';
  } else if (signal.status === 'CLOSED') {
    const effSL = signal.management?.effectiveStopLoss ?? signal.entry;
    const remExit = exitOrLivePrice ?? effSL;
    const hitTp1FromMgmt = signal.direction === 'LONG' ? effSL >= signal.entry : effSL <= signal.entry;
    const hitTp2FromMgmt = signal.direction === 'LONG' ? effSL >= signal.tp1 : effSL <= signal.tp1;
    partialTp1Hit = partialTp1Hit || hitTp1FromMgmt;
    partialTp2Hit = partialTp2Hit || hitTp2FromMgmt;
    if (partialTp2Hit) {
      realizedDiff = calcDiff(signal.tp1) * 0.4 + calcDiff(signal.tp2) * 0.35 + calcDiff(remExit) * 0.25;
    } else if (partialTp1Hit) {
      realizedDiff = calcDiff(signal.tp1) * 0.4 + calcDiff(remExit) * 0.6;
    } else {
      realizedDiff = calcDiff(remExit);
    }
    exitPrice = remExit;
    const estPnl = realizedDiff * inst.contractSize * refLot;
    outcome = estPnl > 0.5 ? 'WIN' : estPnl < -0.5 ? 'LOSS' : 'BREAKEVEN';
  } else {
    exitPrice = exitOrLivePrice ?? signal.candleClosingPrice ?? signal.entry;
    realizedDiff = 0;
    outcome = 'OPEN';
  }

  const pnl = Number((realizedDiff * inst.contractSize * refLot).toFixed(2));
  const rMultiple = signal.status === 'SL_HIT' ? -1 : riskDist > 0 ? Number((realizedDiff / riskDist).toFixed(2)) : 0;
  return {
    inst,
    refLot,
    exitPrice: Number(exitPrice.toFixed(inst.decimals)),
    pnl,
    rMultiple,
    outcome,
    partialTp1Hit,
    partialTp2Hit,
  };
}

function syncSignalToAiJournal(signal: TradeSignal, exitOrLivePrice?: number): void {
  if (signal.direction === 'NO_TRADE') return;
  if (signal.confirmationStatus === 'WAITING FOR CANDLE CLOSE') return;
  if (signal.status === 'INVALIDATED') {
    addAuditLog(
      'AH_TRADE_MONITOR',
      'SIGNAL_INVALIDATED',
      signal.tradeCode,
      `${signal.symbol} ${signal.direction} ${signal.timeframe} invalidated: ${signal.invalidationReasonSummary || signal.management?.managementNote || ''}`
    );
    return;
  }

  const m = computeAiJournalMetrics(signal, exitOrLivePrice);
  const setupTag = `AI · ${(signal.selectedMethodology || signal.candleConfirmationType || 'SMC Setup').slice(0, 72)}`;
  const notes =
    signal.status === 'SL_HIT'
      ? `${signal.slApologyMessage || 'Stop Loss Hit'} (${signal.tradeCode})`
      : signal.status === 'ACTIVE'
      ? `AI Auto-Journal OPEN (${signal.tradeCode} · ${signal.confirmationStatus || signal.direction}) @ ${signal.entry}. ${signal.management?.managementNote || ''}`.slice(0, 2000)
      : `AI Auto-Journal ${signal.status} (${signal.tradeCode}) · ${signal.management?.managementNote || 'Updated automatically'}`.slice(0, 2000);

  if (['SL_HIT', 'TP1_HIT', 'TP2_HIT', 'TP3_HIT', 'CLOSED'].includes(signal.status)) {
    addAuditLog(
      'AH_TRADE_MONITOR',
      `SIGNAL_${signal.status}`,
      signal.tradeCode,
      `${signal.symbol} ${signal.direction} ${signal.timeframe} -> ${signal.status} at ${m.exitPrice} (PnL $${m.pnl}). ${signal.management?.managementNote || ''}`
    );
  }

  const existing = findJournalBySignalId(signal.id);
  if (!existing) {
    const created = addJournalEntry({
      symbol: signal.symbol,
      direction: signal.direction,
      entryPrice: signal.entry,
      exitPrice: m.exitPrice,
      lotSize: m.refLot,
      pnl: m.pnl,
      rMultiple: m.rMultiple,
      outcome: m.outcome,
      timeframe: signal.timeframe,
      setupTag,
      notes,
      ownerId: signal.ownerId,
      signalId: signal.id,
      sourceTradeCode: signal.tradeCode,
      partialTp1Hit: m.partialTp1Hit,
      partialTp2Hit: m.partialTp2Hit,
      tradeDate: (signal.outcomeLoggedAt || signal.createdAt || new Date().toISOString()).slice(0, 10),
    });
    broadcastWs({ type: 'journal:created', payload: created });
    return;
  }

  const mergedTp1 = Boolean(existing.partialTp1Hit || m.partialTp1Hit);
  const mergedTp2 = Boolean(existing.partialTp2Hit || m.partialTp2Hit);
  const changed =
    existing.exitPrice !== m.exitPrice ||
    existing.pnl !== m.pnl ||
    existing.rMultiple !== m.rMultiple ||
    existing.outcome !== m.outcome ||
    existing.partialTp1Hit !== mergedTp1 ||
    existing.partialTp2Hit !== mergedTp2 ||
    existing.notes !== notes;

  if (changed) {
    const updated = updateJournalEntry(existing.id, {
      exitPrice: m.exitPrice,
      pnl: m.pnl,
      rMultiple: m.rMultiple,
      outcome: m.outcome,
      partialTp1Hit: mergedTp1,
      partialTp2Hit: mergedTp2,
      setupTag,
      notes,
    });
    if (updated) {
      broadcastWs({ type: 'journal:updated', payload: updated });
    }
  }
}

function finalizeSignalOutcomeToHistory(signal: TradeSignal, exitPrice?: number): void {
  syncSignalToAiJournal(signal, exitPrice);
}

let evaluatingPendingCandles = false;
async function evaluateWaitingCandleSignals(filterSymbol?: string, filterTimeframe?: Timeframe): Promise<void> {
  if (evaluatingPendingCandles && !filterSymbol) return;
  const pending = listSignals().filter(
    (s) =>
      s &&
      s.status === 'ACTIVE' &&
      s.confirmationStatus === 'WAITING FOR CANDLE CLOSE' &&
      (s.direction === 'LONG' || s.direction === 'SHORT') &&
      (!filterSymbol || s.symbol === filterSymbol) &&
      (!filterTimeframe || s.timeframe === filterTimeframe)
  );
  if (pending.length === 0) return;

  if (!filterSymbol) evaluatingPendingCandles = true;
  try {
    const groups = new Map<string, TradeSignal[]>();
    for (const sig of pending) {
      const k = `${sig.symbol}:${sig.timeframe}`;
      const arr = groups.get(k) || [];
      arr.push(sig);
      groups.set(k, arr);
    }

    for (const [, sigList] of groups) {
      const sample = sigList[0];
      const candleRes = await getMarketCandles(sample.symbol, sample.timeframe).catch(() => null);
      if (!candleRes || candleRes.candles.length === 0) continue;

      for (const sig of sigList) {
        const res = evaluatePendingCandleCloseSignal(sig, candleRes.candles);
        if (res.action === 'CONFIRM' && res.confirmationStatus) {
          const cleanBaseSummary = (sig.analysisSummary || '').replace(
            /^\[WAITING FOR CANDLE CLOSE[^\]]*\]\s*/i,
            ''
          );
          const nextSummary = `[${res.confirmationStatus} @ ${res.candleClosingPrice} · ${res.entryCandleTimePKT}] ${cleanBaseSummary}`;
          const updated = updateSignal(sig.id, {
            confirmationStatus: res.confirmationStatus,
            candleClosingPrice: res.candleClosingPrice,
            entryCandleTime: res.entryCandleTimePKT,
            candleConfirmationType: res.candleConfirmationType,
            analysisSummary: nextSummary,
            management: {
              ...(sig.management || {
                effectiveStopLoss: sig.stopLoss,
                breakEvenActive: false,
                trailingStopEnabled: false,
                partialProfitPlan:
                  'TP1: Book 40% & Move SL to Entry (BE) | TP2: Book 35% & Trail SL | TP3: Close Final 25%',
                managementNote: '',
              }),
              managementNote: `Confirmed on ${sig.timeframe} candle close (${res.candleClosingPrice}) at ${res.entryCandleTimePKT}. Active ${sig.direction} setup tracking live TP/SL.`,
            },
          });
          if (updated) {
            addAuditLog(
              'AH_AI_CONFIRM',
              'SIGNAL_CANDLE_CONFIRMED',
              updated.tradeCode,
              `${updated.symbol} ${updated.timeframe} auto-promoted from WAITING FOR CANDLE CLOSE to ${updated.confirmationStatus} at ${res.candleClosingPrice}`
            );
            syncSignalToAiJournal(updated, res.candleClosingPrice);
            broadcastWs({ type: 'signal:updated', payload: updated });
            void runAsOwner(updated.ownerId, () => maybeAutoExecutePaperSignal(updated)).then((r) => {
              if (r.executed) broadcastWs({ type: 'paper:updated', payload: r.state });
            });
          }
        } else if (res.action === 'INVALIDATE') {
          const updated = updateSignal(sig.id, {
            status: 'INVALIDATED',
            invalidationReasonSummary: res.reason,
            outcomeLoggedAt: new Date().toISOString(),
            management: {
              ...(sig.management || {
                effectiveStopLoss: sig.stopLoss,
                breakEvenActive: false,
                trailingStopEnabled: false,
                partialProfitPlan:
                  'TP1: Book 40% & Move SL to Entry (BE) | TP2: Book 35% & Trail SL | TP3: Close Final 25%',
                managementNote: '',
              }),
              managementNote: res.reason || 'Invalidated before candle close confirmation.',
            },
          });
          if (updated) {
            addAuditLog(
              'AH_AI_CONFIRM',
              'SIGNAL_INVALIDATED_PRE_ENTRY',
              updated.tradeCode,
              res.reason || 'Closed past Stop Loss before confirmation'
            );
            broadcastWs({ type: 'signal:updated', payload: updated });
          }
        }
      }
    }
  } finally {
    if (!filterSymbol) evaluatingPendingCandles = false;
  }
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'microphone=(self)');
  next();
});
app.use(express.json({ limit: '12mb' }));

app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  const ip = getClientIp(req);
  if (isIpBlocked(ip) && req.path !== '/health') {
    res.status(403).json({ error: 'Access denied from this IP address.', code: 'IP_BLOCKED' });
    return;
  }
  next();
});

app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  res.sendFile(resolved);
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    uptimeSec: Math.round(process.uptime()),
    oandaConnected: isOandaWsConnected(),
    wsClients: wsClients.size,
    serverTimeMs: Date.now(),
    feedHealth: getMarketFeedHealth(),
  });
});

app.get('/api/market/feed-status', requireSession, (_req, res) => {
  res.json(getMarketFeedHealth());
});

app.get('/api/apk/project.zip', (_req, res) => {
  const apkDir = path.resolve(process.cwd(), 'android-apk');
  if (!fs.existsSync(apkDir)) {
    res.status(404).json({ error: 'Android APK project folder not found' });
    return;
  }
  const zipBuf = createZipFromDirectory(apkDir, 'AH-TRADING-android-apk');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="AH-TRADING-android-apk-project.zip"');
  res.setHeader('Content-Length', String(zipBuf.length));
  res.send(zipBuf);
});

app.post('/api/auth/pin', (req, res) => {
  const ip = getClientIp(req);
  const key = `pin:${ip}`;
  const limit = checkRateLimit(key);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many failed attempts. Try again in ${limit.retryAfterSec}s.`,
      retryAfterSec: limit.retryAfterSec,
    });
    return;
  }
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!pin || !verifyAccessPin(pin)) {
    const failure = recordAuthFailure(key);
    pushDiagnosticLog('SECURITY', 'WARN', `Failed PIN attempt from IP ${ip}`);
    res.status(401).json({
      error: 'WRONG PIN',
      remainingAttempts: failure.remaining,
    });
    return;
  }
  clearAuthFailures(key);

  const accountKeyRaw = typeof req.body?.accountKey === 'string' ? req.body.accountKey.trim() : '';
  const fallbackIpKey = `ip-${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16)}`;
  const firebaseUid = typeof req.body?.firebaseUid === 'string' ? req.body.firebaseUid.trim() : undefined;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;
  const displayNameInput = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : undefined;
  const rememberMe = req.body?.rememberMe !== false;

  const account = resolveOrCreateTraderAccount({
    accountKey: accountKeyRaw.length >= 8 ? accountKeyRaw : fallbackIpKey,
    firebaseUid,
    email,
    displayName: displayNameInput,
  });

  const susp = isTraderSuspended(account.traderId);
  if (susp.suspended) {
    res.status(403).json({
      error: susp.reason || 'Your terminal access has been suspended by Administrator.',
      code: 'USER_SUSPENDED',
    });
    return;
  }

  const member = findVipMemberByIdentity(account.traderId, account.firebaseUid, account.email);
  const sessionData = {
    sub: account.traderId,
    role: 'TRADER' as const,
    displayName: member.displayName || account.displayName || 'AH Trader',
  };
  const token = signSessionToken(sessionData);

  if (rememberMe) {
    const { rawToken } = issueRememberToken({
      traderId: account.traderId,
      role: 'TRADER',
      displayName: sessionData.displayName,
    });
    setRememberCookie(req, res, rawToken);
  } else {
    const cookies = parseCookies(req);
    if (cookies[REMEMBER_COOKIE_NAME]) {
      revokeRememberToken(cookies[REMEMBER_COOKIE_NAME]);
    }
    clearRememberCookie(req, res);
  }

  res.json({ token, session: sessionData, member, remembered: rememberMe });
});

app.post('/api/auth/restore', (req, res) => {
  const cookies = parseCookies(req);
  const rawRemember = cookies[REMEMBER_COOKIE_NAME];
  if (!rawRemember) {
    res.json({ authenticated: false });
    return;
  }
  const rotated = verifyAndRotateRememberToken(rawRemember);
  if (!rotated) {
    clearRememberCookie(req, res);
    res.json({ authenticated: false });
    return;
  }
  const susp = isTraderSuspended(rotated.traderId);
  if (susp.suspended && rotated.role !== 'ADMIN') {
    clearRememberCookie(req, res);
    res.status(403).json({ authenticated: false, error: susp.reason || 'Suspended account.' });
    return;
  }
  const member = findVipMemberByIdentity(rotated.traderId);
  const sessionData = {
    sub: rotated.traderId,
    role: rotated.role,
    displayName: member.displayName || rotated.displayName || 'AH Trader',
  };
  const token = signSessionToken(sessionData);
  setRememberCookie(req, res, rotated.newRawToken);
  res.json({ authenticated: true, token, session: sessionData, member });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req);
  const rawRemember = cookies[REMEMBER_COOKIE_NAME];
  if (rawRemember) {
    revokeRememberToken(rawRemember);
  }
  if (req.body?.revokeAll === true) {
    const bearer = extractBearerToken(req);
    const session = bearer ? verifySessionToken(bearer) : null;
    if (session?.sub) {
      revokeAllRememberTokensForTrader(session.sub);
    }
  }
  clearRememberCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/session', requireSession, (req: AuthedRequest, res) => {
  res.json({ session: req.session });
});

app.get('/api/admin/status', requireSession, (req: AuthedRequest, res) => {
  res.json({
    setupRequired: isAdminSetupRequired(),
    isAdmin: req.session?.role === 'ADMIN',
    adminRole: req.session?.adminRole,
    permissions: req.session?.permissions,
  });
});

app.post('/api/admin/claim', requireSession, (req: AuthedRequest, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  const result = claimAdminPasscode(passcode);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  const sessionData = {
    sub: req.session!.sub,
    role: 'ADMIN' as const,
    displayName: 'AH Admin',
    adminUserId: 'adm-root-super',
    adminRole: 'SUPER_ADMIN' as const,
    permissions: [...ROLE_PERMISSION_PRESETS.SUPER_ADMIN],
  };
  const token = signSessionToken(sessionData);
  addAuditLog(sessionData.sub, 'ADMIN_CLAIM', 'admin_passcode', 'Initial admin passcode configured');
  res.json({ token, session: sessionData });
});

app.post('/api/admin/login', requireSession, (req: AuthedRequest, res) => {
  const ip = getClientIp(req);
  const key = `admin:${ip}`;
  const limit = checkRateLimit(key);
  if (!limit.allowed) {
    res.status(429).json({ error: `Rate limited. Try again in ${limit.retryAfterSec}s.` });
    return;
  }
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode) {
    res.status(401).json({ error: 'Invalid admin passcode' });
    return;
  }

  const isMaster = verifyAdminPasscode(passcode);
  const staffMatch = !isMaster ? authenticateAdminStaffPasscode(passcode) : null;

  if (!isMaster && !staffMatch) {
    const failure = recordAuthFailure(key);
    pushDiagnosticLog('SECURITY', 'WARN', `Failed Admin login attempt from IP ${ip}`);
    res.status(401).json({ error: 'Invalid admin passcode', remainingAttempts: failure.remaining });
    return;
  }

  clearAuthFailures(key);
  const sessionData = isMaster
    ? {
        sub: req.session!.sub,
        role: 'ADMIN' as const,
        displayName: 'AH Master Admin',
        adminUserId: 'adm-root-super',
        adminRole: 'SUPER_ADMIN' as const,
        permissions: [...ROLE_PERMISSION_PRESETS.SUPER_ADMIN],
      }
    : {
        sub: req.session!.sub,
        role: 'ADMIN' as const,
        displayName: staffMatch!.name,
        adminUserId: staffMatch!.id,
        adminRole: staffMatch!.role,
        permissions: [...staffMatch!.permissions],
      };

  const token = signSessionToken(sessionData);
  addAuditLog(
    sessionData.adminUserId,
    'ADMIN_LOGIN',
    'admin_console',
    `Admin session authenticated (${sessionData.adminRole})`
  );
  res.json({ token, session: sessionData });
});

app.post('/api/admin/logout', requireSession, (req: AuthedRequest, res) => {
  const sessionData = {
    sub: req.session!.sub,
    role: 'TRADER' as const,
    displayName: 'AH Trader',
  };
  const token = signSessionToken(sessionData);
  addAuditLog(req.session!.sub, 'ADMIN_LOCK', 'admin_console', 'Admin console locked back to Trader role');
  res.json({ token, session: sessionData });
});

app.get('/api/market/instruments', requireSession, (_req, res) => {
  res.json({
    instruments: getEffectiveInstruments(),
    exness: getExnessIntegrationStatus(),
  });
});

app.get('/api/market/quotes', requireSession, async (_req, res) => {
  try {
    const quotes = await getAllMarketQuotes();
    res.json({ quotes, serverTime: new Date().toISOString(), serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch market quotes';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/market/candles', requireSession, async (req, res) => {
  try {
    const symbol = resolveMarketSymbol(String(req.query.symbol || 'XAUUSD'));
    const rawTf = String(req.query.timeframe || '1H');
    const normTf = normalizeTimeframeLabel(rawTf);
    const timeframe = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
    const before = req.query.before ? Number(req.query.before) : undefined;
    const data = await getMarketCandles(symbol, timeframe, before);
    const quote = await getMarketQuote(symbol);
    res.json({ ...data, quote, serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch market candles';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/calendar', requireSession, async (_req, res) => {
  const calendar = await getEconomicCalendar();
  res.json({ ...calendar, serverTimeMs: Date.now() });
});

app.get('/api/market/technical', requireSession, async (req, res) => {
  try {
    const symbol = resolveMarketSymbol(String(req.query.symbol || 'XAUUSD'));
    const rawTf = String(req.query.timeframe || '1H');
    const normTf = normalizeTimeframeLabel(rawTf);
    const timeframe = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
    const snapshot = await analyzeTechnicalSnapshot(symbol, timeframe);
    res.json({ snapshot, serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to compute technical analysis';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/indicators/registry', requireSession, (req, res) => {
  try {
    const category = String(req.query.category || 'ALL').trim().toUpperCase() as UniversalIndicatorCategory | 'ALL';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const onlyEnabled = req.query.onlyEnabled === 'true' || req.query.onlyEnabled === '1';
    const limit = Number(req.query.limit || 120);
    const offset = Number(req.query.offset || 0);
    const data = getUniversalIndicatorRegistry({ category, search, onlyEnabled, limit, offset });
    res.json({ ...data, serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to query universal indicator registry';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/indicators/evaluate', requireSession, async (req, res) => {
  try {
    const symbol = resolveMarketSymbol(String(req.body?.symbol || 'XAUUSD'));
    const rawTf = String(req.body?.timeframe || '1H');
    const normTf = normalizeTimeframeLabel(rawTf);
    const timeframe = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
    const snapshot = await analyzeTechnicalSnapshot(symbol, timeframe);
    res.json({
      symbol: snapshot.symbol,
      timeframe: snapshot.timeframe,
      universalIndicators: snapshot.universalIndicators,
      institutionalIntelligence: snapshot.institutionalIntelligence,
      predictiveZones: snapshot.predictiveZones,
      serverTimeMs: Date.now(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to evaluate universal indicators';
    res.status(502).json({ error: msg });
  }
});

app.patch('/api/indicators/:id', requireAdminSession, (req: AuthedRequest, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Indicator ID required' });
      return;
    }
    let updated = null;
    if (typeof req.body?.enabled === 'boolean') {
      updated = setUniversalIndicatorEnabled(id, req.body.enabled);
    }
    if (req.body?.params && typeof req.body.params === 'object' && !Array.isArray(req.body.params)) {
      updated = updateUniversalIndicatorParams(id, req.body.params as Record<string, number | string | boolean>) || updated;
    }
    if (!updated) {
      res.status(404).json({ error: 'Indicator not found in registry' });
      return;
    }
    addAuditLog(req.session?.sub || 'TRADER', 'INDICATOR_UPDATED', id, `enabled=${updated.enabled}`);
    res.json({ indicator: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update indicator';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/indicators/register', requireAdminSession, (req: AuthedRequest, res) => {
  try {
    const b = req.body as Record<string, unknown>;
    const name = typeof b?.name === 'string' ? b.name.trim() : '';
    const code = typeof b?.code === 'string' ? b.code.trim() : '';
    const description = typeof b?.description === 'string' ? b.description.trim() : '';
    const formulaSummary = typeof b?.formulaSummary === 'string' ? b.formulaSummary.trim() : '';
    if (!name || !code || !description) {
      res.status(400).json({ error: 'Indicator name, code, and description are required' });
      return;
    }
    const evaluatorRaw = String(b?.evaluatorType || 'EMA_CROSS_PRICE').toUpperCase();
    const evaluatorType = (
      ['SMA_CROSS_PRICE', 'EMA_CROSS_PRICE', 'RSI_THRESHOLD', 'ROC_MOMENTUM'].includes(evaluatorRaw)
        ? evaluatorRaw
        : 'EMA_CROSS_PRICE'
    ) as 'SMA_CROSS_PRICE' | 'EMA_CROSS_PRICE' | 'RSI_THRESHOLD' | 'ROC_MOMENTUM';

    const meta = registerCustomUniversalIndicator({
      id: typeof b?.id === 'string' && b.id.trim() ? b.id.trim() : `custom_${code.toLowerCase()}`,
      code,
      name,
      category: (typeof b?.category === 'string' ? b.category : 'CUSTOM_PLUGIN') as UniversalIndicatorCategory,
      description,
      formulaSummary: formulaSummary || `${evaluatorType}(period=${Number((b?.defaultParams as Record<string, unknown>)?.period) || 14})`,
      applicableAssets: Array.isArray(b?.applicableAssets)
        ? (b.applicableAssets.filter((x) => ['FOREX', 'CRYPTO', 'GOLD', 'INDEX'].includes(String(x))) as ('FOREX' | 'CRYPTO' | 'GOLD' | 'INDEX')[])
        : ['FOREX', 'CRYPTO', 'GOLD', 'INDEX'],
      minBarsRequired: Number(b?.minBarsRequired) || 20,
      defaultParams:
        b?.defaultParams && typeof b.defaultParams === 'object' && !Array.isArray(b.defaultParams)
          ? (b.defaultParams as Record<string, number | string | boolean>)
          : { period: Number(b?.period) || 14 },
      evaluatorType,
    });
    addAuditLog(req.session?.sub || 'TRADER', 'INDICATOR_REGISTERED', meta.id, `${meta.code} (${evaluatorType})`);
    res.json({ indicator: meta });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to register indicator';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/market-data', requireSession, async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'BTCUSD').trim().toUpperCase();
    const interval = String(req.query.interval || '1H').trim();
    const exchange = String(req.query.exchange || 'ALL').trim().toUpperCase();
    const rawContract = String(req.query.contractType || 'ALL').trim().toUpperCase();
    const contractType = rawContract === 'PERPETUAL' || rawContract === 'DELIVERY' ? rawContract : 'ALL';
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const bundle = await getMarketIntelligence(symbol, {
      interval,
      exchange,
      contractType,
      forceRefresh,
    });
    res.json({ ...bundle, serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch market data intelligence';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/forex-liquidity/pairs', requireSession, (_req, res) => {
  res.json({
    pairs: getSupportedForexHeatmapPairs(),
    timeframes: FOREX_HEATMAP_TIMEFRAMES,
    serverTimeMs: Date.now(),
  });
});

app.get('/api/forex-liquidity/heatmap', requireSession, async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'EURUSD').trim().toUpperCase();
    const timeframe = String(req.query.timeframe || '1H').trim();
    const lookbackBars = Number(req.query.lookback || 220);
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const data = await getForexLiquidityHeatmap({
      symbol,
      timeframe,
      lookbackBars,
      forceRefresh,
    });
    res.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to compute Forex liquidity heatmap';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/sentiment', requireSession, async (req, res) => {
  try {
    const market = typeof req.query.market === 'string' ? (req.query.market.trim().toUpperCase() as 'CRYPTO' | 'FOREX' | 'GOLD' | 'INDEX' | 'ALL') : undefined;
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim().toUpperCase() : undefined;
    const rawTf = typeof req.query.timeframe === 'string' ? req.query.timeframe.trim().toUpperCase() : '24H';
    const timeframe = (['1H', '4H', '12H', '24H', '7D', '30D'].includes(rawTf) ? rawTf : '24H') as SentimentHistoryTimeframe;
    const analysisTimeframe = typeof req.query.analysisTimeframe === 'string' ? normalizeSentimentTimeframe(req.query.analysisTimeframe) : '1H';
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const { bundle, triggeredAlerts } = await getSentimentAnalysis({
      market,
      symbol,
      timeframe,
      analysisTimeframe,
      forceRefresh,
    });
    for (const alert of triggeredAlerts) {
      broadcastWs({ type: 'sentiment:alert', payload: alert });
    }
    res.json({ bundle, triggeredAlerts, serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to compute sentiment analysis';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/sentiment/compare', requireSession, async (req, res) => {
  try {
    const rawSymbols = typeof req.query.symbols === 'string' ? req.query.symbols : '';
    const symbols = rawSymbols.split(',').map((s) => s.trim()).filter(Boolean);
    const analysisTimeframe = typeof req.query.analysisTimeframe === 'string' ? normalizeSentimentTimeframe(req.query.analysisTimeframe) : '1H';
    const data = await compareSentimentAssets({ symbols, analysisTimeframe });
    res.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to compare asset sentiment';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/sentiment/alerts', requireSession, (_req, res) => {
  res.json({ alerts: listSentimentAlerts() });
});

app.post('/api/sentiment/alerts', requireSession, (req, res) => {
  const b = req.body || {};
  const rawMarket = String(b.market || '').toUpperCase();
  const market = (['CRYPTO', 'FOREX', 'GOLD', 'INDEX', 'ALL'].includes(rawMarket) ? rawMarket : 'FOREX') as SentimentAlertRule['market'];
  const symbol = resolveMarketSymbol(String(b.symbol || (market === 'CRYPTO' ? 'BTCUSD' : 'EURUSD')));
  const validConditions = new Set(['EXTREME_GREED', 'EXTREME_FEAR', 'RAPID_SHIFT', 'SCORE_ABOVE', 'SCORE_BELOW', 'DIVERGENCE']);
  const condition = (validConditions.has(String(b.condition)) ? String(b.condition) : 'EXTREME_GREED') as SentimentAlertRule['condition'];
  const threshold = Number.isFinite(Number(b.threshold)) ? Number(b.threshold) : 75;
  const created = createSentimentAlert({ market, symbol, condition, threshold });
  res.status(201).json({ alert: created });
});

app.patch('/api/sentiment/alerts/:id', requireSession, (req, res) => {
  const updated = updateSentimentAlert(req.params.id, {
    ...(typeof req.body?.active === 'boolean' ? { active: req.body.active } : {}),
    ...(req.body?.threshold !== undefined && Number.isFinite(Number(req.body.threshold)) ? { threshold: Number(req.body.threshold) } : {}),
  });
  if (!updated) {
    res.status(404).json({ error: 'Sentiment alert rule not found' });
    return;
  }
  res.json({ alert: updated });
});

app.delete('/api/sentiment/alerts/:id', requireSession, (req, res) => {
  const ok = deleteSentimentAlert(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Sentiment alert rule not found' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/udf/config', (_req, res) => {
  res.json({
    supports_search: true,
    supports_group_request: false,
    supports_marks: true,
    supports_timescale_marks: false,
    supports_time: true,
    supported_resolutions: ['1', '3', '5', '15', '30', '60', '120', '240', '1D', '1W', '1M'],
  });
});

app.get('/api/udf/time', (_req, res) => {
  res.type('text/plain').send(String(Math.floor(Date.now() / 1000)));
});

app.get('/api/udf/symbols', (req, res) => {
  const sym = resolveMarketSymbol(String(req.query.symbol || 'XAUUSD'));
  const inst = getEffectiveInstruments().find((i) => i.symbol === sym) || INSTRUMENTS.find((i) => i.symbol === sym);
  if (!inst) {
    res.status(404).json({ s: 'error', errmsg: `Unknown symbol ${sym}` });
    return;
  }
  res.json({
    name: inst.symbol,
    ticker: inst.symbol,
    description: inst.name,
    type: inst.category.toLowerCase(),
    session: '24x7',
    timezone: 'Etc/UTC',
    exchange: inst.providerLabel,
    minmov: 1,
    pricescale: Math.pow(10, inst.decimals),
    has_intraday: true,
    supported_resolutions: ['1', '3', '5', '15', '30', '60', '120', '240', '1D', '1W', '1M'],
    data_status: 'streaming',
  });
});

app.get('/api/udf/history', async (req, res) => {
  try {
    const sym = resolveMarketSymbol(String(req.query.symbol || 'XAUUSD'));
    const resolution = String(req.query.resolution || '60');
    const resMap: Record<string, Timeframe> = {
      '1': '1m',
      '3': '3m',
      '5': '5m',
      '15': '15m',
      '30': '30m',
      '60': '1H',
      '120': '2H',
      '240': '4H',
      '1D': '1D',
      D: '1D',
      '1W': '1W',
      W: '1W',
      '1M': '1M',
      M: '1M',
    };
    const tf = resMap[resolution] || '1H';
    const { candles } = await getMarketCandles(sym, tf);
    const from = Number(req.query.from || 0);
    const to = Number(req.query.to || Number.MAX_SAFE_INTEGER);
    const filtered = candles.filter((c) => c.time >= from && c.time <= to);
    if (filtered.length === 0) {
      res.json({ s: 'no_data' });
      return;
    }
    res.json({
      s: 'ok',
      t: filtered.map((c) => c.time),
      o: filtered.map((c) => c.open),
      h: filtered.map((c) => c.high),
      l: filtered.map((c) => c.low),
      c: filtered.map((c) => c.close),
      v: filtered.map((c) => c.volume),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'UDF history fetch failed';
    res.status(502).json({ s: 'error', errmsg: msg });
  }
});

const requireAiAccess = (
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) => {
  const traderId = req.session?.sub;
  if (!traderId) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const isAdmin = req.session?.role === 'ADMIN';
  const vip = findVipMemberByIdentity(traderId);
  const evaluation = evaluateUserAiAccess({ traderId, isAdmin, vipMember: vip });
  if (!evaluation.allowed) {
    res.status(403).json({
      error: evaluation.message,
      code: 'AI_ACCESS_DENIED',
      access: evaluation,
    });
    return;
  }
  const quota = consumeAllowedAiQuota({ traderId, isAdmin });
  if (!quota.ok) {
    res.status(429).json({
      error: quota.error,
      retryAfterSec: quota.retryAfterSec,
      code: 'AI_QUOTA_LIMITED',
    });
    return;
  }
  next();
};

app.get('/api/ai/access-status', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session?.role === 'ADMIN';
  const vip = findVipMemberByIdentity(traderId);
  res.json({
    access: evaluateUserAiAccess({ traderId, isAdmin, vipMember: vip }),
    config: getAiAccessConfig(),
  });
});

app.post('/api/ai/chat', requireSession, requireAiAccess, async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    const symbol = resolveMarketSymbol(String(req.body?.symbol || 'XAUUSD'));
    const rawTf = String(req.body?.timeframe || '1H');
    const normTf = normalizeTimeframeLabel(rawTf);
    const timeframe = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const rawImage = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const rawMime = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim() : 'image/jpeg';
    const allowedImageMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const imageMimeType = allowedImageMimes.includes(rawMime) ? rawMime : 'image/jpeg';
    const imageBase64 = rawImage ? rawImage.replace(/^data:image\/[a-zA-Z+]+;base64,/, '') : undefined;

    if (!message && !imageBase64) {
      res.status(400).json({ error: 'Message or chart photo is required' });
      return;
    }
    if (imageBase64 && imageBase64.length > 10_000_000) {
      res.status(400).json({ error: 'Image is too large (max ~7 MB).' });
      return;
    }

    const result = await runConversationalTradingChat({
      message: message || 'Analyze this chart photo and tell me if there is a valid trade setup.',
      symbol,
      timeframe,
      history,
      imageBase64,
      imageMimeType,
    });

    let savedSignal: TradeSignal | undefined;
    if (result.suggestedSignal && req.body?.autoSave !== false) {
      savedSignal = createSavedSignal(result.suggestedSignal);
      syncSignalToAiJournal(savedSignal, result.snapshot.price);
      broadcastWs({ type: 'signal:created', payload: savedSignal });
      void maybeAutoExecutePaperSignal(savedSignal).then((r) => {
        if (r.executed) broadcastWs({ type: 'paper:updated', payload: r.state });
      });
    }

    res.json({
      reply: result.reply,
      snapshot: result.snapshot,
      signal: savedSignal || result.suggestedSignal,
      ...(result.aiStatus ? { aiStatus: result.aiStatus } : {}),
      ...(result.aiErrorCategory ? { aiErrorCategory: result.aiErrorCategory } : {}),
      ...(result.aiErrorDetail ? { aiErrorDetail: result.aiErrorDetail } : {}),
    });
  } catch (err) {
    const status = typeof (err as { statusCode?: number })?.statusCode === 'number' ? (err as { statusCode: number }).statusCode : 502;
    const msg = err instanceof Error ? err.message : 'AI assistant request failed';
    pushDiagnosticLog('AI', 'ERROR', `AI Chat error: ${msg}`);
    res.status(status).json({ error: msg });
  }
});

app.post('/api/ai/semantic-search', requireSession, requireAiAccess, async (req, res) => {
  try {
    const queryText = typeof req.body?.queryText === 'string' ? req.body.queryText.trim() : '';
    const rawImage = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const rawImgMime = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim() : '';
    const allowedImageMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const imageMimeType = allowedImageMimes.includes(rawImgMime) ? rawImgMime : undefined;
    const imageBase64 = rawImage ? rawImage.replace(/^data:image\/[a-zA-Z0-9.+_-]+;base64,/, '') : undefined;

    const rawAudio = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const rawAudioMime = typeof req.body?.audioMimeType === 'string' ? req.body.audioMimeType.trim() : '';
    const allowedAudioMimes = [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/webm',
      'audio/ogg',
      'audio/aac',
      'audio/flac',
      'audio/mp4',
    ];
    const audioMimeType = allowedAudioMimes.includes(rawAudioMime) ? rawAudioMime : undefined;
    const audioBase64 = rawAudio ? rawAudio.replace(/^data:audio\/[a-zA-Z0-9.+_-]+;base64,/, '') : undefined;

    if (imageBase64 && (!imageMimeType || imageBase64.length > 10_000_000)) {
      res.status(400).json({ error: 'Invalid or oversized chart image (max ~7 MB, PNG/JPEG/WEBP/GIF).' });
      return;
    }
    if (audioBase64 && (!audioMimeType || audioBase64.length > 10_000_000)) {
      res.status(400).json({ error: 'Invalid or oversized audio file (max ~7 MB, MP3/WAV/OGG/WEBM).' });
      return;
    }
    if (!queryText && !imageBase64 && !audioBase64) {
      res.status(400).json({ error: 'Please enter a search query or upload an image/audio reference.' });
      return;
    }

    const categoriesRaw = Array.isArray(req.body?.categories) ? req.body.categories : [];
    const validCategories = categoriesRaw.filter(
      (c: unknown): c is 'strategy' | 'signal' | 'journal' => c === 'strategy' || c === 'signal' || c === 'journal'
    );
    const limit = typeof req.body?.limit === 'number' ? req.body.limit : 10;

    const result = await runSmartSemanticSearch({
      queryText,
      imageBase64,
      imageMimeType,
      audioBase64,
      audioMimeType,
      categories: validCategories,
      limit,
    });
    res.json(result);
  } catch (err) {
    const status = typeof (err as { statusCode?: number })?.statusCode === 'number' ? (err as { statusCode: number }).statusCode : 502;
    const msg = err instanceof Error ? err.message : 'Smart semantic search failed';
    res.status(status).json({ error: msg });
  }
});

app.get('/api/ai/strategy', requireSession, (_req, res) => {
  res.json({ strategy: getUserCustomStrategy() });
});

app.post('/api/ai/strategy/acknowledge', requireSession, requireAiAccess, async (req, res) => {
  try {
    const rules = String(req.body?.rules || '').trim();
    if (!rules) {
      res.status(400).json({ error: 'Please describe your trading strategy rules first.' });
      return;
    }
    const parsed = await acknowledgeUserStrategy(rules);
    const draft = saveUserCustomStrategy({
      name: parsed.strategyName,
      rules: parsed.formattedRules,
      appliedToChart: false,
    });
    broadcastWs({ type: 'strategy:updated', payload: draft });
    res.json({
      strategy: draft,
      reply: parsed.reply,
    });
  } catch (err) {
    const status = typeof (err as { statusCode?: number })?.statusCode === 'number' ? (err as { statusCode: number }).statusCode : 502;
    const msg = err instanceof Error ? err.message : 'Failed to parse custom strategy';
    res.status(status).json({ error: msg });
  }
});

app.put('/api/ai/strategy', requireSession, (req: AuthedRequest, res) => {
  const rules = String(req.body?.rules || '').trim();
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : undefined;
  const appliedToChart = req.body?.appliedToChart !== false;
  if (!rules) {
    res.status(400).json({ error: 'Strategy rules cannot be empty.' });
    return;
  }
  const saved = saveUserCustomStrategy({ name, rules, appliedToChart });
  addAuditLog(
    req.session?.sub || 'TRADER',
    appliedToChart ? 'CUSTOM_STRATEGY_APPLIED' : 'CUSTOM_STRATEGY_SAVED',
    saved.name,
    saved.rules.slice(0, 180)
  );
  broadcastWs({ type: 'strategy:updated', payload: saved });
  res.json({ strategy: saved });
});

app.delete('/api/ai/strategy', requireSession, (req: AuthedRequest, res) => {
  deleteUserCustomStrategy();
  addAuditLog(
    req.session?.sub || 'TRADER',
    'CUSTOM_STRATEGY_DELETED',
    'DEFAULT_AI',
    'User custom strategy deleted; reverted AI Analysis to default institutional engine.'
  );
  broadcastWs({ type: 'strategy:updated', payload: null });
  res.json({ ok: true, strategy: null });
});

app.post('/api/ai/analyze', requireSession, requireAiAccess, async (req: AuthedRequest, res) => {
  try {
    const symbol = resolveMarketSymbol(String(req.body?.symbol || 'XAUUSD'));
    const rawTf = String(req.body?.timeframe || '1H');
    const normTf = normalizeTimeframeLabel(rawTf);
    const timeframe = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
    const customPrompt = typeof req.body?.customPrompt === 'string' ? req.body.customPrompt : undefined;
    const result = await generateStructuredTradeSetup(symbol, timeframe, customPrompt);
    if (result.finalizedPriorSignal) {
      finalizeSignalOutcomeToHistory(result.finalizedPriorSignal, result.snapshot.price);
      saveSelfAuditSnapshot(generateSelfAuditReport());
      broadcastWs({ type: 'signal:updated', payload: result.finalizedPriorSignal });
    }
    if (result.existingLockedSignal) {
      res.json({
        signal: result.existingLockedSignal,
        snapshot: result.snapshot,
        lockedExisting: true,
        lockReason: result.lockReason,
      });
      return;
    }
    const saved = createSavedSignal(result.signal);
    addAuditLog(
      req.session?.sub || 'TRADER',
      'AI_ANALYSIS_CREATED',
      saved.tradeCode,
      `${saved.symbol} ${saved.timeframe} -> ${saved.direction} @ ${saved.entry} (Conf ${saved.confidenceScore ?? 0}%)`
    );
    syncSignalToAiJournal(saved, result.snapshot.price);
    broadcastWs({ type: 'signal:created', payload: saved });
    void maybeAutoExecutePaperSignal(saved).then((r) => {
      if (r.executed) broadcastWs({ type: 'paper:updated', payload: r.state });
    });
    res.json({ signal: saved, snapshot: result.snapshot, lockedExisting: false });
  } catch (err) {
    const status = typeof (err as { statusCode?: number })?.statusCode === 'number' ? (err as { statusCode: number }).statusCode : 502;
    const msg = err instanceof Error ? err.message : 'AI trade analysis failed';
    pushDiagnosticLog('AI', 'ERROR', `AI Analyze failed: ${msg}`);
    res.status(status).json({ error: msg });
  }
});

app.get('/api/ai/scan-best', requireSession, requireAiAccess, async (req, res) => {
  try {
    const rawTf = String(req.query.timeframe || '1H');
    const normTf = normalizeTimeframeLabel(rawTf);
    const timeframe = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
    const opportunities = await scanBestMultiAssetOpportunities(timeframe);
    res.json({ opportunities, serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to scan watched markets';
    res.status(502).json({ error: msg });
  }
});

app.get('/api/ai/self-audit', requireSession, requireAiAccess, (_req, res) => {
  const audit = saveSelfAuditSnapshot(generateSelfAuditReport());
  res.json({ audit, serverTimeMs: Date.now() });
});

app.get('/api/ai/health', requireSession, (_req, res) => {
  res.json(getAiHealthSummary());
});

app.post('/api/ai/performance-suite', requireSession, requireAiAccess, async (_req, res) => {
  try {
    const report = await runPaperPerformanceSuite();
    res.json({ report, serverTimeMs: Date.now() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to run Paper Performance Suite';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/signals', requireSession, (_req, res) => {
  res.json({ signals: listSignals() });
});

app.post('/api/signals', requireSession, (req, res) => {
  const b = req.body;
  if (!b || !b.symbol || !b.direction) {
    res.status(400).json({ error: 'Invalid signal payload' });
    return;
  }
  const created = createSavedSignal({
    symbol: String(b.symbol).toUpperCase(),
    direction: b.direction,
    timeframe: b.timeframe || '1H',
    entry: Number(b.entry),
    stopLoss: Number(b.stopLoss),
    tp1: Number(b.tp1),
    tp2: Number(b.tp2),
    tp3: Number(b.tp3),
    riskReward: Number(b.riskReward || 0),
    status: b.status || 'ACTIVE',
    analysisSummary: String(b.analysisSummary || ''),
    evidence: Array.isArray(b.evidence) ? b.evidence : [],
    invalidationCondition: String(b.invalidationCondition || ''),
    dataSource: String(b.dataSource || 'Verified Market Feed'),
    marketTimestamp: String(b.marketTimestamp || new Date().toISOString()),
    confirmationStatus: b.confirmationStatus,
    entryCandleTime: b.entryCandleTime,
    candleClosingPrice: typeof b.candleClosingPrice === 'number' ? b.candleClosingPrice : undefined,
    candleConfirmationType: b.candleConfirmationType,
    slDistanceText: b.slDistanceText,
    entryTimeframe: b.entryTimeframe,
    higherTimeframeBias: b.higherTimeframeBias,
    reasonForEntry: b.reasonForEntry,
    reasonForStopLoss: b.reasonForStopLoss,
    confidenceScore: typeof b.confidenceScore === 'number' ? b.confidenceScore : undefined,
    breakerBlocks: Array.isArray(b.breakerBlocks) ? b.breakerBlocks : undefined,
    mitigationBlocks: Array.isArray(b.mitigationBlocks) ? b.mitigationBlocks : undefined,
    ifvgZones: Array.isArray(b.ifvgZones) ? b.ifvgZones : undefined,
    selectedMethodology: typeof b.selectedMethodology === 'string' ? b.selectedMethodology : undefined,
    conflictingFactors: Array.isArray(b.conflictingFactors) ? b.conflictingFactors : undefined,
    detectedConcepts: Array.isArray(b.detectedConcepts) ? b.detectedConcepts : undefined,
    management: b.management,
  });
  syncSignalToAiJournal(created, created.entry);
  broadcastWs({ type: 'signal:created', payload: created });
  res.status(201).json({ signal: created });
});

app.post('/api/signals/:id/evaluate', requireSession, async (req, res) => {
  let sig = getSignalById(req.params.id);
  if (!sig) {
    res.status(404).json({ error: 'Signal not found' });
    return;
  }
  try {
    if (sig.status === 'ACTIVE' && sig.confirmationStatus === 'WAITING FOR CANDLE CLOSE') {
      await evaluateWaitingCandleSignals(sig.symbol, sig.timeframe);
      sig = getSignalById(sig.id) || sig;
    }
    const quote = await getMarketQuote(sig.symbol);
    const { nextStatus, management, changed, slApologyMessage } = evaluateSignalWithManagement(sig, quote.price);
    const isFinal = nextStatus === 'SL_HIT' || nextStatus === 'TP3_HIT' || nextStatus === 'CLOSED';
    const updated = changed
      ? updateSignal(sig.id, {
          status: nextStatus,
          management,
          ...(slApologyMessage ? { slApologyMessage } : {}),
          ...(isFinal ? { outcomeLoggedAt: new Date().toISOString() } : {}),
        })
      : sig;
    if (changed && updated) {
      syncSignalToAiJournal(updated, quote.price);
      if (isFinal) saveSelfAuditSnapshot(generateSelfAuditReport());
      broadcastWs({ type: 'signal:updated', payload: updated });
    }
    res.json({ signal: updated, livePrice: quote.price, source: quote.source });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to evaluate signal against market data';
    res.status(502).json({ error: msg });
  }
});

app.patch('/api/signals/:id/management', requireSession, async (req, res) => {
  const sig = getSignalById(req.params.id);
  if (!sig) {
    res.status(404).json({ error: 'Signal not found' });
    return;
  }
  if (sig.direction === 'NO_TRADE') {
    res.status(400).json({ error: 'Trade management is only available for LONG or SHORT setups.' });
    return;
  }
  const existingMgmt = sig.management || {
    effectiveStopLoss: sig.stopLoss,
    breakEvenActive: false,
    trailingStopEnabled: false,
    partialProfitPlan:
      'TP1: Book 40% & Move SL to Entry (BE) | TP2: Book 35% & Trail SL | TP3: Close Final 25%',
    managementNote: 'Monitoring live price for +1R / TP1 break-even protection.',
  };

  let effectiveStopLoss = existingMgmt.effectiveStopLoss ?? sig.stopLoss;
  let breakEvenActive = existingMgmt.breakEvenActive;
  let trailingStopEnabled = existingMgmt.trailingStopEnabled;
  let managementNote = existingMgmt.managementNote;

  if (typeof req.body?.trailingStopEnabled === 'boolean') {
    trailingStopEnabled = req.body.trailingStopEnabled;
    managementNote = trailingStopEnabled
      ? 'Trailing Stop Loss ENABLED — SL will tighten to TP1 after TP2 confirmation.'
      : 'Trailing Stop Loss paused — Break-Even & structural SL protection remains active.';
  }

  if (req.body?.tightenStopLoss !== undefined) {
    const proposed = Number(req.body.tightenStopLoss);
    if (!Number.isFinite(proposed)) {
      res.status(400).json({ error: 'Invalid Stop Loss value.' });
      return;
    }
    const isWidening =
      (sig.direction === 'LONG' && proposed < effectiveStopLoss) ||
      (sig.direction === 'SHORT' && proposed > effectiveStopLoss);
    if (isWidening) {
      res.status(400).json({
        error: 'Cannot move Stop Loss farther away from entry. Only tightening SL or Break-Even is allowed.',
      });
      return;
    }
    effectiveStopLoss = proposed;
    if ((sig.direction === 'LONG' && effectiveStopLoss >= sig.entry) || (sig.direction === 'SHORT' && effectiveStopLoss <= sig.entry)) {
      breakEvenActive = true;
    }
    managementNote = `Structural SL tightened to ${effectiveStopLoss}.`;
  }

  if (req.body?.activateBreakEven === true) {
    const quote = await getMarketQuote(sig.symbol).catch(() => null);
    const livePrice = quote?.price;
    const inProfit =
      sig.status === 'TP1_HIT' ||
      sig.status === 'TP2_HIT' ||
      (typeof livePrice === 'number' &&
        ((sig.direction === 'LONG' && livePrice > sig.entry) || (sig.direction === 'SHORT' && livePrice < sig.entry)));
    if (!inProfit) {
      res.status(400).json({
        error: 'Break-Even requires price confirmation in profit beyond entry price.',
      });
      return;
    }
    effectiveStopLoss =
      sig.direction === 'LONG' ? Math.max(effectiveStopLoss, sig.entry) : Math.min(effectiveStopLoss, sig.entry);
    breakEvenActive = true;
    managementNote = `Break-Even locked at Entry (${sig.entry}) while trade is in profit.`;
  }

  const updated = updateSignal(sig.id, {
    management: {
      ...existingMgmt,
      effectiveStopLoss,
      breakEvenActive,
      trailingStopEnabled,
      managementNote,
    },
  });
  if (updated) {
    broadcastWs({ type: 'signal:updated', payload: updated });
  }
  res.json({ signal: updated });
});

app.patch('/api/signals/:id', requireSession, (req, res) => {
  const sig = getSignalById(req.params.id);
  if (!sig) {
    res.status(404).json({ error: 'Signal not found' });
    return;
  }
  if (req.body?.stopLoss !== undefined) {
    const proposed = Number(req.body.stopLoss);
    if (
      Number.isFinite(proposed) &&
      ((sig.direction === 'LONG' && proposed < sig.stopLoss) || (sig.direction === 'SHORT' && proposed > sig.stopLoss))
    ) {
      res.status(400).json({
        error: 'Cannot move Stop Loss farther away to hide a losing trade.',
      });
      return;
    }
  }
  const nextStatus = req.body?.status;
  const isFinal =
    nextStatus === 'SL_HIT' ||
    nextStatus === 'TP3_HIT' ||
    nextStatus === 'CLOSED' ||
    nextStatus === 'INVALIDATED';
  const updated = updateSignal(req.params.id, {
    status: nextStatus,
    ...(isFinal ? { outcomeLoggedAt: new Date().toISOString() } : {}),
  });
  if (!updated) {
    res.status(404).json({ error: 'Signal not found' });
    return;
  }
  const cached = getLatestCachedTick(updated.symbol);
  syncSignalToAiJournal(updated, cached?.price);
  broadcastWs({ type: 'signal:updated', payload: updated });
  res.json({ signal: updated });
});

app.get('/api/journal', requireSession, (_req, res) => {
  res.json({ entries: listJournalEntries() });
});

app.post('/api/journal/sync-ai', requireSession, (_req, res) => {
  for (const sig of [...listSignals()].reverse()) {
    syncSignalToAiJournal(sig);
  }
  res.json({ entries: listJournalEntries() });
});

app.post('/api/journal', requireSession, (req, res) => {
  const b = req.body;
  if (!b?.symbol || !b?.direction) {
    res.status(400).json({ error: 'Symbol and direction are required' });
    return;
  }
  const entry = addJournalEntry({
    symbol: String(b.symbol).toUpperCase(),
    direction: b.direction === 'SHORT' ? 'SHORT' : 'LONG',
    entryPrice: Number(b.entryPrice || 0),
    exitPrice: Number(b.exitPrice || 0),
    lotSize: Number(b.lotSize || 0.01),
    pnl: Number(b.pnl || 0),
    rMultiple: Number(b.rMultiple || 0),
    outcome: ['WIN', 'LOSS', 'BREAKEVEN', 'OPEN'].includes(b.outcome) ? b.outcome : 'OPEN',
    timeframe: b.timeframe || '1H',
    setupTag: String(b.setupTag || '').slice(0, 80),
    notes: String(b.notes || '').slice(0, 2000),
    signalId: b.signalId ? String(b.signalId) : undefined,
    sourceTradeCode: b.sourceTradeCode ? String(b.sourceTradeCode).slice(0, 40) : undefined,
    partialTp1Hit: Boolean(b.partialTp1Hit),
    partialTp2Hit: Boolean(b.partialTp2Hit),
    partialSlPct: Number.isFinite(Number(b.partialSlPct)) ? Number(b.partialSlPct) : undefined,
    tradeDate: String(b.tradeDate || new Date().toISOString().slice(0, 10)),
  });
  addAuditLog('TRADER', 'JOURNAL_LOGGED', entry.symbol, `${entry.direction} ${entry.outcome} PnL=$${entry.pnl}`);
  res.status(201).json({ entry });
});

app.patch('/api/journal/:id', requireSession, (req, res) => {
  const updated = updateJournalEntry(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Journal entry not found' });
    return;
  }
  res.json({ entry: updated });
});

app.delete('/api/journal/:id', requireSession, (req, res) => {
  const ok = deleteJournalEntry(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Journal entry not found' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/alerts', requireSession, (_req, res) => {
  res.json({ alerts: listPriceAlerts() });
});

app.post('/api/alerts', requireSession, (req, res) => {
  const b = req.body;
  if (!b?.symbol || !Number.isFinite(Number(b.targetPrice))) {
    res.status(400).json({ error: 'Symbol and valid target price are required' });
    return;
  }
  const alert = addPriceAlert({
    symbol: String(b.symbol).toUpperCase(),
    condition: b.condition === 'BELOW' ? 'BELOW' : 'ABOVE',
    targetPrice: Number(b.targetPrice),
    note: String(b.note || '').slice(0, 240),
  });
  res.status(201).json({ alert });
});

app.delete('/api/alerts/:id', requireSession, (req, res) => {
  const ok = deletePriceAlert(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/layouts', requireSession, (_req, res) => {
  res.json({ layouts: listChartLayouts() });
});

app.post('/api/layouts', requireSession, (req, res) => {
  const b = req.body;
  const cleanName = typeof b?.name === 'string' ? b.name.trim().slice(0, 60) : '';
  if (!cleanName) {
    res.status(400).json({ error: 'Layout name is required' });
    return;
  }
  const layoutScope = b?.layoutScope === 'SELECTED_TOOL' ? 'SELECTED_TOOL' : 'COMPLETE_CHART';
  if (layoutScope === 'COMPLETE_CHART' && !b?.symbol) {
    res.status(400).json({ error: 'Symbol is required for complete chart layouts' });
    return;
  }
  const result = createChartLayoutUnique({
    name: cleanName,
    layoutScope,
    symbol: b?.symbol ? String(b.symbol).toUpperCase() : 'BTCUSD',
    timeframe: b?.timeframe || '1H',
    indicators: b?.indicators || {},
    indicatorSettings: b?.indicatorSettings && typeof b.indicatorSettings === 'object' ? b.indicatorSettings : undefined,
    layers: b?.layers && typeof b.layers === 'object' ? b.layers : undefined,
    chartTheme: b?.chartTheme && typeof b.chartTheme === 'object' ? b.chartTheme : undefined,
    drawings: Array.isArray(b?.drawings) ? b.drawings : [],
    aiDrawings: Array.isArray(b?.aiDrawings) ? b.aiDrawings : [],
    toolType: typeof b?.toolType === 'string' ? b.toolType : undefined,
    toolDrawing: b?.toolDrawing && typeof b.toolDrawing === 'object' ? b.toolDrawing : undefined,
    toolStyle: b?.toolStyle && typeof b.toolStyle === 'object' ? b.toolStyle : undefined,
  });
  if (result.duplicate) {
    res.status(409).json({
      error: `Layout "${cleanName}" already exists. Choose a unique name or rename the existing layout.`,
    });
    return;
  }
  if (!result.layout) {
    res.status(400).json({ error: 'Unable to save layout' });
    return;
  }
  res.status(201).json({ layout: result.layout });
});

app.patch('/api/layouts/:id', requireSession, (req, res) => {
  const b = req.body || {};
  const patch: Record<string, unknown> = {};
  if (b.name !== undefined) {
    const cleanName = typeof b.name === 'string' ? b.name.trim().slice(0, 60) : '';
    if (!cleanName) {
      res.status(400).json({ error: 'Layout name cannot be empty' });
      return;
    }
    patch.name = cleanName;
  }
  if (b.symbol !== undefined) patch.symbol = String(b.symbol).toUpperCase();
  if (b.timeframe !== undefined) patch.timeframe = b.timeframe;
  if (b.indicators !== undefined) patch.indicators = b.indicators;
  if (b.indicatorSettings !== undefined) patch.indicatorSettings = b.indicatorSettings;
  if (b.layers !== undefined) patch.layers = b.layers;
  if (b.chartTheme !== undefined) patch.chartTheme = b.chartTheme;
  if (b.drawings !== undefined && Array.isArray(b.drawings)) patch.drawings = b.drawings;
  if (b.aiDrawings !== undefined && Array.isArray(b.aiDrawings)) patch.aiDrawings = b.aiDrawings;
  if (b.toolType !== undefined) patch.toolType = b.toolType;
  if (b.toolDrawing !== undefined) patch.toolDrawing = b.toolDrawing;
  if (b.toolStyle !== undefined) patch.toolStyle = b.toolStyle;

  const result = updateChartLayout(req.params.id, patch);
  if (result.notFound) {
    res.status(404).json({ error: 'Layout not found' });
    return;
  }
  if (result.duplicate) {
    res.status(409).json({ error: 'Another layout with this name already exists. Use a unique name.' });
    return;
  }
  if (!result.layout) {
    res.status(400).json({ error: 'Invalid layout update' });
    return;
  }
  res.json({ layout: result.layout });
});

app.delete('/api/layouts/:id', requireSession, (req, res) => {
  const ok = deleteChartLayout(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Layout not found' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/templates', requireSession, (_req, res) => {
  res.json({ templates: listChartTemplates() });
});

app.post('/api/templates', requireSession, (req, res) => {
  const b = req.body;
  if (!b?.name || !b?.themeConfig) {
    res.status(400).json({ error: 'Template name and themeConfig are required' });
    return;
  }
  const template = saveChartTemplate({
    name: String(b.name).slice(0, 60),
    themeConfig: b.themeConfig,
    indicators: b.indicators || {},
    layers: b.layers || {},
  });
  res.status(201).json({ template });
});

app.delete('/api/templates/:id', requireSession, (req, res) => {
  const ok = deleteChartTemplate(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/audit-logs', requireSession, (_req, res) => {
  res.json({ logs: listAuditLogs() });
});

app.get('/api/journal/export.csv', requireSession, (_req, res) => {
  const entries = listJournalEntries();
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Date', 'Symbol', 'Direction', 'Timeframe', 'Entry', 'Exit', 'Lots', 'Outcome', 'P&L ($)', 'R-Multiple', 'Setup Tag', 'Trade Code', 'Notes'];
  const rows = entries.map((e) =>
    [e.tradeDate, e.symbol, e.direction, e.timeframe, e.entryPrice, e.exitPrice, e.lotSize, e.outcome, e.pnl, e.rMultiple, e.setupTag, e.sourceTradeCode || '', e.notes].map(esc).join(',')
  );
  const csv = [header.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ah-trading-journal-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

app.get('/api/backup', requireSession, (_req, res) => {
  res.json({
    platform: 'AH TRADING',
    exportedAt: new Date().toISOString(),
    journalEntries: listJournalEntries(),
    priceAlerts: listPriceAlerts(),
    chartLayouts: listChartLayouts(),
    chartTemplates: listChartTemplates(),
    signals: listSignals(),
    auditLogs: listAuditLogs(),
  });
});

app.post('/api/backup/import', requireSession, (req, res) => {
  const b = req.body;
  if (!b || !Array.isArray(b.journalEntries)) {
    res.status(400).json({ error: 'Valid backup JSON with journalEntries array is required' });
    return;
  }
  const existingKeys = new Set(listJournalEntries().map((e) => `${e.tradeDate}:${e.symbol}:${e.entryPrice}:${e.pnl}`));
  let importedCount = 0;
  for (const item of b.journalEntries.slice(0, 500)) {
    const key = `${item.tradeDate}:${item.symbol}:${item.entryPrice}:${item.pnl}`;
    if (!item?.symbol || existingKeys.has(key)) continue;
    addJournalEntry({
      symbol: String(item.symbol).toUpperCase(),
      direction: item.direction === 'SHORT' ? 'SHORT' : 'LONG',
      entryPrice: Number(item.entryPrice || 0),
      exitPrice: Number(item.exitPrice || 0),
      lotSize: Number(item.lotSize || 0.01),
      pnl: Number(item.pnl || 0),
      rMultiple: Number(item.rMultiple || 0),
      outcome: ['WIN', 'LOSS', 'BREAKEVEN', 'OPEN'].includes(item.outcome) ? item.outcome : 'OPEN',
      timeframe: item.timeframe || '1H',
      setupTag: String(item.setupTag || '').slice(0, 80),
      notes: String(item.notes || '').slice(0, 2000),
      signalId: item.signalId ? String(item.signalId) : undefined,
      sourceTradeCode: item.sourceTradeCode ? String(item.sourceTradeCode) : undefined,
      tradeDate: String(item.tradeDate || new Date().toISOString().slice(0, 10)),
    });
    importedCount++;
  }
  addAuditLog('TRADER', 'BACKUP_IMPORTED', 'journal', `Imported ${importedCount} journal records`);
  res.json({ ok: true, importedCount });
});

app.post('/api/uploads', requireSession, upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No media file uploaded' });
    return;
  }
  const meta = ALLOWED_MIME[req.file.mimetype];
  res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    mediaType: meta?.mediaType || 'image',
  });
});

app.get('/api/vip/status', requireSession, (req: AuthedRequest, res) => {
  const member = findVipMemberByIdentity(req.session!.sub);
  res.json({ member, messages: listVipMessages(), membersCount: listVipMembers().length });
});

app.post('/api/vip/link-firebase', requireSession, (req: AuthedRequest, res) => {
  const firebaseUid = typeof req.body?.firebaseUid === 'string' ? req.body.firebaseUid.trim() : '';
  if (!firebaseUid) {
    res.status(400).json({ error: 'firebaseUid is required.' });
    return;
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : undefined;
  const member = linkFirebaseToTrader({
    traderId: req.session!.sub,
    firebaseUid,
    email,
    displayName,
  });
  res.json({ member });
});

app.post('/api/vip/join', requireSession, (req: AuthedRequest, res) => {
  const plan = ['MONTHLY_VIP', 'QUARTERLY_VIP', 'LIFETIME_VIP'].includes(req.body?.plan)
    ? (req.body.plan as 'MONTHLY_VIP' | 'QUARTERLY_VIP' | 'LIFETIME_VIP')
    : 'MONTHLY_VIP';
  const displayName = String(req.body?.displayName || req.session!.displayName || 'AH Trader').slice(0, 80);
  const email = typeof req.body?.email === 'string' ? req.body.email.slice(0, 160) : undefined;
  const paymentRef = typeof req.body?.paymentRef === 'string' ? req.body.paymentRef.trim().slice(0, 120) : '';
  const amountMap = {
    MONTHLY_VIP: 99,
    QUARTERLY_VIP: 249,
    LIFETIME_VIP: 799,
  };
  const cfg = getAdminSettings();
  const member = getOrCreateVipMember(req.session!.sub, displayName, email);
  if (member.status === 'blocked') {
    res.status(403).json({ error: 'Your account is blocked from VIP Community.' });
    return;
  }
  const eligibleAuto = cfg.autoVipOnJoin || Boolean(paymentRef);
  const expiresAt =
    plan === 'LIFETIME_VIP'
      ? undefined
      : new Date(Date.now() + (plan === 'QUARTERLY_VIP' ? 90 : 30) * 86400_000).toISOString();
  const updated = updateVipMember(member.id, {
    displayName,
    email,
    plan,
    amountUsd: amountMap[plan],
    paymentRef: paymentRef || undefined,
    status: eligibleAuto ? 'active' : 'pending',
    expiresAt,
  });
  addAuditLog(member.id, 'VIP_JOIN', member.id, `Plan=${plan}, Status=${updated?.status}`);
  broadcastWs({ type: 'vip:member_updated', payload: updated });
  res.json({ member: updated });
});

app.get('/api/vip/messages', requireSession, (_req, res) => {
  res.json({ messages: listVipMessages() });
});

// ============================================================================
// TRACK 3: YOUR PROFILE, TRADERS COMMUNITY FEED, SAFE MEDIA & USER NOTIFICATIONS
// ============================================================================

app.get('/api/profile/me', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  const vipMember = findVipMemberByIdentity(traderId);
  const sectionAccess = evaluateSectionAccess({
    traderId,
    sectionId: 'profile',
    isAdmin,
    vipMember,
  });
  const profile = getUserProfile(traderId);
  const featurePermissions = getEffectiveFeaturePermissions({
    traderId,
    isAdmin,
    vipMember,
  });
  const activeLocks = listFeatureLocksForUser(traderId);
  res.json({
    profile,
    sectionAccess,
    featurePermissions,
    activeLocks,
    officialProfile: getOfficialAdminProfile(),
  });
});

app.get('/api/user-workspace', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  res.json({ workspace: getUserWorkspace(traderId) });
});

app.put('/api/user-workspace', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const saved = mergeSaveUserWorkspace(traderId, {
    ...(body.themeMode === 'dark' || body.themeMode === 'light' ? { themeMode: body.themeMode } : {}),
    ...(body.indicators && typeof body.indicators === 'object' && !Array.isArray(body.indicators)
      ? { indicators: body.indicators as Record<string, unknown> }
      : {}),
    ...(body.indicatorSettings && typeof body.indicatorSettings === 'object' && !Array.isArray(body.indicatorSettings)
      ? { indicatorSettings: body.indicatorSettings as Record<string, unknown> }
      : {}),
    ...(body.chartSettings && typeof body.chartSettings === 'object' && !Array.isArray(body.chartSettings)
      ? { chartSettings: body.chartSettings as Record<string, unknown> }
      : {}),
    ...(body.voiceSettings && typeof body.voiceSettings === 'object' && !Array.isArray(body.voiceSettings)
      ? { voiceSettings: body.voiceSettings as Record<string, unknown> }
      : {}),
    ...(typeof body.defaultSymbol === 'string' ? { defaultSymbol: body.defaultSymbol } : {}),
    ...(typeof body.defaultTimeframe === 'string' ? { defaultTimeframe: body.defaultTimeframe } : {}),
    ...(typeof body.migratedFromLocalAt === 'string' ? { migratedFromLocalAt: body.migratedFromLocalAt } : {}),
  });
  res.json({ workspace: saved });
});

app.patch('/api/profile/me', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  if (!isAdmin && isTraderSuspended(traderId).suspended) {
    res.status(403).json({ error: 'Account suspended by Administrator.' });
    return;
  }
  const current = getUserProfile(traderId);
  if (
    (req.body?.ahUid !== undefined && String(req.body.ahUid) !== current.ahUid) ||
    (req.body?.uid !== undefined && String(req.body.uid) !== current.ahUid)
  ) {
    res.status(400).json({ error: 'AH UID is permanently immutable and cannot be edited.' });
    return;
  }
  const vipMember = findVipMemberByIdentity(traderId);
  const perms = getEffectiveFeaturePermissions({ traderId, isAdmin, vipMember });
  if (perms.profileEdit.locked) {
    res.status(403).json({
      error: perms.profileEdit.reason || 'Profile editing is locked by Administrator.',
      lock: perms.profileEdit,
    });
    return;
  }
  const nextName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : undefined;
  const nextBio = typeof req.body?.bio === 'string' ? req.body.bio : undefined;

  if (nextName !== undefined && nextName !== current.displayName) {
    if (perms.profileDisplayName.locked) {
      res.status(403).json({
        error: perms.profileDisplayName.reason || 'Display name editing is locked by Administrator.',
        lock: perms.profileDisplayName,
      });
      return;
    }
    if (!nextName || nextName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }
    if (!isAdmin && isReservedOfficialName(nextName)) {
      res.status(403).json({ error: 'That display name is reserved for Official AH TRADING Administration.' });
      return;
    }
  }

  const updated = updateUserProfile(traderId, {
    ...(nextName !== undefined ? { displayName: nextName } : {}),
    ...(nextBio !== undefined ? { bio: nextBio } : {}),
  });
  addAuditLog(
    current.ahUid,
    'USER_PROFILE_UPDATED',
    current.ahUid,
    `Updated profile (${updated.displayName})`,
    {
      targetUserUid: current.ahUid,
      targetObjectId: traderId,
      previousSetting: current.displayName,
      newSetting: updated.displayName,
    }
  );
  broadcastWs({ type: 'profile:updated', payload: { traderId, profile: updated } });
  res.json({ profile: updated, featurePermissions: perms });
});

app.post('/api/profile/avatar', requireSession, strictImageUpload.single('file'), (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  if (!req.file) {
    res.status(400).json({ error: 'Avatar image file (PNG, JPEG, WEBP, max 5MB) is required.' });
    return;
  }
  const uploadedUrl = `/uploads/${req.file.filename}`;
  if (!isAdmin && isTraderSuspended(traderId).suspended) {
    safeDeleteUploadFile(uploadedUrl);
    res.status(403).json({ error: 'Account suspended by Administrator.' });
    return;
  }
  const vipMember = findVipMemberByIdentity(traderId);
  const perms = getEffectiveFeaturePermissions({ traderId, isAdmin, vipMember });
  if (perms.profileEdit.locked || perms.profileAvatar.locked) {
    safeDeleteUploadFile(uploadedUrl);
    const lock = perms.profileAvatar.locked ? perms.profileAvatar : perms.profileEdit;
    res.status(403).json({
      error: lock.reason || 'Profile avatar updates are locked by Administrator.',
      lock,
    });
    return;
  }
  if (!verifyImageMagicBytes(req.file.path, req.file.mimetype)) {
    safeDeleteUploadFile(uploadedUrl);
    res.status(400).json({ error: 'Uploaded file failed image verification (PNG, JPEG, WEBP only).' });
    return;
  }
  const { profile, previousAvatarUrl } = updateUserAvatarUrl(traderId, uploadedUrl);
  if (previousAvatarUrl && previousAvatarUrl !== uploadedUrl) {
    safeDeleteUploadFile(previousAvatarUrl);
  }
  addAuditLog(
    profile.ahUid,
    'USER_AVATAR_UPDATED',
    profile.ahUid,
    `Updated profile picture`,
    {
      targetUserUid: profile.ahUid,
      targetObjectId: traderId,
      previousSetting: previousAvatarUrl || 'NONE',
      newSetting: uploadedUrl,
    }
  );
  broadcastWs({ type: 'profile:updated', payload: { traderId, profile } });
  res.json({ profile });
});

app.get('/api/traders/posts', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  const vipMember = findVipMemberByIdentity(traderId);
  const sectionAccess = evaluateSectionAccess({
    traderId,
    sectionId: 'vip',
    isAdmin,
    vipMember,
  });
  const featurePermissions = getEffectiveFeaturePermissions({
    traderId,
    isAdmin,
    vipMember,
  });
  if (!sectionAccess.allowed) {
    res.status(403).json({
      error: sectionAccess.lockMessage || 'TRADERS community access is restricted.',
      sectionAccess,
      featurePermissions,
    });
    return;
  }
  res.json({
    posts: listTradersPosts(),
    officialProfile: getOfficialAdminProfile(),
    myAhUid: getOrAssignAhUid(traderId),
    sectionAccess,
    featurePermissions,
  });
});

app.post('/api/traders/images', requireSession, strictImageUpload.single('file'), (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  if (!req.file) {
    res.status(400).json({ error: 'Image file (PNG, JPEG, WEBP, max 5MB) is required.' });
    return;
  }
  const url = `/uploads/${req.file.filename}`;
  if (!isAdmin && isTraderSuspended(traderId).suspended) {
    safeDeleteUploadFile(url);
    res.status(403).json({ error: 'Account suspended by Administrator.' });
    return;
  }
  const vipMember = findVipMemberByIdentity(traderId);
  const perms = getEffectiveFeaturePermissions({ traderId, isAdmin, vipMember });
  if (perms.tradersPost.locked || perms.tradersImageUpload.locked) {
    safeDeleteUploadFile(url);
    const lock = perms.tradersImageUpload.locked ? perms.tradersImageUpload : perms.tradersPost;
    res.status(403).json({
      error: lock.reason || 'Image upload in TRADERS is locked by Administrator.',
      lock,
    });
    return;
  }
  const meta = ALLOWED_IMAGE_MIME[req.file.mimetype];
  if (!meta || !verifyImageMagicBytes(req.file.path, req.file.mimetype)) {
    safeDeleteUploadFile(url);
    res.status(400).json({ error: 'Uploaded file failed PNG/JPEG/WEBP validation.' });
    return;
  }
  const media = registerTradersMedia({
    ownerId: traderId,
    filename: req.file.filename,
    mimeType: meta.mimeType,
    sizeBytes: req.file.size,
    url,
  });
  res.status(201).json({ media, url });
});

app.get('/api/traders/media/:mediaId/download', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  const vipMember = findVipMemberByIdentity(traderId);
  const perms = getEffectiveFeaturePermissions({ traderId, isAdmin, vipMember });
  if (perms.tradersImageDownload.locked) {
    res.status(403).json({
      error: perms.tradersImageDownload.reason || 'Image downloading in TRADERS is locked by Administrator.',
      lock: perms.tradersImageDownload,
    });
    return;
  }
  const media = getTradersMediaById(req.params.mediaId);
  if (!media) {
    res.status(404).json({ error: 'Media record not found.' });
    return;
  }
  const resolved = resolveSafeUploadFile(media.filename || media.url);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Media file missing on server.' });
    return;
  }
  const safeFilename = path.basename(media.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', media.mimeType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.sendFile(resolved);
});

app.post('/api/traders/posts', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  if (!isAdmin && isTraderSuspended(traderId).suspended) {
    res.status(403).json({ error: 'Account suspended by Administrator.' });
    return;
  }
  const vipMember = findVipMemberByIdentity(traderId);
  const perms = getEffectiveFeaturePermissions({ traderId, isAdmin, vipMember });
  if (perms.tradersPost.locked) {
    res.status(403).json({
      error: perms.tradersPost.reason || 'Posting in TRADERS is locked by Administrator.',
      lock: perms.tradersPost,
    });
    return;
  }
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : undefined;
  const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : undefined;
  const mediaId = typeof req.body?.mediaId === 'string' ? req.body.mediaId.trim() : undefined;
  if (!text && !imageUrl) {
    res.status(400).json({ error: 'Post text or image attachment is required.' });
    return;
  }
  if ((imageUrl || mediaId) && perms.tradersImageUpload.locked) {
    res.status(403).json({
      error: perms.tradersImageUpload.reason || 'Image posting in TRADERS is locked by Administrator.',
      lock: perms.tradersImageUpload,
    });
    return;
  }
  let resolvedMediaMime: string | undefined;
  if (mediaId) {
    const rec = getTradersMediaById(mediaId);
    if (!rec || (rec.ownerId !== traderId && !isAdmin)) {
      res.status(403).json({ error: 'Invalid or unauthorized mediaId.' });
      return;
    }
    resolvedMediaMime = rec.mimeType;
  }
  const validCategories = ['DISCUSSION', 'ANALYSIS', 'TRADE_IDEA', 'ANNOUNCEMENT'] as const;
  const requestedCat = validCategories.includes(req.body?.category) ? req.body.category : 'DISCUSSION';
  const postAsOfficial = Boolean(isAdmin && req.body?.isOfficialAdmin === true);
  const created = createTradersPost({
    authorId: traderId,
    isOfficialAdmin: postAsOfficial,
    category: postAsOfficial ? requestedCat : requestedCat === 'ANNOUNCEMENT' ? 'DISCUSSION' : requestedCat,
    title,
    text,
    imageUrl,
    mediaId,
    imageMimeType: resolvedMediaMime,
    pinned: Boolean(postAsOfficial && req.body?.pinned),
  });
  broadcastWs({ type: 'traders:post_created', payload: created });
  res.status(201).json({ post: created });
});

app.post('/api/traders/posts/:id/like', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  if (!isAdmin && isTraderSuspended(traderId).suspended) {
    res.status(403).json({ error: 'Account suspended by Administrator.' });
    return;
  }
  const vipMember = findVipMemberByIdentity(traderId);
  const perms = getEffectiveFeaturePermissions({ traderId, isAdmin, vipMember });
  if (perms.tradersLike.locked) {
    res.status(403).json({
      error: perms.tradersLike.reason || 'Liking posts in TRADERS is locked by Administrator.',
      lock: perms.tradersLike,
    });
    return;
  }
  const updated = toggleTradersPostLike(req.params.id, traderId);
  if (!updated) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  broadcastWs({ type: 'traders:post_updated', payload: updated });
  res.json({ post: updated });
});

app.post('/api/traders/posts/:id/comments', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  if (!isAdmin && isTraderSuspended(traderId).suspended) {
    res.status(403).json({ error: 'Account suspended by Administrator.' });
    return;
  }
  const vipMember = findVipMemberByIdentity(traderId);
  const perms = getEffectiveFeaturePermissions({ traderId, isAdmin, vipMember });
  if (perms.tradersComment.locked) {
    res.status(403).json({
      error: perms.tradersComment.reason || 'Commenting in TRADERS is locked by Administrator.',
      lock: perms.tradersComment,
    });
    return;
  }
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) {
    res.status(400).json({ error: 'Comment text is required.' });
    return;
  }
  const result = addTradersPostComment({
    postId: req.params.id,
    authorId: traderId,
    isOfficialAdmin: Boolean(isAdmin && req.body?.isOfficialAdmin),
    text,
  });
  if (!result) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  broadcastWs({ type: 'traders:post_updated', payload: result.post });
  res.status(201).json({ post: result.post, comment: result.comment });
});

app.delete('/api/traders/posts/:id', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const isAdmin = req.session!.role === 'ADMIN';
  const existing = getTradersPostById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (!isAdmin && existing.authorId !== traderId) {
    res.status(403).json({ error: 'Only the post author or Administrator can delete this post.' });
    return;
  }
  const removed = deleteTradersPost(existing.id);
  if (removed?.imageUrl) safeDeleteUploadFile(removed.imageUrl);
  if (removed?.mediaId) deleteTradersMediaById(removed.mediaId);
  addAuditLog(
    isAdmin ? (req.session!.adminUserId || 'ADMIN') : getOrAssignAhUid(traderId),
    isAdmin && existing.authorId !== traderId ? 'ADMIN_TRADERS_POST_DELETED' : 'USER_TRADERS_POST_DELETED',
    existing.authorUid,
    `Deleted post ${existing.id}`,
    {
      ...(isAdmin ? { adminUserId: req.session!.adminUserId || 'ADMIN' } : {}),
      targetUserUid: existing.authorUid,
      targetObjectId: existing.id,
      previousSetting: existing.text.slice(0, 120),
      newSetting: 'DELETED',
    }
  );
  broadcastWs({ type: 'traders:post_deleted', payload: { postId: existing.id, authorId: existing.authorId } });
  res.json({ ok: true, postId: existing.id });
});

app.get('/api/notifications/me', requireSession, (req: AuthedRequest, res) => {
  res.json({ notifications: listNotificationsForUser(req.session!.sub) });
});

app.post('/api/notifications/read-all', requireSession, (req: AuthedRequest, res) => {
  const updatedCount = markAllNotificationsReadForUser(req.session!.sub);
  res.json({ ok: true, updatedCount });
});

app.delete('/api/notifications/clear', requireSession, (req: AuthedRequest, res) => {
  const removedCount = clearNotificationsForUser(req.session!.sub);
  res.json({ ok: true, removedCount });
});

app.post('/api/notifications/:id/read', requireSession, (req: AuthedRequest, res) => {
  const updated = markNotificationRead(req.params.id, req.session!.sub);
  if (!updated) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ notification: updated });
});

app.post('/api/notifications/:id/click', requireSession, (req: AuthedRequest, res) => {
  const updated = markNotificationClicked(req.params.id, req.session!.sub);
  if (!updated) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ notification: updated, deepLinkUrl: updated.deepLinkUrl || '/?tab=vip' });
});

app.post('/api/backtest/run', requireSession, async (req: AuthedRequest, res) => {
  try {
    const b = req.body || {};
    const symbol = resolveMarketSymbol(String(b.symbol || 'EURUSD'));
    const normTf = normalizeTimeframeLabel(String(b.timeframe || '1H'));
    const timeframe = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
    const startDate = String(b.startDate || '').slice(0, 10);
    const endDate = String(b.endDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      res.status(400).json({ error: 'Valid YYYY-MM-DD start and end dates are required.' });
      return;
    }
    const inst = getEffectiveInstruments().find((i) => i.symbol === symbol) || INSTRUMENTS.find((i) => i.symbol === symbol);
    const validAssetClasses = new Set(['FOREX', 'CRYPTO', 'GOLD', 'INDEX']);
    const requestedAssetClass = String(b.assetClass || '').toUpperCase();
    const assetClass = (validAssetClasses.has(requestedAssetClass) ? requestedAssetClass : inst?.category || 'FOREX') as BacktestConfig['assetClass'];

    const config: BacktestConfig = {
      assetClass,
      symbol,
      timeframe,
      startDate,
      endDate,
      strategyId: b.strategyId === 'CUSTOM_USER_STRATEGY' ? 'CUSTOM_USER_STRATEGY' : 'AH_AI_INSTITUTIONAL',
      initialCapital: Number(b.initialCapital) || 10000,
      riskPerTradePct: Number(b.riskPerTradePct) || 1,
      spreadPipsOrBps: Number(b.spreadPipsOrBps ?? 1.2),
      commissionPerLotOrPct: Number(b.commissionPerLotOrPct ?? 7),
      slippagePipsOrBps: Number(b.slippagePipsOrBps ?? 0.3),
      partialTpEnabled: b.partialTpEnabled !== false,
      moveSlToBeOnTp1: b.moveSlToBeOnTp1 !== false,
    };

    const result = await runBacktestSimulation(config);
    addAuditLog(
      req.session?.sub || 'TRADER',
      'BACKTEST_RUN',
      `${symbol} ${timeframe}`,
      `${startDate}..${endDate} | Trades=${result.metrics.totalTrades} | Net=${result.metrics.netPnlUsd}`
    );
    res.json({ result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Backtesting simulation failed';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/backtest/history', requireSession, (_req, res) => {
  res.json({ history: listBacktestHistory() });
});

app.get('/api/backtest/:id', requireSession, (req, res) => {
  const result = getBacktestResultById(req.params.id);
  if (!result) {
    res.status(404).json({ error: 'Backtest run not found.' });
    return;
  }
  res.json({ result });
});

app.delete('/api/backtest/:id', requireSession, (req, res) => {
  const ok = deleteBacktestResult(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Backtest run not found.' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/paper/state', requireSession, (_req, res) => {
  res.json({ state: getPaperAccountState() });
});

app.put('/api/paper/config', requireSession, (req, res) => {
  const state = updatePaperConfig(req.body || {});
  broadcastWs({ type: 'paper:updated', payload: state });
  res.json({ state });
});

app.post('/api/paper/reset', requireSession, (req, res) => {
  const startingBalanceUsd = req.body?.startingBalanceUsd !== undefined ? Number(req.body.startingBalanceUsd) : undefined;
  const state = resetPaperAccount(startingBalanceUsd);
  broadcastWs({ type: 'paper:updated', payload: state });
  res.json({ state });
});

app.post('/api/paper/order', requireSession, async (req, res) => {
  try {
    const b = req.body || {};
    const direction = b.direction === 'SHORT' ? 'SHORT' : b.direction === 'LONG' ? 'LONG' : null;
    if (!b.symbol || !direction) {
      res.status(400).json({ error: 'Symbol and direction (LONG or SHORT) are required.' });
      return;
    }
    const { state, position } = await placeManualPaperOrder({
      symbol: resolveMarketSymbol(String(b.symbol)),
      direction,
      timeframe: ((() => {
        const norm = normalizeTimeframeLabel(String(b.timeframe || '1H'));
        return norm && isValidRuntimeTimeframe(norm) ? norm : '1H';
      })()) as Timeframe,
      orderSize: b.orderSize !== undefined && Number(b.orderSize) > 0 ? Number(b.orderSize) : undefined,
      riskPct: b.riskPct !== undefined ? Number(b.riskPct) : undefined,
      leverage: b.leverage !== undefined ? Number(b.leverage) : undefined,
      stopLoss: b.stopLoss !== undefined && Number(b.stopLoss) > 0 ? Number(b.stopLoss) : undefined,
      tp1: b.tp1 !== undefined && Number(b.tp1) > 0 ? Number(b.tp1) : undefined,
      tp2: b.tp2 !== undefined && Number(b.tp2) > 0 ? Number(b.tp2) : undefined,
      tp3: b.tp3 !== undefined && Number(b.tp3) > 0 ? Number(b.tp3) : undefined,
      entryReason: typeof b.entryReason === 'string' ? b.entryReason : undefined,
    });
    broadcastWs({ type: 'paper:updated', payload: state });
    res.status(201).json({ state, position });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to open virtual paper position';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/paper/execute-signal', requireSession, async (req, res) => {
  try {
    const signalId = typeof req.body?.signalId === 'string' ? req.body.signalId : '';
    const signal = signalId ? getSignalById(signalId) : req.body?.signal;
    if (!signal || !signal.symbol) {
      res.status(404).json({ error: 'Signal not found for virtual paper execution.' });
      return;
    }
    const result = await executeSignalAsPaperTrade(signal, 'AI_MANUAL_IMPORT');
    if (result.skippedReason) {
      res.status(400).json({ error: result.skippedReason, state: result.state });
      return;
    }
    broadcastWs({ type: 'paper:updated', payload: result.state });
    res.status(201).json({ state: result.state, position: result.position });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to paper-execute AI signal';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/paper/positions/:id/close', requireSession, async (req, res) => {
  try {
    const { state, closedTrade } = await closePaperPosition(req.params.id);
    saveSelfAuditSnapshot(generateSelfAuditReport());
    broadcastWs({ type: 'paper:updated', payload: state });
    res.json({ state, closedTrade });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to close virtual paper position';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/paper/positions/:id', requireSession, (req, res) => {
  try {
    const state = modifyPaperPosition(req.params.id, {
      stopLoss: req.body?.stopLoss !== undefined ? Number(req.body.stopLoss) : undefined,
      tp1: req.body?.tp1 !== undefined ? Number(req.body.tp1) : undefined,
      tp2: req.body?.tp2 !== undefined ? Number(req.body.tp2) : undefined,
      tp3: req.body?.tp3 !== undefined ? Number(req.body.tp3) : undefined,
    });
    broadcastWs({ type: 'paper:updated', payload: state });
    res.json({ state });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update virtual paper position';
    res.status(400).json({ error: msg });
  }
});

// Legacy Admin Console Endpoints (RBAC-aware & preserved)
app.get('/api/admin/overview', requireAdminPermission('overview.view'), (_req, res) => {
  const aiHealth = getAiHealthSummary();
  const secretStatus = getGeminiSecretStatus();
  res.json({
    settings: getAdminSettings(),
    members: listVipMembers(),
    signals: listSignals(),
    messages: listVipMessages(),
    auditLogs: listAuditLogs(),
    geminiConfigured: secretStatus.geminiKeyPresent,
    aiHealth,
    health: {
      uptimeSec: Math.floor(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      wsClients: wsClients.size,
      geminiConfigured: secretStatus.geminiKeyPresent,
      geminiVerified: aiHealth.verifiedConnected,
      aiDiagnostics: secretStatus,
      exness: getExnessIntegrationStatus(),
      timestamp: new Date().toISOString(),
    },
  });
});

app.patch('/api/admin/settings', requireAdminPermission('ai.manage'), (req: AuthedRequest, res) => {
  const updated = updateAdminSettings(req.body || {});
  addAuditLog(req.session!.sub, 'ADMIN_SETTINGS_UPDATE', 'system', JSON.stringify(req.body || {}));
  res.json({ settings: updated });
});

app.post('/api/admin/ai-providers', requireAdminPermission('ai.manage'), (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  let protocol: 'openai' | 'anthropic' | 'gemini' = ['openai', 'anthropic', 'gemini'].includes(req.body?.protocol)
    ? req.body.protocol
    : 'openai';
  const baseUrl = typeof req.body?.baseUrl === 'string' ? req.body.baseUrl.trim() : '';
  const modelId = typeof req.body?.modelId === 'string' ? req.body.modelId.trim() : '';
  const apiKey =
    typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim().replace(/^['"]|['"]$/g, '') : '';
  const activate = req.body?.activate !== false;
  if (!name || !modelId || !apiKey) {
    res.status(400).json({ error: 'Provider name, model ID, and API key are required.' });
    return;
  }
  if (protocol === 'openai' && !baseUrl) {
    if (/^gemini/i.test(modelId) || /^(AIza|AQ\.Ab8)/i.test(apiKey)) {
      protocol = 'gemini';
    } else if (/^claude/i.test(modelId) || /^sk-ant-/i.test(apiKey)) {
      protocol = 'anthropic';
    }
  }
  const created = addCustomAiProvider({ name, protocol, baseUrl, modelId, apiKey, activate });
  addAuditLog(req.session!.sub, 'CUSTOM_AI_ADDED', created.name, `Added ${created.protocol} (${created.modelId})`);
  res.status(201).json({ provider: created, settings: getAdminSettings() });
});

app.post('/api/admin/ai/test-builtin', requireAdminPermission('ai.manage'), async (req: AuthedRequest, res) => {
  const model = typeof req.body?.model === 'string' ? req.body.model.trim() : undefined;
  const result = await testBuiltinGeminiConnection(model);
  addAuditLog(
    req.session!.sub,
    result.ok ? 'GEMINI_BUILTIN_TEST_OK' : 'GEMINI_BUILTIN_TEST_FAILED',
    result.model,
    result.message.slice(0, 180)
  );
  res.json(result);
});

app.post('/api/admin/ai-providers/:id/test', requireAdminPermission('ai.manage'), async (req, res) => {
  const provider = getCustomAiProviderById(req.params.id);
  if (!provider) {
    res.status(404).json({ error: 'AI engine not found.' });
    return;
  }
  try {
    const result = await testCustomAiProvider(provider);
    res.json(result);
  } catch (err) {
    const status = typeof (err as { statusCode?: number })?.statusCode === 'number' ? (err as { statusCode: number }).statusCode : 502;
    const msg = err instanceof Error ? err.message : 'Custom AI connection test failed';
    res.status(status).json({ error: msg });
  }
});

// =========================================================================
// GLOBAL SHARED VOICE MEETING ROOM ROUTES
// =========================================================================

app.get('/api/meeting/status', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const member = findVipMemberByIdentity(traderId);
  const ahUid = getOrAssignAhUid(traderId);
  const access = evaluateMeetingUserAccess({
    traderId,
    ahUid,
    isAdmin: req.session!.role === 'ADMIN',
    vipMember: member,
  });
  res.json({
    meeting: getPublicMeetingState(),
    access,
    iceConfig: getMeetingIceConfig(),
    serverTimeMs: Date.now(),
  });
});

app.get('/api/meeting/ice-config', requireSession, (_req, res) => {
  res.json(getMeetingIceConfig());
});

app.post('/api/meeting/start', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const member = findVipMemberByIdentity(traderId);
  const profile = getUserProfile(traderId);
  const result = startGlobalMeeting({
    traderId,
    ahUid: profile.ahUid,
    displayName: profile.displayName || req.session!.displayName,
    avatarUrl: profile.avatarUrl,
    isAdmin: req.session!.role === 'ADMIN',
    vipMember: member,
    title: typeof req.body?.title === 'string' ? req.body.title : undefined,
    password: typeof req.body?.password === 'string' ? req.body.password : undefined,
    joinAsParticipant: req.body?.joinAsParticipant !== false,
  });
  if (!result.ok) {
    res.status(result.statusCode).json({ error: result.error, meeting: result.state });
    return;
  }
  addAuditLog(traderId, 'MEETING_STARTED', result.state.meetingId || 'MEETING', `${profile.ahUid} (${profile.displayName})`);
  broadcastWs({ type: 'meeting:state', payload: result.state });
  res.status(result.statusCode).json({ meeting: result.state, iceConfig: getMeetingIceConfig() });
});

app.post('/api/meeting/join', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const member = findVipMemberByIdentity(traderId);
  const profile = getUserProfile(traderId);
  const result = joinGlobalMeeting({
    traderId,
    ahUid: profile.ahUid,
    displayName: profile.displayName || req.session!.displayName,
    avatarUrl: profile.avatarUrl,
    isAdmin: req.session!.role === 'ADMIN',
    vipMember: member,
    password: typeof req.body?.password === 'string' ? req.body.password : undefined,
    micState: req.body?.micState === 'MIC_ON' ? 'MIC_ON' : 'MIC_MUTED',
    connectionStatus: 'CONNECTING',
  });
  if (!result.ok) {
    res.status(result.statusCode).json({ error: result.error, meeting: result.state });
    return;
  }
  broadcastWs({ type: 'meeting:state', payload: result.state });
  res.json({ meeting: result.state, iceConfig: getMeetingIceConfig() });
});

app.post('/api/meeting/leave', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const resLeave = leaveGlobalMeeting(traderId, 'Participant left meeting');
  if (resLeave.left) {
    broadcastWs({ type: 'meeting:state', payload: resLeave.state });
  }
  res.json({ ok: true, ended: resLeave.ended, meeting: resLeave.state });
});

app.post('/api/meeting/end', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const profile = getUserProfile(traderId);
  const result = endGlobalMeeting({
    traderId,
    ahUid: profile.ahUid,
    displayName: profile.displayName || req.session!.displayName,
    isAdmin: req.session!.role === 'ADMIN',
    reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
  });
  if (!result.ok) {
    res.status(result.statusCode).json({ error: result.error, meeting: result.state });
    return;
  }
  addAuditLog(traderId, 'MEETING_ENDED', profile.ahUid, `Meeting ended by ${profile.displayName}`);
  broadcastWs({ type: 'meeting:ended', payload: { endedByUid: profile.ahUid, endedByName: profile.displayName } });
  broadcastWs({ type: 'meeting:state', payload: result.state });
  res.json({ ok: true, meeting: result.state });
});

app.post('/api/meeting/mic', requireSession, (req: AuthedRequest, res) => {
  const traderId = req.session!.sub;
  const upd = updateMeetingParticipantState({
    traderId,
    micState: req.body?.micState === 'MIC_ON' ? 'MIC_ON' : 'MIC_MUTED',
    ...(req.body?.connectionStatus &&
    ['CONNECTING', 'CONNECTED', 'RECONNECTING', 'DISCONNECTED'].includes(req.body.connectionStatus)
      ? { connectionStatus: req.body.connectionStatus }
      : {}),
    ...(typeof req.body?.speaking === 'boolean' ? { speaking: req.body.speaking } : {}),
  });
  if (!upd.updated) {
    res.status(404).json({ error: 'Not currently an active meeting participant.' });
    return;
  }
  broadcastWs({ type: 'meeting:state', payload: upd.state });
  res.json({ meeting: upd.state });
});

app.post('/api/admin/ai-providers/:id/activate', requireAdminPermission('ai.manage'), (req: AuthedRequest, res) => {
  const targetId = req.params.id === 'builtin-gemini' ? null : req.params.id;
  const ok = setActiveCustomAiProvider(targetId);
  if (!ok) {
    res.status(404).json({ error: 'AI engine not found.' });
    return;
  }
  addAuditLog(
    req.session!.sub,
    'CUSTOM_AI_ACTIVATED',
    targetId || 'builtin-gemini',
    targetId ? 'Switched active AI engine' : 'Restored Built-in Gemini AI'
  );
  res.json({ settings: getAdminSettings() });
});

app.delete('/api/admin/ai-providers/:id', requireAdminPermission('ai.manage'), (req: AuthedRequest, res) => {
  const ok = deleteCustomAiProvider(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'AI engine not found.' });
    return;
  }
  addAuditLog(req.session!.sub, 'CUSTOM_AI_DELETED', req.params.id, 'Removed custom AI engine');
  res.json({ settings: getAdminSettings() });
});

app.post('/api/admin/pin', requireAdminPermission('security.manage'), (req: AuthedRequest, res) => {
  const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
  if (!/^\d{4,12}$/.test(newPin)) {
    res.status(400).json({ error: 'PIN must be 4 to 12 numeric digits.' });
    return;
  }
  updateAccessPin(newPin);
  addAuditLog(req.session!.sub, 'PIN_UPDATED', 'access_pin', 'Platform access PIN rotated by admin');
  res.json({ ok: true, pinConfiguredAt: getAdminSettings().pinConfiguredAt });
});

app.patch('/api/admin/members/:id', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
  const updated = updateVipMember(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }
  addAuditLog(req.session!.sub, 'VIP_MEMBER_UPDATE', req.params.id, JSON.stringify(req.body || {}));
  broadcastWs({ type: 'vip:member_updated', payload: updated });
  res.json({ member: updated });
});

app.post('/api/admin/members', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
  const id = String(req.body?.id || `vip-${crypto.randomUUID().slice(0, 8)}`);
  const displayName = String(req.body?.displayName || 'VIP Trader').slice(0, 80);
  const email = typeof req.body?.email === 'string' ? req.body.email.slice(0, 160) : undefined;
  const plan = ['FREE', 'MONTHLY_VIP', 'QUARTERLY_VIP', 'LIFETIME_VIP'].includes(req.body?.plan)
    ? req.body.plan
    : 'MONTHLY_VIP';
  const m = getOrCreateVipMember(id, displayName, email);
  const updated = updateVipMember(m.id, {
    plan,
    status: 'active',
    expiresAt: plan === 'LIFETIME_VIP' ? undefined : new Date(Date.now() + 30 * 86400_000).toISOString(),
  });
  addAuditLog(req.session!.sub, 'VIP_MEMBER_ADDED', id, `Added ${displayName} (${plan})`);
  res.status(201).json({ member: updated });
});

app.delete('/api/admin/members/:id', requireAdminPermission('users.manage'), (req: AuthedRequest, res) => {
  const ok = removeVipMember(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }
  addAuditLog(req.session!.sub, 'VIP_MEMBER_REMOVED', req.params.id, 'Removed from VIP list');
  res.json({ ok: true });
});

app.delete('/api/admin/vip/messages/:id', requireAdminPermission('comms.manage'), (req: AuthedRequest, res) => {
  const ok = deleteVipMessage(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  addAuditLog(req.session!.sub, 'VIP_MESSAGE_DELETED', req.params.id, 'Message deleted by admin');
  broadcastWs({ type: 'vip:deleted', payload: { id: req.params.id } });
  res.json({ ok: true });
});

// Master Admin Control Center routes (34 Modules, Payments, RBAC, LOCK AH, Markets, Security, Backups)
const server = http.createServer(app);
server.keepAliveTimeout = 75_000;
server.headersTimeout = 76_000;
server.requestTimeout = 120_000;
server.setTimeout(0);

server.on('error', (err) => {
  console.error('[AH TRADING] HTTP server error:', err?.message || err);
  pushDiagnosticLog('SERVER', 'ERROR', `HTTP server error: ${err?.message || err}`);
});

server.on('clientError', (_err, socket) => {
  if (socket.writable) {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  } else {
    socket.destroy();
  }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
const wsClients = new Map<WebSocket, ReturnType<typeof verifySessionToken> & object>();
const wsMissedHeartbeats = new WeakMap<WebSocket, number>();

wss.on('error', (err) => {
  console.error('[AH TRADING] WebSocketServer error:', err?.message || err);
});

server.on('upgrade', (request, socket, head) => {
  socket.on('error', () => {
    try {
      socket.destroy();
    } catch {
      // ignore
    }
  });
  try {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
      return;
    }
    if (socket.writable) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    } else {
      socket.destroy();
    }
  } catch {
    try {
      socket.destroy();
    } catch {
      // ignore
    }
  }
});

const clientSubscriptions = new Map<WebSocket, { symbol: string; timeframe: Timeframe }>();

function safeWsSend(client: WebSocket, msg: string): void {
  if (client.readyState !== WebSocket.OPEN) return;
  try {
    client.send(msg);
  } catch {
    // ignore closed frame races
  }
}

const PRIVATE_EVENT = /^(signal|journal|alert|paper|strategy|sentiment):/;

function broadcastWs(event: unknown): void {
  const { type = '', payload } = event as { type?: string; payload?: { ownerId?: string } | null };
  // Personal records go only to their owner. A deletion notice carries just an id.
  if (PRIVATE_EVENT.test(type) && type !== 'signal:deleted') {
    const owner = payload?.ownerId || currentOwner();
    if (owner) sendWsToTrader(owner, event);
    return;
  }
  const msg = JSON.stringify(event);
  for (const [client] of wsClients) {
    safeWsSend(client, msg);
  }
}

function broadcastAdminWs(event: unknown): void {
  const msg = JSON.stringify(event);
  for (const [client, sess] of wsClients) {
    if (sess.role === 'ADMIN') {
      safeWsSend(client, msg);
    }
  }
}

registerAdminCenterRoutes(app, {
  broadcastWs,
  broadcastAdminWs,
  getWsClientCount: () => wsClients.size,
});

function broadcastTickToSubscribers(tick: MarketTick): void {
  const msg = JSON.stringify({ type: 'market:tick', payload: tick });
  for (const [client] of wsClients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    const sub = clientSubscriptions.get(client);
    if (!sub || sub.symbol === tick.symbol) {
      safeWsSend(client, msg);
    }
  }
}

function broadcastCandleToSubscribers(update: LiveCandleUpdate): void {
  const msg = JSON.stringify({
    type: 'market:candle',
    payload: {
      symbol: update.symbol,
      timeframe: update.timeframe,
      candle: update.candle,
      serverTimeMs: Date.now(),
    },
  });
  for (const [client] of wsClients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    const sub = clientSubscriptions.get(client);
    if (sub && sub.symbol === update.symbol && sub.timeframe === update.timeframe) {
      safeWsSend(client, msg);
    }
  }
}

const lastPaperTickBroadcastMs = new Map<string, number>();
function sendWsToTrader(traderId: string, event: unknown): void {
  const msg = JSON.stringify(event);
  for (const [client, sess] of wsClients) {
    if (sess.sub === traderId && client.readyState === WebSocket.OPEN) {
      safeWsSend(client, msg);
    }
  }
}

function cleanupMeetingForDisconnectedSession(traderId: string): void {
  const hasOtherWs = Array.from(wsClients.values()).some((s) => s.sub === traderId);
  if (!hasOtherWs && isParticipantInMeeting(traderId)) {
    const res = leaveGlobalMeeting(traderId, 'WebSocket connection closed');
    if (res.left) {
      broadcastWs({ type: 'meeting:state', payload: res.state });
    }
  }
}

function evaluatePaperTickAndBroadcast(tick: MarketTick): void {
  for (const owner of listPaperOwners()) {
    runAsOwner(owner, () => {
      const res = processPaperMarketTick(tick);
      if (!res.changed) return;
      if (res.closedTrades.length > 0) {
        saveSelfAuditSnapshot(generateSelfAuditReport());
      }
      const now = Date.now();
      if (res.closedTrades.length > 0 || now - (lastPaperTickBroadcastMs.get(owner) || 0) >= 1000) {
        lastPaperTickBroadcastMs.set(owner, now);
        broadcastWs({ type: 'paper:updated', payload: res.state });
      }
    });
  }
}

startBinanceTickStream((tick) => {
  broadcastTickToSubscribers(tick);
  evaluatePaperTickAndBroadcast(tick);
});

const lastObservedBarTime = new Map<string, number>();
startOandaRealtimeStream(
  (tick) => {
    broadcastTickToSubscribers(tick);
    evaluatePaperTickAndBroadcast(tick);
  },
  (candleUpdate) => {
    const key = `${candleUpdate.symbol}:${candleUpdate.timeframe}`;
    const prevTime = lastObservedBarTime.get(key);
    lastObservedBarTime.set(key, candleUpdate.candle.time);
    if (prevTime !== undefined && candleUpdate.candle.time > prevTime) {
      void evaluateWaitingCandleSignals(candleUpdate.symbol, candleUpdate.timeframe);
    }
    broadcastCandleToSubscribers({ ...candleUpdate, serverTimeMs: Date.now() });
  }
);

const wsHeartbeatTimer = setInterval(() => {
  for (const [client, sess] of wsClients) {
    const missed = wsMissedHeartbeats.get(client) ?? 0;
    if (missed >= 3) {
      wsClients.delete(client);
      clientSubscriptions.delete(client);
      cleanupMeetingForDisconnectedSession(sess.sub);
      try {
        client.terminate();
      } catch {
        // ignore
      }
      continue;
    }
    wsMissedHeartbeats.set(client, missed + 1);
    try {
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    } catch {
      // ignore
    }
  }
}, 25_000);

wss.on('connection', (ws, req) => {
  ws.on('error', () => {
    const sess = wsClients.get(ws);
    wsClients.delete(ws);
    clientSubscriptions.delete(ws);
    if (sess) cleanupMeetingForDisconnectedSession(sess.sub);
    try {
      ws.terminate();
    } catch {
      // ignore
    }
  });

  const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
  const token = url.searchParams.get('token') || '';
  const session = verifySessionToken(token);
  if (!session) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  wsMissedHeartbeats.set(ws, 0);
  ws.on('pong', () => {
    wsMissedHeartbeats.set(ws, 0);
  });

  wsClients.set(ws, session);
  const member = findVipMemberByIdentity(session.sub);
  safeWsSend(
    ws,
    JSON.stringify({
      type: 'vip:init',
      payload: {
        messages: listVipMessages(),
        member,
        meeting: getPublicMeetingState(),
        onlineCount: wsClients.size,
        serverTimeMs: Date.now(),
      },
    })
  );
  broadcastWs({ type: 'vip:presence', payload: { onlineCount: wsClients.size } });

  ws.on('message', (raw) => {
    wsMissedHeartbeats.set(ws, 0);
    try {
      const data = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      if (data.type === 'ping') {
        safeWsSend(ws, JSON.stringify({ type: 'pong', payload: { serverTimeMs: Date.now() } }));
        return;
      }
      const curSession = wsClients.get(ws);
      if (!curSession) return;
      const curMember = findVipMemberByIdentity(curSession.sub);

      if (data.type === 'market:subscribe') {
        const sym = resolveMarketSymbol(String(data.payload?.symbol || 'XAUUSD'));
        const rawTf = String(data.payload?.timeframe || '1H');
        const normTf = normalizeTimeframeLabel(rawTf);
        const tf = (normTf && isValidRuntimeTimeframe(normTf) ? normTf : '1H') as Timeframe;
        clientSubscriptions.set(ws, { symbol: sym, timeframe: tf });

        const cachedTick = getLatestCachedTick(sym);
        if (cachedTick && Date.now() - Date.parse(cachedTick.timestamp) < 5000 && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'market:tick', payload: cachedTick }));
        } else {
          getFreshLiveTick(sym)
            .then((tick) => {
              if (tick && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'market:tick', payload: tick }));
              }
            })
            .catch(() => undefined);
        }

        if (OANDA_TV_SYMBOL_MAP[sym]) {
          getOandaLiveCandles(sym, tf)
            .then((res) => {
              const latestBar = res.candles[res.candles.length - 1];
              if (latestBar && ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'market:candle',
                    payload: { symbol: sym, timeframe: tf, candle: latestBar, serverTimeMs: Date.now() },
                  })
                );
              }
            })
            .catch(() => undefined);
        }
      } else if (data.type === 'vip:message') {
        if (curSession.role !== 'ADMIN') {
          if (curMember.status === 'blocked') {
            ws.send(JSON.stringify({ type: 'vip:error', payload: 'You are blocked from VIP Community.' }));
            return;
          }
          if (curMember.status === 'muted') {
            ws.send(JSON.stringify({ type: 'vip:error', payload: 'You are currently muted by Admin.' }));
            return;
          }
          if (curMember.status !== 'active') {
            ws.send(JSON.stringify({ type: 'vip:error', payload: 'Click Join VIP to unlock posting in VIP Community.' }));
            return;
          }
        }
        const text = String(data.payload?.text || '').trim().slice(0, 2000);
        const mediaUrl = typeof data.payload?.mediaUrl === 'string' ? data.payload.mediaUrl.slice(0, 500) : undefined;
        const mediaType =
          data.payload?.mediaType === 'image' || data.payload?.mediaType === 'video' ? data.payload.mediaType : 'none';
        if (!text && !mediaUrl) return;
        const msg = addVipMessage({
          senderId: curSession.sub,
          senderName: String(data.payload?.senderName || curMember.displayName).slice(0, 80),
          senderRole: curSession.role === 'ADMIN' ? 'ADMIN' : 'VIP',
          text,
          mediaUrl,
          mediaType,
          replyToId: typeof data.payload?.replyToId === 'string' ? data.payload.replyToId : undefined,
          replyPreview:
            typeof data.payload?.replyPreview === 'string' ? data.payload.replyPreview.slice(0, 120) : undefined,
        });
        broadcastWs({ type: 'vip:message', payload: msg });
      } else if (data.type === 'vip:react') {
        const messageId = String(data.payload?.messageId || '');
        const emoji = String(data.payload?.emoji || '').slice(0, 8);
        if (!messageId || !emoji) return;
        const updated = toggleVipReaction(messageId, emoji, curSession.sub);
        if (updated) broadcastWs({ type: 'vip:updated', payload: updated });
      } else if (data.type === 'vip:pin') {
        if (curSession.role !== 'ADMIN') return;
        const messageId = String(data.payload?.messageId || '');
        const updated = toggleVipPin(messageId);
        if (updated) broadcastWs({ type: 'vip:updated', payload: updated });
      } else if (data.type === 'vip:delete') {
        if (curSession.role !== 'ADMIN') return;
        const messageId = String(data.payload?.messageId || '');
        if (deleteVipMessage(messageId)) broadcastWs({ type: 'vip:deleted', payload: { id: messageId } });
      } else if (data.type === 'meeting:join') {
        const profile = getUserProfile(curSession.sub);
        const res = joinGlobalMeeting({
          traderId: curSession.sub,
          ahUid: profile.ahUid,
          displayName: profile.displayName || curSession.displayName,
          avatarUrl: profile.avatarUrl,
          isAdmin: curSession.role === 'ADMIN',
          vipMember: curMember,
          password: typeof data.payload?.password === 'string' ? data.payload.password : undefined,
          connectionStatus: 'CONNECTED',
          micState: data.payload?.micState === 'MIC_ON' ? 'MIC_ON' : 'MIC_MUTED',
        });
        if (!res.ok) {
          safeWsSend(ws, JSON.stringify({ type: 'meeting:error', payload: { error: res.error } }));
          return;
        }
        broadcastWs({ type: 'meeting:state', payload: res.state });
      } else if (data.type === 'meeting:leave') {
        const res = leaveGlobalMeeting(curSession.sub, 'Participant exited room');
        if (res.left) broadcastWs({ type: 'meeting:state', payload: res.state });
      } else if (data.type === 'meeting:mic') {
        const upd = updateMeetingParticipantState({
          traderId: curSession.sub,
          ...(data.payload?.micState === 'MIC_ON' || data.payload?.micState === 'MIC_MUTED'
            ? { micState: data.payload.micState }
            : {}),
          ...(data.payload?.connectionStatus &&
          ['CONNECTING', 'CONNECTED', 'RECONNECTING', 'DISCONNECTED'].includes(String(data.payload.connectionStatus))
            ? {
                connectionStatus: data.payload.connectionStatus as
                  | 'CONNECTING'
                  | 'CONNECTED'
                  | 'RECONNECTING'
                  | 'DISCONNECTED',
              }
            : {}),
          ...(typeof data.payload?.speaking === 'boolean' ? { speaking: data.payload.speaking } : {}),
        });
        if (upd.updated) broadcastWs({ type: 'meeting:state', payload: upd.state });
      } else if (
        data.type === 'meeting:rtc_offer' ||
        data.type === 'meeting:rtc_answer' ||
        data.type === 'meeting:rtc_ice'
      ) {
        const targetTraderId = typeof data.payload?.targetTraderId === 'string' ? data.payload.targetTraderId : '';
        if (!targetTraderId || !isParticipantInMeeting(curSession.sub) || !isParticipantInMeeting(targetTraderId)) {
          return;
        }
        sendWsToTrader(targetTraderId, {
          type: data.type,
          payload: {
            ...data.payload,
            fromTraderId: curSession.sub,
          },
        });
      }
    } catch {
      // ignore malformed frames
    }
  });

  ws.on('close', () => {
    const sess = wsClients.get(ws);
    wsClients.delete(ws);
    clientSubscriptions.delete(ws);
    if (sess) cleanupMeetingForDisconnectedSession(sess.sub);
    broadcastWs({ type: 'vip:presence', payload: { onlineCount: wsClients.size } });
  });
});

let fallbackTickBusy = false;
setInterval(async () => {
  if (fallbackTickBusy || clientSubscriptions.size === 0 || isOandaWsConnected()) return;
  const nonCryptoSymbols = Array.from(new Set(Array.from(clientSubscriptions.values()).map((s) => s.symbol))).filter(
    (s) => !BINANCE_SYMBOL_MAP[s]
  );
  if (nonCryptoSymbols.length === 0) return;
  fallbackTickBusy = true;
  try {
    await Promise.allSettled(
      nonCryptoSymbols.slice(0, 6).map(async (sym) => {
        const cached = getLatestCachedTick(sym);
        if (cached && Date.now() - Date.parse(cached.timestamp) < 5000) return;
        const tick = await getFreshLiveTick(sym);
        if (tick) broadcastTickToSubscribers(tick);
      })
    );
  } finally {
    fallbackTickBusy = false;
  }
}, 5000);

let marketMonitorBusy = false;
setInterval(async () => {
  if (marketMonitorBusy) return;
  if (
    wsClients.size === 0 &&
    listSignals().length === 0 &&
    listPriceAlerts().length === 0 &&
    listPaperOwners().length === 0
  ) {
    return;
  }
  marketMonitorBusy = true;
  try {
    await evaluateWaitingCandleSignals();
    const quotes = await getAllMarketQuotes();
    for (const owner of listPaperOwners()) {
      runAsOwner(owner, () => {
        const paperQuoteRes = processPaperQuotes(quotes);
        if (!paperQuoteRes.changed) return;
        if (paperQuoteRes.closedTrades.length > 0) {
          saveSelfAuditSnapshot(generateSelfAuditReport());
        }
        broadcastWs({ type: 'paper:updated', payload: paperQuoteRes.state });
      });
    }
    if (wsClients.size > 0) {
      broadcastWs({ type: 'market:quotes', payload: { quotes, serverTimeMs: Date.now() } });
    }
    const quoteMap = new Map(quotes.map((q) => [q.symbol, q]));
    for (const sig of listSignals()) {
      if (
        sig.status === 'CLOSED' ||
        sig.status === 'INVALIDATED' ||
        sig.status === 'SL_HIT' ||
        sig.status === 'TP3_HIT'
      ) {
        continue;
      }
      const q = quoteMap.get(sig.symbol);
      if (q && q.price > 0) {
        const { nextStatus, management, changed, slApologyMessage } = evaluateSignalWithManagement(sig, q.price);
        if (changed) {
          const isFinal = nextStatus === 'SL_HIT' || nextStatus === 'TP3_HIT' || nextStatus === 'CLOSED';
          const updated = updateSignal(sig.id, {
            status: nextStatus,
            management,
            ...(slApologyMessage ? { slApologyMessage } : {}),
            ...(isFinal ? { outcomeLoggedAt: new Date().toISOString() } : {}),
          });
          if (updated) {
            syncSignalToAiJournal(updated, q.price);
            if (isFinal) saveSelfAuditSnapshot(generateSelfAuditReport());
            broadcastWs({ type: 'signal:updated', payload: updated });
          }
        }
      }
    }
    for (const alert of listPriceAlerts()) {
      if (alert.status !== 'ACTIVE') continue;
      const q = quoteMap.get(alert.symbol);
      if (q && q.price > 0) {
        const hit =
          (alert.condition === 'ABOVE' && q.price >= alert.targetPrice) ||
          (alert.condition === 'BELOW' && q.price <= alert.targetPrice);
        if (hit) {
          const updated = updatePriceAlert(alert.id, {
            status: 'TRIGGERED',
            triggeredAt: new Date().toISOString(),
          });
          if (updated) broadcastWs({ type: 'alert:triggered', payload: updated });
        }
      }
    }
  } catch {
    // non-fatal background monitor error
  } finally {
    marketMonitorBusy = false;
  }
}, 15_000);

app.get('/downloads/AH-TRADING-COMPLETE.zip', (_req, res) => {
  const candidates = [
    path.resolve(process.cwd(), 'AH_TRADING_WINDOWS', 'AH-TRADING-COMPLETE.zip'),
    path.resolve(process.cwd(), 'desktop', 'dist', 'AH-TRADING-COMPLETE.zip'),
  ];
  const zipPath = candidates.find((p) => fs.existsSync(p));
  if (!zipPath) {
    res.status(404).json({
      error: 'Complete Windows package AH-TRADING-COMPLETE.zip is not built yet. Run npm --prefix desktop run build:complete.',
    });
    return;
  }
  res.download(zipPath, 'AH-TRADING-COMPLETE.zip');
});

app.get('/downloads/AH-TRADING.zip', (_req, res) => {
  const candidates = [
    path.resolve(process.cwd(), 'AH_TRADING_WINDOWS', 'AH-TRADING.zip'),
    path.resolve(process.cwd(), 'desktop', 'dist', 'AH-TRADING.zip'),
  ];
  const zipPath = candidates.find((p) => fs.existsSync(p));
  if (!zipPath) {
    res.status(404).json({
      error: 'Portable Windows package AH-TRADING.zip is not built yet. Run npm --prefix desktop run build:win.',
    });
    return;
  }
  res.download(zipPath, 'AH-TRADING.zip');
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.path.startsWith('/api')) {
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    pushDiagnosticLog('SERVER', 'ERROR', `${req.method} ${req.path} -> ${msg}`);
    res.status(500).json({ error: msg });
    return;
  }
  next(err);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const devDistDir = path.resolve(process.cwd(), 'dev-dist');
    if (fs.existsSync(devDistDir)) {
      try {
        fs.rmSync(devDistDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        allowedHosts: true,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    if (style.parentNode) style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.get(['/admin', '/admin/*'], async (req, res, next) => {
      if (/\.\w+$/.test(req.path) || req.path.startsWith('/@')) {
        next();
        return;
      }
      try {
        const adminHtmlPath = path.resolve(process.cwd(), 'admin.html');
        const rawHtml = fs.readFileSync(adminHtmlPath, 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.env.AH_STATIC_DIR || path.resolve(process.cwd(), 'dist'));
    app.use(express.static(distDir));
    app.get(['/admin', '/admin/*'], (req, res, next) => {
      if (/\.\w+$/.test(req.path)) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'admin.html'));
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  for (const sig of [...listSignals()].reverse()) {
    syncSignalToAiJournal(sig);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AH TRADING server listening on http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      void warmCoreQuotesBackground().catch(() => undefined);
    }, 1500);
  });

  const gracefulShutdown = () => {
    clearInterval(wsHeartbeatTimer);
    flushStoreSync();
    flushAdminStoreSync();
    try {
      for (const [client] of wsClients) {
        client.close(1001, 'Server restarting');
      }
      wss.close();
    } catch {
      // ignore
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

startServer();
