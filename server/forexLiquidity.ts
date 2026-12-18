import type {
  Candle,
  ForexLiquidityCategory,
  ForexLiquidityDensityBin,
  ForexLiquidityHeatmapResponse,
  ForexLiquidityIntensity,
  ForexLiquidityPairInfo,
  ForexLiquiditySummary,
  ForexLiquidityTimeframe,
  ForexLiquidityZone,
} from '../src/types/trading.ts';
import {
  findInstrumentMeta,
  getEffectiveInstruments,
  getMarketCandles,
  getMarketQuote,
  resolveMarketSymbol,
} from './marketData.ts';

export const FOREX_HEATMAP_TIMEFRAMES: ForexLiquidityTimeframe[] = [
  '1m',
  '5m',
  '15m',
  '30m',
  '1H',
  '4H',
  '1D',
  '1W',
];

const VALID_FOREX_TF_SET = new Set<string>(FOREX_HEATMAP_TIMEFRAMES);

/**
 * Extensible registry of supported Forex & Metals pairs for Liquidity Heatmap.
 * Strictly Forex + Gold/Silver only (never copies Crypto liquidation data).
 */
export const FOREX_HEATMAP_PAIRS: ForexLiquidityPairInfo[] = [
  // Major Forex Pairs (7)
  { symbol: 'EURUSD', displayPair: 'EUR/USD', name: 'Euro / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:EUR_USD' },
  { symbol: 'GBPUSD', displayPair: 'GBP/USD', name: 'British Pound / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:GBP_USD' },
  { symbol: 'USDJPY', displayPair: 'USD/JPY', name: 'US Dollar / Japanese Yen', group: 'MAJOR', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:USD_JPY' },
  { symbol: 'USDCHF', displayPair: 'USD/CHF', name: 'US Dollar / Swiss Franc', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:USD_CHF' },
  { symbol: 'AUDUSD', displayPair: 'AUD/USD', name: 'Australian Dollar / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:AUD_USD' },
  { symbol: 'USDCAD', displayPair: 'USD/CAD', name: 'US Dollar / Canadian Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:USD_CAD' },
  { symbol: 'NZDUSD', displayPair: 'NZD/USD', name: 'New Zealand Dollar / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:NZD_USD' },

  // Gold and Silver (2)
  { symbol: 'XAUUSD', displayPair: 'XAU/USD', name: 'Gold / US Dollar (Spot)', group: 'METALS', decimals: 2, pipSize: 0.1, providerLabel: 'OANDA:XAU_USD Spot' },
  { symbol: 'XAGUSD', displayPair: 'XAG/USD', name: 'Silver / US Dollar (Spot)', group: 'METALS', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:XAG_USD Spot' },

  // Minor and Cross Pairs (10)
  { symbol: 'EURGBP', displayPair: 'EUR/GBP', name: 'Euro / British Pound', group: 'CROSS', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:EUR_GBP' },
  { symbol: 'EURJPY', displayPair: 'EUR/JPY', name: 'Euro / Japanese Yen', group: 'CROSS', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:EUR_JPY' },
  { symbol: 'GBPJPY', displayPair: 'GBP/JPY', name: 'British Pound / Japanese Yen', group: 'CROSS', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:GBP_JPY' },
  { symbol: 'EURAUD', displayPair: 'EUR/AUD', name: 'Euro / Australian Dollar', group: 'CROSS', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:EUR_AUD' },
  { symbol: 'GBPAUD', displayPair: 'GBP/AUD', name: 'British Pound / Australian Dollar', group: 'CROSS', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:GBP_AUD' },
  { symbol: 'AUDJPY', displayPair: 'AUD/JPY', name: 'Australian Dollar / Japanese Yen', group: 'CROSS', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:AUD_JPY' },
  { symbol: 'CADJPY', displayPair: 'CAD/JPY', name: 'Canadian Dollar / Japanese Yen', group: 'CROSS', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:CAD_JPY' },
  { symbol: 'CHFJPY', displayPair: 'CHF/JPY', name: 'Swiss Franc / Japanese Yen', group: 'CROSS', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:CHF_JPY' },
  { symbol: 'EURCHF', displayPair: 'EUR/CHF', name: 'Euro / Swiss Franc', group: 'CROSS', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:EUR_CHF' },
  { symbol: 'GBPCHF', displayPair: 'GBP/CHF', name: 'British Pound / Swiss Franc', group: 'CROSS', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:GBP_CHF' },
];

const CORE_PAIR_MAP = new Map(FOREX_HEATMAP_PAIRS.map((p) => [p.symbol, p]));

export function getSupportedForexHeatmapPairs(): ForexLiquidityPairInfo[] {
  const effective = getEffectiveInstruments();
  const list = [...FOREX_HEATMAP_PAIRS];
  for (const inst of effective) {
    if ((inst.category === 'FOREX' || inst.category === 'GOLD') && !CORE_PAIR_MAP.has(inst.symbol)) {
      const displayPair =
        inst.symbol.length === 6 ? `${inst.symbol.slice(0, 3)}/${inst.symbol.slice(3)}` : inst.symbol;
      list.push({
        symbol: inst.symbol,
        displayPair,
        name: inst.name,
        group: inst.category === 'GOLD' ? 'METALS' : 'CROSS',
        decimals: inst.decimals,
        pipSize: inst.pipSize,
        providerLabel: inst.providerLabel,
      });
    }
  }
  return list;
}

export function resolveForexHeatmapPair(rawSymbol: string): ForexLiquidityPairInfo | null {
  const raw = String(rawSymbol || '').replace('/', '').trim().toUpperCase();
  if (!raw) return null;
  const cleaned = resolveMarketSymbol(raw);
  const core = CORE_PAIR_MAP.get(cleaned);
  if (core) return core;
  const meta = findInstrumentMeta(cleaned);
  if (meta && (meta.category === 'FOREX' || meta.category === 'GOLD')) {
    const displayPair =
      meta.symbol.length === 6 ? `${meta.symbol.slice(0, 3)}/${meta.symbol.slice(3)}` : meta.symbol;
    return {
      symbol: meta.symbol,
      displayPair,
      name: meta.name,
      group: meta.category === 'GOLD' ? 'METALS' : 'CROSS',
      decimals: meta.decimals,
      pipSize: meta.pipSize,
      providerLabel: meta.providerLabel,
    };
  }
  return null;
}

export function normalizeForexTimeframe(raw: string): ForexLiquidityTimeframe {
  const trimmed = String(raw || '1H').trim();
  if (VALID_FOREX_TF_SET.has(trimmed)) return trimmed as ForexLiquidityTimeframe;
  const upper = trimmed.toUpperCase();
  if (upper === '1H' || upper === '60' || upper === 'H1') return '1H';
  if (upper === '4H' || upper === '240' || upper === 'H4') return '4H';
  if (upper === '1D' || upper === 'D1' || upper === 'D') return '1D';
  if (upper === '1W' || upper === 'W1' || upper === 'W') return '1W';
  const lower = trimmed.toLowerCase();
  if (VALID_FOREX_TF_SET.has(lower)) return lower as ForexLiquidityTimeframe;
  return '1H';
}

const METHODOLOGY_BLOCK = {
  priceDataType: 'ACTUAL_OHLC_MARKET_DATA' as const,
  liquidityDataType: 'ALGORITHMIC_LIQUIDITY_ESTIMATION' as const,
  title: 'AH Quant Forex Liquidity Structure & Stop-Concentration Model',
  calculationSummary:
    'Price candles are live/historical OHLC bars from OANDA real-time feed and verified FX spot fallback. Liquidity zones (BSL, SSL, EQH, EQL, PDH/PDL, PWH/PWL, Session H/L, Swing H/L, Sweeps, Stop Concentration, High-Interest) are algorithmically estimated from pivot symmetry, multi-touch clustering within pip/ATR tolerance, wick rejection density, completed session extremes, and subsequent sweep detection.',
  otcDisclosure:
    'OTC Decentralized Forex Notice: Spot Forex and Gold/Silver are decentralized OTC markets without a centralized exchange order book or forced-liquidation feed. Highlighted zones are quantitative algorithmic estimations derived strictly from real OHLC price structure — never fabricated institutional limit orders.',
  confidenceLimitations: [
    'Higher timeframe pivots (PDH/PDL, PWH/PWL, 4H/1D swings) generally hold stronger estimated stop-concentration probability than 1m micro pivots.',
    'OTC spot FX volume represents dealer tick activity rather than aggregate global interbank notional depth.',
    'Swept liquidity levels remain marked for structural context until significant displacement occurs away from the zone.',
  ],
};

interface CachedHeatmap {
  data: ForexLiquidityHeatmapResponse;
  expiresAt: number;
}

const heatmapCache = new Map<string, CachedHeatmap>();

function roundPrice(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function calcAtr(candles: Candle[], period = 14): number | null {
  if (candles.length < period + 2) {
    if (candles.length === 0) return null;
    const avgRange = candles.reduce((s, c) => s + Math.max(0, c.high - c.low), 0) / candles.length;
    return avgRange > 0 ? avgRange : null;
  }
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose)));
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
  }
  return atr > 0 ? atr : null;
}

function toIntensity(score: number): ForexLiquidityIntensity {
  if (score >= 70) return 'HIGH';
  if (score >= 42) return 'MEDIUM';
  return 'LOW';
}

interface SwingPivot {
  index: number;
  time: number;
  price: number;
  wickEnd: number;
  bodyEdge: number;
  kind: 'HIGH' | 'LOW';
  prominence: number;
}

function detectSwings(candles: Candle[], leftBars: number, rightBars: number): SwingPivot[] {
  const out: SwingPivot[] = [];
  if (candles.length < leftBars + rightBars + 3) return out;
  for (let i = leftBars; i < candles.length - rightBars; i++) {
    const curr = candles[i];
    let isHigh = true;
    let isLow = true;
    let minLowAround = curr.low;
    let maxHighAround = curr.high;

    for (let j = i - leftBars; j <= i + rightBars; j++) {
      if (j === i) continue;
      if (candles[j].high >= curr.high) isHigh = false;
      if (candles[j].low <= curr.low) isLow = false;
      if (candles[j].low < minLowAround) minLowAround = candles[j].low;
      if (candles[j].high > maxHighAround) maxHighAround = candles[j].high;
    }

    if (isHigh) {
      out.push({
        index: i,
        time: curr.time,
        price: curr.high,
        wickEnd: curr.high,
        bodyEdge: Math.max(curr.open, curr.close),
        kind: 'HIGH',
        prominence: Math.max(0, curr.high - minLowAround),
      });
    }
    if (isLow) {
      out.push({
        index: i,
        time: curr.time,
        price: curr.low,
        wickEnd: curr.low,
        bodyEdge: Math.min(curr.open, curr.close),
        kind: 'LOW',
        prominence: Math.max(0, maxHighAround - curr.low),
      });
    }
  }
  return out;
}

function evaluateSweepAfterTime(
  candles: Candle[],
  level: number,
  side: 'ABOVE' | 'BELOW',
  afterTime: number,
  tolerance: number
): { swept: boolean; sweptAtTime: number | null; sweptCount: number } {
  let sweptCount = 0;
  let sweptAtTime: number | null = null;
  for (const c of candles) {
    if (c.time <= afterTime) continue;
    if (side === 'ABOVE') {
      if (c.high > level + tolerance * 0.15) {
        sweptCount += 1;
        sweptAtTime = c.time;
      }
    } else {
      if (c.low < level - tolerance * 0.15) {
        sweptCount += 1;
        sweptAtTime = c.time;
      }
    }
  }
  return { swept: sweptCount > 0, sweptAtTime, sweptCount };
}

function computePreviousSessionExtremes(intradayCandles: Candle[]): {
  asiaHigh: number | null;
  asiaLow: number | null;
  asiaStart: number | null;
  londonHigh: number | null;
  londonLow: number | null;
  londonStart: number | null;
  nyHigh: number | null;
  nyLow: number | null;
  nyStart: number | null;
} {
  type SessionBucket = { high: number; low: number; startTime: number; endTime: number; count: number };
  const buckets = new Map<string, SessionBucket>();

  for (const c of intradayCandles) {
    const d = new Date(c.time * 1000);
    const hour = d.getUTCHours();
    const dateKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate()
    ).padStart(2, '0')}`;

    let sessionName: 'ASIA' | 'LONDON' | 'NY' | null = null;
    if (hour >= 0 && hour < 7) sessionName = 'ASIA';
    else if (hour >= 7 && hour < 13) sessionName = 'LONDON';
    else if (hour >= 13 && hour < 21) sessionName = 'NY';
    if (!sessionName) continue;

    const k = `${dateKey}:${sessionName}`;
    const existing = buckets.get(k);
    if (!existing) {
      buckets.set(k, {
        high: c.high,
        low: c.low,
        startTime: c.time,
        endTime: c.time,
        count: 1,
      });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.endTime = Math.max(existing.endTime, c.time);
      existing.count += 1;
    }
  }

  const pickCompleted = (sess: 'ASIA' | 'LONDON' | 'NY'): SessionBucket | null => {
    const list = Array.from(buckets.entries())
      .filter(([key, val]) => key.endsWith(`:${sess}`) && val.count >= 2)
      .sort((a, b) => b[1].endTime - a[1].endTime);
    if (list.length === 0) return null;
    // If latest candle is currently inside the most recent bucket, use the prior completed session if present
    const lastCandle = intradayCandles[intradayCandles.length - 1];
    if (lastCandle) {
      const ld = new Date(lastCandle.time * 1000);
      const lh = ld.getUTCHours();
      const lKey = `${ld.getUTCFullYear()}-${String(ld.getUTCMonth() + 1).padStart(2, '0')}-${String(
        ld.getUTCDate()
      ).padStart(2, '0')}:${sess}`;
      const inCurrentHour =
        (sess === 'ASIA' && lh >= 0 && lh < 7) ||
        (sess === 'LONDON' && lh >= 7 && lh < 13) ||
        (sess === 'NY' && lh >= 13 && lh < 21);
      if (inCurrentHour && list[0][0] === lKey && list.length > 1) {
        return list[1][1];
      }
    }
    return list[0][1];
  };

  const asia = pickCompleted('ASIA');
  const london = pickCompleted('LONDON');
  const ny = pickCompleted('NY');

  return {
    asiaHigh: asia ? asia.high : null,
    asiaLow: asia ? asia.low : null,
    asiaStart: asia ? asia.startTime : null,
    londonHigh: london ? london.high : null,
    londonLow: london ? london.low : null,
    londonStart: london ? london.startTime : null,
    nyHigh: ny ? ny.high : null,
    nyLow: ny ? ny.low : null,
    nyStart: ny ? ny.startTime : null,
  };
}

export async function getForexLiquidityHeatmap(params: {
  symbol: string;
  timeframe: string;
  lookbackBars?: number;
  forceRefresh?: boolean;
}): Promise<ForexLiquidityHeatmapResponse> {
  const pair = resolveForexHeatmapPair(params.symbol);
  const timeframe = normalizeForexTimeframe(params.timeframe);
  const lookbackBars = Math.max(80, Math.min(480, Math.round(Number(params.lookbackBars) || 220)));

  if (!pair) {
    const fallbackPair = FOREX_HEATMAP_PAIRS[0];
    return {
      symbol: String(params.symbol || '').toUpperCase(),
      displayPair: String(params.symbol || '').toUpperCase(),
      pairInfo: fallbackPair,
      timeframe,
      lookbackBars,
      status: 'UNAVAILABLE',
      errorMessage: `Pair "${params.symbol}" is not in the supported Forex / Spot Metals registry.`,
      source: 'None',
      latencyMs: 0,
      lastUpdated: new Date().toISOString(),
      serverTimeMs: Date.now(),
      currentPrice: null,
      bid: null,
      ask: null,
      spreadPips: null,
      atr: null,
      atrPips: null,
      candles: [],
      zones: [],
      densityBins: [],
      summary: {
        nearestBsl: null,
        nearestSsl: null,
        strongestAbove: null,
        strongestBelow: null,
        pdh: null,
        pdl: null,
        pwh: null,
        pwl: null,
        asiaHigh: null,
        asiaLow: null,
        londonHigh: null,
        londonLow: null,
        nyHigh: null,
        nyLow: null,
        totalZones: 0,
        highIntensityCount: 0,
        sweptCount: 0,
        dominantBias: 'UNAVAILABLE',
      },
      methodology: METHODOLOGY_BLOCK,
      supportedPairs: getSupportedForexHeatmapPairs(),
      supportedTimeframes: FOREX_HEATMAP_TIMEFRAMES,
    };
  }

  const cacheKey = `${pair.symbol}:${timeframe}:${lookbackBars}`;
  if (!params.forceRefresh) {
    const hit = heatmapCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.data;
    }
  }

  const t0 = Date.now();
  try {
    // Primary OHLC feed + Higher-TF & Intraday reference feeds (reusing real OANDA/Yahoo marketData engine)
    const [primaryRes, dailyRes, weeklyRes, intradayRes, quoteRes] = await Promise.all([
      getMarketCandles(pair.symbol, timeframe),
      timeframe === '1D'
        ? Promise.resolve(null)
        : getMarketCandles(pair.symbol, '1D').catch(() => null),
      timeframe === '1W'
        ? Promise.resolve(null)
        : getMarketCandles(pair.symbol, '1W').catch(() => null),
      timeframe === '1D' || timeframe === '1W'
        ? getMarketCandles(pair.symbol, '1H').catch(() => null)
        : timeframe === '4H'
        ? getMarketCandles(pair.symbol, '1H').catch(() => null)
        : Promise.resolve(null),
      getMarketQuote(pair.symbol).catch(() => null),
    ]);

    const allCandles = primaryRes.candles || [];
    if (allCandles.length < 15) {
      throw new Error(`Insufficient real OHLC bars returned for ${pair.displayPair} (${timeframe}).`);
    }

    const candles = allCandles.slice(-lookbackBars);
    const lastCandle = candles[candles.length - 1];
    const currentPrice = roundPrice(
      quoteRes?.price && quoteRes.price > 0 ? quoteRes.price : lastCandle.close,
      pair.decimals
    );
    const bid = quoteRes?.bid ? roundPrice(quoteRes.bid, pair.decimals) : null;
    const ask = quoteRes?.ask ? roundPrice(quoteRes.ask, pair.decimals) : null;
    const spreadPips =
      bid !== null && ask !== null && ask >= bid
        ? Number(((ask - bid) / pair.pipSize).toFixed(2))
        : null;

    const atrRaw = calcAtr(candles, 14) || Math.max(pair.pipSize * 8, lastCandle.high - lastCandle.low);
    const atr = roundPrice(atrRaw, pair.decimals + 1);
    const atrPips = Number((atrRaw / pair.pipSize).toFixed(1));
    const zoneHalfBand = Math.max(pair.pipSize * 2.5, atrRaw * 0.16);
    const eqTolerance = Math.max(pair.pipSize * 4, atrRaw * 0.22);

    const zones: ForexLiquidityZone[] = [];
    const dec = pair.decimals;
    const pip = pair.pipSize;

    const makeZone = (input: {
      id: string;
      category: ForexLiquidityCategory;
      label: string;
      shortTag: string;
      price: number;
      bandHalf?: number;
      touches: number;
      score: number;
      swept: boolean;
      sweptAtTime: number | null;
      sweptCount: number;
      anchorTimes: number[];
      contributingFactors: string[];
      explanation: string;
    }): ForexLiquidityZone => {
      const p = roundPrice(input.price, dec);
      const half = input.bandHalf ?? zoneHalfBand;
      const clampedScore = Math.max(12, Math.min(99, Math.round(input.score)));
      const intensity = toIntensity(clampedScore);
      const distPips = Number(((p - currentPrice) / pip).toFixed(1));
      const distPct = currentPrice > 0 ? Number((((p - currentPrice) / currentPrice) * 100).toFixed(3)) : 0;
      const side: ForexLiquidityZone['side'] =
        Math.abs(p - currentPrice) <= half * 0.35
          ? 'AT_PRICE'
          : p > currentPrice
          ? 'ABOVE_PRICE'
          : 'BELOW_PRICE';
      return {
        id: input.id,
        category: input.category,
        side,
        label: input.label,
        shortTag: input.shortTag,
        price: p,
        priceLow: roundPrice(p - half, dec),
        priceHigh: roundPrice(p + half, dec),
        distancePips: distPips,
        distancePct: distPct,
        touches: input.touches,
        score: clampedScore,
        intensity,
        swept: input.swept,
        sweptAtTime: input.sweptAtTime,
        sweptCount: input.sweptCount,
        anchorTimes: input.anchorTimes,
        contributingFactors: input.contributingFactors,
        estimatedDensityLabel: `${intensity} (${clampedScore}/100)`,
        explanation: input.explanation,
        dataType: 'ALGORITHMIC_LIQUIDITY_ESTIMATION',
      };
    };

    // 1. Fractal Swing Highs & Lows + BSL / SSL / EQH / EQL
    const swingLook = candles.length >= 160 ? 4 : 3;
    const swings = detectSwings(candles, swingLook, swingLook);
    const swingHighs = swings.filter((s) => s.kind === 'HIGH');
    const swingLows = swings.filter((s) => s.kind === 'LOW');

    // Cluster equal highs
    const usedHighIdx = new Set<number>();
    for (let i = 0; i < swingHighs.length; i++) {
      if (usedHighIdx.has(i)) continue;
      const anchor = swingHighs[i];
      const cluster: SwingPivot[] = [anchor];
      for (let j = i + 1; j < swingHighs.length; j++) {
        if (usedHighIdx.has(j)) continue;
        if (Math.abs(swingHighs[j].price - anchor.price) <= eqTolerance) {
          cluster.push(swingHighs[j]);
          usedHighIdx.add(j);
        }
      }
      usedHighIdx.add(i);

      const levelPrice = Math.max(...cluster.map((c) => c.price));
      const latestAnchor = Math.max(...cluster.map((c) => c.time));
      const sweep = evaluateSweepAfterTime(candles, levelPrice, 'ABOVE', latestAnchor, eqTolerance);
      const recencyBonus = ((anchor.index / Math.max(1, candles.length)) * 14);
      const promScore = Math.min(24, (Math.max(...cluster.map((c) => c.prominence)) / Math.max(1e-9, atrRaw)) * 9);

      if (cluster.length >= 2) {
        const eqScore = Math.min(96, 56 + cluster.length * 10 + promScore * 0.6 + recencyBonus * 0.5 - (sweep.swept ? 16 : 0));
        zones.push(
          makeZone({
            id: `eqh-${pair.symbol}-${anchor.time}`,
            category: 'EQH',
            label: `Equal Highs (${cluster.length} touches)`,
            shortTag: `EQH x${cluster.length}`,
            price: levelPrice,
            touches: cluster.length,
            score: eqScore,
            swept: sweep.swept,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: cluster.map((c) => c.time),
            contributingFactors: [`${cluster.length} aligned swing highs within ${atrPips}p ATR cluster`, 'High probability resting buy-stops'],
            explanation: `Cluster of ${cluster.length} nearly equal swing highs around ${roundPrice(levelPrice, dec)}. Traders often place buy-stops and breakout orders directly above equal highs.`,
          })
        );
        zones.push(
          makeZone({
            id: `bsl-eqh-${pair.symbol}-${anchor.time}`,
            category: 'BSL',
            label: `Buy-Side Liquidity Pool (Above EQH)`,
            shortTag: 'BSL POOL',
            price: levelPrice + zoneHalfBand * 0.45,
            bandHalf: zoneHalfBand * 1.15,
            touches: cluster.length,
            score: eqScore + 4,
            swept: sweep.swept,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: cluster.map((c) => c.time),
            contributingFactors: ['Equal Highs Stop Pool', 'Short Seller Stop-Loss Cluster'],
            explanation: `Estimated Buy-Side Liquidity pocket slightly above equal highs where short stop-losses and breakout buy-stops concentrate.`,
          })
        );
      } else {
        const swingScore = Math.min(90, 42 + promScore + recencyBonus - (sweep.swept ? 18 : 0));
        zones.push(
          makeZone({
            id: `swh-${pair.symbol}-${anchor.time}`,
            category: 'SWING_HL',
            label: `Swing High Resistance`,
            shortTag: 'SWING H',
            price: levelPrice,
            touches: 1,
            score: swingScore,
            swept: sweep.swept,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: [anchor.time],
            contributingFactors: ['Fractal Swing High', `${(anchor.prominence / atrRaw).toFixed(1)}x ATR leg prominence`],
            explanation: `Major swing high pivot formed at ${roundPrice(levelPrice, dec)} with protective short stops typically resting above the wick.`,
          })
        );
        if (!sweep.swept && levelPrice > currentPrice) {
          zones.push(
            makeZone({
              id: `bsl-sw-${pair.symbol}-${anchor.time}`,
              category: 'BSL',
              label: `Buy-Side Liquidity (Above Swing High)`,
              shortTag: 'BSL',
              price: levelPrice + zoneHalfBand * 0.3,
              touches: 1,
              score: swingScore + 2,
              swept: false,
              sweptAtTime: null,
              sweptCount: 0,
              anchorTimes: [anchor.time],
              contributingFactors: ['Untapped Swing High', 'Estimated Short Stop Placement'],
              explanation: `Untapped buy-side liquidity sitting above prominent swing high ${roundPrice(levelPrice, dec)}.`,
            })
          );
        }
      }

      // Sweep area record if recently swept with rejection wick
      if (sweep.swept && sweep.sweptAtTime) {
        const sweepCandle = candles.find((c) => c.time === sweep.sweptAtTime);
        const closedBackInside = sweepCandle ? sweepCandle.close < levelPrice : false;
        zones.push(
          makeZone({
            id: `sweep-h-${pair.symbol}-${anchor.time}`,
            category: 'SWEEP_AREA',
            label: closedBackInside ? 'Upside Liquidity Sweep (Rejected)' : 'Upside Level Run / Swept',
            shortTag: closedBackInside ? 'SWEPT REJ ▲' : 'SWEPT ▲',
            price: sweepCandle ? sweepCandle.high : levelPrice,
            touches: cluster.length + sweep.sweptCount,
            score: closedBackInside ? 76 : 54,
            swept: true,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: [anchor.time, sweep.sweptAtTime],
            contributingFactors: [
              closedBackInside ? 'Wick pierced level & closed back inside range' : 'High breached above pivot',
              `${sweep.sweptCount} sweep bar(s)`,
            ],
            explanation: closedBackInside
              ? `Price wicked above ${roundPrice(levelPrice, dec)} triggering resting buy-stops, then closed back below — classic liquidity sweep signature.`
              : `Prior high at ${roundPrice(levelPrice, dec)} was penetrated.`,
          })
        );
      }
    }

    // Cluster equal lows
    const usedLowIdx = new Set<number>();
    for (let i = 0; i < swingLows.length; i++) {
      if (usedLowIdx.has(i)) continue;
      const anchor = swingLows[i];
      const cluster: SwingPivot[] = [anchor];
      for (let j = i + 1; j < swingLows.length; j++) {
        if (usedLowIdx.has(j)) continue;
        if (Math.abs(swingLows[j].price - anchor.price) <= eqTolerance) {
          cluster.push(swingLows[j]);
          usedLowIdx.add(j);
        }
      }
      usedLowIdx.add(i);

      const levelPrice = Math.min(...cluster.map((c) => c.price));
      const latestAnchor = Math.max(...cluster.map((c) => c.time));
      const sweep = evaluateSweepAfterTime(candles, levelPrice, 'BELOW', latestAnchor, eqTolerance);
      const recencyBonus = ((anchor.index / Math.max(1, candles.length)) * 14);
      const promScore = Math.min(24, (Math.max(...cluster.map((c) => c.prominence)) / Math.max(1e-9, atrRaw)) * 9);

      if (cluster.length >= 2) {
        const eqScore = Math.min(96, 56 + cluster.length * 10 + promScore * 0.6 + recencyBonus * 0.5 - (sweep.swept ? 16 : 0));
        zones.push(
          makeZone({
            id: `eql-${pair.symbol}-${anchor.time}`,
            category: 'EQL',
            label: `Equal Lows (${cluster.length} touches)`,
            shortTag: `EQL x${cluster.length}`,
            price: levelPrice,
            touches: cluster.length,
            score: eqScore,
            swept: sweep.swept,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: cluster.map((c) => c.time),
            contributingFactors: [`${cluster.length} aligned swing lows within ${atrPips}p ATR cluster`, 'High probability resting sell-stops'],
            explanation: `Cluster of ${cluster.length} equal swing lows around ${roundPrice(levelPrice, dec)}. Long stop-losses and breakdown sell-stops tend to accumulate underneath.`,
          })
        );
        zones.push(
          makeZone({
            id: `ssl-eql-${pair.symbol}-${anchor.time}`,
            category: 'SSL',
            label: `Sell-Side Liquidity Pool (Below EQL)`,
            shortTag: 'SSL POOL',
            price: levelPrice - zoneHalfBand * 0.45,
            bandHalf: zoneHalfBand * 1.15,
            touches: cluster.length,
            score: eqScore + 4,
            swept: sweep.swept,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: cluster.map((c) => c.time),
            contributingFactors: ['Equal Lows Stop Pool', 'Long Trader Stop-Loss Cluster'],
            explanation: `Estimated Sell-Side Liquidity pocket directly underneath equal lows where protective sell-stops cluster.`,
          })
        );
      } else {
        const swingScore = Math.min(90, 42 + promScore + recencyBonus - (sweep.swept ? 18 : 0));
        zones.push(
          makeZone({
            id: `swl-${pair.symbol}-${anchor.time}`,
            category: 'SWING_HL',
            label: `Swing Low Support`,
            shortTag: 'SWING L',
            price: levelPrice,
            touches: 1,
            score: swingScore,
            swept: sweep.swept,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: [anchor.time],
            contributingFactors: ['Fractal Swing Low', `${(anchor.prominence / atrRaw).toFixed(1)}x ATR bounce prominence`],
            explanation: `Major swing low pivot at ${roundPrice(levelPrice, dec)} with protective long stops typically resting underneath.`,
          })
        );
        if (!sweep.swept && levelPrice < currentPrice) {
          zones.push(
            makeZone({
              id: `ssl-sw-${pair.symbol}-${anchor.time}`,
              category: 'SSL',
              label: `Sell-Side Liquidity (Below Swing Low)`,
              shortTag: 'SSL',
              price: levelPrice - zoneHalfBand * 0.3,
              touches: 1,
              score: swingScore + 2,
              swept: false,
              sweptAtTime: null,
              sweptCount: 0,
              anchorTimes: [anchor.time],
              contributingFactors: ['Untapped Swing Low', 'Estimated Long Stop Placement'],
              explanation: `Untapped sell-side liquidity beneath prominent swing low ${roundPrice(levelPrice, dec)}.`,
            })
          );
        }
      }

      if (sweep.swept && sweep.sweptAtTime) {
        const sweepCandle = candles.find((c) => c.time === sweep.sweptAtTime);
        const closedBackInside = sweepCandle ? sweepCandle.close > levelPrice : false;
        zones.push(
          makeZone({
            id: `sweep-l-${pair.symbol}-${anchor.time}`,
            category: 'SWEEP_AREA',
            label: closedBackInside ? 'Downside Liquidity Sweep (Rejected)' : 'Downside Level Run / Swept',
            shortTag: closedBackInside ? 'SWEPT REJ ▼' : 'SWEPT ▼',
            price: sweepCandle ? sweepCandle.low : levelPrice,
            touches: cluster.length + sweep.sweptCount,
            score: closedBackInside ? 76 : 54,
            swept: true,
            sweptAtTime: sweep.sweptAtTime,
            sweptCount: sweep.sweptCount,
            anchorTimes: [anchor.time, sweep.sweptAtTime],
            contributingFactors: [
              closedBackInside ? 'Wick pierced below low & closed back inside' : 'Low breached below pivot',
              `${sweep.sweptCount} sweep bar(s)`,
            ],
            explanation: closedBackInside
              ? `Price wicked below ${roundPrice(levelPrice, dec)} clearing sell-stops, then closed back above — downside liquidity sweep signature.`
              : `Prior low at ${roundPrice(levelPrice, dec)} was penetrated.`,
          })
        );
      }
    }

    // 2. Previous Day High / Low (PDH / PDL) from Daily Candles
    const dailyCandles = timeframe === '1D' ? candles : dailyRes?.candles || [];
    let pdh: number | null = null;
    let pdl: number | null = null;
    if (dailyCandles.length >= 2) {
      const prevDay = dailyCandles[dailyCandles.length - 2];
      pdh = roundPrice(prevDay.high, dec);
      pdl = roundPrice(prevDay.low, dec);
      const pdhSweep = evaluateSweepAfterTime(candles, pdh, 'ABOVE', prevDay.time, eqTolerance * 0.6);
      const pdlSweep = evaluateSweepAfterTime(candles, pdl, 'BELOW', prevDay.time, eqTolerance * 0.6);

      zones.push(
        makeZone({
          id: `pdh-${pair.symbol}`,
          category: 'PDH_PDL',
          label: 'Previous Day High (PDH)',
          shortTag: 'PDH',
          price: pdh,
          touches: 1 + pdhSweep.sweptCount,
          score: pdhSweep.swept ? 68 : 88,
          swept: pdhSweep.swept,
          sweptAtTime: pdhSweep.sweptAtTime,
          sweptCount: pdhSweep.sweptCount,
          anchorTimes: [prevDay.time],
          contributingFactors: ['Prior Daily Session High', 'Primary Intraday Institutional Draw on Liquidity'],
          explanation: `Previous completed daily candle high at ${pdh}. Widely monitored institutional reference level where resting stops and breakout orders concentrate.`,
        })
      );
      zones.push(
        makeZone({
          id: `pdl-${pair.symbol}`,
          category: 'PDH_PDL',
          label: 'Previous Day Low (PDL)',
          shortTag: 'PDL',
          price: pdl,
          touches: 1 + pdlSweep.sweptCount,
          score: pdlSweep.swept ? 68 : 88,
          swept: pdlSweep.swept,
          sweptAtTime: pdlSweep.sweptAtTime,
          sweptCount: pdlSweep.sweptCount,
          anchorTimes: [prevDay.time],
          contributingFactors: ['Prior Daily Session Low', 'Primary Intraday Institutional Draw on Liquidity'],
          explanation: `Previous completed daily candle low at ${pdl}. Key institutional liquidity draw.`,
        })
      );
    }

    // 3. Previous Week High / Low (PWH / PWL) from Weekly Candles
    const weeklyCandles = timeframe === '1W' ? candles : weeklyRes?.candles || [];
    let pwh: number | null = null;
    let pwl: number | null = null;
    if (weeklyCandles.length >= 2) {
      const prevWeek = weeklyCandles[weeklyCandles.length - 2];
      pwh = roundPrice(prevWeek.high, dec);
      pwl = roundPrice(prevWeek.low, dec);
      const pwhSweep = evaluateSweepAfterTime(candles, pwh, 'ABOVE', prevWeek.time, eqTolerance * 0.8);
      const pwlSweep = evaluateSweepAfterTime(candles, pwl, 'BELOW', prevWeek.time, eqTolerance * 0.8);

      zones.push(
        makeZone({
          id: `pwh-${pair.symbol}`,
          category: 'PWH_PWL',
          label: 'Previous Week High (PWH)',
          shortTag: 'PWH',
          price: pwh,
          touches: 1 + pwhSweep.sweptCount,
          score: pwhSweep.swept ? 72 : 93,
          swept: pwhSweep.swept,
          sweptAtTime: pwhSweep.sweptAtTime,
          sweptCount: pwhSweep.sweptCount,
          anchorTimes: [prevWeek.time],
          contributingFactors: ['Higher-Timeframe Weekly High', 'Strong Swing Buy-Side Liquidity Anchor'],
          explanation: `Previous completed week high at ${pwh}. Major macro liquidity pool targeted by institutional order flow.`,
        })
      );
      zones.push(
        makeZone({
          id: `pwl-${pair.symbol}`,
          category: 'PWH_PWL',
          label: 'Previous Week Low (PWL)',
          shortTag: 'PWL',
          price: pwl,
          touches: 1 + pwlSweep.sweptCount,
          score: pwlSweep.swept ? 72 : 93,
          swept: pwlSweep.swept,
          sweptAtTime: pwlSweep.sweptAtTime,
          sweptCount: pwlSweep.sweptCount,
          anchorTimes: [prevWeek.time],
          contributingFactors: ['Higher-Timeframe Weekly Low', 'Strong Swing Sell-Side Liquidity Anchor'],
          explanation: `Previous completed week low at ${pwl}. Major macro sell-side liquidity pool.`,
        })
      );
    }

    // 4. Previous Session High / Low (Asia, London, New York UTC Windows)
    const sessionSourceCandles =
      timeframe === '1D' || timeframe === '1W' || timeframe === '4H'
        ? intradayRes?.candles || candles
        : candles;
    const sess = computePreviousSessionExtremes(sessionSourceCandles);
    const sessionLevels: Array<{
      id: string;
      tag: string;
      label: string;
      val: number | null;
      start: number | null;
      side: 'ABOVE' | 'BELOW';
    }> = [
      { id: 'asia-h', tag: 'ASIA H', label: 'Asia Session High (00:00–07:00 UTC)', val: sess.asiaHigh, start: sess.asiaStart, side: 'ABOVE' },
      { id: 'asia-l', tag: 'ASIA L', label: 'Asia Session Low (00:00–07:00 UTC)', val: sess.asiaLow, start: sess.asiaStart, side: 'BELOW' },
      { id: 'lon-h', tag: 'LDN H', label: 'London Session High (07:00–13:00 UTC)', val: sess.londonHigh, start: sess.londonStart, side: 'ABOVE' },
      { id: 'lon-l', tag: 'LDN L', label: 'London Session Low (07:00–13:00 UTC)', val: sess.londonLow, start: sess.londonStart, side: 'BELOW' },
      { id: 'ny-h', tag: 'NY H', label: 'New York Session High (13:00–21:00 UTC)', val: sess.nyHigh, start: sess.nyStart, side: 'ABOVE' },
      { id: 'ny-l', tag: 'NY L', label: 'New York Session Low (13:00–21:00 UTC)', val: sess.nyLow, start: sess.nyStart, side: 'BELOW' },
    ];

    for (const sl of sessionLevels) {
      if (sl.val === null || sl.start === null) continue;
      const sweep = evaluateSweepAfterTime(candles, sl.val, sl.side, sl.start, eqTolerance * 0.5);
      zones.push(
        makeZone({
          id: `${sl.id}-${pair.symbol}`,
          category: 'SESSION_HL',
          label: sl.label,
          shortTag: sl.tag,
          price: sl.val,
          touches: 1 + sweep.sweptCount,
          score: sweep.swept ? 58 : 78,
          swept: sweep.swept,
          sweptAtTime: sweep.sweptAtTime,
          sweptCount: sweep.sweptCount,
          anchorTimes: [sl.start],
          contributingFactors: ['Completed Trading Session Extreme', 'Algorithmic Killzone Stop Reference'],
          explanation: `${sl.label} at ${roundPrice(sl.val, dec)}. Frequently targeted during session handoffs and Judas swings.`,
        })
      );
    }

    // 5. Stop-Loss Concentration & High-Interest Liquidity Clusters (Multi-factor confluence pockets)
    const structuralCandidates = zones.filter(
      (z) =>
        z.category !== 'STOP_CONCENTRATION' &&
        z.category !== 'HIGH_INTEREST' &&
        z.category !== 'SWEEP_AREA'
    );
    const mergedStopZones = new Set<string>();
    for (let i = 0; i < structuralCandidates.length; i++) {
      const base = structuralCandidates[i];
      if (mergedStopZones.has(base.id)) continue;
      const nearby = structuralCandidates.filter(
        (other) =>
          other.id !== base.id && Math.abs(other.price - base.price) <= Math.max(eqTolerance * 1.15, atrRaw * 0.3)
      );
      if (nearby.length >= 1) {
        nearby.forEach((n) => mergedStopZones.add(n.id));
        mergedStopZones.add(base.id);
        const avgPrice =
          (base.price + nearby.reduce((s, n) => s + n.price, 0)) / (1 + nearby.length);
        const maxScore = Math.max(base.score, ...nearby.map((n) => n.score));
        const factors = Array.from(new Set([base.shortTag, ...nearby.map((n) => n.shortTag)]));
        zones.push(
          makeZone({
            id: `stop-conc-${pair.symbol}-${Math.round(avgPrice / pip)}`,
            category: 'STOP_CONCENTRATION',
            label: `Stop-Loss Concentration (${factors.slice(0, 3).join(' + ')})`,
            shortTag: `STOP CONC (${factors.length})`,
            price: avgPrice,
            bandHalf: zoneHalfBand * 1.35,
            touches: base.touches + nearby.reduce((s, n) => s + n.touches, 0),
            score: Math.min(98, maxScore + factors.length * 4),
            swept: nearby.every((n) => n.swept) && base.swept,
            sweptAtTime: base.sweptAtTime,
            sweptCount: base.sweptCount,
            anchorTimes: Array.from(new Set([...base.anchorTimes, ...nearby.flatMap((n) => n.anchorTimes)])),
            contributingFactors: factors,
            explanation: `Multi-level confluence zone combining ${factors.join(', ')}. Overlapping structural extremes create higher estimated stop-loss concentration.`,
          })
        );
      }
    }

    // 6. High-Interest Wick Rejection Pockets (candles showing repeated long upper/lower rejection wicks at the same price pocket)
    const minP = Math.min(...candles.map((c) => c.low));
    const maxP = Math.max(...candles.map((c) => c.high));
    const span = Math.max(pip * 20, maxP - minP);
    const step = span / 48;
    const wickBuckets: Array<{ upper: number; lower: number; times: number[] }> = Array.from(
      { length: 48 },
      () => ({ upper: 0, lower: 0, times: [] as number[] })
    );

    for (const c of candles) {
      const bodyTop = Math.max(c.open, c.close);
      const bodyBot = Math.min(c.open, c.close);
      const upperWick = Math.max(0, c.high - bodyTop);
      const lowerWick = Math.max(0, bodyBot - c.low);
      if (upperWick >= atrRaw * 0.35) {
        const bi = Math.max(0, Math.min(47, Math.floor((c.high - minP) / step)));
        wickBuckets[bi].upper += 1;
        wickBuckets[bi].times.push(c.time);
      }
      if (lowerWick >= atrRaw * 0.35) {
        const bi = Math.max(0, Math.min(47, Math.floor((c.low - minP) / step)));
        wickBuckets[bi].lower += 1;
        wickBuckets[bi].times.push(c.time);
      }
    }

    const topInterest = wickBuckets
      .map((b, idx) => ({
        idx,
        count: b.upper + b.lower,
        side: b.upper >= b.lower ? ('HIGH' as const) : ('LOW' as const),
        price: minP + (idx + 0.5) * step,
        times: b.times,
      }))
      .filter((b) => b.count >= 3)
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    for (const hi of topInterest) {
      zones.push(
        makeZone({
          id: `hi-int-${pair.symbol}-${hi.idx}`,
          category: 'HIGH_INTEREST',
          label: `High-Interest Rejection Pocket (${hi.count} wicks)`,
          shortTag: `HIGH INT x${hi.count}`,
          price: hi.price,
          bandHalf: Math.max(zoneHalfBand, step * 0.65),
          touches: hi.count,
          score: Math.min(92, 54 + hi.count * 7),
          swept: false,
          sweptAtTime: null,
          sweptCount: 0,
          anchorTimes: hi.times.slice(-4),
          contributingFactors: [`${hi.count} strong OHLC rejection wicks`, hi.side === 'HIGH' ? 'Repeated Supply Rejection' : 'Repeated Demand Absorption'],
          explanation: `Price rejected sharply from ${roundPrice(hi.price, dec)} across ${hi.count} candles, indicating a high-interest liquidity reaction area.`,
        })
      );
    }

    // Deduplicate & cap overly noisy low-score zones while preserving all top structural levels
    const sortedZones = zones
      .sort((a, b) => b.score - a.score)
      .slice(0, 42);

    // 7. Build Continuous Thermal Price-Level Density Bins (64 bins across visible range + ATR margin)
    const binMin = minP - atrRaw * 0.65;
    const binMax = maxP + atrRaw * 0.65;
    const binCount = 64;
    const binStep = Math.max(pip, (binMax - binMin) / binCount);

    const rawBins: Array<{
      low: number;
      high: number;
      center: number;
      buyWeight: number;
      sellWeight: number;
      neutralWeight: number;
      cats: Set<ForexLiquidityCategory>;
      zoneIds: string[];
      bestCat: ForexLiquidityCategory;
      bestScore: number;
    }> = Array.from({ length: binCount }, (_, idx) => {
      const low = binMin + idx * binStep;
      const high = low + binStep;
      return {
        low,
        high,
        center: (low + high) / 2,
        buyWeight: 0,
        sellWeight: 0,
        neutralWeight: 0,
        cats: new Set<ForexLiquidityCategory>(),
        zoneIds: [],
        bestCat: 'HIGH_INTEREST',
        bestScore: 0,
      };
    });

    for (const z of sortedZones) {
      const sigma = Math.max(binStep * 1.4, (z.priceHigh - z.priceLow) * 1.25);
      const decay = z.swept ? 0.52 : 1;
      for (const b of rawBins) {
        const dist = Math.abs(b.center - z.price);
        if (dist > sigma * 2.6) continue;
        const gaussian = Math.exp(-(dist * dist) / (2 * sigma * sigma));
        const contrib = z.score * gaussian * decay;
        if (contrib < 3) continue;

        const isBuySide =
          z.category === 'BSL' ||
          z.category === 'EQH' ||
          z.shortTag.includes('H') ||
          z.side === 'ABOVE_PRICE';
        const isSellSide =
          z.category === 'SSL' ||
          z.category === 'EQL' ||
          z.shortTag.includes('L') ||
          z.side === 'BELOW_PRICE';

        if (isBuySide && !isSellSide) b.buyWeight += contrib;
        else if (isSellSide && !isBuySide) b.sellWeight += contrib;
        else b.neutralWeight += contrib;

        if (dist <= sigma * 1.15) {
          b.cats.add(z.category);
          b.zoneIds.push(z.id);
          if (z.score > b.bestScore) {
            b.bestScore = z.score;
            b.bestCat = z.category;
          }
        }
      }
    }

    const maxBinTotal = Math.max(
      1,
      ...rawBins.map((b) => b.buyWeight + b.sellWeight + b.neutralWeight)
    );

    const densityBins: ForexLiquidityDensityBin[] = rawBins
      .map((b) => {
        const total = b.buyWeight + b.sellWeight + b.neutralWeight;
        const normScore = Math.min(100, Math.round((total / maxBinTotal) * 100));
        const dominantSide: ForexLiquidityDensityBin['dominantSide'] =
          b.buyWeight > b.sellWeight * 1.15
            ? 'BUY_SIDE'
            : b.sellWeight > b.buyWeight * 1.15
            ? 'SELL_SIDE'
            : 'NEUTRAL';
        return {
          priceLow: roundPrice(b.low, dec),
          priceHigh: roundPrice(b.high, dec),
          priceCenter: roundPrice(b.center, dec),
          densityScore: normScore,
          intensity: toIntensity(normScore),
          dominantSide,
          dominantCategory: b.bestCat,
          categoriesPresent: Array.from(b.cats),
          zoneIds: Array.from(new Set(b.zoneIds)),
        };
      })
      .filter((b) => b.densityScore >= 8);

    // 8. Summary metrics
    const aboveZones = sortedZones.filter((z) => z.price > currentPrice && !z.swept);
    const belowZones = sortedZones.filter((z) => z.price < currentPrice && !z.swept);

    const nearestBsl =
      aboveZones
        .filter((z) => z.category === 'BSL' || z.category === 'EQH')
        .sort((a, b) => a.price - b.price)[0] ||
      aboveZones.sort((a, b) => a.price - b.price)[0] ||
      null;

    const nearestSsl =
      belowZones
        .filter((z) => z.category === 'SSL' || z.category === 'EQL')
        .sort((a, b) => b.price - a.price)[0] ||
      belowZones.sort((a, b) => b.price - a.price)[0] ||
      null;

    const strongestAbove = [...aboveZones].sort((a, b) => b.score - a.score)[0] || null;
    const strongestBelow = [...belowZones].sort((a, b) => b.score - a.score)[0] || null;

    const abovePower = aboveZones.slice(0, 6).reduce((s, z) => s + z.score, 0);
    const belowPower = belowZones.slice(0, 6).reduce((s, z) => s + z.score, 0);
    let dominantBias: ForexLiquiditySummary['dominantBias'] = 'BALANCED';
    if (abovePower > belowPower * 1.15) dominantBias = 'BUY_SIDE_MAGNET';
    else if (belowPower > abovePower * 1.15) dominantBias = 'SELL_SIDE_MAGNET';

    const summary: ForexLiquiditySummary = {
      nearestBsl,
      nearestSsl,
      strongestAbove,
      strongestBelow,
      pdh: pdh !== null ? roundPrice(pdh, dec) : null,
      pdl: pdl !== null ? roundPrice(pdl, dec) : null,
      pwh: pwh !== null ? roundPrice(pwh, dec) : null,
      pwl: pwl !== null ? roundPrice(pwl, dec) : null,
      asiaHigh: sess.asiaHigh !== null ? roundPrice(sess.asiaHigh, dec) : null,
      asiaLow: sess.asiaLow !== null ? roundPrice(sess.asiaLow, dec) : null,
      londonHigh: sess.londonHigh !== null ? roundPrice(sess.londonHigh, dec) : null,
      londonLow: sess.londonLow !== null ? roundPrice(sess.londonLow, dec) : null,
      nyHigh: sess.nyHigh !== null ? roundPrice(sess.nyHigh, dec) : null,
      nyLow: sess.nyLow !== null ? roundPrice(sess.nyLow, dec) : null,
      totalZones: sortedZones.length,
      highIntensityCount: sortedZones.filter((z) => z.intensity === 'HIGH').length,
      sweptCount: sortedZones.filter((z) => z.swept).length,
      dominantBias,
    };

    const result: ForexLiquidityHeatmapResponse = {
      symbol: pair.symbol,
      displayPair: pair.displayPair,
      pairInfo: pair,
      timeframe,
      lookbackBars,
      status: primaryRes.marketStatus === 'LIVE' ? 'LIVE' : 'DELAYED',
      source: primaryRes.source,
      latencyMs: Math.max(1, Date.now() - t0),
      lastUpdated: new Date().toISOString(),
      serverTimeMs: Date.now(),
      currentPrice,
      bid,
      ask,
      spreadPips,
      atr,
      atrPips,
      candles,
      zones: sortedZones,
      densityBins,
      summary,
      methodology: METHODOLOGY_BLOCK,
      supportedPairs: getSupportedForexHeatmapPairs(),
      supportedTimeframes: FOREX_HEATMAP_TIMEFRAMES,
    };

    heatmapCache.set(cacheKey, { data: result, expiresAt: Date.now() + 10_000 });
    return result;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unable to fetch real Forex market data.';
    return {
      symbol: pair.symbol,
      displayPair: pair.displayPair,
      pairInfo: pair,
      timeframe,
      lookbackBars,
      status: 'UNAVAILABLE',
      errorMessage: errMsg,
      source: 'Market Feed Unavailable',
      latencyMs: Math.max(1, Date.now() - t0),
      lastUpdated: new Date().toISOString(),
      serverTimeMs: Date.now(),
      currentPrice: null,
      bid: null,
      ask: null,
      spreadPips: null,
      atr: null,
      atrPips: null,
      candles: [],
      zones: [],
      densityBins: [],
      summary: {
        nearestBsl: null,
        nearestSsl: null,
        strongestAbove: null,
        strongestBelow: null,
        pdh: null,
        pdl: null,
        pwh: null,
        pwl: null,
        asiaHigh: null,
        asiaLow: null,
        londonHigh: null,
        londonLow: null,
        nyHigh: null,
        nyLow: null,
        totalZones: 0,
        highIntensityCount: 0,
        sweptCount: 0,
        dominantBias: 'UNAVAILABLE',
      },
      methodology: METHODOLOGY_BLOCK,
      supportedPairs: getSupportedForexHeatmapPairs(),
      supportedTimeframes: FOREX_HEATMAP_TIMEFRAMES,
    };
  }
}
