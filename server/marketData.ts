import fs from 'fs';
import path from 'path';
import WebSocket from 'ws';
import type {
  Candle,
  EconomicEvent,
  FeedHealthState,
  FeedProviderStatusItem,
  FeedStatus,
  FeedTelemetryItem,
  MarketFeedHealthSummary,
  MarketInstrument,
  MarketQuote,
  MarketTick,
  Timeframe,
} from '../src/types/trading.ts';
import {
  getOandaLiveCandles,
  getOandaLiveQuote,
  isOandaWsConnected,
  OANDA_TV_SYMBOL_MAP,
} from './oandaRealtimeFeed.ts';
import { getMergedInstrumentsForRuntime, getProviderRuntimeCredentials } from './adminCenterStore.ts';
import { parseTimeframeToSeconds } from '../src/lib/timezones.ts';

export const INSTRUMENTS: MarketInstrument[] = [
  // OANDA Spot Metals (Zero COMEX cf1 futures offset)
  { symbol: 'XAUUSD', name: 'Gold / US Dollar (OANDA Spot)', category: 'GOLD', decimals: 2, contractSize: 100, pipSize: 0.1, providerLabel: 'OANDA:XAU_USD Spot' },
  { symbol: 'XAGUSD', name: 'Silver / US Dollar (OANDA Spot)', category: 'GOLD', decimals: 3, contractSize: 5000, pipSize: 0.01, providerLabel: 'OANDA:XAG_USD Spot' },

  // Major Forex Pairs (OANDA)
  { symbol: 'EURUSD', name: 'Euro / US Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:EUR_USD' },
  { symbol: 'GBPUSD', name: 'British Pound / US Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:GBP_USD' },
  { symbol: 'USDJPY', name: 'US Dollar / Japanese Yen', category: 'FOREX', decimals: 3, contractSize: 100000, pipSize: 0.01, providerLabel: 'OANDA:USD_JPY' },
  { symbol: 'USDCHF', name: 'US Dollar / Swiss Franc', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:USD_CHF' },
  { symbol: 'USDCAD', name: 'US Dollar / Canadian Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:USD_CAD' },
  { symbol: 'AUDUSD', name: 'Australian Dollar / US Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:AUD_USD' },
  { symbol: 'NZDUSD', name: 'New Zealand Dollar / US Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:NZD_USD (TNZDUSD)' },

  // Euro Crosses (OANDA)
  { symbol: 'EURGBP', name: 'Euro / British Pound', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:EUR_GBP' },
  { symbol: 'EURJPY', name: 'Euro / Japanese Yen', category: 'FOREX', decimals: 3, contractSize: 100000, pipSize: 0.01, providerLabel: 'OANDA:EUR_JPY' },
  { symbol: 'EURCHF', name: 'Euro / Swiss Franc', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:EUR_CHF' },
  { symbol: 'EURAUD', name: 'Euro / Australian Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:EUR_AUD' },
  { symbol: 'EURCAD', name: 'Euro / Canadian Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:EUR_CAD' },
  { symbol: 'EURNZD', name: 'Euro / New Zealand Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:EUR_NZD' },

  // Pound Crosses (OANDA)
  { symbol: 'GBPJPY', name: 'British Pound / Japanese Yen', category: 'FOREX', decimals: 3, contractSize: 100000, pipSize: 0.01, providerLabel: 'OANDA:GBP_JPY' },
  { symbol: 'GBPCHF', name: 'British Pound / Swiss Franc', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:GBP_CHF' },
  { symbol: 'GBPAUD', name: 'British Pound / Australian Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:GBP_AUD' },
  { symbol: 'GBPCAD', name: 'British Pound / Canadian Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:GBP_CAD' },
  { symbol: 'GBPNZD', name: 'British Pound / New Zealand Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:GBP_NZD' },

  // Yen, AUD, CAD, CHF, NZD Crosses (OANDA)
  { symbol: 'AUDJPY', name: 'Australian Dollar / Japanese Yen', category: 'FOREX', decimals: 3, contractSize: 100000, pipSize: 0.01, providerLabel: 'OANDA:AUD_JPY' },
  { symbol: 'AUDCAD', name: 'Australian Dollar / Canadian Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:AUD_CAD' },
  { symbol: 'AUDCHF', name: 'Australian Dollar / Swiss Franc', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:AUD_CHF' },
  { symbol: 'AUDNZD', name: 'Australian Dollar / New Zealand Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:AUD_NZD' },
  { symbol: 'CADJPY', name: 'Canadian Dollar / Japanese Yen', category: 'FOREX', decimals: 3, contractSize: 100000, pipSize: 0.01, providerLabel: 'OANDA:CAD_JPY' },
  { symbol: 'CADCHF', name: 'Canadian Dollar / Swiss Franc', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:CAD_CHF' },
  { symbol: 'CHFJPY', name: 'Swiss Franc / Japanese Yen', category: 'FOREX', decimals: 3, contractSize: 100000, pipSize: 0.01, providerLabel: 'OANDA:CHF_JPY' },
  { symbol: 'NZDJPY', name: 'New Zealand Dollar / Japanese Yen', category: 'FOREX', decimals: 3, contractSize: 100000, pipSize: 0.01, providerLabel: 'OANDA:NZD_JPY' },
  { symbol: 'NZDCAD', name: 'New Zealand Dollar / Canadian Dollar', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:NZD_CAD' },
  { symbol: 'NZDCHF', name: 'New Zealand Dollar / Swiss Franc', category: 'FOREX', decimals: 5, contractSize: 100000, pipSize: 0.0001, providerLabel: 'OANDA:NZD_CHF' },

  // Crypto (Binance Spot Live WS)
  { symbol: 'BTCUSD', name: 'Bitcoin / US Dollar', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 1, providerLabel: 'Binance Live WS (BTCUSDT)' },
  { symbol: 'ETHUSD', name: 'Ethereum / US Dollar', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 0.1, providerLabel: 'Binance Live WS (ETHUSDT)' },
  { symbol: 'SOLUSD', name: 'Solana / US Dollar', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 0.01, providerLabel: 'Binance Live WS (SOLUSDT)' },
  { symbol: 'XRPUSDT', name: 'XRP / Tether', category: 'CRYPTO', decimals: 4, contractSize: 1, pipSize: 0.0001, providerLabel: 'Binance Live WS (XRPUSDT)' },
  { symbol: 'BNBUSDT', name: 'BNB / Tether', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 0.01, providerLabel: 'Binance Live WS (BNBUSDT)' },
  { symbol: 'DOGEUSDT', name: 'Dogecoin / Tether', category: 'CRYPTO', decimals: 5, contractSize: 1, pipSize: 0.00001, providerLabel: 'Binance Live WS (DOGEUSDT)' },
  { symbol: 'HYPEUSDT', name: 'Hyperliquid / Tether', category: 'CRYPTO', decimals: 3, contractSize: 1, pipSize: 0.001, providerLabel: 'Binance Live WS (HYPEUSDT)' },
  { symbol: 'ZECUSDT', name: 'Zcash / Tether', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 0.01, providerLabel: 'Binance Live WS (ZECUSDT)' },
  { symbol: 'LINKUSDT', name: 'Chainlink / Tether', category: 'CRYPTO', decimals: 3, contractSize: 1, pipSize: 0.001, providerLabel: 'Binance Live WS (LINKUSDT)' },
  { symbol: 'SUIUSDT', name: 'Sui / Tether', category: 'CRYPTO', decimals: 4, contractSize: 1, pipSize: 0.0001, providerLabel: 'Binance Live WS (SUIUSDT)' },
  { symbol: 'ADAUSDT', name: 'Cardano / Tether', category: 'CRYPTO', decimals: 4, contractSize: 1, pipSize: 0.0001, providerLabel: 'Binance Live WS (ADAUSDT)' },
  { symbol: 'AVAXUSDT', name: 'Avalanche / Tether', category: 'CRYPTO', decimals: 3, contractSize: 1, pipSize: 0.001, providerLabel: 'Binance Live WS (AVAXUSDT)' },
  { symbol: 'PEPEUSDT', name: 'Pepe / Tether', category: 'CRYPTO', decimals: 8, contractSize: 1, pipSize: 0.00000001, providerLabel: 'Binance Live WS (PEPEUSDT)' },
  { symbol: 'NEARUSDT', name: 'NEAR Protocol / Tether', category: 'CRYPTO', decimals: 3, contractSize: 1, pipSize: 0.001, providerLabel: 'Binance Live WS (NEARUSDT)' },
  { symbol: 'TRXUSDT', name: 'TRON / Tether', category: 'CRYPTO', decimals: 5, contractSize: 1, pipSize: 0.00001, providerLabel: 'Binance Live WS (TRXUSDT)' },
  { symbol: 'LTCUSDT', name: 'Litecoin / Tether', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 0.01, providerLabel: 'Binance Live WS (LTCUSDT)' },
  { symbol: 'UNIUSDT', name: 'Uniswap / Tether', category: 'CRYPTO', decimals: 3, contractSize: 1, pipSize: 0.001, providerLabel: 'Binance Live WS (UNIUSDT)' },
  { symbol: 'AAVEUSD', name: 'Aave / US Dollar', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 0.01, providerLabel: 'Binance Live WS (AAVEUSDT)' },
  { symbol: 'TONUSDT', name: 'Toncoin / Tether', category: 'CRYPTO', decimals: 3, contractSize: 1, pipSize: 0.001, providerLabel: 'Binance Live WS (TONUSDT)' },
  { symbol: 'DOTUSDT', name: 'Polkadot / Tether', category: 'CRYPTO', decimals: 3, contractSize: 1, pipSize: 0.001, providerLabel: 'Binance Live WS (DOTUSDT)' },
  { symbol: 'BCHUSDT', name: 'Bitcoin Cash / Tether', category: 'CRYPTO', decimals: 2, contractSize: 1, pipSize: 0.01, providerLabel: 'Binance Live WS (BCHUSDT)' },

  // Indices, Commodities & Dollar Index
  { symbol: 'USOIL', name: 'WTI Crude Oil / USD', category: 'GOLD', decimals: 2, contractSize: 1000, pipSize: 0.01, providerLabel: 'OANDA:WTICO_USD / CL=F' },
  { symbol: 'DXY', name: 'US Dollar Index (DXY)', category: 'INDEX', decimals: 3, contractSize: 1000, pipSize: 0.01, providerLabel: 'ICE / TVC:DXY' },
  { symbol: 'US100', name: 'Nasdaq 100 (OANDA:NAS100_USD)', category: 'INDEX', decimals: 2, contractSize: 1, pipSize: 1, providerLabel: 'OANDA:NAS100_USD' },
  { symbol: 'US30', name: 'Dow Jones 30 (OANDA:US30_USD)', category: 'INDEX', decimals: 2, contractSize: 1, pipSize: 1, providerLabel: 'OANDA:US30_USD' },
  { symbol: 'NAS100', name: 'Nasdaq 100 Cash Index', category: 'INDEX', decimals: 2, contractSize: 1, pipSize: 1, providerLabel: 'OANDA:NAS100 Cash' },
];

export function getExnessIntegrationStatus(): { configured: boolean; message: string } {
  const oandaCreds = getProviderRuntimeCredentials('oanda_ws');
  const oandaToken = oandaCreds.apiKey;
  if (oandaToken) {
    return {
      configured: true,
      message: `OANDA v20 REST live feed configured (${oandaCreds.environment.toUpperCase()}) for all 28 Forex pairs, Spot Gold/Silver, and Indices.`,
    };
  }
  const token = process.env.EXNESS_API_TOKEN?.trim();
  const accountId = process.env.EXNESS_ACCOUNT_ID?.trim();
  if (token && accountId) {
    return {
      configured: true,
      message: `Authorized Exness credentials loaded (${accountId.slice(0, 4)}***) alongside OANDA FX Spot feed.`,
    };
  }
  if (isOandaWsConnected()) {
    return {
      configured: true,
      message: 'Real-time OANDA WebSocket stream active (Spot Gold/Silver, all 28 Forex pairs, NAS100 & US30) + Binance Live WS.',
    };
  }
  return {
    configured: false,
    message: 'Connecting to OANDA real-time stream (all 28 Forex pairs + Spot Gold/Silver), Binance Spot WS (Crypto), and Index feeds.',
  };
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const candleCache = new Map<string, CacheEntry<{ candles: Candle[]; source: string; timestamp: string; latencyMs: number; marketStatus: FeedStatus }>>();
const staleCandleCache = new Map<string, { candles: Candle[]; source: string; timestamp: string; latencyMs: number; marketStatus: FeedStatus }>();
const inflightCandleRequests = new Map<string, Promise<{ candles: Candle[]; source: string; timestamp: string; latencyMs: number; marketStatus: FeedStatus }>>();
const quoteCache = new Map<string, CacheEntry<MarketQuote>>();
const staleQuoteCache = new Map<string, MarketQuote>();
let inflightAllQuotes: Promise<MarketQuote[]> | null = null;
const spotPriceCache = new Map<string, CacheEntry<number>>();

interface InternalProviderState {
  id: string;
  name: string;
  assetScope: 'CRYPTO' | 'FOREX' | 'GOLD' | 'MACRO';
  status: 'CONNECTED' | 'RECONNECTING' | 'DEGRADED' | 'UNAVAILABLE';
  latencyMs: number | null;
  lastSuccessAt: string | null;
  lastError: string | null;
}

const providerStates = new Map<string, InternalProviderState>([
  ['binance_rest', { id: 'binance_rest', name: 'Binance Spot REST', assetScope: 'CRYPTO', status: 'RECONNECTING', latencyMs: null, lastSuccessAt: null, lastError: null }],
  ['binance_ws', { id: 'binance_ws', name: 'Binance Live WebSocket', assetScope: 'CRYPTO', status: 'RECONNECTING', latencyMs: null, lastSuccessAt: null, lastError: null }],
  ['oanda_ws', { id: 'oanda_ws', name: 'OANDA Real-Time Stream', assetScope: 'FOREX', status: 'RECONNECTING', latencyMs: null, lastSuccessAt: null, lastError: null }],
  ['yahoo_fallback', { id: 'yahoo_fallback', name: 'FX / Metals Spot Fallback', assetScope: 'GOLD', status: 'RECONNECTING', latencyMs: null, lastSuccessAt: null, lastError: null }],
  ['forexfactory_cal', { id: 'forexfactory_cal', name: 'ForexFactory Calendar', assetScope: 'MACRO', status: 'RECONNECTING', latencyMs: null, lastSuccessAt: null, lastError: null }],
]);

export function recordProviderResult(
  id: string,
  ok: boolean,
  latencyMs?: number | null,
  errorMsg?: string | null,
  statusOverride?: 'CONNECTED' | 'RECONNECTING' | 'DEGRADED' | 'UNAVAILABLE'
): void {
  const existing = providerStates.get(id);
  if (!existing) return;
  if (ok) {
    existing.status = statusOverride || 'CONNECTED';
    if (typeof latencyMs === 'number' && Number.isFinite(latencyMs)) {
      existing.latencyMs = Math.max(1, Math.round(latencyMs));
    }
    existing.lastSuccessAt = new Date().toISOString();
    existing.lastError = null;
  } else {
    existing.status = statusOverride || (existing.lastSuccessAt ? 'DEGRADED' : 'UNAVAILABLE');
    existing.lastError = errorMsg ? String(errorMsg).slice(0, 140) : 'Temporary upstream interruption';
  }
}

function mapProviderLabel(status: InternalProviderState['status'], neverSucceeded: boolean): FeedHealthState {
  if (status === 'CONNECTED') return 'Market Feed Connected';
  if (status === 'RECONNECTING') return neverSucceeded ? 'Connecting to Market Feed' : 'Reconnecting to Provider';
  if (status === 'DEGRADED') return 'Reconnecting to Provider';
  return 'Provider Temporarily Unavailable';
}

export function getMarketFeedHealth(): MarketFeedHealthSummary {
  const oandaUp = isOandaWsConnected();
  const oandaState = providerStates.get('oanda_ws');
  if (oandaState) {
    if (oandaUp) {
      oandaState.status = 'CONNECTED';
      oandaState.lastSuccessAt = oandaState.lastSuccessAt || new Date().toISOString();
      oandaState.lastError = null;
    } else if (oandaState.status === 'CONNECTED') {
      oandaState.status = 'RECONNECTING';
    }
  }

  const providers: FeedProviderStatusItem[] = Array.from(providerStates.values()).map((p) => ({
    id: p.id,
    name: p.name,
    assetScope: p.assetScope,
    status: p.status,
    label: mapProviderLabel(p.status, !p.lastSuccessAt),
    latencyMs: p.latencyMs,
    lastSuccessAt: p.lastSuccessAt,
    lastError: p.lastError,
  }));

  const connectedCount = providers.filter((p) => p.status === 'CONNECTED').length;
  let overallStatus: FeedHealthState = 'Connecting to Market Feed';
  if (connectedCount >= 2) {
    overallStatus = 'Market Feed Connected';
  } else if (connectedCount >= 1) {
    overallStatus = providers.some((p) => p.status === 'DEGRADED') ? 'Reconnecting to Provider' : 'Market Feed Connected';
  } else if (providers.some((p) => p.status === 'RECONNECTING')) {
    overallStatus = 'Connecting to Market Feed';
  } else {
    overallStatus = 'Provider Temporarily Unavailable';
  }

  return {
    overallStatus,
    connectedCount,
    totalCount: providers.length,
    providers,
    updatedAt: new Date().toISOString(),
  };
}

export function buildSymbolFeedTelemetry(params: {
  symbol: string;
  timeframe: Timeframe;
  primarySource: string;
  primaryTimestamp: string;
  primaryStatus: FeedStatus;
  primaryLatencyMs?: number;
  marketIntelAvailable?: boolean;
  marketIntelFreshness?: string;
  calendarCount?: number;
  sentimentAvailable?: boolean;
}): FeedTelemetryItem[] {
  const clean = resolveMarketSymbol(params.symbol);
  const inst = INSTRUMENTS.find((i) => i.symbol === clean);
  const isCrypto = inst?.category === 'CRYPTO' || Boolean(resolveDynamicBinancePair(clean));
  const oandaState = providerStates.get('oanda_ws');
  const binanceWsState = providerStates.get('binance_ws');
  const binanceRestState = providerStates.get('binance_rest');
  const yahooState = providerStates.get('yahoo_fallback');
  const calState = providerStates.get('forexfactory_cal');
  const oandaCreds = getProviderRuntimeCredentials('oanda_ws');
  const hasOandaToken = Boolean(oandaCreds.apiKey);
  const oandaUp = isOandaWsConnected();
  const oandaPair = OANDA_INSTRUMENT_MAP[clean] || clean;
  const binancePair = resolveDynamicBinancePair(clean) || clean;
  const yahooTicker = YAHOO_SYMBOL_MAP[clean] || clean;

  const items: FeedTelemetryItem[] = [];
  const primaryConn: FeedTelemetryItem['connectionStatus'] =
    params.primaryStatus === 'LIVE' ? 'CONNECTED' : params.primaryStatus === 'DELAYED' ? 'DELAYED' : 'DISCONNECTED';
  const primaryFresh: FeedTelemetryItem['freshness'] =
    params.primaryStatus === 'LIVE' ? 'LIVE' : params.primaryStatus === 'DELAYED' ? 'DELAYED' : 'UNAVAILABLE';

  items.push({
    providerName: params.primarySource,
    symbol: clean,
    mappedSymbol: isCrypto ? binancePair : oandaPair,
    connectionStatus: primaryConn,
    lastUpdateTime: params.primaryTimestamp || null,
    freshness: primaryFresh,
    latencyMs: params.primaryLatencyMs ?? null,
    availableTimeframes: [params.timeframe, '15m', '1H', '4H', '1D'],
    errorStatus: primaryConn === 'CONNECTED' ? null : `Primary OHLC status: ${params.primaryStatus}`,
  });

  if (isCrypto) {
    items.push({
      providerName: 'Binance Spot WebSocket',
      symbol: clean,
      mappedSymbol: binancePair,
      connectionStatus: binanceWsState?.status === 'CONNECTED' ? 'CONNECTED' : binanceWsState?.status === 'DEGRADED' ? 'DELAYED' : 'DISCONNECTED',
      lastUpdateTime: binanceWsState?.lastSuccessAt || null,
      freshness: binanceWsState?.status === 'CONNECTED' ? 'LIVE' : binanceWsState?.lastSuccessAt ? 'STALE' : 'UNAVAILABLE',
      latencyMs: binanceWsState?.latencyMs ?? null,
      availableTimeframes: ['1m', '5m', '15m', '1H', '4H', '1D'],
      errorStatus: binanceWsState?.lastError || (binanceWsState?.status === 'CONNECTED' ? null : 'WebSocket stream offline'),
    });
    if (!params.primarySource.toLowerCase().includes('binance')) {
      items.push({
        providerName: 'Binance Spot REST',
        symbol: clean,
        mappedSymbol: binancePair,
        connectionStatus: binanceRestState?.status === 'CONNECTED' ? 'CONNECTED' : 'DISCONNECTED',
        lastUpdateTime: binanceRestState?.lastSuccessAt || null,
        freshness: binanceRestState?.status === 'CONNECTED' ? 'LIVE' : 'UNAVAILABLE',
        latencyMs: binanceRestState?.latencyMs ?? null,
        availableTimeframes: ['1m', '5m', '15m', '1H', '4H', '1D'],
        errorStatus: binanceRestState?.lastError || null,
      });
    }
  } else {
    items.push({
      providerName: hasOandaToken ? `OANDA v20 (${oandaPair})` : `OANDA Stream (${oandaPair})`,
      symbol: clean,
      mappedSymbol: oandaPair,
      connectionStatus: oandaUp ? 'CONNECTED' : 'DISCONNECTED',
      lastUpdateTime: oandaState?.lastSuccessAt || null,
      freshness: oandaUp ? 'LIVE' : 'UNAVAILABLE',
      latencyMs: oandaState?.latencyMs ?? null,
      availableTimeframes: oandaUp ? ['1m', '5m', '15m', '1H', '4H', '1D'] : [],
      errorStatus: oandaUp
        ? null
        : hasOandaToken
        ? oandaState?.lastError || 'OANDA stream not connected'
        : 'OANDA_API_TOKEN not configured; TradingView OANDA WS offline',
    });

    if (YAHOO_SYMBOL_MAP[clean] && !params.primarySource.includes(yahooTicker)) {
      items.push({
        providerName: `Yahoo Finance (${yahooTicker})`,
        symbol: clean,
        mappedSymbol: yahooTicker,
        connectionStatus: yahooState?.status === 'CONNECTED' ? 'CONNECTED' : yahooState?.status === 'DEGRADED' ? 'DELAYED' : 'DISCONNECTED',
        lastUpdateTime: yahooState?.lastSuccessAt || null,
        freshness: yahooState?.status === 'CONNECTED' ? 'LIVE' : yahooState?.lastSuccessAt ? 'STALE' : 'UNAVAILABLE',
        latencyMs: yahooState?.latencyMs ?? null,
        availableTimeframes: ['1m', '5m', '15m', '1H', '4H', '1D'],
        errorStatus: yahooState?.lastError || null,
      });
    }
  }

  if (params.marketIntelAvailable !== undefined) {
    items.push({
      providerName: isCrypto ? 'Crypto Derivatives Intel (OI/Funding/L-S)' : 'FX/Metals Cross-Asset Intel',
      symbol: clean,
      mappedSymbol: isCrypto ? binancePair : yahooTicker,
      connectionStatus: params.marketIntelAvailable
        ? params.marketIntelFreshness === 'STALE'
          ? 'STALE'
          : 'CONNECTED'
        : 'DISCONNECTED',
      lastUpdateTime: params.primaryTimestamp || null,
      freshness: params.marketIntelAvailable
        ? params.marketIntelFreshness === 'STALE'
          ? 'STALE'
          : 'LIVE'
        : 'UNAVAILABLE',
      latencyMs: null,
      availableTimeframes: [params.timeframe],
      errorStatus: params.marketIntelAvailable ? null : 'Market intelligence feed unavailable',
    });
  }

  items.push({
    providerName: 'ForexFactory Economic Calendar',
    symbol: clean,
    mappedSymbol: 'MACRO_CAL',
    connectionStatus: calState?.status === 'CONNECTED' ? 'CONNECTED' : 'DISCONNECTED',
    lastUpdateTime: calState?.lastSuccessAt || null,
    freshness: calState?.status === 'CONNECTED' ? 'LIVE' : 'UNAVAILABLE',
    latencyMs: calState?.latencyMs ?? null,
    availableTimeframes: ['DAILY'],
    errorStatus: calState?.status === 'CONNECTED' ? null : calState?.lastError || 'Calendar unavailable',
  });

  if (params.sentimentAvailable !== undefined) {
    items.push({
      providerName: 'Market Sentiment Engine',
      symbol: clean,
      mappedSymbol: clean,
      connectionStatus: params.sentimentAvailable ? 'CONNECTED' : 'DISCONNECTED',
      lastUpdateTime: params.sentimentAvailable ? params.primaryTimestamp : null,
      freshness: params.sentimentAvailable ? 'LIVE' : 'UNAVAILABLE',
      latencyMs: null,
      availableTimeframes: [params.timeframe],
      errorStatus: params.sentimentAvailable ? null : 'Sentiment sources unavailable',
    });
  }

  return items;
}

const SYMBOL_ALIASES: Record<string, string> = {
  TNZDUSD: 'NZDUSD',
  AAVEUSDT: 'AAVEUSD',
  BTCUSDT: 'BTCUSD',
  ETHUSDT: 'ETHUSD',
  SOLUSDT: 'SOLUSD',
  TONUSD: 'TONUSDT',
  DOTUSD: 'DOTUSDT',
  BCHUSD: 'BCHUSDT',
  WTI: 'USOIL',
};

export function getEffectiveInstruments(): MarketInstrument[] {
  return getMergedInstrumentsForRuntime(INSTRUMENTS)
    .filter((item) => item.enabled)
    .map(({ symbol, name, category, decimals, contractSize, pipSize, providerLabel, logoUrl, baseCurrency, quoteCurrency, exchange }) => ({
      symbol,
      name,
      category,
      decimals,
      contractSize,
      pipSize,
      providerLabel,
      ...(logoUrl ? { logoUrl } : {}),
      ...(baseCurrency ? { baseCurrency } : {}),
      ...(quoteCurrency ? { quoteCurrency } : {}),
      ...(exchange ? { exchange } : {}),
    }));
}

export function findInstrumentMeta(symbol: string): MarketInstrument | undefined {
  const clean = symbol.trim().toUpperCase();
  const merged = getMergedInstrumentsForRuntime(INSTRUMENTS);
  const found = merged.find((i) => i.symbol === clean);
  if (found) {
    return {
      symbol: found.symbol,
      name: found.name,
      category: found.category,
      decimals: found.decimals,
      contractSize: found.contractSize,
      pipSize: found.pipSize,
      providerLabel: found.providerLabel,
      ...(found.logoUrl ? { logoUrl: found.logoUrl } : {}),
      ...(found.baseCurrency ? { baseCurrency: found.baseCurrency } : {}),
      ...(found.quoteCurrency ? { quoteCurrency: found.quoteCurrency } : {}),
      ...(found.exchange ? { exchange: found.exchange } : {}),
    };
  }
  return INSTRUMENTS.find((i) => i.symbol === clean);
}

export function resolveMarketSymbol(raw: string): string {
  const clean = String(raw || 'XAUUSD').trim().toUpperCase();
  const merged = getMergedInstrumentsForRuntime(INSTRUMENTS);
  if (merged.some((i) => i.symbol === clean)) return clean;
  return SYMBOL_ALIASES[clean] || clean;
}

function resolveDynamicBinancePair(cleanSymbol: string): string | null {
  if (BINANCE_SYMBOL_MAP[cleanSymbol]) return BINANCE_SYMBOL_MAP[cleanSymbol];
  const meta = findInstrumentMeta(cleanSymbol);
  if (meta?.category === 'CRYPTO') {
    if (cleanSymbol.endsWith('USDT')) return cleanSymbol;
    if (cleanSymbol.endsWith('USD')) return `${cleanSymbol.slice(0, -3)}USDT`;
    return `${cleanSymbol}USDT`;
  }
  return null;
}

function resolveDynamicYahooTicker(cleanSymbol: string): string | null {
  if (YAHOO_SYMBOL_MAP[cleanSymbol]) return YAHOO_SYMBOL_MAP[cleanSymbol];
  const meta = findInstrumentMeta(cleanSymbol);
  if (meta && meta.category === 'FOREX' && /^[A-Z]{6}$/.test(cleanSymbol)) {
    return `${cleanSymbol}=X`;
  }
  return null;
}

export const BINANCE_SYMBOL_MAP: Record<string, string> = {
  BTCUSD: 'BTCUSDT',
  ETHUSD: 'ETHUSDT',
  SOLUSD: 'SOLUSDT',
  XRPUSDT: 'XRPUSDT',
  BNBUSDT: 'BNBUSDT',
  DOGEUSDT: 'DOGEUSDT',
  HYPEUSDT: 'HYPEUSDT',
  ZECUSDT: 'ZECUSDT',
  LINKUSDT: 'LINKUSDT',
  SUIUSDT: 'SUIUSDT',
  ADAUSDT: 'ADAUSDT',
  AVAXUSDT: 'AVAXUSDT',
  PEPEUSDT: 'PEPEUSDT',
  NEARUSDT: 'NEARUSDT',
  TRXUSDT: 'TRXUSDT',
  LTCUSDT: 'LTCUSDT',
  UNIUSDT: 'UNIUSDT',
  AAVEUSD: 'AAVEUSDT',
  TONUSDT: 'TONUSDT',
  DOTUSDT: 'DOTUSDT',
  BCHUSDT: 'BCHUSDT',
};

const BINANCE_INTERVAL_MAP: Record<string, string> = {
  '1m': '1m',
  '3m': '3m',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1H': '1h',
  '2H': '2h',
  '4H': '4h',
  '6H': '6h',
  '8H': '8h',
  '12H': '12h',
  '1D': '1d',
  '3D': '3d',
  '1W': '1w',
  '1M': '1M',
};

function resolveBinanceInterval(timeframe: Timeframe): {
  interval: string;
  stepSec: number;
  aggregateSec?: number;
} {
  const native = BINANCE_INTERVAL_MAP[timeframe];
  const targetSec = parseTimeframeToSeconds(timeframe) || 3600;
  if (native) {
    return { interval: native, stepSec: targetSec };
  }
  if (targetSec < 300) return { interval: '1m', stepSec: 60, aggregateSec: targetSec };
  if (targetSec < 900) return { interval: '5m', stepSec: 300, aggregateSec: targetSec };
  if (targetSec < 3600) return { interval: '15m', stepSec: 900, aggregateSec: targetSec };
  if (targetSec < 14400) return { interval: '1h', stepSec: 3600, aggregateSec: targetSec };
  if (targetSec < 86400) return { interval: '4h', stepSec: 14400, aggregateSec: targetSec };
  return { interval: '1d', stepSec: 86400, aggregateSec: targetSec };
}

const OANDA_INSTRUMENT_MAP: Record<string, string> = {
  XAUUSD: 'XAU_USD',
  XAGUSD: 'XAG_USD',
  EURUSD: 'EUR_USD',
  GBPUSD: 'GBP_USD',
  USDJPY: 'USD_JPY',
  USDCHF: 'USD_CHF',
  USDCAD: 'USD_CAD',
  AUDUSD: 'AUD_USD',
  NZDUSD: 'NZD_USD',
  EURGBP: 'EUR_GBP',
  EURJPY: 'EUR_JPY',
  EURCHF: 'EUR_CHF',
  EURAUD: 'EUR_AUD',
  EURCAD: 'EUR_CAD',
  EURNZD: 'EUR_NZD',
  GBPJPY: 'GBP_JPY',
  GBPCHF: 'GBP_CHF',
  GBPAUD: 'GBP_AUD',
  GBPCAD: 'GBP_CAD',
  GBPNZD: 'GBP_NZD',
  AUDJPY: 'AUD_JPY',
  AUDCAD: 'AUD_CAD',
  AUDCHF: 'AUD_CHF',
  AUDNZD: 'AUD_NZD',
  CADJPY: 'CAD_JPY',
  CADCHF: 'CAD_CHF',
  CHFJPY: 'CHF_JPY',
  NZDJPY: 'NZD_JPY',
  NZDCAD: 'NZD_CAD',
  NZDCHF: 'NZD_CHF',
  US100: 'NAS100_USD',
  US30: 'US30_USD',
  NAS100: 'NAS100_USD',
  USOIL: 'WTICO_USD',
};

const OANDA_GRANULARITY_MAP: Record<string, string> = {
  '1m': 'M1',
  '2m': 'M2',
  '3m': 'M1',
  '4m': 'M4',
  '5m': 'M5',
  '10m': 'M10',
  '15m': 'M15',
  '30m': 'M30',
  '1H': 'H1',
  '2H': 'H2',
  '3H': 'H3',
  '4H': 'H4',
  '6H': 'H6',
  '8H': 'H8',
  '12H': 'H12',
  '1D': 'D',
  '1W': 'W',
  '1M': 'M',
};

function resolveOandaGranularity(timeframe: Timeframe): {
  granularity: string;
  aggregateSec?: number;
} {
  if (timeframe === '3m') {
    return { granularity: 'M1', aggregateSec: 180 };
  }
  const native = OANDA_GRANULARITY_MAP[timeframe];
  if (native) return { granularity: native };
  const targetSec = parseTimeframeToSeconds(timeframe) || 3600;
  if (targetSec < 300) return { granularity: 'M1', aggregateSec: targetSec };
  if (targetSec < 900) return { granularity: 'M5', aggregateSec: targetSec };
  if (targetSec < 3600) return { granularity: 'M15', aggregateSec: targetSec };
  if (targetSec < 14400) return { granularity: 'H1', aggregateSec: targetSec };
  if (targetSec < 86400) return { granularity: 'H4', aggregateSec: targetSec };
  return { granularity: 'D', aggregateSec: targetSec };
}

const YAHOO_SYMBOL_MAP: Record<string, string> = {
  XAUUSD: 'GC=F',
  XAGUSD: 'SI=F',
  EURUSD: 'EURUSD=X',
  GBPUSD: 'GBPUSD=X',
  USDJPY: 'USDJPY=X',
  USDCHF: 'USDCHF=X',
  USDCAD: 'USDCAD=X',
  AUDUSD: 'AUDUSD=X',
  NZDUSD: 'NZDUSD=X',
  EURGBP: 'EURGBP=X',
  EURJPY: 'EURJPY=X',
  EURCHF: 'EURCHF=X',
  EURAUD: 'EURAUD=X',
  EURCAD: 'EURCAD=X',
  EURNZD: 'EURNZD=X',
  GBPJPY: 'GBPJPY=X',
  GBPCHF: 'GBPCHF=X',
  GBPAUD: 'GBPAUD=X',
  GBPCAD: 'GBPCAD=X',
  GBPNZD: 'GBPNZD=X',
  AUDJPY: 'AUDJPY=X',
  AUDCAD: 'AUDCAD=X',
  AUDCHF: 'AUDCHF=X',
  AUDNZD: 'AUDNZD=X',
  CADJPY: 'CADJPY=X',
  CADCHF: 'CADCHF=X',
  CHFJPY: 'CHFJPY=X',
  NZDJPY: 'NZDJPY=X',
  NZDCAD: 'NZDCAD=X',
  NZDCHF: 'NZDCHF=X',
  DXY: 'DX-Y.NYB',
  US100: '^NDX',
  US30: '^DJI',
  NAS100: '^NDX',
  USOIL: 'CL=F',
};

const YAHOO_RANGE_MAP: Record<string, { interval: string; range: string; aggregateSec?: number }> = {
  '1m': { interval: '1m', range: '5d' },
  '3m': { interval: '1m', range: '5d', aggregateSec: 180 },
  '5m': { interval: '5m', range: '1mo' },
  '15m': { interval: '15m', range: '1mo' },
  '30m': { interval: '30m', range: '1mo' },
  '1H': { interval: '60m', range: '3mo' },
  '2H': { interval: '60m', range: '6mo', aggregateSec: 7200 },
  '4H': { interval: '60m', range: '6mo', aggregateSec: 14400 },
  '1D': { interval: '1d', range: '3y' },
  '1W': { interval: '1wk', range: '10y' },
  '1M': { interval: '1mo', range: '10y' },
};

function resolveYahooRange(timeframe: Timeframe): { interval: string; range: string; aggregateSec?: number } {
  const exact = YAHOO_RANGE_MAP[timeframe];
  if (exact) return exact;
  const targetSec = parseTimeframeToSeconds(timeframe) || 3600;
  if (targetSec < 300) return { interval: '1m', range: '5d', aggregateSec: targetSec };
  if (targetSec < 900) return { interval: '5m', range: '1mo', aggregateSec: targetSec };
  if (targetSec < 3600) return { interval: '15m', range: '1mo', aggregateSec: targetSec };
  if (targetSec < 86400) return { interval: '60m', range: '6mo', aggregateSec: targetSec };
  if (targetSec < 604800) return { interval: '1d', range: '3y', aggregateSec: targetSec };
  return { interval: '1wk', range: '10y', aggregateSec: targetSec };
}

function getBinanceRestBaseUrl(): string {
  const creds = getProviderRuntimeCredentials('binance_rest');
  if (creds.customBaseUrl) {
    return creds.customBaseUrl.replace(/\/+$/, '');
  }
  return creds.environment === 'testnet' ? 'https://testnet.binance.vision' : 'https://api.binance.com';
}

function getOandaRestBaseUrl(): string {
  const creds = getProviderRuntimeCredentials('oanda_ws');
  if (creds.customBaseUrl && /^https?:\/\//i.test(creds.customBaseUrl)) {
    return creds.customBaseUrl.replace(/\/+$/, '');
  }
  return creds.environment === 'live' ? 'https://api-fxtrade.oanda.com' : 'https://api-fxpractice.oanda.com';
}

function aggregateCandles(candles: Candle[], bucketSec: number): Candle[] {
  const buckets = new Map<number, Candle>();
  for (const c of candles) {
    const key = Math.floor(c.time / bucketSec) * bucketSec;
    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, { ...c, time: key });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

async function fetchSpotMetalPrice(metal: 'XAU' | 'XAG'): Promise<number | null> {
  const cached = spotPriceCache.get(metal);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const res = await fetch(`https://api.gold-api.com/price/${metal}`, {
      headers: { 'User-Agent': 'AH-TRADING/1.0' },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = (await res.json()) as { price?: number };
      if (data.price && Number.isFinite(data.price) && data.price > 0) {
        spotPriceCache.set(metal, { data: Number(data.price), expiresAt: Date.now() + 4_000 });
        return Number(data.price);
      }
    }
  } catch {
    // Fallback to OANDA FXDS spot benchmark
  }

  try {
    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 4 * 86400_000).toISOString().slice(0, 10);
    const res = await fetch(
      `https://fxds-public-exchange-rates-api.oanda.com/cc-api/currencies?base=${metal}&quote=USD&data_type=chart&start_date=${start}&end_date=${end}`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(4500) }
    );
    if (res.ok) {
      const json = (await res.json()) as { response?: Array<{ average_bid?: string; average_ask?: string }> };
      const last = json.response?.[json.response.length - 1];
      const mid = last ? (Number(last.average_bid) + Number(last.average_ask)) / 2 : 0;
      if (Number.isFinite(mid) && mid > 0) {
        spotPriceCache.set(metal, { data: mid, expiresAt: Date.now() + 15_000 });
        return mid;
      }
    }
  } catch {
    // Ignore fallback failure
  }
  return null;
}

async function fetchOandaV20Candles(
  symbol: string,
  timeframe: Timeframe
): Promise<{ candles: Candle[]; source: string; timestamp: string; latencyMs: number; marketStatus: FeedStatus } | null> {
  const oandaCreds = getProviderRuntimeCredentials('oanda_ws');
  const token = oandaCreds.apiKey;
  const oandaInstrument = OANDA_INSTRUMENT_MAP[symbol];
  if (!oandaCreds.enabled || !token || !oandaInstrument) return null;

  const baseHost = getOandaRestBaseUrl();
  const { granularity, aggregateSec } = resolveOandaGranularity(timeframe);
  const count = aggregateSec ? 1500 : 600;

  const t0 = Date.now();
  const res = await fetch(
    `${baseHost}/v3/instruments/${encodeURIComponent(oandaInstrument)}/candles?granularity=${encodeURIComponent(granularity)}&count=${count}&price=M`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    }
  );
  const latencyMs = Math.max(1, Date.now() - t0);
  if (!res.ok) return null;

  const json = (await res.json()) as {
    candles?: Array<{
      time: string;
      volume?: number;
      mid?: { o: string; h: string; l: string; c: string };
    }>;
  };
  let candles: Candle[] = (json.candles || [])
    .filter((c) => Boolean(c.mid))
    .map((c) => ({
      time: Math.floor(Date.parse(c.time) / 1000),
      open: Number(c.mid!.o),
      high: Number(c.mid!.h),
      low: Number(c.mid!.l),
      close: Number(c.mid!.c),
      volume: Number(c.volume || 0),
    }))
    .filter(
      (c) =>
        Number.isFinite(c.time) &&
        c.time > 0 &&
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close) &&
        c.open > 0 &&
        c.high >= c.low
    );

  const v20Dedup = new Map<number, Candle>();
  for (const c of candles) v20Dedup.set(c.time, c);
  candles = Array.from(v20Dedup.values()).sort((a, b) => a.time - b.time);

  if (aggregateSec) {
    candles = aggregateCandles(candles, aggregateSec);
  }
  if (candles.length === 0) return null;

  return {
    candles: candles.slice(-600),
    source: `OANDA v20 Live (${oandaInstrument})`,
    timestamp: new Date().toISOString(),
    latencyMs,
    marketStatus: 'LIVE',
  };
}

async function fetchBinanceCandles(
  symbol: string,
  timeframe: Timeframe,
  limit = 1500,
  before?: number
): Promise<{ candles: Candle[]; source: string; timestamp: string; latencyMs: number; marketStatus: FeedStatus }> {
  const binanceCreds = getProviderRuntimeCredentials('binance_rest');
  if (!binanceCreds.enabled) {
    recordProviderResult('binance_rest', false, null, 'Disabled in Admin Provider Center', 'UNAVAILABLE');
    throw new Error('Binance Spot REST is disabled in Admin Provider Center.');
  }

  const pair = BINANCE_SYMBOL_MAP[symbol];
  const { interval, aggregateSec } = resolveBinanceInterval(timeframe);
  const effectiveLimit = aggregateSec ? 1500 : limit;
  let url = `${getBinanceRestBaseUrl()}/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${encodeURIComponent(interval)}&limit=${effectiveLimit}`;
  if (before && Number.isFinite(before) && before > 0) {
    url += `&endTime=${Math.floor(before)}`;
  }
  const headers: Record<string, string> = { 'User-Agent': 'AH-TRADING/1.0' };
  if (binanceCreds.apiKey) {
    headers['X-MBX-APIKEY'] = binanceCreds.apiKey;
  }

  const t0 = Date.now();
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(8000),
  });
  const latencyMs = Math.max(1, Date.now() - t0);
  if (!res.ok) {
    recordProviderResult('binance_rest', false, null, `Binance klines HTTP ${res.status}`);
    throw new Error(`Binance klines HTTP ${res.status}`);
  }
  recordProviderResult('binance_rest', true, latencyMs);
  const rows = (await res.json()) as Array<Array<string | number>>;
  const rawCandles: Candle[] = rows
    .map((r) => ({
      time: Math.floor(Number(r[0]) / 1000),
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5] ?? 0),
    }))
    .filter(
      (c) =>
        Number.isFinite(c.time) &&
        c.time > 0 &&
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close) &&
        c.open > 0 &&
        c.high >= c.low
    );

  const binanceDedup = new Map<number, Candle>();
  for (const c of rawCandles) binanceDedup.set(c.time, c);
  let candles = Array.from(binanceDedup.values()).sort((a, b) => a.time - b.time);

  if (aggregateSec) {
    candles = aggregateCandles(candles, aggregateSec);
  }

  const liveWs = latestLiveTickMap.get(symbol);
  if (liveWs && candles.length > 0 && Date.now() - Date.parse(liveWs.timestamp) < 10_000 && (!before || before >= Date.now())) {
    const last = candles[candles.length - 1];
    last.high = Math.max(last.high, liveWs.price);
    last.low = Math.min(last.low, liveWs.price);
    last.close = liveWs.price;
  }

  return {
    candles,
    source: `Binance Spot (${pair})`,
    timestamp: new Date().toISOString(),
    latencyMs,
    marketStatus: 'LIVE',
  };
}

