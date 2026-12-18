import type {
  AllSystemsConsensusReport,
  AssetCategory,
  BollingerSixSetup,
  Candle,
  DetectedTrendline,
  EconomicEvent,
  Ema200MasterReport,
  MarketDataAiContext,
  MarketPsychologyReport,
  MarketRegimeClass,
  NewsProtectionReport,
  PositionSizingSpec,
  PredictiveTradeZone,
  PredictiveZoneState,
  PriceActionPullbackReport,
  SentimentAiContext,
  StructureEventPoint,
  TechnicalSnapshot,
  Timeframe,
  TradeSignal,
  TrendlineBreakoutFakeoutReport,
  UniversalAiSignalReport,
  UniversalIndicatorsSummary,
} from '../src/types/trading.ts';

function roundTo(val: number, decimals: number): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, Math.max(0, Math.min(8, decimals)));
  return Math.round(val * factor) / factor;
}

function tfToSeconds(tf: Timeframe): number {
  const map: Record<string, number> = {
    '1m': 60,
    '3m': 180,
    '5m': 300,
    '15m': 900,
    '30m': 1800,
    '1H': 3600,
    '2H': 7200,
    '4H': 14400,
    '1D': 86400,
    '1W': 604800,
  };
  return map[tf] || 3600;
}