async function fetchOandaSpotChartCandles(
  symbol: string,
  timeframe: Timeframe,
  before?: number
): Promise<{ candles: Candle[]; source: string; timestamp: string; latencyMs: number; marketStatus: FeedStatus }> {
  const direct = await fetchOandaV20Candles(symbol, timeframe).catch(() => null);
  if (direct) return direct;

  const fallbackCreds = getProviderRuntimeCredentials('yahoo_fallback');
  if (!fallbackCreds.enabled) {
    recordProviderResult('yahoo_fallback', false, null, 'Disabled in Admin Provider Center', 'UNAVAILABLE');
    throw new Error('FX / Metals Spot Fallback is disabled in Admin Provider Center.');
  }

  const inst = INSTRUMENTS.find((i) => i.symbol === symbol);
  const decimals = inst?.decimals ?? 5;
  const oandaPair = OANDA_INSTRUMENT_MAP[symbol] || symbol;
  const ticker = YAHOO_SYMBOL_MAP[symbol];
  if (!ticker) {
    throw new Error(`Unsupported OANDA symbol: ${symbol}`);
  }

  const cfg = resolveYahooRange(timeframe);
  const customYahooHost = fallbackCreds.customBaseUrl ? fallbackCreds.customBaseUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '') : '';
  const hosts = customYahooHost ? [customYahooHost, 'query1.finance.yahoo.com'] : ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let res: Response | null = null;
  let lastStatus = 0;
  const t0 = Date.now();

  for (const host of hosts) {
    try {
      let url = `https://${host}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${encodeURIComponent(cfg.interval)}&range=${encodeURIComponent(cfg.range)}&includePrePost=true`;
      if (before && Number.isFinite(before) && before > 0) {
        url += `&period2=${Math.floor(before / 1000)}`;
      }
      const attempt = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastStatus = attempt.status;
    } catch {
      // Try secondary host
    }
  }

  const latencyMs = Math.max(1, Date.now() - t0);
  if (!res) {
    recordProviderResult('yahoo_fallback', false, null, `Spot chart HTTP ${lastStatus || 'timeout'}`);
    throw new Error(`OANDA Spot feed HTTP ${lastStatus || 'timeout'}`);
  }
  recordProviderResult('yahoo_fallback', true, latencyMs);
  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        meta?: { regularMarketPrice?: number; symbol?: string };
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
    };
  };
  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) {
    throw new Error(`No OHLCV data returned for ${oandaPair}`);
  }

  let candles: Candle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const t = Math.floor(Number(timestamps[i]));
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i] ?? 0;
    if (
      Number.isFinite(t) &&
      t > 0 &&
      o != null &&
      h != null &&
      l != null &&
      c != null &&
      Number.isFinite(o) &&
      Number.isFinite(h) &&
      Number.isFinite(l) &&
      Number.isFinite(c) &&
      o > 0 &&
      h >= l
    ) {
      candles.push({
        time: t,
        open: Number(o),
        high: Number(h),
        low: Number(l),
        close: Number(c),
        volume: Number.isFinite(Number(v)) ? Number(v) : 0,
      });
    }
  }

  const dedup = new Map<number, Candle>();
  for (const c of candles) dedup.set(c.time, c);
  candles = Array.from(dedup.values()).sort((a, b) => a.time - b.time);

  if (cfg.aggregateSec) {
    candles = aggregateCandles(candles, cfg.aggregateSec);
  }

  if ((symbol === 'XAUUSD' || symbol === 'XAGUSD') && candles.length > 0) {
    const spot = await fetchSpotMetalPrice(symbol === 'XAUUSD' ? 'XAU' : 'XAG');
    if (spot && Number.isFinite(spot)) {
      const futuresClose = candles[candles.length - 1].close;
      const basis = spot - futuresClose;
      if (Math.abs(basis) > 0 && Math.abs(basis) < spot * 0.08) {
        candles = candles.map((bar) => ({
          ...bar,
          open: Number((bar.open + basis).toFixed(decimals)),
          high: Number((bar.high + basis).toFixed(decimals)),
          low: Number((bar.low + basis).toFixed(decimals)),
          close: Number((bar.close + basis).toFixed(decimals)),
        }));
      }
    }
  }

  return {
    candles,
    source:
      symbol === 'XAUUSD' || symbol === 'XAGUSD'
        ? `Yahoo Finance COMEX (${ticker}) + Gold-API Spot`
        : `Yahoo Finance (${ticker})`,
    timestamp: new Date().toISOString(),
    latencyMs,
    marketStatus: 'LIVE',
  };
}