function evaluateBollingerSixSetup(
  candles: Candle[],
  decimals: number,
  atrSafe: number
): BollingerSixSetup {
  if (candles.length < 25) {
    const last = candles[candles.length - 1]?.close ?? 0;
    return {
      activeSetup: 'NONE',
      bias: 'NEUTRAL',
      upper: roundTo(last, decimals),
      middle: roundTo(last, decimals),
      lower: roundTo(last, decimals),
      bandwidthPct: 0,
      percentB: 0.5,
      explanation: 'Insufficient candles (<25) for Bollinger Bands 6-setup evaluation.',
    };
  }

  const closes = candles.map((c) => c.close);
  const bands: Array<{ upper: number; mid: number; lower: number; bw: number }> = [];
  for (let i = 19; i < closes.length; i++) {
    const slice = closes.slice(i - 19, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / 20;
    const variance = slice.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / 20;
    const sd = Math.sqrt(Math.max(0, variance));
    const upper = mean + 2 * sd;
    const lower = mean - 2 * sd;
    const bw = mean > 0 ? ((upper - lower) / mean) * 100 : 0;
    bands.push({ upper, mid: mean, lower, bw });
  }

  const currBand = bands[bands.length - 1];
  const prevBand = bands[bands.length - 2] || currBand;
  const recentBw = bands.slice(-30).map((b) => b.bw);
  const avgBw = recentBw.reduce((a, b) => a + b, 0) / Math.max(1, recentBw.length);
  const minBw = Math.min(...recentBw);

  const c0 = candles[candles.length - 1];
  const c1 = candles[candles.length - 2];
  const c2 = candles[candles.length - 3] || c1;

  const bandSpan = Math.max(currBand.upper - currBand.lower, 1e-9);
  const percentB = roundTo((c0.close - currBand.lower) / bandSpan, 3);
  const bandwidthPct = roundTo(currBand.bw, 3);

  const upper = roundTo(currBand.upper, decimals);
  const middle = roundTo(currBand.mid, decimals);
  const lower = roundTo(currBand.lower, decimals);

  // 1. Squeeze Breakout (prior compression followed by expansion + close outside or strong thrust)
  const wasCompressed = prevBand.bw <= Math.max(avgBw * 0.72, minBw * 1.18);
  if (wasCompressed && c0.close > currBand.upper && c0.close > c0.open) {
    return {
      activeSetup: 'SQUEEZE_BREAKOUT',
      bias: 'BULLISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `BB Squeeze (${roundTo(prevBand.bw, 2)}% width) expanding bullishly with close (${roundTo(c0.close, decimals)}) above Upper Band (${upper}).`,
    };
  }
  if (wasCompressed && c0.close < currBand.lower && c0.close < c0.open) {
    return {
      activeSetup: 'SQUEEZE_BREAKOUT',
      bias: 'BEARISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `BB Squeeze (${roundTo(prevBand.bw, 2)}% width) expanding bearishly with close (${roundTo(c0.close, decimals)}) below Lower Band (${lower}).`,
    };
  }

  // 2. False Breakout Reversal (bar poked & closed outside band, current closed back inside)
  if (c1.close > prevBand.upper && c0.close < currBand.upper && c0.close < c0.open) {
    return {
      activeSetup: 'FALSE_BREAKOUT_REVERSAL',
      bias: 'BEARISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Prior close extended outside Upper Band (${roundTo(prevBand.upper, decimals)}) and snapped back inside -> bearish mean-reversion reversal.`,
    };
  }
  if (c1.close < prevBand.lower && c0.close > currBand.lower && c0.close > c0.open) {
    return {
      activeSetup: 'FALSE_BREAKOUT_REVERSAL',
      bias: 'BULLISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Prior close spiked below Lower Band (${roundTo(prevBand.lower, decimals)}) and snapped back inside -> bullish mean-reversion reversal.`,
    };
  }

  // 3. W-Bottom / M-Top (2nd low holds higher relative to lower band after 1st pierced, or 2nd high holds lower)
  const lookback = candles.slice(-14);
  const lookBands = bands.slice(-14);
  if (lookback.length >= 10 && lookBands.length >= 10) {
    let firstOutsideLowIdx = -1;
    let firstOutsideHighIdx = -1;
    for (let i = 0; i < lookback.length - 3; i++) {
      if (lookback[i].low < lookBands[i].lower && firstOutsideLowIdx === -1) firstOutsideLowIdx = i;
      if (lookback[i].high > lookBands[i].upper && firstOutsideHighIdx === -1) firstOutsideHighIdx = i;
    }
    if (
      firstOutsideLowIdx !== -1 &&
      c0.low > lookback[firstOutsideLowIdx].low &&
      c0.low <= currBand.lower + atrSafe * 0.45 &&
      c0.close > c0.open &&
      c0.close > currBand.lower
    ) {
      return {
        activeSetup: 'W_BOTTOM_M_TOP',
        bias: 'BULLISH',
        upper,
        middle,
        lower,
        bandwidthPct,
        percentB,
        explanation: `Bollinger W-Bottom divergence: initial lower-band pierce followed by higher retest holding inside band (${lower}).`,
      };
    }
    if (
      firstOutsideHighIdx !== -1 &&
      c0.high < lookback[firstOutsideHighIdx].high &&
      c0.high >= currBand.upper - atrSafe * 0.45 &&
      c0.close < c0.open &&
      c0.close < currBand.upper
    ) {
      return {
        activeSetup: 'W_BOTTOM_M_TOP',
        bias: 'BEARISH',
        upper,
        middle,
        lower,
        bandwidthPct,
        percentB,
        explanation: `Bollinger M-Top divergence: initial upper-band pierce followed by lower high rejecting inside band (${upper}).`,
      };
    }
  }

  // 4. Band Walk (3+ bars hugging upper or lower band with expanding volatility)
  const b2 = bands[bands.length - 3] || prevBand;
  const bullWalk =
    c0.close > currBand.mid &&
    c1.close > prevBand.mid &&
    c2.close > b2.mid &&
    c0.close >= currBand.upper - bandSpan * 0.18 &&
    c1.close >= prevBand.upper - bandSpan * 0.22;
  const bearWalk =
    c0.close < currBand.mid &&
    c1.close < prevBand.mid &&
    c2.close < b2.mid &&
    c0.close <= currBand.lower + bandSpan * 0.18 &&
    c1.close <= prevBand.lower + bandSpan * 0.22;

  if (bullWalk) {
    return {
      activeSetup: 'BAND_WALK',
      bias: 'BULLISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Strong Bullish Band Walk hugging Upper BB (${upper}) with sustained %B (${percentB}). Avoid fading blindly.`,
    };
  }
  if (bearWalk) {
    return {
      activeSetup: 'BAND_WALK',
      bias: 'BEARISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Strong Bearish Band Walk hugging Lower BB (${lower}) with low %B (${percentB}). Avoid catching falling knife.`,
    };
  }

  // 5. Middle Band Pullback Continuation
  const midSlope = currBand.mid - prevBand.mid;
  const proxMid = atrSafe * 0.4;
  if (midSlope > 0 && c0.low <= currBand.mid + proxMid && c0.close > currBand.mid && c0.close > c0.open) {
    return {
      activeSetup: 'MIDDLE_BAND_PULLBACK',
      bias: 'BULLISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Rising Mid-Band (20 SMA @ ${middle}) acted as dynamic support with bullish continuation close.`,
    };
  }
  if (midSlope < 0 && c0.high >= currBand.mid - proxMid && c0.close < currBand.mid && c0.close < c0.open) {
    return {
      activeSetup: 'MIDDLE_BAND_PULLBACK',
      bias: 'BEARISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Falling Mid-Band (20 SMA @ ${middle}) acted as dynamic resistance with bearish continuation close.`,
    };
  }

  // 6. Range Bounce (flat middle band, rejection from outer band)
  const flatMid = Math.abs(currBand.mid - (bands[bands.length - 6]?.mid ?? currBand.mid)) <= atrSafe * 0.35;
  if (flatMid && c0.low <= currBand.lower + atrSafe * 0.2 && c0.close > currBand.lower && c0.close > c0.open) {
    return {
      activeSetup: 'RANGE_BOUNCE',
      bias: 'BULLISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Flat Mid-Band range bounce off Lower BB (${lower}) targeting Mid-Band (${middle}).`,
    };
  }
  if (flatMid && c0.high >= currBand.upper - atrSafe * 0.2 && c0.close < currBand.upper && c0.close < c0.open) {
    return {
      activeSetup: 'RANGE_BOUNCE',
      bias: 'BEARISH',
      upper,
      middle,
      lower,
      bandwidthPct,
      percentB,
      explanation: `Flat Mid-Band range rejection off Upper BB (${upper}) targeting Mid-Band (${middle}).`,
    };
  }

  return {
    activeSetup: 'NONE',
    bias: percentB > 0.62 ? 'BULLISH' : percentB < 0.38 ? 'BEARISH' : 'NEUTRAL',
    upper,
    middle,
    lower,
    bandwidthPct,
    percentB,
    explanation: `Bollinger Bands neutral (%B=${percentB}, width=${bandwidthPct}%). Awaiting edge rejection or squeeze expansion.`,
  };
}

function evaluateEma200Master(
  candles: Candle[],
  ema20: number | null,
  ema50: number | null,
  ema100: number | null,
  ema200: number | null,
  ema500: number | null,
  atrSafe: number,
  decimals: number
): Ema200MasterReport {
  if (ema200 === null || candles.length < 30) {
    return {
      ema200: null,
      ema200Slope: 'UNAVAILABLE',
      priceVsEma200: 'UNAVAILABLE',
      distanceAtr: null,
      mode: 'UNAVAILABLE',
      ribbonAlignment: 'MIXED',
      explanation: 'Insufficient history (<200 bars) for full 200 EMA Master structural regime.',
    };
  }

  const closes = candles.map((c) => c.close);
  // Compute 200 EMA 8 bars prior to verify causal slope
  const k = 2 / 201;
  let emaPrior = closes.slice(0, Math.min(200, closes.length)).reduce((a, b) => a + b, 0) / Math.min(200, closes.length);
  const stopIdx = Math.max(200, closes.length - 8);
  for (let i = 200; i < stopIdx; i++) {
    emaPrior = closes[i] * k + emaPrior * (1 - k);
  }
  const slopeDelta = ema200 - emaPrior;
  const slopeThresh = atrSafe * 0.12;
  const ema200Slope: Ema200MasterReport['ema200Slope'] =
    slopeDelta > slopeThresh ? 'RISING' : slopeDelta < -slopeThresh ? 'FALLING' : 'FLAT';

  const c0 = candles[candles.length - 1];
  const c1 = candles[candles.length - 2] || c0;
  const diff = c0.close - ema200;
  const distanceAtr = roundTo(diff / Math.max(atrSafe, 1e-9), 2);
  const nearThresh = atrSafe * 0.35;
  const priceVsEma200: Ema200MasterReport['priceVsEma200'] =
    Math.abs(diff) <= nearThresh ? 'AT_EMA200' : diff > 0 ? 'ABOVE' : 'BELOW';

  const ribbonBull =
    ema20 !== null &&
    ema50 !== null &&
    ema100 !== null &&
    ema20 > ema50 &&
    ema50 > ema100 &&
    ema100 > ema200 &&
    (ema500 === null || ema200 >= ema500);
  const ribbonBear =
    ema20 !== null &&
    ema50 !== null &&
    ema100 !== null &&
    ema20 < ema50 &&
    ema50 < ema100 &&
    ema100 < ema200 &&
    (ema500 === null || ema200 <= ema500);
  const ribbonAlignment: Ema200MasterReport['ribbonAlignment'] = ribbonBull
    ? 'FULL_BULLISH'
    : ribbonBear
    ? 'FULL_BEARISH'
    : 'MIXED';

  let mode: Ema200MasterReport['mode'] = 'CHOPPY_RANGE_FLAT';
  let explanation = '';

  const crossedAbove = c1.close <= ema200 && c0.close > ema200;
  const crossedBelow = c1.close >= ema200 && c0.close < ema200;
  const ema200Round = roundTo(ema200, decimals);

  if (crossedAbove || crossedBelow) {
    mode = 'EMA200_BREAKOUT';
    explanation = `Closed candle crossed ${crossedAbove ? 'above' : 'below'} 200 EMA (${ema200Round}); watch for retest confirmation before chasing.`;
  } else if (
    (ema200Slope === 'RISING' && priceVsEma200 !== 'BELOW' && Math.abs(distanceAtr) <= 1.2) ||
    (ema200Slope === 'FALLING' && priceVsEma200 !== 'ABOVE' && Math.abs(distanceAtr) <= 1.2)
  ) {
    mode = 'TREND_CONTINUATION_PULLBACK';
    explanation = `Price (${roundTo(c0.close, decimals)}) hugging ${ema200Slope.toLowerCase()} 200 EMA (${ema200Round}, ${distanceAtr} ATR) -> textbook institutional trend continuation zone.`;
  } else if (
    (ema200Slope === 'RISING' && diff < -atrSafe * 0.45) ||
    (ema200Slope === 'FALLING' && diff > atrSafe * 0.45) ||
    Math.abs(distanceAtr) >= 3.2
  ) {
    mode = 'EMA200_REVERSAL_WARNING';
    explanation =
      Math.abs(distanceAtr) >= 3.2
        ? `Price over-extended (${distanceAtr} ATR) from 200 EMA (${ema200Round}); elevated mean-reversion/exhaustion risk.`
        : `Price closed against ${ema200Slope.toLowerCase()} 200 EMA (${ema200Round}); early structural reversal warning.`;
  } else {
    mode = ema200Slope === 'FLAT' ? 'CHOPPY_RANGE_FLAT' : 'TREND_CONTINUATION_PULLBACK';
    explanation = `200 EMA (${ema200Round}) is ${ema200Slope.toLowerCase()}, price ${priceVsEma200.toLowerCase()} (${distanceAtr} ATR), ribbon=${ribbonAlignment}.`;
  }

  return {
    ema200: ema200Round,
    ema200Slope,
    priceVsEma200,
    distanceAtr,
    mode,
    ribbonAlignment,
    explanation,
  };
}

function evaluatePriceActionAndPullback(
  candles: Candle[],
  swingHighs: Array<{ index: number; price: number; time: number }>,
  swingLows: Array<{ index: number; price: number; time: number }>,
  decimals: number
): PriceActionPullbackReport {
  const recentHighs = swingHighs.slice(-4).map((s) => roundTo(s.price, decimals));
  const recentLows = swingLows.slice(-4).map((s) => roundTo(s.price, decimals));
  const c0 = candles[candles.length - 1];

  const h1 = swingHighs[swingHighs.length - 1];
  const h2 = swingHighs[swingHighs.length - 2];
  const l1 = swingLows[swingLows.length - 1];
  const l2 = swingLows[swingLows.length - 2];

  let swingSequence: PriceActionPullbackReport['swingSequence'] = 'MIXED_RANGE';
  if (h1 && h2 && l1 && l2) {
    if (h1.price > h2.price && l1.price > l2.price) swingSequence = 'HH_HL';
    else if (h1.price < h2.price && l1.price < l2.price) swingSequence = 'LH_LL';
  }

  if (!h1 || !l1 || Math.abs(h1.price - l1.price) < 1e-9) {
    return {
      swingSequence,
      pullbackState: 'IMPULSE_EXTENSION',
      retracementPct: null,
      confirmedHighs: recentHighs,
      confirmedLows: recentLows,
      explanation: 'Evaluating primary swing leg geometry.',
    };
  }

  const legSpan = Math.abs(h1.price - l1.price);
  const isUpImpulse = l1.index < h1.index;
  const retracementPct = roundTo(
    isUpImpulse
      ? ((h1.price - c0.close) / legSpan) * 100
      : ((c0.close - l1.price) / legSpan) * 100,
    1
  );

  let pullbackState: PriceActionPullbackReport['pullbackState'] = 'IMPULSE_EXTENSION';
  let explanation = '';

  if (retracementPct < 0) {
    pullbackState = 'IMPULSE_EXTENSION';
    explanation = `${swingSequence} active impulse breaking beyond prior swing extreme (${isUpImpulse ? roundTo(h1.price, decimals) : roundTo(l1.price, decimals)}).`;
  } else if (retracementPct >= 35 && retracementPct <= 65) {
    pullbackState = 'VALID_CONTINUATION_PULLBACK';
    explanation = `Healthy ${retracementPct}% structural pullback inside 38.2–61.8% institutional discount/premium corridor (${swingSequence}).`;
  } else if (retracementPct > 65 && retracementPct <= 82) {
    pullbackState = 'DEEP_EXHAUSTION_RETRACEMENT';
    explanation = `Deep ${retracementPct}% pullback approaching 78.6% OTE boundary; require strong closed-candle trigger.`;
  } else if (retracementPct > 82) {
    pullbackState = 'POTENTIAL_REVERSAL_BREAK';
    explanation = `Retracement reached ${retracementPct}% (>78.6%), threatening prior structural pivot invalidation.`;
  } else {
    pullbackState = 'WEAK_LOW_CONVICTION';
    explanation = `Shallow ${retracementPct}% pullback — incomplete correction; better R:R awaits deeper retracement.`;
  }

  return {
    swingSequence,
    pullbackState,
    retracementPct,
    confirmedHighs: recentHighs,
    confirmedLows: recentLows,
    explanation,
  };
}

function evaluateTrendlinesAndBreakouts(
  candles: Candle[],
  trendlines: DetectedTrendline[],
  supportLevels: number[],
  resistanceLevels: number[],
  atrSafe: number,
  decimals: number
): TrendlineBreakoutFakeoutReport {
  const validTrendlines = trendlines.filter((t) => Boolean(t.p1 && t.p2));
  const c0 = candles[candles.length - 1];
  const c1 = candles[candles.length - 2] || c0;
  const c2 = candles[candles.length - 3] || c1;

  const avgVol =
    candles.slice(-21, -1).reduce((s, c) => s + (c.volume || 0), 0) / Math.max(1, candles.slice(-21, -1).length);
  const highVolBreak = avgVol > 0 ? c0.volume >= avgVol * 1.25 : Math.abs(c0.close - c0.open) >= atrSafe * 0.6;

  const nearestRes = resistanceLevels.filter((r) => Number.isFinite(r)).sort((a, b) => Math.abs(a - c0.close) - Math.abs(b - c0.close))[0];
  const nearestSup = supportLevels.filter((s) => Number.isFinite(s)).sort((a, b) => Math.abs(a - c0.close) - Math.abs(b - c0.close))[0];

  // Check fakeout traps first (pierced level & snapped back inside)
  if (nearestRes && c1.high > nearestRes && c1.close > nearestRes && c0.close < nearestRes && c0.close < c0.open) {
    return {
      confirmedTrendlinesCount: validTrendlines.length,
      breakoutState: 'BULL_TRAP_FAKEOUT',
      breakoutLevel: roundTo(nearestRes, decimals),
      explanation: `Bull Trap Fakeout detected: closed above ${roundTo(nearestRes, decimals)} then snapped cleanly back underneath with bearish engulfing/rejection.`,
    };
  }
  if (nearestSup && c1.low < nearestSup && c1.close < nearestSup && c0.close > nearestSup && c0.close > c0.open) {
    return {
      confirmedTrendlinesCount: validTrendlines.length,
      breakoutState: 'BEAR_TRAP_FAKEOUT',
      breakoutLevel: roundTo(nearestSup, decimals),
      explanation: `Bear Trap Fakeout detected: pierced below ${roundTo(nearestSup, decimals)} then reclaimed sharply back above support.`,
    };
  }

  // Retest continuation
  if (
    nearestRes &&
    c2.close > nearestRes &&
    c0.low <= nearestRes + atrSafe * 0.25 &&
    c0.close > nearestRes &&
    c0.close > c0.open
  ) {
    return {
      confirmedTrendlinesCount: validTrendlines.length,
      breakoutState: 'VALID_RETEST_CONTINUATION',
      breakoutLevel: roundTo(nearestRes, decimals),
      explanation: `Bullish Breakout & Retest confirmed at former resistance ${roundTo(nearestRes, decimals)} flipping into support.`,
    };
  }
  if (
    nearestSup &&
    c2.close < nearestSup &&
    c0.high >= nearestSup - atrSafe * 0.25 &&
    c0.close < nearestSup &&
    c0.close < c0.open
  ) {
    return {
      confirmedTrendlinesCount: validTrendlines.length,
      breakoutState: 'VALID_RETEST_CONTINUATION',
      breakoutLevel: roundTo(nearestSup, decimals),
      explanation: `Bearish Breakdown & Retest confirmed at former support ${roundTo(nearestSup, decimals)} flipping into resistance.`,
    };
  }

  // Conservative / Aggressive fresh breakout
  if (nearestRes && c1.close <= nearestRes && c0.close > nearestRes) {
    return {
      confirmedTrendlinesCount: validTrendlines.length,
      breakoutState: highVolBreak ? 'CONSERVATIVE_CONFIRMED_BREAKOUT' : 'VALID_AGGRESSIVE_BREAKOUT',
      breakoutLevel: roundTo(nearestRes, decimals),
      explanation: highVolBreak
        ? `Confirmed high-momentum breakout above resistance ${roundTo(nearestRes, decimals)}.`
        : `Initial breakout close above ${roundTo(nearestRes, decimals)}; safer to await pullback retest.`,
    };
  }
  if (nearestSup && c1.close >= nearestSup && c0.close < nearestSup) {
    return {
      confirmedTrendlinesCount: validTrendlines.length,
      breakoutState: highVolBreak ? 'CONSERVATIVE_CONFIRMED_BREAKOUT' : 'VALID_AGGRESSIVE_BREAKOUT',
      breakoutLevel: roundTo(nearestSup, decimals),
      explanation: highVolBreak
        ? `Confirmed high-momentum breakdown below support ${roundTo(nearestSup, decimals)}.`
        : `Initial breakdown close below ${roundTo(nearestSup, decimals)}; watch for retest confirmation.`,
    };
  }

  return {
    confirmedTrendlinesCount: validTrendlines.length,
    breakoutState: 'NONE',
    breakoutLevel: null,
    explanation:
      validTrendlines.length > 0
        ? `${validTrendlines.length} structural trendline(s) tracked; price trading inside range without break or fakeout.`
        : 'Price inside active structure; no verified breakout or trap triggered yet.',
  };
}

function evaluateMarketPsychology(
  candles: Candle[],
  rsi14: number | null,
  fearGreedValue: number | null,
  pipSize: number,
  decimals: number,
  atrSafe: number
): MarketPsychologyReport {
  const c0 = candles[candles.length - 1];
  const price = c0.close;

  // Psychological round number step scaled to price magnitude
  const roundStep =
    price >= 10000
      ? 500
      : price >= 1000
      ? 50
      : price >= 100
      ? 5
      : price >= 10
      ? 1
      : pipSize >= 0.01
      ? 0.5
      : 0.005;
  const roundNumberProximal = roundTo(Math.round(price / roundStep) * roundStep, decimals);

  // Detect wick traps (long upper wick at highs = trapped buyers; long lower wick = trapped sellers)
  const range = Math.max(c0.high - c0.low, 1e-9);
  const upperWickRatio = (c0.high - Math.max(c0.open, c0.close)) / range;
  const lowerWickRatio = (Math.min(c0.open, c0.close) - c0.low) / range;

  const recent5 = candles.slice(-5);
  const upStreak = recent5.filter((c) => c.close > c.open).length;
  const downStreak = recent5.filter((c) => c.close < c.open).length;

  let crowdTrapBias: MarketPsychologyReport['crowdTrapBias'] = 'NONE';
  if (upperWickRatio >= 0.52 && upStreak >= 3) crowdTrapBias = 'LONGS_TRAPPED_ABOVE';
  else if (lowerWickRatio >= 0.52 && downStreak >= 3) crowdTrapBias = 'SHORTS_TRAPPED_BELOW';

  let moodState: MarketPsychologyReport['moodState'] = 'BALANCED_CONFIDENCE';
  let explanation = `Price (${roundTo(price, decimals)}) balanced near psychological level ${roundNumberProximal}.`;

  if (crowdTrapBias === 'LONGS_TRAPPED_ABOVE') {
    moodState = 'TRAPPED_BUYERS_SHORT_SQUEEZE_WATCH';
    explanation = `Upper wick rejection (${Math.round(upperWickRatio * 100)}% of bar) after bullish streak indicates trapped late buyers near ${roundNumberProximal}.`;
  } else if (crowdTrapBias === 'SHORTS_TRAPPED_BELOW') {
    moodState = 'TRAPPED_SELLERS_LONG_SQUEEZE_WATCH';
    explanation = `Lower wick reclaim (${Math.round(lowerWickRatio * 100)}% of bar) after bearish streak signals trapped shorts & squeeze potential near ${roundNumberProximal}.`;
  } else if ((fearGreedValue !== null && fearGreedValue >= 78) || (rsi14 !== null && rsi14 >= 75)) {
    moodState = 'EXTREME_GREED_EUPHORIA';
    explanation = `Overheated euphoria (RSI=${rsi14 ?? 'N/A'}${fearGreedValue !== null ? `, F&G=${fearGreedValue}` : ''}). High risk of liquidity sweep against FOMO chasers.`;
  } else if ((fearGreedValue !== null && fearGreedValue >= 64) || (rsi14 !== null && rsi14 >= 65 && upStreak >= 4)) {
    moodState = 'GREED_FOMO_CHASING';
    explanation = `Elevated greed / FOMO chasing; await pullback to discount/VWAP before entering long.`;
  } else if ((fearGreedValue !== null && fearGreedValue <= 22) || (rsi14 !== null && rsi14 <= 25)) {
    moodState = 'FEAR_PANIC_CAPITULATION';
    explanation = `Panic / capitulation reading (RSI=${rsi14 ?? 'N/A'}${fearGreedValue !== null ? `, F&G=${fearGreedValue}` : ''}). Watch for SSL sweep + reversal trigger.`;
  } else if ((fearGreedValue !== null && fearGreedValue <= 38) || (rsi14 !== null && rsi14 <= 38)) {
    moodState = 'ANXIETY_HESITATION';
    explanation = `Defensive fear/hesitation near ${roundNumberProximal}; volatility buffer (${roundTo(atrSafe, decimals)}) required.`;
  }

  return {
    moodState,
    crowdTrapBias,
    roundNumberProximal,
    fearGreedValue,
    explanation,
  };
}

function evaluateNewsProtection(
  symbol: string,
  events: EconomicEvent[],
  resLevel: number,
  supLevel: number,
  decimals: number,
  calendarMeta?: {
    dataAvailable?: boolean;
    stale?: boolean;
    rateLimited?: boolean;
    unavailableReason?: string;
  }
): NewsProtectionReport {
  const sym = symbol.toUpperCase();
  const relCurrencies = new Set<string>(['USD']);
  ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'].forEach((c) => {
    if (sym.includes(c)) relCurrencies.add(c);
  });

  const hasCalendarData =
    calendarMeta?.dataAvailable !== false && Array.isArray(events) && events.length > 0;
  const isStaleOrLimited = Boolean(calendarMeta?.stale || calendarMeta?.rateLimited);

  const nowMs = Date.now();
  const relevantHigh = (Array.isArray(events) ? events : [])
    .filter((ev) => ev.impact === 'HIGH' && relCurrencies.has(ev.currency.toUpperCase()))
    .map((ev) => ({ ev, ts: Date.parse(ev.dateIso) }))
    .filter((x) => Number.isFinite(x.ts))
    .sort((a, b) => Math.abs(a.ts - nowMs) - Math.abs(b.ts - nowMs));

  const nearest = relevantHigh[0];
  let riskState: NewsProtectionReport['riskState'] = !hasCalendarData
    ? 'CALENDAR_UNAVAILABLE'
    : isStaleOrLimited
    ? 'CALENDAR_STALE'
    : 'SAFE';
  let minutesToEvent: number | null = null;
  let nearestName: string | null = null;

  if (nearest) {
    minutesToEvent = Math.round((nearest.ts - nowMs) / 60_000);
    nearestName = `${nearest.ev.currency} ${nearest.ev.title}`;
    if (minutesToEvent >= -10 && minutesToEvent <= 15) {
      riskState = 'ACTIVE_EVENT_LOCKDOWN';
    } else if (minutesToEvent > 15 && minutesToEvent <= 60) {
      riskState = 'PRE_EVENT_CAUTION';
    } else if (minutesToEvent >= -45 && minutesToEvent < -10) {
      riskState = 'POST_EVENT_REACT_ONLY';
    }
  }

  const resStr = roundTo(resLevel, decimals);
  const supStr = roundTo(supLevel, decimals);
  const staleNote = calendarMeta?.rateLimited ? 'RATE LIMITED (HTTP 429)' : 'STALE CACHE';

  return {
    riskState,
    nearestHighImpactEvent:
      nearestName ||
      (!hasCalendarData
        ? 'FUNDAMENTAL DATA UNAVAILABLE'
        : isStaleOrLimited
        ? `CALENDAR ${staleNote}`
        : null),
    minutesToEvent,
    bullishScenario: !hasCalendarData
      ? `Bullish Scenario (Technical Only — FUNDAMENTAL DATA UNAVAILABLE): Closed candle breakout & hold above ${resStr} opens upside continuation toward upper liquidity/TP targets.`
      : isStaleOrLimited
      ? `Bullish Scenario (${staleNote}): Closed candle breakout & hold above ${resStr} — verify live macro news before execution.`
      : `Bullish Scenario: Closed candle breakout & hold above ${resStr} opens upside continuation toward upper liquidity/TP targets.`,
    bearishScenario: !hasCalendarData
      ? `Bearish Scenario (Technical Only — FUNDAMENTAL DATA UNAVAILABLE): Closed candle rejection at ${resStr} or breakdown below ${supStr} opens downside liquidity sweep.`
      : isStaleOrLimited
      ? `Bearish Scenario (${staleNote}): Closed candle rejection at ${resStr} or breakdown below ${supStr} — verify live macro news before execution.`
      : `Bearish Scenario: Closed candle rejection at ${resStr} or breakdown below ${supStr} opens downside liquidity sweep.`,
    neutralScenario: !hasCalendarData
      ? `FUNDAMENTAL DATA UNAVAILABLE${calendarMeta?.unavailableReason ? ` (${calendarMeta.unavailableReason})` : ''} — No verified macro events loaded. Neutral / No-Trade Zone inside ${supStr}–${resStr}; confirm spread and volatility before entry.`
      : isStaleOrLimited
      ? `CALENDAR ${staleNote} — Economic calendar refresh delayed; do not assume news-safe window inside ${supStr}–${resStr}.`
      : `Neutral / No-Trade Scenario: Choppy whipsaw inside ${supStr}–${resStr}${
          nearestName ? ` around ${nearestName}` : ''
        } — stand aside until structure confirms.`,
  };
}

function classifyMarketRegime(params: {
  trend: 'BULLISH' | 'BEARISH' | 'RANGING';
  adx14: number | null;
  bollingerSix: BollingerSixSetup;
  ema200Master: Ema200MasterReport;
  trendlineBreakout: TrendlineBreakoutFakeoutReport;
  newsProtection: NewsProtectionReport;
  atrPct: number;
}): { regime: MarketRegimeClass; detail: string } {
  const { trend, adx14, bollingerSix, ema200Master, trendlineBreakout, newsProtection, atrPct } = params;

  if (newsProtection.riskState === 'ACTIVE_EVENT_LOCKDOWN') {
    return {
      regime: 'NEWS_DRIVEN_VOLATILITY',
      detail: `Active high-impact event window (${newsProtection.nearestHighImpactEvent}); spreads and spikes elevated.`,
    };
  }
  if (
    trendlineBreakout.breakoutState === 'BULL_TRAP_FAKEOUT' ||
    trendlineBreakout.breakoutState === 'BEAR_TRAP_FAKEOUT' ||
    bollingerSix.activeSetup === 'FALSE_BREAKOUT_REVERSAL' ||
    ema200Master.mode === 'EMA200_REVERSAL_WARNING'
  ) {
    return {
      regime: 'REVERSAL_TRANSITION',
      detail: `Structural trap / reversal shift detected (${trendlineBreakout.breakoutState !== 'NONE' ? trendlineBreakout.breakoutState : bollingerSix.activeSetup}).`,
    };
  }
  if (
    bollingerSix.activeSetup === 'SQUEEZE_BREAKOUT' ||
    trendlineBreakout.breakoutState === 'CONSERVATIVE_CONFIRMED_BREAKOUT' ||
    trendlineBreakout.breakoutState === 'VALID_AGGRESSIVE_BREAKOUT' ||
    ema200Master.mode === 'EMA200_BREAKOUT'
  ) {
    return {
      regime: 'BREAKOUT_MODE',
      detail: `Volatility expansion breakout mode (${bollingerSix.activeSetup !== 'NONE' ? bollingerSix.activeSetup : trendlineBreakout.breakoutState}).`,
    };
  }
  if (bollingerSix.bandwidthPct > 0 && bollingerSix.bandwidthPct < 0.75) {
    return {
      regime: 'LOW_VOLATILITY_COMPRESSION',
      detail: `Compressed Bollinger width (${bollingerSix.bandwidthPct}%) building energy for directional expansion.`,
    };
  }
  if (atrPct >= 1.35 || bollingerSix.bandwidthPct >= 4.2) {
    return {
      regime: 'HIGH_VOLATILITY_EXPANSION',
      detail: `Elevated volatility expansion (ATR%=${roundTo(atrPct, 2)}%, BB width=${bollingerSix.bandwidthPct}%).`,
    };
  }

  const adx = adx14 ?? 20;
  if (trend === 'BULLISH') {
    if (adx >= 26 && ema200Master.ribbonAlignment === 'FULL_BULLISH') {
      return {
        regime: 'STRONG_BULLISH_TREND',
        detail: `Strong aligned bullish trend (ADX ${roundTo(adx, 1)}, full EMA ribbon bullish).`,
      };
    }
    return {
      regime: 'WEAK_BULLISH_TREND',
      detail: `Moderate bullish bias (ADX ${roundTo(adx, 1)}); respect pullbacks and resistance supply.`,
    };
  }
  if (trend === 'BEARISH') {
    if (adx >= 26 && ema200Master.ribbonAlignment === 'FULL_BEARISH') {
      return {
        regime: 'STRONG_BEARISH_TREND',
        detail: `Strong aligned bearish trend (ADX ${roundTo(adx, 1)}, full EMA ribbon bearish).`,
      };
    }
    return {
      regime: 'WEAK_BEARISH_TREND',
      detail: `Moderate bearish bias (ADX ${roundTo(adx, 1)}); watch discount demand reactions.`,
    };
  }

  if (ema200Master.priceVsEma200 === 'BELOW' && bollingerSix.activeSetup === 'W_BOTTOM_M_TOP' && bollingerSix.bias === 'BULLISH') {
    return { regime: 'ACCUMULATION', detail: 'Base-building accumulation below/near equilibrium.' };
  }
  if (ema200Master.priceVsEma200 === 'ABOVE' && bollingerSix.activeSetup === 'W_BOTTOM_M_TOP' && bollingerSix.bias === 'BEARISH') {
    return { regime: 'DISTRIBUTION', detail: 'Top-building distribution with weakening upside follow-through.' };
  }
  if (adx < 18) {
    return {
      regime: 'SIDEWAYS_CONSOLIDATION',
      detail: `Range-bound sideways consolidation (ADX ${roundTo(adx, 1)} < 18) — trade range extremes only.`,
    };
  }
  return {
    regime: 'UNCERTAIN_CHOPPY',
    detail: `Mixed multi-system structure (ADX ${roundTo(adx, 1)}, ribbon=${ema200Master.ribbonAlignment}).`,
  };
}