export async function getMarketCandles(
  symbol: string,
  timeframe: Timeframe,
  before?: number
): Promise<{ candles: Candle[]; source: string; timestamp: string; latencyMs: number; marketStatus: FeedStatus }> {
  const cleanSymbol = resolveMarketSymbol(symbol);
  const key = `${cleanSymbol}:${timeframe}:${before || 0}`;

  const existingInflight = inflightCandleRequests.get(key);
  if (existingInflight) {
    return existingInflight;
  }

  const runner = (async () => {
    try {
      const binancePair = resolveDynamicBinancePair(cleanSymbol);
      if (binancePair) {
        const cached = candleCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
          return cached.data;
        }
        const prevMapped = BINANCE_SYMBOL_MAP[cleanSymbol];
        if (!prevMapped) BINANCE_SYMBOL_MAP[cleanSymbol] = binancePair;
        const result = await fetchBinanceCandles(cleanSymbol, timeframe, 1500, before);
        candleCache.set(key, { data: result, expiresAt: Date.now() + 2_000 });
        staleCandleCache.set(key, result);
        return result;
      }

      if (OANDA_TV_SYMBOL_MAP[cleanSymbol]) {
        const oandaCreds = getProviderRuntimeCredentials('oanda_ws');
        if (oandaCreds.enabled && oandaCreds.apiKey && !before) {
          const cached = candleCache.get(key);
          if (cached && cached.expiresAt > Date.now()) return cached.data;
          const direct = await fetchOandaV20Candles(cleanSymbol, timeframe).catch(() => null);
          if (direct) {
            candleCache.set(key, { data: direct, expiresAt: Date.now() + 2_000 });
            staleCandleCache.set(key, direct);
            return direct;
          }
        }

        try {
          if (!before) {
            const live = await getOandaLiveCandles(cleanSymbol, timeframe);
            staleCandleCache.set(key, live);
            return live;
          }
        } catch {
          // Fallback to spot chart candles with before parameter
        }

        const cached = candleCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
          return cached.data;
        }
        const fallback = await fetchOandaSpotChartCandles(cleanSymbol, timeframe, before);
        candleCache.set(key, { data: fallback, expiresAt: Date.now() + 8_000 });
        staleCandleCache.set(key, fallback);
        return fallback;
      }

      const yahooTicker = resolveDynamicYahooTicker(cleanSymbol);
      if (yahooTicker) {
        if (!YAHOO_SYMBOL_MAP[cleanSymbol]) YAHOO_SYMBOL_MAP[cleanSymbol] = yahooTicker;
        const cached = candleCache.get(key);
        if (cached && cached.expiresAt > Date.now()) return cached.data;
        const result = await fetchOandaSpotChartCandles(cleanSymbol, timeframe, before);
        candleCache.set(key, { data: result, expiresAt: Date.now() + 8_000 });
        staleCandleCache.set(key, result);
        return result;
      }

      throw new Error(`Unsupported symbol: ${cleanSymbol}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Feed request error';
      if (BINANCE_SYMBOL_MAP[cleanSymbol]) recordProviderResult('binance_rest', false, null, msg);
      else recordProviderResult('yahoo_fallback', false, null, msg);
      const stale = staleCandleCache.get(key);
      if (stale && stale.candles.length > 0) {
        return {
          ...stale,
          marketStatus: 'DELAYED' as FeedStatus,
          timestamp: new Date().toISOString(),
        };
      }
      throw err;
    } finally {
      inflightCandleRequests.delete(key);
    }
  })();

  inflightCandleRequests.set(key, runner);
  return runner;
}

export async function getMarketQuote(symbol: string): Promise<MarketQuote> {
  const cleanSymbol = resolveMarketSymbol(symbol);
  const cached = quoteCache.get(cleanSymbol);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const inst = findInstrumentMeta(cleanSymbol);
  if (!inst) {
    throw new Error(`Unknown instrument: ${cleanSymbol}`);
  }
  const exness = getExnessIntegrationStatus();
  const exnessStatus = exness.configured ? 'OANDA_DIRECT_FEED' : 'OANDA_SPOT_VERIFIED';

  if (OANDA_TV_SYMBOL_MAP[cleanSymbol]) {
    const liveQuote = getOandaLiveQuote(cleanSymbol);
    if (liveQuote) {
      staleQuoteCache.set(cleanSymbol, liveQuote);
      return liveQuote;
    }
    const stale = staleQuoteCache.get(cleanSymbol);
    if (stale && isOandaWsConnected()) {
      return { ...stale, marketStatus: 'DELAYED' };
    }
  }

  const binancePairQuote = resolveDynamicBinancePair(cleanSymbol);
  if (binancePairQuote) {
    const binanceCreds = getProviderRuntimeCredentials('binance_rest');
    if (!binanceCreds.enabled) {
      throw new Error('Binance Spot REST is disabled in Admin Provider Center.');
    }
    const pair = binancePairQuote;
    const t0 = Date.now();
    const headers: Record<string, string> = {};
    if (binanceCreds.apiKey) headers['X-MBX-APIKEY'] = binanceCreds.apiKey;
    const res = await fetch(`${getBinanceRestBaseUrl()}/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Math.max(1, Date.now() - t0);
    if (!res.ok) {
      recordProviderResult('binance_rest', false, null, `Binance ticker HTTP ${res.status}`);
      throw new Error(`Binance ticker HTTP ${res.status}`);
    }
    recordProviderResult('binance_rest', true, latencyMs);
    const data = (await res.json()) as {
      lastPrice: string;
      bidPrice: string;
      askPrice: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
    };
    const wsTick = latestLiveTickMap.get(cleanSymbol);
    const hasFreshWs = Boolean(wsTick && Date.now() - Date.parse(wsTick.timestamp) < 6_000);
    const price = hasFreshWs && wsTick ? wsTick.price : Number(data.lastPrice);
    const bid = hasFreshWs && wsTick ? wsTick.bid : Number(data.bidPrice || data.lastPrice);
    const ask = hasFreshWs && wsTick ? wsTick.ask : Number(data.askPrice || data.lastPrice);
    const spread = Number(Math.max(0, ask - bid).toFixed(inst.decimals));

    const quote: MarketQuote = {
      symbol: cleanSymbol,
      price,
      bid,
      ask,
      spread,
      change24hPct: Number(data.priceChangePercent),
      high24h: Number(data.highPrice),
      low24h: Number(data.lowPrice),
      timestamp: new Date().toISOString(),
      source: hasFreshWs ? `Binance Live WS (${pair})` : `Binance Spot REST (${pair})`,
      connectionStatus: 'CONNECTED',
      marketStatus: 'LIVE',
      latencyMs: hasFreshWs && wsTick?.latencyMs ? wsTick.latencyMs : latencyMs,
      exnessStatus,
    };
    quoteCache.set(cleanSymbol, { data: quote, expiresAt: Date.now() + 4_000 });
    staleQuoteCache.set(cleanSymbol, quote);
    return quote;
  }

  const { candles, source, timestamp, latencyMs, marketStatus } = await getMarketCandles(cleanSymbol, '15m');
  const latest = candles[candles.length - 1];
  const dayStart = candles[Math.max(0, candles.length - 96)] || candles[0];
  let price = latest.close;

  if (cleanSymbol === 'XAUUSD' || cleanSymbol === 'XAGUSD') {
    const spot = await fetchSpotMetalPrice(cleanSymbol === 'XAUUSD' ? 'XAU' : 'XAG');
    if (spot && Number.isFinite(spot)) {
      price = spot;
    }
  }

  const change24hPct = dayStart && dayStart.open > 0 ? ((price - dayStart.open) / dayStart.open) * 100 : 0;
  const high24h = Math.max(...candles.slice(-96).map((c) => c.high), price);
  const low24h = Math.min(...candles.slice(-96).map((c) => c.low), price);
  const spread = Number((inst.pipSize * 1.1).toFixed(inst.decimals));

  const quote: MarketQuote = {
    symbol: cleanSymbol,
    price: Number(price.toFixed(inst.decimals)),
    bid: Number((price - spread / 2).toFixed(inst.decimals)),
    ask: Number((price + spread / 2).toFixed(inst.decimals)),
    spread,
    change24hPct: Number(change24hPct.toFixed(2)),
    high24h,
    low24h,
    timestamp,
    source,
    connectionStatus: 'CONNECTED',
    marketStatus,
    latencyMs,
    exnessStatus,
  };
  quoteCache.set(cleanSymbol, { data: quote, expiresAt: Date.now() + 8_000 });
  staleQuoteCache.set(cleanSymbol, quote);
  return quote;
}

async function warmBinanceBatchQuotes(): Promise<void> {
  const exness = getExnessIntegrationStatus();
  const exnessStatus = exness.configured ? 'OANDA_DIRECT_FEED' : 'OANDA_SPOT_VERIFIED';
  const pairs = Array.from(new Set(Object.values(BINANCE_SYMBOL_MAP)));
  if (pairs.length === 0) return;

  try {
    const binanceCreds = getProviderRuntimeCredentials('binance_rest');
    if (!binanceCreds.enabled) return;
    const t0 = Date.now();
    const headers: Record<string, string> = {};
    if (binanceCreds.apiKey) headers['X-MBX-APIKEY'] = binanceCreds.apiKey;
    const res = await fetch(
      `${getBinanceRestBaseUrl()}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(pairs))}`,
      { headers, signal: AbortSignal.timeout(5000) }
    );
    const latencyMs = Math.max(1, Date.now() - t0);
    if (!res.ok) return;
    const rows = (await res.json()) as Array<{
      symbol: string;
      lastPrice: string;
      bidPrice?: string;
      askPrice?: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
    }>;
    if (!Array.isArray(rows)) return;

    recordProviderResult('binance_rest', true, latencyMs);
    const nowMs = Date.now();
    for (const row of rows) {
      const appSym = BINANCE_WS_REVERSE_MAP[row.symbol];
      if (!appSym) continue;
      const inst = INSTRUMENTS.find((i) => i.symbol === appSym);
      if (!inst) continue;
      const wsTick = latestLiveTickMap.get(appSym);
      const hasFreshWs = Boolean(wsTick && nowMs - Date.parse(wsTick.timestamp) < 6_000);
      const price = hasFreshWs && wsTick ? wsTick.price : Number(row.lastPrice);
      const bid = hasFreshWs && wsTick ? wsTick.bid : Number(row.bidPrice || row.lastPrice);
      const ask = hasFreshWs && wsTick ? wsTick.ask : Number(row.askPrice || row.lastPrice);
      if (!Number.isFinite(price) || price <= 0) continue;
      const spread = Number(Math.max(0, ask - bid).toFixed(inst.decimals));
      const quote: MarketQuote = {
        symbol: appSym,
        price,
        bid,
        ask,
        spread,
        change24hPct: Number(row.priceChangePercent || 0),
        high24h: Number(row.highPrice || price),
        low24h: Number(row.lowPrice || price),
        timestamp: new Date(nowMs).toISOString(),
        source: hasFreshWs ? `Binance Live WS (${row.symbol})` : `Binance Spot REST (${row.symbol})`,
        connectionStatus: 'CONNECTED',
        marketStatus: 'LIVE',
        latencyMs: hasFreshWs && wsTick?.latencyMs ? wsTick.latencyMs : latencyMs,
        exnessStatus,
      };
      quoteCache.set(appSym, { data: quote, expiresAt: nowMs + 6_000 });
      staleQuoteCache.set(appSym, quote);
    }
  } catch (err) {
    recordProviderResult('binance_rest', false, null, err instanceof Error ? err.message : 'Batch quote timeout');
    // Non-fatal; individual fallback / stale cache applies
  }
}

export async function getFastTargetedQuotes(symbols: string[], timeoutMs = 2600): Promise<MarketQuote[]> {
  const unique = Array.from(new Set(symbols.map((s) => resolveMarketSymbol(s))));
  const results: MarketQuote[] = [];
  const missing: string[] = [];

  for (const sym of unique) {
    const fresh = quoteCache.get(sym);
    if (fresh && fresh.expiresAt > Date.now() && fresh.data.price > 0) {
      results.push(fresh.data);
      continue;
    }
    if (OANDA_TV_SYMBOL_MAP[sym]) {
      const liveOanda = getOandaLiveQuote(sym);
      if (liveOanda && liveOanda.price > 0) {
        staleQuoteCache.set(sym, liveOanda);
        results.push(liveOanda);
        continue;
      }
    }
    const stale = staleQuoteCache.get(sym);
    if (stale && stale.price > 0) {
      results.push({ ...stale, marketStatus: 'DELAYED' });
      continue;
    }
    missing.push(sym);
  }

  if (missing.length > 0) {
    const batchPromise = Promise.allSettled(missing.slice(0, 8).map((s) => getMarketQuote(s)));
    const settled = await Promise.race([
      batchPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (Array.isArray(settled)) {
      for (const r of settled) {
        if (r.status === 'fulfilled' && r.value.price > 0) {
          results.push(r.value);
        }
      }
    }
  }

  return results;
}

export async function warmCoreQuotesBackground(): Promise<void> {
  await warmBinanceBatchQuotes().catch(() => undefined);
  await Promise.allSettled(
    ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'NZDUSD', 'DXY'].map((sym) =>
      getMarketQuote(sym)
    )
  );
}

export async function getAllMarketQuotes(): Promise<MarketQuote[]> {
  if (inflightAllQuotes) {
    return inflightAllQuotes;
  }

  inflightAllQuotes = (async () => {
    try {
      await warmBinanceBatchQuotes();
      const activeList = getEffectiveInstruments();
      const quotes: MarketQuote[] = new Array(activeList.length);
      const BATCH_SIZE = 6;
      for (let start = 0; start < activeList.length; start += BATCH_SIZE) {
        const slice = activeList.slice(start, start + BATCH_SIZE);
        const batchResults = await Promise.allSettled(slice.map((i) => getMarketQuote(i.symbol)));
        for (let offset = 0; offset < batchResults.length; offset++) {
          const idx = start + offset;
          const r = batchResults[offset];
          if (r.status === 'fulfilled') {
            quotes[idx] = r.value;
          } else {
            const stale = staleQuoteCache.get(activeList[idx].symbol);
            if (stale) {
              quotes[idx] = { ...stale, connectionStatus: 'DEGRADED', marketStatus: 'DELAYED' };
            } else {
              quotes[idx] = {
                symbol: activeList[idx].symbol,
                price: 0,
                bid: 0,
                ask: 0,
                spread: 0,
                change24hPct: 0,
                high24h: 0,
                low24h: 0,
                timestamp: new Date().toISOString(),
                source: activeList[idx].providerLabel,
                connectionStatus: 'DISCONNECTED',
                marketStatus: 'DISCONNECTED',
                latencyMs: 0,
                exnessStatus: getExnessIntegrationStatus().configured ? 'OANDA_DIRECT_FEED' : 'OANDA_SPOT_VERIFIED',
              };
            }
          }
        }
      }
      return quotes;
    } finally {
      inflightAllQuotes = null;
    }
  })();

  return inflightAllQuotes;
}

const BINANCE_WS_REVERSE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(BINANCE_SYMBOL_MAP).map(([appSym, pair]) => [pair, appSym])
);

const latestLiveTickMap = new Map<string, MarketTick>();

export function getLatestCachedTick(symbol: string): MarketTick | undefined {
  return latestLiveTickMap.get(resolveMarketSymbol(symbol));
}

export function startBinanceTickStream(onTick: (tick: MarketTick) => void): () => void {
  let stopped = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let watchdogTimer: ReturnType<typeof setInterval> | null = null;
  let reconnectAttempts = 0;
  let lastMessageMs = 0;
  const lastEmitAt = new Map<string, number>();
  const pendingVolume = new Map<string, number>();

  const scheduleReconnect = () => {
    if (stopped || reconnectTimer) return;
    const attempt = Math.min(reconnectAttempts++, 5);
    const delay = Math.min(15_000, 2000 * Math.pow(2, attempt)) + Math.floor(Math.random() * 500);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (stopped) return;
    const wsCreds = getProviderRuntimeCredentials('binance_ws');
    if (!wsCreds.enabled) {
      recordProviderResult('binance_ws', false, null, 'Disabled in Admin Provider Center', 'UNAVAILABLE');
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, 15_000);
      return;
    }
    const streamNames = Object.keys(BINANCE_WS_REVERSE_MAP)
      .map((pair) => `${pair.toLowerCase()}@trade`)
      .join('/');
    const baseWs = wsCreds.customBaseUrl && /^wss?:\/\//i.test(wsCreds.customBaseUrl)
      ? wsCreds.customBaseUrl.replace(/\/+$/, '')
      : wsCreds.environment === 'testnet'
      ? 'wss://testnet.binance.vision/stream'
      : 'wss://stream.binance.com:9443/stream';
    const streamUrl = `${baseWs}?streams=${streamNames}`;
    try {
      ws = new WebSocket(streamUrl, { handshakeTimeout: 8000 });
    } catch {
      scheduleReconnect();
      return;
    }

    const currentWs = ws;
    lastMessageMs = Date.now();

    if (watchdogTimer) clearInterval(watchdogTimer);
    watchdogTimer = setInterval(() => {
      if (stopped || ws !== currentWs) return;
      if (Date.now() - lastMessageMs > 30_000) {
        try {
          currentWs.terminate();
        } catch {
          // Ignore terminate error
        }
      }
    }, 10_000);

    currentWs.on('open', () => {
      reconnectAttempts = 0;
      lastMessageMs = Date.now();
      recordProviderResult('binance_ws', true, 25);
    });

    currentWs.on('message', (raw) => {
      lastMessageMs = Date.now();
      try {
        const msg = JSON.parse(raw.toString()) as {
          data?: { s?: string; p?: string; q?: string; T?: number };
        };
        const pair = msg.data?.s;
        const price = Number(msg.data?.p);
        const qty = Number(msg.data?.q || 0);
        const sym = pair ? BINANCE_WS_REVERSE_MAP[pair] : undefined;
        if (!sym || !Number.isFinite(price) || price <= 0) return;

        const inst = INSTRUMENTS.find((i) => i.symbol === sym);
        const decimals = inst?.decimals ?? 2;
        const spread = (inst?.pipSize ?? 1) * 0.5;
        const prevQuote = quoteCache.get(sym)?.data;

        const nowMs = Date.now();
        const tradeTimeMs = typeof msg.data?.T === 'number' ? msg.data.T : nowMs;
        const latencyMs = Math.max(0, nowMs - tradeTimeMs);
        recordProviderResult('binance_ws', true, latencyMs);

        const accVol = (pendingVolume.get(sym) || 0) + (Number.isFinite(qty) ? qty : 0);
        pendingVolume.set(sym, accVol);

        const tick: MarketTick = {
          symbol: sym,
          price: Number(price.toFixed(decimals)),
          bid: Number((price - spread / 2).toFixed(decimals)),
          ask: Number((price + spread / 2).toFixed(decimals)),
          volume: accVol,
          change24hPct: prevQuote?.change24hPct ?? 0,
          timestamp: new Date(tradeTimeMs).toISOString(),
          tradeTimeMs,
          serverTimeMs: nowMs,
          latencyMs,
          marketStatus: 'LIVE',
          source: `Binance Live WS (${pair})`,
        };
        latestLiveTickMap.set(sym, tick);

        const prevEmit = lastEmitAt.get(sym) || 0;
        if (nowMs - prevEmit >= 120) {
          lastEmitAt.set(sym, nowMs);
          pendingVolume.set(sym, 0);
          onTick(tick);
        }
      } catch {
        // Ignore malformed tick frames
      }
    });

    currentWs.on('close', () => {
      recordProviderResult('binance_ws', false, null, 'Binance WebSocket reconnecting', 'RECONNECTING');
      if (ws === currentWs) {
        ws = null;
      }
      if (watchdogTimer) {
        clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
      scheduleReconnect();
    });

    currentWs.on('error', (err) => {
      recordProviderResult('binance_ws', false, null, err?.message || 'Binance WS error', 'RECONNECTING');
      try {
        currentWs.terminate();
      } catch {
        // Ignore close error
      }
    });
  };

  connect();

  return () => {
    stopped = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (watchdogTimer) clearInterval(watchdogTimer);
    try {
      ws?.terminate();
    } catch {
      // Ignore close error
    }
  };
}

export async function getFreshLiveTick(symbol: string): Promise<MarketTick | null> {
  const cleanSymbol = resolveMarketSymbol(symbol);
  const inst = INSTRUMENTS.find((i) => i.symbol === cleanSymbol);
  if (!inst) return null;

  if (BINANCE_SYMBOL_MAP[cleanSymbol]) {
    const wsTick = latestLiveTickMap.get(cleanSymbol);
    if (wsTick && Date.now() - Date.parse(wsTick.timestamp) < 5_000) {
      return { ...wsTick, serverTimeMs: Date.now() };
    }
    const q = await getMarketQuote(cleanSymbol);
    return {
      symbol: cleanSymbol,
      price: q.price,
      bid: q.bid,
      ask: q.ask,
      change24hPct: q.change24hPct,
      timestamp: q.timestamp,
      serverTimeMs: Date.now(),
      latencyMs: q.latencyMs,
      marketStatus: q.marketStatus || 'LIVE',
      source: q.source,
    };
  }

  if (OANDA_TV_SYMBOL_MAP[cleanSymbol]) {
    const oandaQ = getOandaLiveQuote(cleanSymbol);
    if (oandaQ && oandaQ.price > 0 && (isOandaWsConnected() || Date.now() - Date.parse(oandaQ.timestamp) < 20_000)) {
      const tick: MarketTick = {
        symbol: cleanSymbol,
        price: oandaQ.price,
        bid: oandaQ.bid,
        ask: oandaQ.ask,
        change24hPct: oandaQ.change24hPct,
        timestamp: oandaQ.timestamp,
        serverTimeMs: Date.now(),
        latencyMs: oandaQ.latencyMs,
        marketStatus: oandaQ.marketStatus || 'LIVE',
        source: oandaQ.source,
      };
      latestLiveTickMap.set(cleanSymbol, tick);
      return tick;
    }
  }

  // Spot Metals calibrated directly to live Spot Gold / Silver
  if (cleanSymbol === 'XAUUSD' || cleanSymbol === 'XAGUSD') {
    const spot = await fetchSpotMetalPrice(cleanSymbol === 'XAUUSD' ? 'XAU' : 'XAG');
    if (spot && Number.isFinite(spot)) {
      recordProviderResult('yahoo_fallback', true, 45);
      const price = Number(spot.toFixed(inst.decimals));
      const spread = inst.pipSize * 1.1;
      const prevQ = quoteCache.get(cleanSymbol)?.data;
      const tick: MarketTick = {
        symbol: cleanSymbol,
        price,
        bid: Number((price - spread / 2).toFixed(inst.decimals)),
        ask: Number((price + spread / 2).toFixed(inst.decimals)),
        change24hPct: prevQ?.change24hPct ?? 0,
        timestamp: new Date().toISOString(),
        serverTimeMs: Date.now(),
        latencyMs: 45,
        marketStatus: 'LIVE',
        source: `Gold-API Live Spot (${cleanSymbol})`,
      };
      latestLiveTickMap.set(cleanSymbol, tick);
      return tick;
    }
  }

  const ticker = YAHOO_SYMBOL_MAP[cleanSymbol];
  if (!ticker) return null;

  try {
    const t0 = Date.now();
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1m&range=1d&includePrePost=true`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(4500),
    });
    const latencyMs = Math.max(1, Date.now() - t0);
    if (res.ok) {
      const json = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: { regularMarketPrice?: number; chartPreviousClose?: number; regularMarketTime?: number };
            indicators?: { quote?: Array<{ close?: Array<number | null> }> };
          }>;
        };
      };
      const result = json.chart?.result?.[0];
      const closes = (result?.indicators?.quote?.[0]?.close || []).filter(
        (v): v is number => v !== null && Number.isFinite(v)
      );
      const rawPrice = result?.meta?.regularMarketPrice ?? closes[closes.length - 1];
      if (rawPrice && Number.isFinite(rawPrice)) {
        recordProviderResult('yahoo_fallback', true, latencyMs);
        const price = Number(Number(rawPrice).toFixed(inst.decimals));
        const prevClose = result?.meta?.chartPreviousClose || closes[0] || price;
        const change24hPct = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;
        const spread = inst.pipSize * 1.1;
        const tick: MarketTick = {
          symbol: cleanSymbol,
          price,
          bid: Number((price - spread / 2).toFixed(inst.decimals)),
          ask: Number((price + spread / 2).toFixed(inst.decimals)),
          change24hPct,
          timestamp: new Date().toISOString(),
          tradeTimeMs: result?.meta?.regularMarketTime ? result.meta.regularMarketTime * 1000 : Date.now(),
          serverTimeMs: Date.now(),
          latencyMs,
          marketStatus: 'LIVE',
          source: `Yahoo Finance Live Quote (${ticker})`,
        };
        latestLiveTickMap.set(cleanSymbol, tick);
        return tick;
      }
    } else {
      recordProviderResult('yahoo_fallback', false, latencyMs, `Yahoo Quote HTTP ${res.status}`);
    }
  } catch {
    recordProviderResult('yahoo_fallback', false, null, 'Yahoo Quote timeout/unavailable');
  }

  const fallback = await getMarketQuote(cleanSymbol).catch(() => null);
  if (!fallback) return null;
  return {
    symbol: cleanSymbol,
    price: fallback.price,
    bid: fallback.bid,
    ask: fallback.ask,
    change24hPct: fallback.change24hPct,
    timestamp: new Date().toISOString(),
    serverTimeMs: Date.now(),
    latencyMs: fallback.latencyMs,
    marketStatus: fallback.marketStatus || 'LIVE',
    source: fallback.source,
  };
}

export interface EconomicCalendarResult {
  events: EconomicEvent[];
  source: string;
  fetchedAt: string;
  lastSuccessfulAt: string | null;
  status: 'LIVE' | 'RATE_LIMITED' | 'STALE' | 'UNAVAILABLE';
  stale: boolean;
  rateLimited: boolean;
  dataAvailable: boolean;
  retryAfterAt?: string | null;
  freshnessAgeSec?: number | null;
  unavailableReason?: string;
}

interface PersistedCalendarCache {
  events: EconomicEvent[];
  source: string;
  fetchedAt: string;
  lastSuccessfulAt: string;
}

const CALENDAR_DISK_CACHE_PATH = path.resolve(
  process.env.AH_DATA_DIR || path.resolve(process.cwd(), '.data'),
  'calendar_cache.json'
);
const CALENDAR_FRESH_TTL_MS = 20 * 60_000;

function loadCalendarDiskCache(): PersistedCalendarCache | null {
  try {
    if (!fs.existsSync(CALENDAR_DISK_CACHE_PATH)) return null;
    const raw = fs.readFileSync(CALENDAR_DISK_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedCalendarCache>;
    if (Array.isArray(parsed.events) && parsed.events.length > 0 && parsed.lastSuccessfulAt) {
      return {
        events: parsed.events,
        source: String(parsed.source || 'ForexFactory Weekly Economic Feed (Cached)'),
        fetchedAt: String(parsed.fetchedAt || parsed.lastSuccessfulAt),
        lastSuccessfulAt: String(parsed.lastSuccessfulAt),
      };
    }
  } catch {
    // Ignore corrupted disk cache; fresh fetch will replace it
  }
  return null;
}

function saveCalendarDiskCache(payload: PersistedCalendarCache) {
  try {
    const dir = path.dirname(CALENDAR_DISK_CACHE_PATH);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${CALENDAR_DISK_CACHE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, CALENDAR_DISK_CACHE_PATH);
  } catch {
    // Non-fatal disk cache failure
  }
}

function parseRetryAfterMs(retryAfterHeader: string | null, attempt: number): number {
  const jitterMs = Math.floor(Math.random() * 8_000);
  if (retryAfterHeader) {
    const trimmed = retryAfterHeader.trim();
    const asSec = Number(trimmed);
    if (Number.isFinite(asSec) && asSec > 0) {
      return Math.min(30 * 60_000, Math.max(30_000, asSec * 1000)) + jitterMs;
    }
    const asDate = Date.parse(trimmed);
    if (Number.isFinite(asDate)) {
      const diff = asDate - Date.now();
      if (diff > 0) {
        return Math.min(30 * 60_000, Math.max(30_000, diff)) + jitterMs;
      }
    }
  }
  const expMs = Math.min(30 * 60_000, 90_000 * Math.pow(2, Math.min(4, attempt)));
  return expMs + jitterMs;
}

let calendarCache: CacheEntry<EconomicCalendarResult> | null = null;
let lastKnownGoodCalendar: PersistedCalendarCache | null = loadCalendarDiskCache();
let inFlightCalendarPromise: Promise<EconomicCalendarResult> | null = null;
let calendarRateLimitedUntil = 0;
let calendarBackoffAttempt = 0;

function buildStaleOrUnavailableCalendar(params: {
  status: 'RATE_LIMITED' | 'STALE' | 'UNAVAILABLE';
  rateLimited: boolean;
  reason: string;
  retryAfterAt?: string | null;
}): EconomicCalendarResult {
  const nowIso = new Date().toISOString();
  if (lastKnownGoodCalendar && lastKnownGoodCalendar.events.length > 0) {
    const ageMs = Date.now() - Date.parse(lastKnownGoodCalendar.lastSuccessfulAt);
    return {
      events: lastKnownGoodCalendar.events,
      source: lastKnownGoodCalendar.source,
      fetchedAt: nowIso,
      lastSuccessfulAt: lastKnownGoodCalendar.lastSuccessfulAt,
      status: params.status === 'UNAVAILABLE' ? 'STALE' : params.status,
      stale: true,
      rateLimited: params.rateLimited,
      dataAvailable: true,
      retryAfterAt: params.retryAfterAt ?? null,
      freshnessAgeSec: Number.isFinite(ageMs) ? Math.max(0, Math.round(ageMs / 1000)) : null,
      unavailableReason: params.reason,
    };
  }
  return {
    events: [],
    source: 'ForexFactory Weekly Economic Feed',
    fetchedAt: nowIso,
    lastSuccessfulAt: null,
    status: params.rateLimited ? 'RATE_LIMITED' : 'UNAVAILABLE',
    stale: false,
    rateLimited: params.rateLimited,
    dataAvailable: false,
    retryAfterAt: params.retryAfterAt ?? null,
    freshnessAgeSec: null,
    unavailableReason: params.reason,
  };
}

export async function getEconomicCalendar(): Promise<EconomicCalendarResult> {
  const now = Date.now();
  if (calendarCache && calendarCache.expiresAt > now) {
    return calendarCache.data;
  }

  if (inFlightCalendarPromise) {
    return inFlightCalendarPromise;
  }

  const calCreds = getProviderRuntimeCredentials('forexfactory_cal');
  if (!calCreds.enabled) {
    recordProviderResult('forexfactory_cal', false, null, 'Disabled in Admin Provider Center', 'UNAVAILABLE');
    return buildStaleOrUnavailableCalendar({
      status: 'UNAVAILABLE',
      rateLimited: false,
      reason: 'ForexFactory Calendar feed is paused by Admin.',
    });
  }

  if (now < calendarRateLimitedUntil) {
    const retryAfterIso = new Date(calendarRateLimitedUntil).toISOString();
    const waitSec = Math.max(1, Math.ceil((calendarRateLimitedUntil - now) / 1000));
    return buildStaleOrUnavailableCalendar({
      status: 'RATE_LIMITED',
      rateLimited: true,
      retryAfterAt: retryAfterIso,
      reason: `ForexFactory upstream rate limit active (HTTP 429 cooldown — retry in ${waitSec}s).${
        lastKnownGoodCalendar ? ' Displaying last known schedule; verify live news before trading.' : ''
      }`,
    });
  }

  inFlightCalendarPromise = (async (): Promise<EconomicCalendarResult> => {
    const calUrl =
      calCreds.customBaseUrl && /^https?:\/\//i.test(calCreds.customBaseUrl)
        ? calCreds.customBaseUrl
        : 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
    const calHeaders: Record<string, string> = {
      'User-Agent': 'AH-TRADING/1.0',
      Accept: 'application/json',
    };
    if (calCreds.apiKey) {
      calHeaders.Authorization = `Bearer ${calCreds.apiKey}`;
    }

    try {
      const started = Date.now();
      const res = await fetch(calUrl, {
        headers: calHeaders,
        signal: AbortSignal.timeout(7000),
      });

      if (res.status === 429 || res.status === 503) {
        const delayMs = parseRetryAfterMs(res.headers.get('retry-after'), calendarBackoffAttempt);
        calendarBackoffAttempt += 1;
        calendarRateLimitedUntil = Date.now() + delayMs;
        const retryAfterIso = new Date(calendarRateLimitedUntil).toISOString();
        const reason = `ForexFactory rate limit (HTTP ${res.status}) — cooldown until ${retryAfterIso}.${
          lastKnownGoodCalendar ? ' Retaining last known cached events (STALE).' : ''
        }`;
        recordProviderResult(
          'forexfactory_cal',
          false,
          null,
          reason,
          lastKnownGoodCalendar ? 'DEGRADED' : 'UNAVAILABLE'
        );
        return buildStaleOrUnavailableCalendar({
          status: 'RATE_LIMITED',
          rateLimited: true,
          retryAfterAt: retryAfterIso,
          reason,
        });
      }

      if (!res.ok) {
        throw new Error(`Calendar feed returned HTTP ${res.status}`);
      }

      const raw = (await res.json()) as Array<{
        title?: string;
        country?: string;
        date?: string;
        impact?: string;
        forecast?: string;
        previous?: string;
        actual?: string;
      }>;

      const events: EconomicEvent[] = (Array.isArray(raw) ? raw : [])
        .filter((r) => Boolean(r.title && r.date))
        .map((r, idx) => {
          const impRaw = String(r.impact || '').toUpperCase();
          const impact: 'HIGH' | 'MEDIUM' | 'LOW' =
            impRaw === 'HIGH' ? 'HIGH' : impRaw === 'MEDIUM' ? 'MEDIUM' : 'LOW';
          return {
            id: `ff-${idx}-${r.country || 'USD'}-${r.date}`,
            title: String(r.title || ''),
            currency: String(r.country || 'USD').toUpperCase(),
            impact,
            dateIso: String(r.date || ''),
            forecast: String(r.forecast || '—'),
            previous: String(r.previous || '—'),
            actual: r.actual ? String(r.actual) : undefined,
            source: 'ForexFactory Weekly Feed',
          };
        });

      const nowIso = new Date().toISOString();
      const sourceLabel = 'ForexFactory Weekly Economic Feed (nfs.faireconomy.media)';
      calendarBackoffAttempt = 0;
      calendarRateLimitedUntil = 0;

      if (events.length > 0) {
        lastKnownGoodCalendar = {
          events,
          source: sourceLabel,
          fetchedAt: nowIso,
          lastSuccessfulAt: nowIso,
        };
        saveCalendarDiskCache(lastKnownGoodCalendar);
      }

      recordProviderResult('forexfactory_cal', true, Math.max(10, Date.now() - started));
      const payload: EconomicCalendarResult = {
        events,
        source: sourceLabel,
        fetchedAt: nowIso,
        lastSuccessfulAt: lastKnownGoodCalendar?.lastSuccessfulAt ?? nowIso,
        status: 'LIVE',
        stale: false,
        rateLimited: false,
        dataAvailable: events.length > 0,
        retryAfterAt: null,
        freshnessAgeSec: 0,
      };
      calendarCache = { data: payload, expiresAt: Date.now() + CALENDAR_FRESH_TTL_MS };
      return payload;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach economic calendar feed';
      recordProviderResult(
        'forexfactory_cal',
        false,
        null,
        msg,
        lastKnownGoodCalendar ? 'DEGRADED' : 'UNAVAILABLE'
      );
      return buildStaleOrUnavailableCalendar({
        status: lastKnownGoodCalendar ? 'STALE' : 'UNAVAILABLE',
        rateLimited: false,
        reason: `${msg}.${lastKnownGoodCalendar ? ' Retaining last known cached schedule (STALE).' : ' Real calendar events will appear once upstream feed responds.'}`,
      });
    } finally {
      inFlightCalendarPromise = null;
    }
  })();

  return inFlightCalendarPromise;
}

export const TIMEFRAME_SECONDS: Record<string, number> = {
  '1m': 60,
  '2m': 120,
  '3m': 180,
  '5m': 300,
  '10m': 600,
  '15m': 900,
  '30m': 1800,
  '45m': 2700,
  '1H': 3600,
  '2H': 7200,
  '3H': 10800,
  '4H': 14400,
  '6H': 21600,
  '8H': 28800,
  '12H': 43200,
  '1D': 86400,
  '2D': 172800,
  '3D': 259200,
  '1W': 604800,
  '1M': 2592000,
};

export interface HistoricalCandlesRangeResult {
  candles: Candle[];
  source: string;
  requestedStartIso: string;
  requestedEndIso: string;
  actualCoverageStartIso: string | null;
  actualCoverageEndIso: string | null;
  coverageLimited: boolean;
  coverageMessage?: string;
}

export async function getHistoricalCandlesRange(
  rawSymbol: string,
  timeframe: Timeframe,
  startDateStr: string,
  endDateStr: string,
  warmupBars = 220
): Promise<HistoricalCandlesRangeResult> {
  const cleanSymbol = resolveMarketSymbol(rawSymbol);
  const stepSec = parseTimeframeToSeconds(timeframe) || TIMEFRAME_SECONDS[timeframe] || 3600;
  const parsedStartMs = /^\d{4}-\d{2}-\d{2}$/.test(startDateStr.trim())
    ? Date.parse(`${startDateStr.trim()}T00:00:00.000Z`)
    : Date.parse(startDateStr);
  const parsedEndMs = /^\d{4}-\d{2}-\d{2}$/.test(endDateStr.trim())
    ? Date.parse(`${endDateStr.trim()}T23:59:59.999Z`)
    : Date.parse(endDateStr);

  if (!Number.isFinite(parsedStartMs) || !Number.isFinite(parsedEndMs) || parsedEndMs <= parsedStartMs) {
    throw new Error('Invalid historical date range: End date must be after Start date.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const reqStartSec = Math.floor(parsedStartMs / 1000);
  const reqEndSec = Math.min(nowSec, Math.floor(parsedEndMs / 1000));
  const requestedStartIso = new Date(reqStartSec * 1000).toISOString();
  const requestedEndIso = new Date(reqEndSec * 1000).toISOString();
  const fetchFromSec = Math.max(0, reqStartSec - warmupBars * stepSec);

  if (reqEndSec <= reqStartSec) {
    return {
      candles: [],
      source: 'Unavailable',
      requestedStartIso,
      requestedEndIso,
      actualCoverageStartIso: null,
      actualCoverageEndIso: null,
      coverageLimited: true,
      coverageMessage: 'Requested end date is in the future or precedes available history.',
    };
  }

  // 1. CRYPTO: Paginated Binance Spot Historical Klines
  if (BINANCE_SYMBOL_MAP[cleanSymbol]) {
    const pair = BINANCE_SYMBOL_MAP[cleanSymbol];
    const binanceCreds = getProviderRuntimeCredentials('binance_rest');
    const { interval, stepSec: baseStepSec, aggregateSec } = resolveBinanceInterval(timeframe);
    const collected = new Map<number, Candle>();
    let cursorMs = fetchFromSec * 1000;
    const endMs = reqEndSec * 1000;
    let pages = 0;
    const maxPages = 15; // Up to 15,000 real bars

    while (cursorMs < endMs && pages < maxPages) {
      pages += 1;
      const url = `${getBinanceRestBaseUrl()}/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${encodeURIComponent(interval)}&startTime=${Math.floor(cursorMs)}&endTime=${Math.floor(endMs)}&limit=1000`;
      const headers: Record<string, string> = { 'User-Agent': 'AH-TRADING/1.0' };
      if (binanceCreds.apiKey) headers['X-MBX-APIKEY'] = binanceCreds.apiKey;
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) {
        if (collected.size === 0) throw new Error(`Binance historical klines HTTP ${res.status}`);
        break;
      }
      const rows = (await res.json()) as Array<Array<string | number>>;
      if (!Array.isArray(rows) || rows.length === 0) break;

      let lastOpenMs = cursorMs;
      for (const r of rows) {
        const tMs = Number(r[0]);
        const c: Candle = {
          time: Math.floor(tMs / 1000),
          open: Number(r[1]),
          high: Number(r[2]),
          low: Number(r[3]),
          close: Number(r[4]),
          volume: Number(r[5] ?? 0),
        };
        if (
          Number.isFinite(c.time) &&
          c.time > 0 &&
          c.open > 0 &&
          c.high >= c.low &&
          Number.isFinite(c.close)
        ) {
          collected.set(c.time, c);
        }
        if (Number.isFinite(tMs) && tMs > lastOpenMs) lastOpenMs = tMs;
      }

      if (rows.length < 1000 || lastOpenMs + baseStepSec * 1000 <= cursorMs) break;
      cursorMs = lastOpenMs + baseStepSec * 1000;
    }

    let candles = Array.from(collected.values()).sort((a, b) => a.time - b.time);
    if (aggregateSec) candles = aggregateCandles(candles, aggregateSec);
    const inReq = candles.filter((c) => c.time >= reqStartSec && c.time <= reqEndSec);
    const actualCoverageStartIso = inReq.length > 0 ? new Date(inReq[0].time * 1000).toISOString() : null;
    const actualCoverageEndIso = inReq.length > 0 ? new Date(inReq[inReq.length - 1].time * 1000).toISOString() : null;
    const truncatedByPages = pages >= maxPages && inReq.length > 0 && inReq[inReq.length - 1].time < reqEndSec - stepSec * 2;
    const earlyGap = inReq.length > 0 && inReq[0].time > reqStartSec + stepSec * 4;

    return {
      candles,
      source: `Binance Spot Historical (${pair})`,
      requestedStartIso,
      requestedEndIso,
      actualCoverageStartIso,
      actualCoverageEndIso,
      coverageLimited: inReq.length === 0 || truncatedByPages || earlyGap,
      coverageMessage:
        inReq.length === 0
          ? `No historical Binance candles returned for ${pair} (${timeframe}) between ${startDateStr} and ${endDateStr}.`
          : truncatedByPages
          ? `Date range truncated at 15,000 bars (~${actualCoverageEndIso?.slice(0, 10)}). Narrow the date range or choose a higher timeframe for full coverage.`
          : earlyGap
          ? `Upstream exchange listing/history begins at ${actualCoverageStartIso?.slice(0, 10)}.`
          : undefined,
    };
  }

  // 2. FOREX / METALS / INDICES: Try OANDA v20 if token configured
  const oandaCreds = getProviderRuntimeCredentials('oanda_ws');
  const token = oandaCreds.apiKey;
  const oandaInst = OANDA_INSTRUMENT_MAP[cleanSymbol];
  if (oandaCreds.enabled && token && oandaInst) {
    const baseHost = getOandaRestBaseUrl();
    const { granularity, aggregateSec } = resolveOandaGranularity(timeframe);
    const collected = new Map<number, Candle>();
    let cursorSec = fetchFromSec;
    let pages = 0;

    while (cursorSec < reqEndSec && pages < 8) {
      pages += 1;
      const fromIso = new Date(cursorSec * 1000).toISOString();
      const res = await fetch(
        `${baseHost}/v3/instruments/${encodeURIComponent(oandaInst)}/candles?granularity=${encodeURIComponent(granularity)}&from=${encodeURIComponent(fromIso)}&count=4000&price=M`,
        {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(9000),
        }
      ).catch(() => null);
      if (!res || !res.ok) break;
      const json = (await res.json()) as {
        candles?: Array<{ time: string; complete?: boolean; volume?: number; mid?: { o: string; h: string; l: string; c: string } }>;
      };
      const rows = json.candles || [];
      if (rows.length === 0) break;
      let lastT = cursorSec;
      for (const r of rows) {
        if (!r.mid) continue;
        const t = Math.floor(Date.parse(r.time) / 1000);
        if (!Number.isFinite(t) || t <= 0 || t > reqEndSec) continue;
        collected.set(t, {
          time: t,
          open: Number(r.mid.o),
          high: Number(r.mid.h),
          low: Number(r.mid.l),
          close: Number(r.mid.c),
          volume: Number(r.volume || 0),
        });
        if (t > lastT) lastT = t;
      }
      if (rows.length < 4000 || lastT <= cursorSec) break;
      cursorSec = lastT + stepSec;
    }

    if (collected.size > 0) {
      let candles = Array.from(collected.values()).sort((a, b) => a.time - b.time);
      if (aggregateSec) candles = aggregateCandles(candles, aggregateSec);
      const inReq = candles.filter((c) => c.time >= reqStartSec && c.time <= reqEndSec);
      return {
        candles,
        source: `OANDA v20 Historical (${oandaInst})`,
        requestedStartIso,
        requestedEndIso,
        actualCoverageStartIso: inReq.length > 0 ? new Date(inReq[0].time * 1000).toISOString() : null,
        actualCoverageEndIso: inReq.length > 0 ? new Date(inReq[inReq.length - 1].time * 1000).toISOString() : null,
        coverageLimited: inReq.length === 0 || inReq[0].time > reqStartSec + stepSec * 24,
        coverageMessage:
          inReq.length === 0
            ? `No OANDA v20 bars available in ${startDateStr}..${endDateStr}.`
            : undefined,
      };
    }
  }

  // 3. FOREX / METALS / INDICES: Yahoo Finance Verified Historical Chart API
  const ticker = YAHOO_SYMBOL_MAP[cleanSymbol];
  if (!ticker) {
    throw new Error(`No historical OHLCV provider mapped for ${cleanSymbol}.`);
  }

  const yahooCfg = resolveYahooRange(timeframe);
  const maxDaysByInterval: Record<string, number> = {
    '1m': 7,
    '5m': 58,
    '15m': 58,
    '30m': 58,
    '60m': 720,
    '1d': 3650,
    '1wk': 3650,
    '1mo': 3650,
  };
  const maxWindowDays = maxDaysByInterval[yahooCfg.interval] ?? 720;
  const earliestAllowedSec = nowSec - maxWindowDays * 86400;
  let effectiveFromSec = fetchFromSec;
  let clampedNotice: string | undefined;

  if (effectiveFromSec < earliestAllowedSec) {
    effectiveFromSec = earliestAllowedSec;
    clampedNotice = `Yahoo Finance limits ${timeframe} intraday history to the last ~${maxWindowDays} days (${new Date(earliestAllowedSec * 1000).toISOString().slice(0, 10)} onward).`;
  }

  if (effectiveFromSec >= reqEndSec) {
    return {
      candles: [],
      source: `Yahoo Finance (${ticker})`,
      requestedStartIso,
      requestedEndIso,
      actualCoverageStartIso: null,
      actualCoverageEndIso: null,
      coverageLimited: true,
      coverageMessage:
        clampedNotice ||
        `Historical ${timeframe} data for ${cleanSymbol} is not available for the requested dates (${startDateStr} to ${endDateStr}). Try a more recent date window or 1D timeframe.`,
    };
  }

  type YahooChartPayload = {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
      error?: { description?: string };
    };
  };

  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let jsonPayload: YahooChartPayload | null = null;
  let lastErrorMsg = '';

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${encodeURIComponent(yahooCfg.interval)}&period1=${Math.floor(effectiveFromSec)}&period2=${Math.floor(reqEndSec)}&includePrePost=true`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        jsonPayload = (await res.json()) as YahooChartPayload;
        break;
      }
      lastErrorMsg = `HTTP ${res.status}`;
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (!jsonPayload?.chart?.result?.[0]) {
    return {
      candles: [],
      source: `Yahoo Finance (${ticker})`,
      requestedStartIso,
      requestedEndIso,
      actualCoverageStartIso: null,
      actualCoverageEndIso: null,
      coverageLimited: true,
      coverageMessage:
        jsonPayload?.chart?.error?.description ||
        clampedNotice ||
        `Historical data unavailable for ${cleanSymbol} (${timeframe}) in this range (${lastErrorMsg || 'No data'}).`,
    };
  }

  const resObj = jsonPayload.chart.result[0];
  const timestamps = resObj.timestamp || [];
  const q = resObj.indicators?.quote?.[0];
  const dedup = new Map<number, Candle>();

  if (q) {
    for (let i = 0; i < timestamps.length; i++) {
      const t = Math.floor(Number(timestamps[i]));
      const o = q.open?.[i];
      const h = q.high?.[i];
      const l = q.low?.[i];
      const c = q.close?.[i];
      const v = q.volume?.[i] ?? 0;
      if (
        Number.isFinite(t) &&
        t > 0 &&
        o != null &&
        h != null &&
        l != null &&
        c != null &&
        Number.isFinite(o) &&
        Number.isFinite(h) &&
        Number.isFinite(l) &&
        Number.isFinite(c) &&
        o > 0 &&
        h >= l
      ) {
        dedup.set(t, {
          time: t,
          open: Number(o),
          high: Number(h),
          low: Number(l),
          close: Number(c),
          volume: Number.isFinite(Number(v)) ? Number(v) : 0,
        });
      }
    }
  }

  let candles = Array.from(dedup.values()).sort((a, b) => a.time - b.time);
  if (yahooCfg.aggregateSec) {
    candles = aggregateCandles(candles, yahooCfg.aggregateSec);
  }

  const inst = INSTRUMENTS.find((i) => i.symbol === cleanSymbol);
  const decimals = inst?.decimals ?? 5;
  if ((cleanSymbol === 'XAUUSD' || cleanSymbol === 'XAGUSD') && candles.length > 0 && reqEndSec >= nowSec - 30 * 86400) {
    const spot = await fetchSpotMetalPrice(cleanSymbol === 'XAUUSD' ? 'XAU' : 'XAG');
    if (spot && Number.isFinite(spot)) {
      const lastClose = candles[candles.length - 1].close;
      const basis = spot - lastClose;
      if (Math.abs(basis) > 0 && Math.abs(basis) < spot * 0.08) {
        candles = candles.map((bar) => ({
          ...bar,
          open: Number((bar.open + basis).toFixed(decimals)),
          high: Number((bar.high + basis).toFixed(decimals)),
          low: Number((bar.low + basis).toFixed(decimals)),
          close: Number((bar.close + basis).toFixed(decimals)),
        }));
      }
    }
  }

  const inReq = candles.filter((c) => c.time >= reqStartSec && c.time <= reqEndSec);
  const actualCoverageStartIso = inReq.length > 0 ? new Date(inReq[0].time * 1000).toISOString() : null;
  const actualCoverageEndIso = inReq.length > 0 ? new Date(inReq[inReq.length - 1].time * 1000).toISOString() : null;

  return {
    candles,
    source:
      cleanSymbol === 'XAUUSD' || cleanSymbol === 'XAGUSD'
        ? `Yahoo Finance COMEX (${ticker}) Spot-Calibrated`
        : `Yahoo Finance (${ticker})`,
    requestedStartIso,
    requestedEndIso,
    actualCoverageStartIso,
    actualCoverageEndIso,
    coverageLimited: Boolean(clampedNotice) || inReq.length === 0,
    coverageMessage:
      inReq.length === 0
        ? `Zero OHLCV candles found for ${cleanSymbol} (${timeframe}) in ${startDateStr}..${endDateStr}. ${clampedNotice || ''}`.trim()
        : clampedNotice,
  };
}