export function computePositionSizingSpec(params: {
  symbol: string;
  assetClass: AssetCategory;
  entryPrice: number;
  stopLoss: number;
  pipSize: number;
  contractSize: number;
  decimals: number;
  accountEquityUsd?: number;
  riskPct?: number;
}): PositionSizingSpec {
  const equity = params.accountEquityUsd && params.accountEquityUsd > 0 ? params.accountEquityUsd : 10_000;
  const riskPct = params.riskPct && params.riskPct > 0 ? params.riskPct : 1.0;
  const riskAmountUsd = roundTo(equity * (riskPct / 100), 2);
  const stopDist = Math.max(Math.abs(params.entryPrice - params.stopLoss), params.pipSize);

  const sym = params.symbol.toUpperCase();
  if (params.assetClass === 'CRYPTO') {
    const units = roundTo(riskAmountUsd / stopDist, 4);
    const pctDist = roundTo((stopDist / Math.max(params.entryPrice, 1e-9)) * 100, 2);
    return {
      accountEquityUsd: equity,
      riskPct,
      riskAmountUsd,
      stopDistancePrice: roundTo(stopDist, params.decimals),
      stopDistancePipsOrPct: `${pctDist}% (${roundTo(stopDist, params.decimals)})`,
      recommendedSize: units,
      sizeUnitLabel: `${sym.replace(/USDT?$/, '')} units`,
      tickOrPipValueNote: `Crypto spot/perp linear sizing based on stop distance ${roundTo(stopDist, params.decimals)}.`,
    };
  }

  if (params.assetClass === 'INDEX') {
    const contracts = roundTo(riskAmountUsd / Math.max(stopDist * Math.max(1, params.contractSize), 1e-6), 2);
    return {
      accountEquityUsd: equity,
      riskPct,
      riskAmountUsd,
      stopDistancePrice: roundTo(stopDist, params.decimals),
      stopDistancePipsOrPct: `${roundTo(stopDist, params.decimals)} pts`,
      recommendedSize: Math.max(0.01, contracts),
      sizeUnitLabel: 'contracts',
      tickOrPipValueNote: `Index point value × contract size (${params.contractSize}).`,
    };
  }

  // Forex & Spot Metals (Gold/Silver)
  const stopPips = stopDist / Math.max(params.pipSize, 1e-9);
  const isJpyQuote = sym.endsWith('JPY');
  // Standard pip value per 1.00 lot in USD:
  // XXXUSD pairs = $10/pip per standard lot; USDJPY ≈ (0.01 / price) * 100,000; XAUUSD = $10 per 0.10 pip ($100 contract)
  let pipValuePerLotUsd = 10;
  if (sym.startsWith('XAU')) {
    pipValuePerLotUsd = params.pipSize * params.contractSize; // 0.1 * 100 = $10/pip
  } else if (sym.startsWith('XAG')) {
    pipValuePerLotUsd = params.pipSize * params.contractSize; // 0.01 * 5000 = $50/pip
  } else if (isJpyQuote && params.entryPrice > 0) {
    pipValuePerLotUsd = (params.pipSize / params.entryPrice) * params.contractSize;
  } else if (!sym.endsWith('USD') && params.entryPrice > 0 && sym.startsWith('USD')) {
    pipValuePerLotUsd = (params.pipSize / params.entryPrice) * params.contractSize;
  }

  const rawLots = riskAmountUsd / Math.max(stopPips * pipValuePerLotUsd, 1e-6);
  const lots = Math.max(0.01, roundTo(rawLots, 2));

  return {
    accountEquityUsd: equity,
    riskPct,
    riskAmountUsd,
    stopDistancePrice: roundTo(stopDist, params.decimals),
    stopDistancePipsOrPct: `${roundTo(stopPips, 1)} pips`,
    recommendedSize: lots,
    sizeUnitLabel: 'lots',
    tickOrPipValueNote: `1.00 lot ≈ $${roundTo(pipValuePerLotUsd, 2)}/pip (${sym}, contract=${params.contractSize}).`,
  };
}

function buildPredictiveZones(params: {
  candles: Candle[];
  timeframe: Timeframe;
  livePrice: number;
  atrSafe: number;
  spreadBuffer: number;
  decimals: number;
  supportLevels: number[];
  resistanceLevels: number[];
  supplyZones: Array<{ low: number; high: number }>;
  demandZones: Array<{ low: number; high: number }>;
  swingHighs: Array<{ price: number }>;
  swingLows: Array<{ price: number }>;
  bollingerSix: BollingerSixSetup;
  closedConfirmedDir: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  setupQualityScore: number;
  decision: 'BUY' | 'SELL' | 'WAIT' | 'NO_TRADE';
}): { upperSellZone: PredictiveTradeZone | null; lowerBuyZone: PredictiveTradeZone | null } {
  const {
    candles,
    timeframe,
    livePrice,
    atrSafe,
    spreadBuffer,
    decimals,
    supportLevels,
    resistanceLevels,
    supplyZones,
    demandZones,
    swingHighs,
    swingLows,
    bollingerSix,
    closedConfirmedDir,
    setupQualityScore,
  } = params;

  const lastBar = candles[candles.length - 1];
  const lastTime = lastBar?.time ?? Math.floor(Date.now() / 1000);
  const tfSec = tfToSeconds(timeframe);
  const minRR = timeframe === '1m' || timeframe === '5m' ? 1.5 : 2.0;

  // --- UPPER SELL ZONE ---
  const upperCandidates = [
    ...resistanceLevels,
    ...supplyZones.map((z) => z.low),
    ...swingHighs.slice(-4).map((s) => s.price),
    bollingerSix.upper,
  ]
    .filter((v) => Number.isFinite(v) && v >= livePrice + atrSafe * 0.12)
    .sort((a, b) => a - b);

  const upperAnchor = upperCandidates[0] ?? livePrice + atrSafe * 1.45;
  const sellZoneLow = roundTo(Math.max(livePrice + spreadBuffer, upperAnchor - atrSafe * 0.18), decimals);
  const sellZoneHigh = roundTo(upperAnchor + atrSafe * 0.25, decimals);
  const sellEntry = roundTo((sellZoneLow + sellZoneHigh) / 2, decimals);
  const sellRisk = Math.max(atrSafe * 0.85 + spreadBuffer, sellZoneHigh - sellEntry + atrSafe * 0.45);
  const sellSl = roundTo(sellEntry + sellRisk, decimals);
  const sellTp1 = roundTo(sellEntry - sellRisk * 1.15, decimals);
  const sellTp2 = roundTo(sellEntry - sellRisk * Math.max(minRR, 2.2), decimals);
  const sellTp3 = roundTo(sellEntry - sellRisk * Math.max(minRR + 1.1, 3.3), decimals);
  const sellRR = roundTo(Math.abs(sellEntry - sellTp2) / Math.max(sellSl - sellEntry, 1e-9), 2);

  const priceInsideSellZone = livePrice >= sellZoneLow && livePrice <= sellZoneHigh;
  const sellState: PredictiveZoneState =
    priceInsideSellZone && closedConfirmedDir === 'BEARISH'
      ? 'CONFIRMED'
      : priceInsideSellZone
      ? 'WAITING_FOR_CONFIRMATION'
      : 'PREDICTED';

  const upperSellZone: PredictiveTradeZone = {
    id: `pred_sell_${timeframe}`,
    direction: 'SELL',
    zoneRole: 'UPPER_SELL_ZONE',
    state: sellState,
    zoneLow: sellZoneLow,
    zoneHigh: sellZoneHigh,
    entryPrice: sellEntry,
    stopLoss: sellSl,
    tp1: sellTp1,
    tp2: sellTp2,
    tp3: sellTp3,
    riskReward: sellRR,
    confidenceScore: Math.max(35, Math.min(92, Math.round(setupQualityScore * (sellState === 'CONFIRMED' ? 1.0 : 0.88)))),
    triggerCondition: `Price reaches upper supply/resistance (${sellZoneLow}–${sellZoneHigh}) and prints bearish closed-candle rejection.`,
    invalidationCondition: `Full closed candle above ${sellSl} (invalidates upper supply thesis).`,
    rationale: `Predicted Upper SELL Supply / Resistance R:R zone anchored above live price with 1:${sellRR} R:R.`,
    arrowPoint: {
      time: lastTime + tfSec * 2,
      price: sellEntry,
    },
    projectedPath: [
      { time: lastTime, price: roundTo(livePrice, decimals) },
      { time: lastTime + tfSec * 2, price: sellEntry },
      { time: lastTime + tfSec * 5, price: sellTp1 },
      { time: lastTime + tfSec * 9, price: sellTp2 },
    ],
  };

  // --- LOWER BUY ZONE ---
  const lowerCandidates = [
    ...supportLevels,
    ...demandZones.map((z) => z.high),
    ...swingLows.slice(-4).map((s) => s.price),
    bollingerSix.lower,
  ]
    .filter((v) => Number.isFinite(v) && v <= livePrice - atrSafe * 0.12)
    .sort((a, b) => b - a);

  const lowerAnchor = lowerCandidates[0] ?? livePrice - atrSafe * 1.45;
  const buyZoneHigh = roundTo(Math.min(livePrice - spreadBuffer, lowerAnchor + atrSafe * 0.18), decimals);
  const buyZoneLow = roundTo(lowerAnchor - atrSafe * 0.25, decimals);
  const buyEntry = roundTo((buyZoneLow + buyZoneHigh) / 2, decimals);
  const buyRisk = Math.max(atrSafe * 0.85 + spreadBuffer, buyEntry - buyZoneLow + atrSafe * 0.45);
  const buySl = roundTo(buyEntry - buyRisk, decimals);
  const buyTp1 = roundTo(buyEntry + buyRisk * 1.15, decimals);
  const buyTp2 = roundTo(buyEntry + buyRisk * Math.max(minRR, 2.2), decimals);
  const buyTp3 = roundTo(buyEntry + buyRisk * Math.max(minRR + 1.1, 3.3), decimals);
  const buyRR = roundTo(Math.abs(buyTp2 - buyEntry) / Math.max(buyEntry - buySl, 1e-9), 2);

  const priceInsideBuyZone = livePrice >= buyZoneLow && livePrice <= buyZoneHigh;
  const buyState: PredictiveZoneState =
    priceInsideBuyZone && closedConfirmedDir === 'BULLISH'
      ? 'CONFIRMED'
      : priceInsideBuyZone
      ? 'WAITING_FOR_CONFIRMATION'
      : 'PREDICTED';

  const lowerBuyZone: PredictiveTradeZone = {
    id: `pred_buy_${timeframe}`,
    direction: 'BUY',
    zoneRole: 'LOWER_BUY_ZONE',
    state: buyState,
    zoneLow: buyZoneLow,
    zoneHigh: buyZoneHigh,
    entryPrice: buyEntry,
    stopLoss: buySl,
    tp1: buyTp1,
    tp2: buyTp2,
    tp3: buyTp3,
    riskReward: buyRR,
    confidenceScore: Math.max(35, Math.min(92, Math.round(setupQualityScore * (buyState === 'CONFIRMED' ? 1.0 : 0.88)))),
    triggerCondition: `Price pulls back into lower demand/support (${buyZoneLow}–${buyZoneHigh}) and prints bullish closed-candle reclaim.`,
    invalidationCondition: `Full closed candle below ${buySl} (invalidates lower demand thesis).`,
    rationale: `Predicted Lower BUY Demand / Support R:R zone anchored below live price with 1:${buyRR} R:R.`,
    arrowPoint: {
      time: lastTime + tfSec * 2,
      price: buyEntry,
    },
    projectedPath: [
      { time: lastTime, price: roundTo(livePrice, decimals) },
      { time: lastTime + tfSec * 2, price: buyEntry },
      { time: lastTime + tfSec * 5, price: buyTp1 },
      { time: lastTime + tfSec * 9, price: buyTp2 },
    ],
  };

  return { upperSellZone, lowerBuyZone };
}

export interface InstitutionalEngineInput {
  candles: Candle[];
  symbol: string;
  assetClass: AssetCategory;
  timeframe: Timeframe;
  decimals: number;
  pipSize: number;
  contractSize: number;
  spreadPrice?: number | null;
  livePrice: number;
  trend: 'BULLISH' | 'BEARISH' | 'RANGING';
  mtfAlignment: { tf15m: string; tf1h: string; tf4h: string; tf1d?: string };
  ema20: number | null;
  ema50: number | null;
  ema100: number | null;
  ema200: number | null;
  ema500: number | null;
  adx14: number | null;
  rsi14: number | null;
  atr14: number | null;
  supportLevels: number[];
  resistanceLevels: number[];
  supplyZones: Array<{ low: number; high: number }>;
  demandZones: Array<{ low: number; high: number }>;
  swingHighs: Array<{ index: number; price: number; time: number }>;
  swingLows: Array<{ index: number; price: number; time: number }>;
  trendlines: DetectedTrendline[];
  structureEvents: StructureEventPoint[];
  closedConfirmedDir: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  isClosedConfirmed: boolean;
  slTooWide: boolean;
  sessionBlocked: boolean;
  calendarEvents: EconomicEvent[];
  calendarMeta?: {
    dataAvailable?: boolean;
    stale?: boolean;
    rateLimited?: boolean;
    unavailableReason?: string;
  };
  marketIntel?: MarketDataAiContext | null;
  sentiment?: SentimentAiContext | null;
  universalIndicators?: UniversalIndicatorsSummary;
  forexLiquiditySummary?: string | null;
  historicalSampleSize?: number;
  historicalWinRatePct?: number | null;
  accountEquityUsd?: number;
  riskPct?: number;
}

export function evaluateInstitutionalIntelligence(
  input: InstitutionalEngineInput
): AllSystemsConsensusReport {
  const atrSafe =
    input.atr14 && input.atr14 > 0
      ? input.atr14
      : Math.max(input.pipSize * 15, input.livePrice * 0.003);
  const spreadBuffer =
    input.spreadPrice && input.spreadPrice > 0
      ? input.spreadPrice * 1.15
      : Math.max(input.pipSize * 1.5, atrSafe * 0.05);
  const atrPct = input.livePrice > 0 ? (atrSafe / input.livePrice) * 100 : 0;

  const bollingerSix = evaluateBollingerSixSetup(input.candles, input.decimals, atrSafe);
  const ema200Master = evaluateEma200Master(
    input.candles,
    input.ema20,
    input.ema50,
    input.ema100,
    input.ema200,
    input.ema500,
    atrSafe,
    input.decimals
  );
  const priceActionPullback = evaluatePriceActionAndPullback(
    input.candles,
    input.swingHighs,
    input.swingLows,
    input.decimals
  );
  const trendlineBreakout = evaluateTrendlinesAndBreakouts(
    input.candles,
    input.trendlines,
    input.supportLevels,
    input.resistanceLevels,
    atrSafe,
    input.decimals
  );

  const fearGreedValue =
    input.sentiment?.available && Number.isFinite(input.sentiment.score)
      ? Math.round(input.sentiment.score)
      : null;

  const psychology = evaluateMarketPsychology(
    input.candles,
    input.rsi14,
    fearGreedValue,
    input.pipSize,
    input.decimals,
    atrSafe
  );

  const primaryRes = input.resistanceLevels[0] ?? input.livePrice + atrSafe * 1.4;
  const primarySup = input.supportLevels[0] ?? input.livePrice - atrSafe * 1.4;
  const newsProtection = evaluateNewsProtection(
    input.symbol,
    input.calendarEvents,
    primaryRes,
    primarySup,
    input.decimals,
    input.calendarMeta
  );

  const { regime, detail: regimeDetail } = classifyMarketRegime({
    trend: input.trend,
    adx14: input.adx14,
    bollingerSix,
    ema200Master,
    trendlineBreakout,
    newsProtection,
    atrPct,
  });

  // Multi-Timeframe Synchronization matrix
  const mtfEntries: Array<{ timeframe: Timeframe; raw: string }> = [
    { timeframe: '15m', raw: input.mtfAlignment.tf15m },
    { timeframe: '1H', raw: input.mtfAlignment.tf1h },
    { timeframe: '4H', raw: input.mtfAlignment.tf4h },
    ...(input.mtfAlignment.tf1d ? [{ timeframe: '1D' as Timeframe, raw: input.mtfAlignment.tf1d }] : []),
  ];
  const desiredTrendWord = input.trend === 'BULLISH' ? 'BULLISH' : input.trend === 'BEARISH' ? 'BEARISH' : '';
  const multiTimeframeSync = mtfEntries.map((item) => {
    const firstWord = (item.raw || 'RANGING').split(' ')[0].toUpperCase();
    return {
      timeframe: item.timeframe,
      trend: firstWord,
      aligned: desiredTrendWord ? firstWord === desiredTrendWord : firstWord !== 'RANGING',
    };
  });

  // Evidence Accumulation (correlation-group aware, zero duplicate double-counting)
  const agreeingEvidenceGroups: string[] = [];
  const opposingEvidenceGroups: string[] = [];
  const falseEntryRejectReasons: string[] = [];

  let bullWeight = 0;
  let bearWeight = 0;

  // 1. Macro Trend + 200 EMA Master
  if (input.trend === 'BULLISH' && ema200Master.priceVsEma200 !== 'BELOW') {
    bullWeight += 20;
    agreeingEvidenceGroups.push(`Macro & 200 EMA Bullish (${ema200Master.ribbonAlignment})`);
  } else if (input.trend === 'BEARISH' && ema200Master.priceVsEma200 !== 'ABOVE') {
    bearWeight += 20;
    agreeingEvidenceGroups.push(`Macro & 200 EMA Bearish (${ema200Master.ribbonAlignment})`);
  } else if (input.trend === 'BULLISH') {
    bullWeight += 10;
    opposingEvidenceGroups.push('Short-term bullish vs 200 EMA resistance overhead');
  } else if (input.trend === 'BEARISH') {
    bearWeight += 10;
    opposingEvidenceGroups.push('Short-term bearish vs 200 EMA support underneath');
  }

  // 2. Price Action & Pullback Quality
  if (
    priceActionPullback.swingSequence === 'HH_HL' &&
    priceActionPullback.pullbackState === 'VALID_CONTINUATION_PULLBACK'
  ) {
    bullWeight += 14;
    agreeingEvidenceGroups.push(`HH-HL Continuation Pullback (${priceActionPullback.retracementPct}%)`);
  } else if (
    priceActionPullback.swingSequence === 'LH_LL' &&
    priceActionPullback.pullbackState === 'VALID_CONTINUATION_PULLBACK'
  ) {
    bearWeight += 14;
    agreeingEvidenceGroups.push(`LH-LL Continuation Pullback (${priceActionPullback.retracementPct}%)`);
  }

  // 3. Bollinger 6-Setup
  if (bollingerSix.activeSetup !== 'NONE') {
    if (bollingerSix.bias === 'BULLISH') {
      bullWeight += 12;
      agreeingEvidenceGroups.push(`Bollinger ${bollingerSix.activeSetup} (Bullish)`);
    } else if (bollingerSix.bias === 'BEARISH') {
      bearWeight += 12;
      agreeingEvidenceGroups.push(`Bollinger ${bollingerSix.activeSetup} (Bearish)`);
    }
  }

  // 4. Trendline Breakout / Fakeout
  if (trendlineBreakout.breakoutState === 'BEAR_TRAP_FAKEOUT') {
    bullWeight += 14;
    agreeingEvidenceGroups.push('Bear Trap Fakeout Reclaim');
  } else if (trendlineBreakout.breakoutState === 'BULL_TRAP_FAKEOUT') {
    bearWeight += 14;
    agreeingEvidenceGroups.push('Bull Trap Fakeout Rejection');
  } else if (
    trendlineBreakout.breakoutState === 'VALID_RETEST_CONTINUATION' ||
    trendlineBreakout.breakoutState === 'CONSERVATIVE_CONFIRMED_BREAKOUT'
  ) {
    if (input.trend === 'BULLISH') {
      bullWeight += 12;
      agreeingEvidenceGroups.push(`Breakout (${trendlineBreakout.breakoutState})`);
    } else if (input.trend === 'BEARISH') {
      bearWeight += 12;
      agreeingEvidenceGroups.push(`Breakdown (${trendlineBreakout.breakoutState})`);
    }
  }

  // 5. Liquidity sweeps (ICT)
  const bullSweep = input.structureEvents.some((e) => e.type === 'SWEEP' && e.direction === 'BULLISH');
  const bearSweep = input.structureEvents.some((e) => e.type === 'SWEEP' && e.direction === 'BEARISH');
  if (bullSweep) {
    bullWeight += 12;
    agreeingEvidenceGroups.push('ICT Sell-Side Liquidity Sweep');
  }
  if (bearSweep) {
    bearWeight += 12;
    agreeingEvidenceGroups.push('ICT Buy-Side Liquidity Sweep');
  }

  // 6. Universal 1,000+ Deduped Indicator Consensus
  if (input.universalIndicators) {
    const ui = input.universalIndicators;
    if (ui.dominantBias === 'BULLISH' && ui.dedupedScore >= 56) {
      bullWeight += 15;
      agreeingEvidenceGroups.push(
        `Universal ${ui.analyzedCount} Indicators Consensus (${ui.bullishGroupCount} Bull vs ${ui.bearishGroupCount} Bear groups)`
      );
    } else if (ui.dominantBias === 'BEARISH' && ui.dedupedScore <= 44) {
      bearWeight += 15;
      agreeingEvidenceGroups.push(
        `Universal ${ui.analyzedCount} Indicators Consensus (${ui.bearishGroupCount} Bear vs ${ui.bullishGroupCount} Bull groups)`
      );
    } else {
      opposingEvidenceGroups.push(
        `Universal Indicator Engine Mixed (${ui.bullishGroupCount}B / ${ui.bearishGroupCount}S / ${ui.neutralGroupCount}N)`
      );
    }
  }

  // 7. Market Intelligence & Sentiment
  if (input.marketIntel?.available) {
    const verdict = input.marketIntel.verdictLabel || input.marketIntel.sentiment;
    if (verdict === 'BULLISH') bullWeight += 10;
    else if (verdict === 'BEARISH') bearWeight += 10;
    if (input.marketIntel.entryAssessment?.actionRecommendation === 'REJECT') {
      falseEntryRejectReasons.push(
        `Derivatives Market Data rejects entry (${input.marketIntel.entryAssessment.explanation})`
      );
      opposingEvidenceGroups.push('Derivatives/Order-Flow Conflict');
    }
  }
  if (input.sentiment?.available) {
    if (input.sentiment.contradictsTechnical) {
      opposingEvidenceGroups.push(`Sentiment contradicts TA (${input.sentiment.moodLabel})`);
    } else if (input.sentiment.bias === 'BULLISH') {
      bullWeight += 6;
    } else if (input.sentiment.bias === 'BEARISH') {
      bearWeight += 6;
    }
  }

  // False-Entry Prevention Gates
  if (newsProtection.riskState === 'ACTIVE_EVENT_LOCKDOWN') {
    falseEntryRejectReasons.push(`High-impact event lockdown (${newsProtection.nearestHighImpactEvent})`);
  }
  if (input.sessionBlocked) {
    falseEntryRejectReasons.push('Low-liquidity rollover / Friday late killzone filter active');
  }
  if (input.slTooWide) {
    falseEntryRejectReasons.push('Structural stop-loss distance exceeds 2.25x ATR risk tolerance');
  }
  if (!input.isClosedConfirmed) {
    falseEntryRejectReasons.push('No closed-candle institutional confirmation trigger yet');
  }
  if (regime === 'SIDEWAYS_CONSOLIDATION' && (input.adx14 ?? 20) < 15 && bollingerSix.activeSetup === 'NONE') {
    falseEntryRejectReasons.push('Low-ADX dead chop without clear range-edge setup');
  }

  const dominantBull = bullWeight >= bearWeight;
  const maxWeight = Math.max(bullWeight, bearWeight);
  const netEdge = Math.abs(bullWeight - bearWeight);
  const setupQualityScore = Math.max(15, Math.min(98, Math.round(maxWeight * 0.88 + netEdge * 0.22)));

  // Data completeness score
  let dataQualityScore = 50;
  if (input.candles.length >= 200) dataQualityScore += 20;
  else if (input.candles.length >= 100) dataQualityScore += 12;
  if (input.universalIndicators && input.universalIndicators.analyzedCount >= 500) dataQualityScore += 10;
  if (input.marketIntel?.available) dataQualityScore += 10;
  if (input.sentiment?.available) dataQualityScore += 5;
  if (input.calendarEvents.length > 0) dataQualityScore += 5;
  dataQualityScore = Math.min(100, dataQualityScore);

  const closedMatches =
    input.isClosedConfirmed &&
    ((dominantBull && input.closedConfirmedDir === 'BULLISH') ||
      (!dominantBull && input.closedConfirmedDir === 'BEARISH'));

  let decision: AllSystemsConsensusReport['decision'] = 'WAIT';
  if (
    newsProtection.riskState === 'ACTIVE_EVENT_LOCKDOWN' ||
    input.marketIntel?.entryAssessment?.actionRecommendation === 'REJECT' ||
    input.candles.length < 30
  ) {
    decision = 'NO_TRADE';
  } else if (falseEntryRejectReasons.length === 0 && closedMatches && netEdge >= 14 && setupQualityScore >= 58) {
    decision = dominantBull ? 'BUY' : 'SELL';
  } else {
    decision = 'WAIT';
    if (!closedMatches && input.isClosedConfirmed) {
      falseEntryRejectReasons.push('Closed candle trigger opposes aggregate institutional bias');
    }
  }

  const modelConfidencePct = Math.max(
    25,
    Math.min(
      95,
      Math.round(setupQualityScore * 0.65 + dataQualityScore * 0.25 + (closedMatches ? 10 : -8))
    )
  );

  const { upperSellZone, lowerBuyZone } = buildPredictiveZones({
    candles: input.candles,
    timeframe: input.timeframe,
    livePrice: input.livePrice,
    atrSafe,
    spreadBuffer,
    decimals: input.decimals,
    supportLevels: input.supportLevels,
    resistanceLevels: input.resistanceLevels,
    supplyZones: input.supplyZones,
    demandZones: input.demandZones,
    swingHighs: input.swingHighs,
    swingLows: input.swingLows,
    bollingerSix,
    closedConfirmedDir: input.closedConfirmedDir,
    setupQualityScore,
    decision,
  });

  const activeZone = decision === 'SELL' ? upperSellZone : decision === 'BUY' ? lowerBuyZone : (dominantBull ? lowerBuyZone : upperSellZone);
  const positionSizing = activeZone
    ? computePositionSizingSpec({
        symbol: input.symbol,
        assetClass: input.assetClass,
        entryPrice: activeZone.entryPrice,
        stopLoss: activeZone.stopLoss,
        pipSize: input.pipSize,
        contractSize: input.contractSize,
        decimals: input.decimals,
        accountEquityUsd: input.accountEquityUsd,
        riskPct: input.riskPct,
      })
    : null;

  const estTag = input.assetClass === 'FOREX' ? ' [ESTIMATED OTC proxy]' : '';
  const liquiditySummary =
    input.forexLiquiditySummary ||
    (bullSweep
      ? `Sell-side liquidity sweep reclaimed — bullish displacement watch.${estTag}`
      : bearSweep
      ? `Buy-side liquidity sweep rejected — bearish distribution watch.${estTag}`
      : `Nearest BSL @ ${roundTo(primaryRes, input.decimals)} | Nearest SSL @ ${roundTo(primarySup, input.decimals)}${estTag}`);

  return {
    marketRegime: regime,
    regimeDetail,
    decision,
    setupQualityScore,
    modelConfidencePct,
    dataQualityScore,
    historicalSampleSize: input.historicalSampleSize ?? 0,
    historicalWinRatePct: input.historicalWinRatePct ?? null,
    expectedRR: activeZone?.riskReward ?? (input.timeframe === '1m' || input.timeframe === '5m' ? 1.5 : 2.0),
    agreeingEvidenceGroups: agreeingEvidenceGroups.slice(0, 8),
    opposingEvidenceGroups: opposingEvidenceGroups.slice(0, 6),
    falseEntryRejectReasons: Array.from(new Set(falseEntryRejectReasons)).slice(0, 6),
    bollingerSix,
    ema200Master,
    priceActionPullback,
    trendlineBreakout,
    psychology,
    newsProtection,
    liquiditySweepSummary: liquiditySummary,
    multiTimeframeSync,
    upperSellZone,
    lowerBuyZone,
    positionSizing,
    generatedAt: new Date().toISOString(),
  };
}

export function buildUniversalAiSignalReport(params: {
  snapshot: TechnicalSnapshot;
  signal: Pick<
    TradeSignal,
    | 'direction'
    | 'entry'
    | 'stopLoss'
    | 'tp1'
    | 'tp2'
    | 'tp3'
    | 'riskReward'
    | 'selectedMethodology'
    | 'evidence'
    | 'conflictingFactors'
    | 'invalidationCondition'
    | 'confidenceScore'
  >;
  signalId?: string;
  assetClass: AssetCategory;
  pipSize: number;
  contractSize: number;
  decimals: number;
}): UniversalAiSignalReport {
  const { snapshot, signal } = params;
  const consensus = snapshot.institutionalIntelligence;

  const mappedDecision: UniversalAiSignalReport['decision'] =
    signal.direction === 'LONG'
      ? 'BUY'
      : signal.direction === 'SHORT'
      ? 'SELL'
      : consensus?.decision === 'NO_TRADE'
      ? 'NO_TRADE'
      : 'WAIT';

  const hasLevels = signal.direction === 'LONG' || signal.direction === 'SHORT';
  const positionSizing = hasLevels
    ? computePositionSizingSpec({
        symbol: snapshot.symbol,
        assetClass: params.assetClass,
        entryPrice: signal.entry,
        stopLoss: signal.stopLoss,
        pipSize: params.pipSize,
        contractSize: params.contractSize,
        decimals: params.decimals,
      })
    : consensus?.positionSizing ?? null;

  const topIndicatorsAligned = (snapshot.universalIndicators?.topActiveSignals || [])
    .filter((s) =>
      signal.direction === 'LONG'
        ? s.signal === 'BULLISH'
        : signal.direction === 'SHORT'
        ? s.signal === 'BEARISH'
        : s.signal !== 'NEUTRAL'
    )
    .slice(0, 8)
    .map((s) => `${s.code}: ${s.signal}`);

  return {
    signal_id: params.signalId || `AH-${snapshot.symbol}-${snapshot.timeframe}-${Date.now()}`,
    timestamp_utc: new Date().toISOString(),
    asset_class: params.assetClass,
    symbol: snapshot.symbol,
    timeframe: snapshot.timeframe,
    market_regime: consensus?.marketRegime ?? 'UNCERTAIN_CHOPPY',
    decision: mappedDecision,
    entry_price: hasLevels ? signal.entry : null,
    entry_zone: hasLevels
      ? [
          roundTo(Math.min(signal.entry, signal.entry - (snapshot.atr14 || params.pipSize * 5) * 0.15), params.decimals),
          roundTo(Math.max(signal.entry, signal.entry + (snapshot.atr14 || params.pipSize * 5) * 0.15), params.decimals),
        ]
      : null,
    stop_loss: hasLevels ? signal.stopLoss : null,
    take_profit_1: hasLevels ? signal.tp1 : null,
    take_profit_2: hasLevels ? signal.tp2 : null,
    take_profit_3: hasLevels ? signal.tp3 : null,
    risk_reward_ratio: hasLevels ? signal.riskReward : consensus?.expectedRR ?? null,
    position_sizing: positionSizing,
    confluence_score: consensus?.setupQualityScore ?? snapshot.confluence?.confidenceScore ?? 50,
    model_confidence: consensus?.modelConfidencePct ?? signal.confidenceScore ?? 55,
    data_quality_score: consensus?.dataQualityScore ?? 75,
    historical_win_rate: consensus?.historicalWinRatePct ?? null,
    historical_sample_size: consensus?.historicalSampleSize ?? 0,
    strategies_aligned: [
      signal.selectedMethodology,
      ...(consensus?.agreeingEvidenceGroups || []),
    ]
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .slice(0, 6),
    indicators_aligned: topIndicatorsAligned,
    reasons_for: (signal.evidence || consensus?.agreeingEvidenceGroups || []).slice(0, 6),
    reasons_against: (signal.conflictingFactors || consensus?.opposingEvidenceGroups || []).slice(0, 6),
    risk_warnings: consensus?.falseEntryRejectReasons || [],
    invalidates_if: signal.invalidationCondition,
    upper_sell_zone: consensus?.upperSellZone ?? null,
    lower_buy_zone: consensus?.lowerBuyZone ?? null,
  };
}
