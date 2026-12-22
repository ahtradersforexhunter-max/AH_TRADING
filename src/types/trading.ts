export type AssetCategory = 'GOLD' | 'FOREX' | 'CRYPTO' | 'INDEX';

export type StandardTimeframe =
  | '1m'
  | '3m'
  | '5m'
  | '15m'
  | '30m'
  | '1H'
  | '2H'
  | '4H'
  | '1D'
  | '1W'
  | '1M';

export type Timeframe = StandardTimeframe | (string & {});

export type TradeDirection = 'LONG' | 'SHORT' | 'NO_TRADE';

export type SignalStatus =
  | 'ACTIVE'
  | 'TP1_HIT'
  | 'TP2_HIT'
  | 'TP3_HIT'
  | 'SL_HIT'
  | 'INVALIDATED'
  | 'CLOSED';

export type FeedStatus = 'LIVE' | 'DELAYED' | 'DISCONNECTED';

export interface MarketInstrument {
  symbol: string;
  name: string;
  category: AssetCategory;
  decimals: number;
  contractSize: number;
  pipSize: number;
  providerLabel: string;
  logoUrl?: string;
  baseCurrency?: string;
  quoteCurrency?: string;
  exchange?: string;
}

export interface Candle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketQuote {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  spread?: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  timestamp: string;
  source: string;
  connectionStatus: 'CONNECTED' | 'DEGRADED' | 'DISCONNECTED';
  marketStatus?: FeedStatus;
  latencyMs?: number;
  exnessStatus: string;
}

export interface MarketTick {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  volume?: number;
  change24hPct: number;
  timestamp: string;
  tradeTimeMs?: number;
  serverTimeMs?: number;
  latencyMs?: number;
  marketStatus?: FeedStatus;
  source: string;
}

export interface LiveCandleUpdate {
  symbol: string;
  timeframe: Timeframe;
  candle: Candle;
  serverTimeMs: number;
}

export type ConfirmationStatus =
  | 'CONFIRMED BUY'
  | 'CONFIRMED SELL'
  | 'WAITING FOR CANDLE CLOSE'
  | 'NO_TRADE';

export interface ClosedCandleConfirmation {
  entryCandleTimeUnix: number;
  entryCandleTimePKT: string;
  candleClosingPrice: number;
  confirmationType: string;
  confirmationDirection: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  isClosedConfirmed: boolean;
  formingBarPending: boolean;
  formingBarClosesAtPKT: string;
  secondsUntilCandleClose: number;
  precisionTimeframe: '1m' | '5m';
  precisionSwingLow: number;
  precisionSwingHigh: number;
  atrBuffer: number;
  spreadBuffer: number;
  suggestedBuySL: number;
  suggestedSellSL: number;
  slTooWide: boolean;
  invalidationReasonBuy: string;
  invalidationReasonSell: string;
}

export interface TradeManagementState {
  effectiveStopLoss: number;
  breakEvenActive: boolean;
  trailingStopEnabled: boolean;
  partialProfitPlan: string;
  managementNote: string;
  lastEvaluatedPrice?: number;
}

export interface SmcZoneBox {
  type: 'BULLISH' | 'BEARISH';
  low: number;
  high: number;
  startTime: number;
  endTime?: number;
  label?: string;
}

export interface StructureEventPoint {
  type: 'BOS' | 'CHOCH' | 'SWEEP';
  direction: 'BULLISH' | 'BEARISH';
  price: number;
  time: number;
  label: string;
}

export interface DetectedTrendline {
  direction: 'BULLISH' | 'BEARISH';
  p1: { time: number; price: number };
  p2: { time: number; price: number };
  label: string;
}

export interface DetectedFibSetup {
  direction: 'BULLISH' | 'BEARISH';
  start: { time: number; price: number };
  end: { time: number; price: number };
  goldenPocketLow: number;
  goldenPocketHigh: number;
}

export interface DetectedPatternItem {
  id: string;
  patternName: string;
  category: 'ICT' | 'SMC' | 'PRICE_ACTION' | 'CANDLESTICK' | 'INDICATOR';
  timeframe: Timeframe;
  priceLocation: string;
  detectionTimestamp: string;
  confirmationStatus: 'CONFIRMED' | 'POSSIBLE';
  reason: string;
  invalidationCondition: string;
}

export interface DetectedChartPatternItem {
  name: string;
  category: 'CLASSICAL' | 'HARMONIC';
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  status: 'POSSIBLE' | 'CONFIRMED';
  detail: string;
  invalidationCondition?: string;
}

export interface InstitutionalMethodologies {
  wyckoffPhase: string;
  volumeProfile: {
    poc: number;
    vah: number;
    val: number;
    vsaSignal: string;
  };
  auctionMarketTheory: string;
  elliottWave: string;
  harmonicPattern: string;
  intermarketCorrelation: string;
  marketRegime: {
    regime: 'STRONG_TREND' | 'TRENDING' | 'RANGING';
    adx14: number;
    detail: string;
  };
  volatilityAnalysis: {
    atrPct: number;
    bbWidthPct: number;
    regime: 'SQUEEZE' | 'NORMAL' | 'HIGH_VOLATILITY';
  };
  divergences: string[];
  vwap: number | null;
  sessionLevels: {
    pdh: number | null;
    pdl: number | null;
    pwh: number | null;
    pwl: number | null;
    pmh: number | null;
    pml: number | null;
    londonHigh: number | null;
    londonLow: number | null;
    nyHigh: number | null;
    nyLow: number | null;
  };
  newsRisk: {
    hasHighImpactRisk: boolean;
    dataAvailable?: boolean;
    stale?: boolean;
    rateLimited?: boolean;
    status?: 'LIVE' | 'RATE_LIMITED' | 'STALE' | 'UNAVAILABLE';
    lastSuccessfulAt?: string | null;
    retryAfterAt?: string | null;
    warning: string;
    upcomingEvents: string[];
  };
  spreadCheck: string;
  historicalPatternMatch: string;
}

export interface ConfluenceBreakdown {
  decision: 'BUY' | 'SELL' | 'WAIT';
  bullishScore: number;
  bearishScore: number;
  confidenceScore: number;
  selectedMethodology: string;
  confirmingFactors: string[];
  conflictingFactors: string[];
  detectedConcepts: string[];
  setupQualityRank: 'A+' | 'A' | 'B' | 'WAIT';
}

export interface SmcPlaybookTelemetry {
  emaAlignment: 'GOLDEN_BULLISH' | 'GOLDEN_BEARISH' | 'MIXED';
  emaAlignmentDetail: string;
  htfSuperZone: string | null;
  idmLevel: number | null;
  idmSwept: boolean;
  idmDetail: string;
  displacementConfirmed: boolean;
  obFvgOverlapZone: {
    low: number;
    high: number;
    meanThreshold: number;
    direction: 'BULLISH' | 'BEARISH';
  } | null;
  oteZone: {
    direction: 'BULLISH' | 'BEARISH';
    legLow: number;
    legHigh: number;
    pullbackPct: number;
    low62: number;
    sweet705: number;
    high79: number;
    invalidation90: number;
    tp1EndOfLeg: number;
    tp2Ext127: number;
    tp3Ext162: number;
    inOteBand: boolean;
  } | null;
  volumeConfirm: {
    sweepVolumeSpike: boolean;
    chochVolumeRatio: number | null;
    chochVolumeConfirmed: boolean;
    pullbackVolumeCooling: boolean;
    detail: string;
  };
  macdShift: 'BULLISH_SHIFT' | 'BEARISH_SHIFT' | 'NEUTRAL';
  macdShiftDetail: string;
  killzoneStatus: {
    active: boolean;
    sessionName:
      | 'LONDON_OPEN'
      | 'NY_OPEN'
      | 'ASIA_SESSION'
      | 'ROLLOVER_AVOID'
      | 'FRIDAY_LATE_AVOID'
      | 'OFF_SESSION';
    judasSwingWindow: boolean;
    warning: string;
  };
  timeframePlaybook: {
    timeframe: Timeframe;
    biasSource: string;
    zoneSource: string;
    slBufferRule: string;
    minRR: number;
    maxTradesRule: string;
    timeStopRule: string;
    managementRule: string;
  };
  preTradeChecklist: Array<{
    label: string;
    passed: boolean;
    detail: string;
  }>;
}

export interface TechnicalSnapshot {
  symbol: string;
  timeframe: Timeframe;
  price: number;
  ema20: number | null;
  ema50: number | null;
  ema100: number | null;
  ema200: number | null;
  ema500: number | null;
  rsi14: number | null;
  macd: {
    line: number | null;
    signal: number | null;
    histogram: number | null;
  };
  atr14: number | null;
  volumeRatio: number | null;
  structure: {
    trend: 'BULLISH' | 'BEARISH' | 'RANGING';
    bos: string;
    choch: string;
    fvgZones: string[];
    fvgBoxes?: SmcZoneBox[];
    ifvgZones?: string[];
    ifvgBoxes?: SmcZoneBox[];
    orderBlocks?: string[];
    orderBlockBoxes?: SmcZoneBox[];
    breakerBlocks?: string[];
    breakerBlockBoxes?: SmcZoneBox[];
    mitigationBlocks?: string[];
    mitigationBlockBoxes?: SmcZoneBox[];
    supplyZones?: SmcZoneBox[];
    demandZones?: SmcZoneBox[];
    equalHighs?: number[];
    equalLows?: number[];
    structureEvents?: StructureEventPoint[];
    trendlines?: DetectedTrendline[];
    fibSetup?: DetectedFibSetup | null;
    dealingRange?: {
      high: number;
      low: number;
      equilibrium: number;
      startTime?: number;
      zone: 'DISCOUNT' | 'PREMIUM' | 'EQUILIBRIUM';
    };
    recentCandlesSummary?: string[];
    buyLiquidity?: number;
    sellLiquidity?: number;
    liquidityLevels: string[];
    supportLevels: number[];
    resistanceLevels: number[];
    majorSupportLevels?: number[];
    minorSupportLevels?: number[];
    majorResistanceLevels?: number[];
    minorResistanceLevels?: number[];
    breakoutLevel?: number | null;
    retestLevel?: number | null;
    candlePatterns: string[];
    detectedPatterns?: DetectedPatternItem[];
    chartPatternsDetailed?: DetectedChartPatternItem[];
    confidenceScore?: number;
    aiBias?: string;
  };
  mtfAlignment: {
    tf15m: string;
    tf1h: string;
    tf4h: string;
    tf1d?: string;
  };
  methodologies?: InstitutionalMethodologies;
  confluence?: ConfluenceBreakdown;
  smcPlaybook?: SmcPlaybookTelemetry;
  closedCandleConfirmation?: ClosedCandleConfirmation;
  masterStrategies?: {
    ema8?: number | null;
    ema9?: number | null;
    ema13?: number | null;
    ema21?: number | null;
    ema8_13Cross?: 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'NEUTRAL';
    ema9_21Cross?: 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'NEUTRAL';
    emaPullbackRetest?: string;
    pivots?: {
      pp: number;
      r1: number;
      r2: number;
      s1: number;
      s2: number;
    };
    bollinger?: {
      upper: number;
      middle: number;
      lower: number;
      state: 'SQUEEZE' | 'UPPER_BOUNCE' | 'LOWER_BOUNCE' | 'EXPANSION' | 'MID_RANGE';
    };
    vwapBands?: {
      vwap: number;
      upper1: number;
      lower1: number;
      upper2: number;
      lower2: number;
    } | null;
    chartPattern?: string;
    candlePsychology?: string[];
    nyKillzone?: string;
    structuralRRPlan?: {
      direction: 'LONG' | 'SHORT';
      zoneType: 'RESISTANCE_SELL' | 'SUPPORT_BUY';
      entry: number;
      stopLoss: number;
      tp1: number;
      tp2: number;
      tp3: number;
      riskReward: number;
      reason: string;
    };
    bbma?: {
      lwma5High: number | null;
      lwma10High: number | null;
      lwma5Low: number | null;
      lwma10Low: number | null;
      ema50: number | null;
      dailyMa50Bias: 'UPTREND_ABOVE_MA50' | 'DOWNTREND_BELOW_MA50' | 'NEUTRAL';
      bbTop: number;
      bbMid: number;
      bbLow: number;
      bbmaTrend: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS';
      activeSignal: 'EXTREME_BUY' | 'EXTREME_SELL' | 'MHV_BUY' | 'MHV_SELL' | 'CSDC_BUY' | 'CSDC_SELL' | 'CSM_BUY' | 'CSM_SELL' | 'REENTRY_BUY' | 'REENTRY_SELL' | 'WAIT';
      reentryStrength: 'MOST_POWERFUL_MA5_10_MIDBB_MA50' | 'POWERFUL_MA5_10_MIDBB' | 'STANDARD_MA5_10' | 'NONE';
      reeMtfCascade: string;
      summary: string;
    };
  };
  ictTelemetry?: {
    asianHigh: number | null;
    asianLow: number | null;
    londonOpenPrice: number | null;
    nyMidnightOpen: number | null;
    dailyOpen: number | null;
    weeklyOpen: number | null;
    nwog: string | null;
    ndog: string | null;
    adr: {
      adr5: number | null;
      todayRange: number | null;
      pctUsed: number | null;
      exhausted: boolean;
    };
    smtDivergence: string;
    po3Phase: 'ACCUMULATION' | 'MANIPULATION' | 'DISTRIBUTION' | 'CONSOLIDATION';
    dealingRangeZone: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM';
    oteLevels: {
      low62: number | null;
      sweet705: number | null;
      high79: number | null;
    };
    drawOnLiquidity: string;
  };
  marketIntelligence?: MarketDataAiContext;
  sentimentAnalysis?: SentimentAiContext;
  universalIndicators?: UniversalIndicatorsSummary;
  predictiveZones?: PredictiveTradeZone[];
  institutionalIntelligence?: AllSystemsConsensusReport;
  providerDiagnostics?: {
    feedMessage:
      | 'Connecting to Market Feed'
      | 'Market Feed Connected'
      | 'Reconnecting to Provider'
      | 'Provider Temporarily Unavailable'
      | 'Insufficient Market Data';
    connectedSources: string[];
    failedSources: string[];
    staleSources: string[];
    analysisEngine: 'PRIMARY_AI' | 'INSTITUTIONAL_FALLBACK';
    dataAvailabilityStatus?: AiDecisionStatus;
    feedTelemetry?: FeedTelemetryItem[];
    note?: string;
  };
  source: string;
  timestamp: string;
}

export type AiErrorCategory =
  | 'INVALID_API_KEY'
  | 'PERMISSION_DENIED'
  | 'MODEL_UNAVAILABLE'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'PROVIDER_UNAVAILABLE'
  | 'INVALID_RESPONSE'
  | 'API_AUTHENTICATION_FAILED'
  | 'AI_PROVIDER_UNAVAILABLE'
  | 'AI_MODEL_UNAVAILABLE'
  | 'MARKET_DATA_UNAVAILABLE'
  | 'MARKET_DATA_STALE';

export type AiDecisionStatus =
  | AiErrorCategory
  | 'INSUFFICIENT_CONFLUENCE'
  | 'AI_ANALYSIS_SUCCESSFUL';

export type SetupClassification =
  | 'PREDICTED BUY'
  | 'PREDICTED SELL'
  | 'FORMING'
  | 'CONFIRMED BUY'
  | 'CONFIRMED SELL'
  | 'WAIT'
  | 'NO TRADE'
  | 'DATA UNAVAILABLE'
  | 'API ERROR';

export interface FeedTelemetryItem {
  providerName: string;
  symbol: string;
  mappedSymbol: string;
  connectionStatus: 'CONNECTED' | 'DELAYED' | 'STALE' | 'DISCONNECTED';
  lastUpdateTime: string | null;
  freshness: 'LIVE' | 'DELAYED' | 'STALE' | 'UNAVAILABLE';
  latencyMs: number | null;
  availableTimeframes: string[];
  errorStatus: string | null;
}

export interface TradeSignal {
  ownerId?: string;
  id: string;
  tradeCode: string;
  version: number;
  symbol: string;
  direction: TradeDirection;
  timeframe: Timeframe;
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  riskReward: number;
  status: SignalStatus;
  analysisSummary: string;
  evidence: string[];
  invalidationCondition: string;
  dataSource: string;
  marketTimestamp: string;
  createdAt: string;
  updatedAt: string;
  saved?: boolean;
  confirmationStatus?: ConfirmationStatus;
  setupClassification?: SetupClassification;
  aiStatus?: AiDecisionStatus;
  aiErrorCategory?: AiErrorCategory;
  aiErrorDetail?: string;
  feedTelemetry?: FeedTelemetryItem[];
  entryCandleTime?: string;
  candleClosingPrice?: number;
  candleConfirmationType?: string;
  slDistanceText?: string;
  entryTimeframe?: string;
  higherTimeframeBias?: string;
  reasonForEntry?: string;
  reasonForStopLoss?: string;
  confidenceScore?: number;
  breakerBlocks?: string[];
  mitigationBlocks?: string[];
  ifvgZones?: string[];
  selectedMethodology?: string;
  conflictingFactors?: string[];
  detectedConcepts?: string[];
  management?: TradeManagementState;
  previousSignalAnalysis?: string;
  invalidationReasonSummary?: string;
  slApologyMessage?: string;
  outcomeLoggedAt?: string;
  strategyId?: string;
  strategyName?: string;
  detectedPatterns?: DetectedPatternItem[];
  ictReport?: IctTradeAnalysisReport;
  standardizedDecisionReport?: StandardizedAiDecisionReport;
  universalSignalReport?: UniversalAiSignalReport;
  predictiveZones?: PredictiveTradeZone[];
  singleTradeKey?: string;
  isImmutableOutcome?: boolean;
}

export interface StandardizedAiDecisionReport {
  asset: string;
  timeframe: string;
  marketDirection: 'BULLISH' | 'BEARISH' | 'RANGING';
  marketSession: string;
  htfBias: string;
  liquidity: string;
  marketStructure: string;
  priceAction: string;
  indicatorConfluence: string;
  fundamentalBias: string;
  sentiment: string;
  volatility: string;
  tradeValidation: 'PASSED' | 'PENDING_CONFIRMATION' | 'REJECTED';
  finalDecision: 'STRONG BUY' | 'BUY' | 'STRONG SELL' | 'SELL' | 'WAIT' | 'NO TRADE';
  entryPrice: number | null;
  stopLoss: number | null;
  tp1: number | null;
  tp2: number | null;
  tp3: number | null;
  positionSize: string;
  riskPct: number;
  riskReward: string;
  confidenceScore: number;
  invalidationCondition: string;
  tradeId: string;
  executionStatus: 'PAPER TRADING' | 'CONFIRMED' | 'PREDICTED' | 'WAIT' | 'NO_TRADE';
  rejectionReasons: string[];
}

export interface SelfAuditReport {
  generatedAt: string;
  totalAnalyzedTrades: number;
  signalsEvaluated: number;
  paperTradesEvaluated: number;
  journalTradesEvaluated: number;
  overallWinRatePct: number | null;
  totalNetPnlUsd: number;
  averageRMultiple: number;
  ruleMutationApplied: false;
  auditScopeNote: string;
  assetBreakdown: Array<{
    symbol: string;
    trades: number;
    wins: number;
    losses: number;
    winRatePct: number;
    netPnlUsd: number;
  }>;
  failureCauses: Array<{ cause: string; count: number }>;
  strengthDrivers: Array<{ driver: string; count: number }>;
  recommendations: string[];
}

export interface PerformanceValidationReport {
  generatedAt: string;
  executionMode: 'PAPER TRADING';
  symbolsTested: string[];
  checksPassed: number;
  checksTotal: number;
  releaseApproved: boolean;
  checks: Array<{
    name: string;
    passed: boolean;
    detail: string;
  }>;
  historicalBacktests: Array<{
    symbol: string;
    timeframe: Timeframe;
    dataAvailable: boolean;
    trades: number;
    winRatePct: number;
    netReturnPct: number;
    maxDrawdownPct: number;
    ambiguousBarsCount: number;
    note: string;
  }>;
}

export interface IctTradeAnalysisReport {
  asset: string;
  currentPrice: string;
  timeframe: string;
  marketSession: string;
  higherTimeframeBias: string;
  marketStructure: string;
  liquidityTarget: string;
  premiumDiscount: string;
  relevantOrderBlock: string;
  fairValueGap: string;
  smtDivergence: string;
  entryModel: string;
  entryPrice: string;
  stopLoss: string;
  takeProfit1: string;
  takeProfit2: string;
  takeProfit3: string;
  riskToReward: string;
  setupConfidence: string;
  tradeInvalidation: string;
  finalDecision: 'STRONG BUY' | 'BUY' | 'STRONG SELL' | 'SELL' | 'WAIT' | 'NO TRADE';
  dailyOpen?: string;
  midnightNyOpen?: string;
  nwog?: string;
  ndog?: string;
  adr?: string;
}

export type ChartDisplayMode = 'candles' | 'line' | 'candles_line';

export type ChartDrawingType =
  // 2. Trend Line Tools
  | 'trendline'
  | 'info_line'
  | 'extended'
  | 'trend_angle'
  | 'horizontal'
  | 'horizontal_ray'
  | 'vertical'
  | 'cross_line'
  | 'ray'
  | 'arrow'
  // 3. Channels
  | 'channel'
  | 'regression_trend'
  | 'flat_top_bottom'
  | 'horizontal_channel'
  | 'disjoint_channel'
  // 4. Pitchforks
  | 'pitchfork'
  | 'schiff_pitchfork'
  | 'modified_schiff_pitchfork'
  | 'inside_pitchfork'
  // 5. Gann and Fibonacci Tools
  | 'fibonacci'
  | 'fib_extension'
  | 'fib_trend_extension'
  | 'fib_channel'
  | 'fib_timezone'
  | 'fib_fan'
  | 'fib_arc'
  | 'gann_box'
  | 'gann_fan'
  // 6. Patterns
  | 'xabcd_pattern'
  | 'abcd_pattern'
  | 'head_and_shoulders'
  | 'elliott_impulse'
  | 'elliott_correction'
  // 7. Geometric Shapes
  | 'rectangle'
  | 'rotated_rectangle'
  | 'path'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'polyline'
  // 8. Annotation Tools
  | 'text'
  | 'anchored_text'
  | 'note'
  | 'callout'
  | 'price_note'
  | 'signpost'
  | 'price_label'
  | 'arrow_marker'
  // 9. Measurement & Risk/Reward Tools
  | 'price_range'
  | 'date_range'
  | 'date_price_range'
  | 'long_pos'
  | 'short_pos'
  | 'rr_tool'
  | 'entry_sl_tp'
  | 'sl_tool'
  | 'tp_tool'
  // 10. Icons
  | 'icon_arrow'
  | 'icon_shape'
  | 'icon_emoji'
  | 'icon_sticker'
  // 11. Price Action & Freehand Tools
  | 'sr_zone'
  | 'brush'
  | 'highlighter'
  | 'measure'
  // 12. ICT Institutional Tools
  | 'ict_fvg'
  | 'ict_ifvg'
  | 'ict_bull_ob'
  | 'ict_bear_ob'
  | 'ict_breaker'
  | 'ict_mitigation'
  | 'ict_bpr'
  | 'ict_liquidity_zone'
  | 'ict_bsl'
  | 'ict_ssl'
  | 'ict_eqh'
  | 'ict_eql'
  | 'ict_premium_discount'
  | 'ict_pdh'
  | 'ict_pdl'
  | 'ict_pwh'
  | 'ict_pwl'
  | 'ict_asia_hl'
  | 'ict_london_hl'
  | 'ict_ny_hl'
  // 13. Smart Money Concepts (SMC) Tools
  | 'smc_bos'
  | 'smc_choch'
  | 'smc_mss'
  | 'smc_swing_high'
  | 'smc_swing_low'
  | 'smc_internal'
  | 'smc_external'
  | 'smc_supply'
  | 'smc_demand'
  | 'smc_inducement'
  | 'smc_displacement'
  | 'smc_sweep'
  | 'custom_tool';

export type AiDrawingCategory =
  | 'sr'
  | 'supply_demand'
  | 'order_blocks'
  | 'fvg'
  | 'liquidity'
  | 'bos_choch'
  | 'trendlines'
  | 'fibonacci'
  | 'ai_trade'
  | 'predictive_zones';

export type DrawingLineStyle = 'solid' | 'dashed' | 'dotted' | 'dashdot';

export interface FibLevelConfig {
  value: number;
  label: string;
  color: string;
  enabled: boolean;
  lineStyle?: DrawingLineStyle;
  thickness?: number;
}

export interface DrawingToolStyleDefault {
  color: string;
  fillColor?: string;
  borderColor?: string;
  thickness: number;
  lineStyle: DrawingLineStyle;
  fillOpacity: number;
  borderOpacity: number;
  fillEnabled: boolean;
  borderEnabled: boolean;
  extendLeft: boolean;
  extendRight: boolean;
  extendBoth: boolean;
  showLabel: boolean;
  showPriceLevels: boolean;
  showMeasurements: boolean;
  fontSize: number;
  fontWeight?: 'normal' | 'bold';
  textAlign?: 'left' | 'center' | 'right';
  textBgColor?: string;
  textBgOpacity?: number;
  showText?: boolean;
  textColor?: string;
  labelPosition: 'left' | 'center' | 'right';
  fibLevelsConfig?: FibLevelConfig[];
  fibBackgroundFill?: boolean;
  fibFillOpacity?: number;
  rrEntryColor?: string;
  rrSlColor?: string;
  rrTpColor?: string;
  rrRiskFillColor?: string;
  rrRewardFillColor?: string;
  rrRiskFillOpacity?: number;
  rrRewardFillOpacity?: number;
  rrBadgeBgColor?: string;
  rrBadgeBorderColor?: string;
  rrTextColor?: string;
}

export interface ChartDrawing {
  id: string;
  symbol?: string;
  type: ChartDrawingType;
  points: Array<{ time: number; price: number }>;
  startTime?: number;
  endTime?: number;
  startPrice?: number;
  endPrice?: number;
  color: string;
  fillColor?: string;
  borderColor?: string;
  fillEnabled?: boolean;
  borderEnabled?: boolean;
  borderOpacity?: number;
  label?: string;
  labelPosition?: 'left' | 'center' | 'right';
  iconSymbol?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  textAlign?: 'left' | 'center' | 'right';
  textBgColor?: string;
  textBgOpacity?: number;
  showText?: boolean;
  textColor?: string;
  thickness?: number;
  lineStyle?: DrawingLineStyle;
  fillOpacity?: number;
  extendLeft?: boolean;
  extendRight?: boolean;
  extendBoth?: boolean;
  showLabel?: boolean;
  showPriceLevels?: boolean;
  showMeasurements?: boolean;
  zIndex?: number;
  fibLevelsConfig?: FibLevelConfig[];
  fibBackgroundFill?: boolean;
  fibFillOpacity?: number;
  rrEntryColor?: string;
  rrSlColor?: string;
  rrTpColor?: string;
  rrRiskFillColor?: string;
  rrRewardFillColor?: string;
  rrRiskFillOpacity?: number;
  rrRewardFillOpacity?: number;
  rrBadgeBgColor?: string;
  rrBadgeBorderColor?: string;
  rrTextColor?: string;
  locked?: boolean;
  hidden?: boolean;
  isAiGenerated?: boolean;
  aiCategory?: AiDrawingCategory;
  side?: 'LONG' | 'SHORT';
  tp1?: number;
  tp2?: number;
  tp3?: number;
  slEntryPrice?: number;
  slRefPrice?: number;
  structureState?: 'CONFIRMED' | 'POSSIBLE';
  notes?: string;
  timeframe?: Timeframe;
  createdAt?: string;
  riskPct?: number;
  accountBalance?: number;
  customToolKey?: string;
}

export interface ChartLayersState {
  supportResistance: boolean;
  supplyDemand: boolean;
  orderBlocks: boolean;
  fvgIfvg: boolean;
  liquidity: boolean;
  bosChoch: boolean;
  trendlines: boolean;
  fibonacci: boolean;
  aiTradeLevels: boolean;
  predictiveZones?: boolean;
  indicators: boolean;
  volume: boolean;
}

export interface ChartIndicatorsState {
  ema8: boolean;
  ema13: boolean;
  ema20: boolean;
  ema50: boolean;
  ema100: boolean;
  ema200: boolean;
  ema500: boolean;
  rsi: boolean;
  macd: boolean;
  bollinger: boolean;
  atr: boolean;
  supertrend: boolean;
  vwap: boolean;
  volume: boolean;
}

export interface IndicatorSettingsConfig {
  ema8Period: number;
  ema13Period: number;
  ema20Period: number;
  ema50Period: number;
  ema100Period: number;
  ema200Period: number;
  ema500Period: number;
  rsiPeriod: number;
  rsiOverbought: number;
  rsiOversold: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  bbPeriod: number;
  bbStdDev: number;
  atrPeriod: number;
  atrSlMult: number;
  atrTpMult: number;
  supertrendPeriod: number;
  supertrendMult: number;
  volumeSmaPeriod: number;
  ema8Color?: string;
  ema13Color?: string;
  ema20Color?: string;
  ema50Color?: string;
  ema100Color?: string;
  ema200Color?: string;
  ema500Color?: string;
  bbUpperColor?: string;
  bbMiddleColor?: string;
  bbLowerColor?: string;
  supertrendBullColor?: string;
  supertrendBearColor?: string;
  vwapColor?: string;
  rsiColor?: string;
  rsiOverboughtColor?: string;
  rsiOversoldColor?: string;
  macdLineColor?: string;
  macdSignalColor?: string;
  macdHistUpColor?: string;
  macdHistDownColor?: string;
  atrColor?: string;
  volumeUpColor?: string;
  volumeDownColor?: string;
  volumeSmaColor?: string;
}

export interface ChartSettingsConfig {
  showGrid: boolean;
  showOrderBlocks: boolean;
  showFvg: boolean;
  showLiquidity: boolean;
  showSupportResistance: boolean;
  showSupplyDemand: boolean;
  showBosChoch: boolean;
  showTrendlines: boolean;
  showFibonacci: boolean;
  showSignals: boolean;
  clockFormat12h: boolean;
  soundAlerts: boolean;
  nativeNotifications: boolean;
}

export type ChartLayoutScope = 'COMPLETE_CHART' | 'SELECTED_TOOL';

export interface ChartLayout {
  ownerId?: string;
  id: string;
  name: string;
  layoutScope?: ChartLayoutScope;
  symbol: string;
  timeframe: Timeframe;
  indicators: ChartIndicatorsState;
  indicatorSettings?: IndicatorSettingsConfig;
  layers?: ChartLayersState;
  chartTheme?: ChartColorThemeConfig;
  drawings: ChartDrawing[];
  aiDrawings?: ChartDrawing[];
  toolType?: ChartDrawingType;
  toolDrawing?: ChartDrawing;
  toolStyle?: DrawingToolStyleDefault;
  updatedAt: string;
}

export type ChartThemeId =
  | 'institutional_dark'
  | 'ict_dark'
  | 'midnight_blue'
  | 'pure_black'
  | 'professional_light';

export interface ChartColorThemeConfig {
  id: ChartThemeId;
  name: string;
  bullishCandle: string;
  bearishCandle: string;
  bullishBorder: string;
  bearishBorder: string;
  bullishWick: string;
  bearishWick: string;
  chartBg: string;
  gridLines: string;
  textColor: string;
  crosshairColor: string;
  priceLineColor: string;
  volumeColor: string;
  supportColor: string;
  resistanceColor: string;
  trendlineColor: string;
  supplyZoneColor: string;
  demandZoneColor: string;
}

export interface ChartTemplate {
  ownerId?: string;
  id: string;
  name: string;
  themeConfig: ChartColorThemeConfig;
  indicators: ChartIndicatorsState;
  layers: ChartLayersState;
  updatedAt: string;
}

export type ChartLayoutCount = 1 | 2 | 4;

export interface ChartPaneConfig {
  id: string;
  symbol: string;
  timeframe: Timeframe;
}

export interface MultiAssetOpportunity {
  symbol: string;
  name: string;
  timeframe: Timeframe;
  decision: 'BUY' | 'SELL' | 'WAIT';
  confidenceScore: number;
  setupQualityRank: 'A+' | 'A' | 'B' | 'WAIT';
  price: number;
  trend: 'BULLISH' | 'BEARISH' | 'RANGING';
  confirmationType: string;
  selectedMethodology: string;
  riskRewardEstimate: number;
}

export interface JournalEntry {
  ownerId?: string;
  id: string;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number;
  lotSize: number;
  pnl: number;
  rMultiple: number;
  outcome: 'WIN' | 'LOSS' | 'BREAKEVEN' | 'OPEN';
  timeframe: Timeframe;
  setupTag: string;
  notes: string;
  signalId?: string;
  sourceTradeCode?: string;
  partialTp1Hit?: boolean;
  partialTp2Hit?: boolean;
  partialSlPct?: number;
  tradeDate: string;
  createdAt: string;
}

export interface PriceAlert {
  ownerId?: string;
  id: string;
  symbol: string;
  condition: 'ABOVE' | 'BELOW';
  targetPrice: number;
  status: 'ACTIVE' | 'TRIGGERED' | 'CANCELLED';
  note: string;
  triggeredAt?: string;
  createdAt: string;
}

export interface EconomicEvent {
  id: string;
  title: string;
  currency: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  dateIso: string;
  forecast: string;
  previous: string;
  actual?: string;
  source: string;
}

export type SyncedAnnouncementCategory =
  | 'UPDATE'
  | 'ALERT'
  | 'SIGNAL'
  | 'MAINTENANCE'
  | 'FEATURE'
  | 'GENERAL';

export interface TerminalNotification {
  id: string;
  title: string;
  detail: string;
  level: 'info' | 'success' | 'warning';
  timestamp: string;
  read: boolean;
  announcementId?: string;
  deepLinkUrl?: string;
  category?: SyncedAnnouncementCategory;
  imageUrl?: string;
  readAt?: string;
  clickedAt?: string;
}

export interface VipMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'ADMIN' | 'VIP' | 'MEMBER';
  text: string;
  mediaUrl?: string;
  mediaType: 'none' | 'image' | 'video';
  replyToId?: string;
  replyPreview?: string;
  pinned: boolean;
  reactions: Record<string, string[]>;
  createdAt: string;
}

export interface VipMember {
  id: string;
  ahUid?: string;
  displayName: string;
  email?: string;
  plan: 'FREE' | 'MONTHLY_VIP' | 'QUARTERLY_VIP' | 'LIFETIME_VIP';
  status: 'none' | 'pending' | 'active' | 'muted' | 'blocked' | 'expired';
  amountUsd: number;
  paymentRef?: string;
  expiresAt?: string;
  joinedAt: string;
}

export interface AuditLogEntry {
  ownerId?: string;
  id: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
  adminUserId?: string;
  targetUserUid?: string;
  targetObjectId?: string;
  previousSetting?: string;
  newSetting?: string;
  reason?: string;
}

export interface CustomAiProviderSummary {
  id: string;
  name: string;
  protocol: 'openai' | 'anthropic' | 'gemini';
  baseUrl: string;
  modelId: string;
  keyMasked: string;
  active: boolean;
  createdAt: string;
}

export interface AdminSettings {
  aiModel: string;
  aiThinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  aiSystemNotes: string;
  autoVipOnJoin: boolean;
  ictAnalystEnabled?: boolean;
  ictDefaultRiskPct?: string;
  ictRequireKillzone?: boolean;
  ictSystemAddendum?: string;
  pinConfiguredAt: string;
  exnessConfigured: boolean;
  exnessStatusMessage: string;
  activeCustomProviderId?: string | null;
  customProviders?: CustomAiProviderSummary[];
}

export interface UserCustomStrategy {
  ownerId?: string;
  id: string;
  name: string;
  rules: string;
  appliedToChart: boolean;
  updatedAt: string;
}

export type MarketDataStatus = 'LIVE' | 'STALE' | 'ESTIMATED' | 'UNAVAILABLE';

export interface MarketDataMeta {
  status: MarketDataStatus;
  source: string;
  timestamp: string;
  ageSec?: number | null;
  reason?: string;
}

export interface MarketDataOpenInterestExchange {
  exchange: string;
  oiUsd: number;
  oiSingleAdjustedUsd: number | null;
  sharePct: number;
  nContracts: number;
  linearUsd: number;
  inverseUsd: number;
  perpetualUsd: number;
  deliveryUsd: number;
  oiSide: string;
  updatedAt: string | null;
  ageSec: number | null;
  isStale: boolean;
}

export interface MarketDataOiHistoryPoint {
  timestamp: number;
  oiUsd: number;
  oiCoin: number | null;
  source: string;
}

export interface MarketDataOpenInterest {
  meta: MarketDataMeta;
  totalUsd: number | null;
  totalSingleAdjustedUsd: number | null;
  doubleSidedExchanges: string[];
  doubleSidedOiUsd: number | null;
  nExchanges: number;
  nContracts: number;
  perpetualUsd: number | null;
  deliveryUsd: number | null;
  linearUsd: number | null;
  inverseUsd: number | null;
  change1hPct: number | null;
  change4hPct: number | null;
  change24hPct: number | null;
  methodNote: string;
  byExchange: MarketDataOpenInterestExchange[];
  history: MarketDataOiHistoryPoint[];
}

export interface MarketDataLiquidityVenue {
  exchange: string;
  market: 'perp' | 'spot';
  symbol: string;
  mid: number | null;
  bestBid: number | null;
  bestAsk: number | null;
  spreadBps: number | null;
  bidDepth05PctUsd: number | null;
  askDepth05PctUsd: number | null;
  bidDepth1PctUsd: number | null;
  askDepth1PctUsd: number | null;
  bidDepth2PctUsd: number | null;
  askDepth2PctUsd: number | null;
  bookBidUsd: number;
  bookAskUsd: number;
  imbalancePct: number;
  slippage100kBuyBps: number | null;
  slippage100kSellBps: number | null;
  slippage1mBuyBps: number | null;
  slippage1mSellBps: number | null;
  ageSec: number | null;
  isStale: boolean;
}

export interface MarketDataOrderBookLevel {
  exchange: string;
  side: 'BID' | 'ASK';
  price: number;
  notionalUsd: number;
  distancePct: number;
}

export interface MarketDataLiquidity {
  meta: MarketDataMeta;
  kindLabel: 'SNAPSHOT' | 'UNAVAILABLE';
  totalBidUsd: number | null;
  totalAskUsd: number | null;
  perpBidUsd: number | null;
  perpAskUsd: number | null;
  spotBidUsd: number | null;
  spotAskUsd: number | null;
  imbalancePct: number | null;
  pressure: 'BID_DOMINANT' | 'ASK_DOMINANT' | 'BALANCED' | 'UNAVAILABLE';
  bestSpreadBps: number | null;
  avgSpreadBps: number | null;
  band1PctBidUsd: number | null;
  band1PctAskUsd: number | null;
  venues: MarketDataLiquidityVenue[];
  largeConcentrations: MarketDataOrderBookLevel[];
}

export interface MarketDataFundingExchange {
  exchange: string;
  symbol: string;
  margin: string;
  kind: string;
  rate: number;
  intervalH: number;
  rate8h: number;
  aprPct: number;
  nextFundingTime: string | null;
  predictedRate: number | null;
  oiUsd: number | null;
  cum7d: number | null;
  cum30d: number | null;
  ageSec: number | null;
  isStale: boolean;
}

export interface MarketDataFundingHistoryPoint {
  timestamp: number;
  rate: number;
  exchange: string;
}

export interface MarketDataFunding {
  meta: MarketDataMeta;
  avg8h: number | null;
  oiWeighted8h: number | null;
  aprPct: number | null;
  nExchanges: number;
  settledCum7dWeighted: number | null;
  settledCum30dWeighted: number | null;
  nextFundingTime: string | null;
  highestPositive: { exchange: string; rate8h: number } | null;
  lowestNegative: { exchange: string; rate8h: number } | null;
  imbalanceSide: 'LONG_CROWDED' | 'SHORT_CROWDED' | 'NEUTRAL' | 'UNAVAILABLE';
  byExchange: MarketDataFundingExchange[];
  history: MarketDataFundingHistoryPoint[];
}

export interface MarketDataLsExchange {
  exchange: string;
  symbol: string;
  longPct: number;
  shortPct: number;
  ratio: number;
  period: string;
  updatedAt: string | null;
  isStale: boolean;
}

export interface MarketDataLsCategory {
  category: 'ALL_ACCOUNTS' | 'TOP_ACCOUNTS' | 'TOP_POSITIONS' | 'ALL_POSITIONS' | 'TAKER_FLOW';
  label: string;
  definition: string;
  longPct: number | null;
  shortPct: number | null;
  ratio: number | null;
  nExchanges: number;
  byExchange: MarketDataLsExchange[];
}

export interface MarketDataLsHistoryPoint {
  timestamp: number;
  globalAccountRatio: number | null;
  topPositionRatio: number | null;
  source: string;
}

export interface MarketDataLongShort {
  meta: MarketDataMeta;
  accounts: MarketDataLsCategory;
  topAccounts: MarketDataLsCategory;
  topPositions: MarketDataLsCategory;
  allPositions: MarketDataLsCategory;
  takerFlow: MarketDataLsCategory;
  history: MarketDataLsHistoryPoint[];
}

export interface MarketDataLiquidationWindow {
  window: '1h' | '4h' | '12h' | '24h';
  longUsd: number | null;
  shortUsd: number | null;
  totalUsd: number | null;
  count: number;
  longPct: number | null;
  maxOrder: {
    exchange: string;
    side: 'LONG' | 'SHORT';
    price: number;
    valueUsd: number;
    timestamp: string;
  } | null;
}

export interface MarketDataLiquidationExchangeRow {
  exchange: string;
  longUsd: number;
  shortUsd: number;
  totalUsd: number;
  count: number;
  sharePct: number;
}

export interface MarketDataLiquidationOrder {
  exchange: string;
  side: 'LONG' | 'SHORT';
  price: number;
  valueUsd: number;
  timestamp: string;
}

export interface MarketDataLiquidations {
  meta: MarketDataMeta;
  windows: Record<'1h' | '4h' | '12h' | '24h', MarketDataLiquidationWindow>;
  byExchange24h: MarketDataLiquidationExchangeRow[];
  byExchange1h: MarketDataLiquidationExchangeRow[];
  recentOrders: MarketDataLiquidationOrder[];
  collectedExchanges: string[];
  unavailableExchanges: Array<{ exchange: string; reason: string }>;
  lastEventAt: string | null;
  methodNote: string;
}

export interface EstimatedLiquidationZone {
  price: number;
  side: 'LONG_LIQ_BELOW' | 'SHORT_LIQ_ABOVE';
  leverageTier: '5x' | '10x' | '20x' | '25x' | '50x' | '100x';
  intensityScore: number;
  estimatedClusterUsd: number | null;
  distancePct: number;
  rationale: string;
}

export interface MarketDataEstimatedLiquidationZones {
  meta: MarketDataMeta;
  label: 'ESTIMATED LIQUIDATION ZONES';
  assumptions: string;
  zones: EstimatedLiquidationZone[];
}

export interface LiquidationHeatmapBand {
  priceCenter: number;
  priceLow: number;
  priceHigh: number;
  side: 'LONG_LIQ_BELOW' | 'SHORT_LIQ_ABOVE';
  dominantLeverage: '5x' | '10x' | '20x' | '25x' | '50x' | '100x';
  leverageLabel: string;
  intensityScore: number;
  estimatedUsd: number | null;
  distancePct: number;
  near24hExtreme: boolean;
  dataType: 'ESTIMATED';
  rationale: string;
}

export interface LiquidationHeatmapRealMarker {
  exchange: string;
  side: 'LONG' | 'SHORT';
  price: number;
  valueUsd: number;
  timestamp: string;
  distancePct: number;
  dataType: 'REAL_FORCE_ORDER';
}

export interface LiquidationHeatmapClusterSummary {
  price: number;
  leverageTier: string;
  intensityScore: number;
  estimatedUsd: number | null;
  distancePct: number;
}

export interface MarketDataLiquidationHeatmap {
  meta: MarketDataMeta;
  label: 'ESTIMATED LIQUIDATION HEATMAP';
  scopeLabel: string;
  assumptions: string;
  currentPrice: number | null;
  high24h: number | null;
  low24h: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  bandStepPrice: number | null;
  bands: LiquidationHeatmapBand[];
  realMarkers: LiquidationHeatmapRealMarker[];
  summary: {
    nearestShortCluster: LiquidationHeatmapClusterSummary | null;
    strongestShortCluster: LiquidationHeatmapClusterSummary | null;
    nearestLongCluster: LiquidationHeatmapClusterSummary | null;
    strongestLongCluster: LiquidationHeatmapClusterSummary | null;
    asymmetry: 'UPSIDE_SHORT_HEAVY' | 'DOWNSIDE_LONG_HEAVY' | 'BALANCED' | 'UNAVAILABLE';
    realActivitySummary: string;
  };
}

export interface MarketDataVolumeExchange {
  exchange: string;
  volUsd: number;
  sharePct: number;
  market: 'futures' | 'spot';
}

export interface MarketDataCvdPoint {
  timestamp: number;
  buyVolUsd: number;
  sellVolUsd: number;
  deltaUsd: number;
  cvdUsd: number;
  source: string;
}

export interface MarketDataVolumeCvd {
  meta: MarketDataMeta;
  cvdMeta: MarketDataMeta;
  futures24hUsd: number | null;
  spot24hUsd: number | null;
  total24hUsd: number | null;
  futuresToSpotRatio: number | null;
  oiToFuturesVolRatio: number | null;
  takerBuyVolUsd: number | null;
  takerSellVolUsd: number | null;
  volumeImbalancePct: number | null;
  latestCvdUsd: number | null;
  cvdSlope: 'ACCUMULATING' | 'DISTRIBUTING' | 'NEUTRAL' | 'UNAVAILABLE';
  aggressorPressure: 'BUYERS_AGGRESSIVE' | 'SELLERS_AGGRESSIVE' | 'BALANCED' | 'UNAVAILABLE';
  futuresByExchange: MarketDataVolumeExchange[];
  spotByExchange: MarketDataVolumeExchange[];
  cvdSeries: MarketDataCvdPoint[];
  methodNote: string;
}

export interface MarketDataExchangeComparisonRow {
  exchange: string;
  oiUsd: number | null;
  oiSharePct: number | null;
  fundingRate8h: number | null;
  futuresVol24hUsd: number | null;
  spotVol24hUsd: number | null;
  perpBidUsd: number | null;
  perpAskUsd: number | null;
  spreadBps: number | null;
  accountLongPct: number | null;
  topPositionLongPct: number | null;
  liq24hUsd: number | null;
  isStale: boolean;
}

export interface MarketDataMetricFact {
  key: 'OPEN_INTEREST' | 'FUNDING_RATE' | 'LONG_SHORT_RATIO' | 'ORDER_BOOK' | 'REAL_LIQUIDATIONS' | 'EST_LIQUIDATION_MAP' | 'VOLUME_CVD';
  label: string;
  valueText: string;
  source: string;
  status: MarketDataStatus;
  factType: 'CONFIRMED_FACT' | 'ANALYTICAL' | 'ESTIMATED' | 'UNAVAILABLE';
}

export interface MarketDataEntryAssessment {
  technicalVerdict: string;
  marketDataVerdict: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'MIXED' | 'UNAVAILABLE';
  effectOnSetup: 'CONFIRMS' | 'WEAKENS' | 'CONTRADICTS' | 'NEUTRAL' | 'UNAVAILABLE';
  actionRecommendation: 'ACCEPT' | 'DELAY' | 'REJECT';
  supportingIndicators: string[];
  opposingIndicators: string[];
  requiredConfirmation: string;
  explanation: string;
  evidenceSummary: {
    technicalAnalysisVerdict: string;
    marketDataVerdict: string;
    liquidityConditions: string;
    openInterestConfirmation: string;
    fundingAndPositioning: string;
    liquidationPressure: string;
    orderBookAndCvdConfirmation: string;
    finalEntryValidation: string;
  };
}

export interface MarketDataAiContext {
  available: boolean;
  status: MarketDataStatus;
  coin: string | null;
  symbol: string;
  timestamp: string;
  sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'CONFLICTED' | 'UNAVAILABLE';
  verdictLabel?: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'MIXED' | 'UNAVAILABLE';
  sentimentReason: string;
  scoreBias: number; // -15 to +15
  confirmations: string[];
  bullishConfirmations?: string[];
  bearishConfirmations?: string[];
  conflicts: string[];
  limitations: string[];
  compactSummary: string;
  coverage?: {
    oiExchanges: number;
    fundingExchanges: number;
    liquidityVenues: number;
    liquidationExchanges: number;
    summary: string;
  };
  freshness?: {
    status: MarketDataStatus;
    updatedAt: string;
    ageSec: number | null;
    staleFeeds: string[];
    unavailableFeeds: string[];
  };
  exchangePositioningNote?: string;
  metricFacts?: MarketDataMetricFact[];
  entryAssessment?: MarketDataEntryAssessment;
  liquidationMap?: {
    status: MarketDataStatus;
    nearestShortTarget: LiquidationHeatmapClusterSummary | null;
    strongestShortCluster: LiquidationHeatmapClusterSummary | null;
    nearestLongTarget: LiquidationHeatmapClusterSummary | null;
    strongestLongCluster: LiquidationHeatmapClusterSummary | null;
    asymmetry: 'UPSIDE_SHORT_HEAVY' | 'DOWNSIDE_LONG_HEAVY' | 'BALANCED' | 'UNAVAILABLE';
    realLiqActivity: string;
    positioningBias: 'UPSIDE_LIQUIDITY_MAGNET' | 'DOWNSIDE_LIQUIDITY_MAGNET' | 'BALANCED' | 'UNAVAILABLE';
    note: string;
  };
  assetProfile?: MarketAssetProfile;
  assetExtra?: AssetIntelligenceExtra;
  metrics: {
    totalOiUsd: number | null;
    oiChange1hPct: number | null;
    oiChange4hPct: number | null;
    oiChange24hPct: number | null;
    fundingOiWeighted8h: number | null;
    accountLongPct: number | null;
    topPositionLongPct: number | null;
    orderbookImbalancePct: number | null;
    liq1hLongUsd: number | null;
    liq1hShortUsd: number | null;
    liq24hLongUsd: number | null;
    liq24hShortUsd: number | null;
    cvdSlope: string;
    volumeImbalancePct: number | null;
    futuresToSpotRatio: number | null;
  };
}

export type MarketAssetProfile = 'CRYPTO' | 'FOREX' | 'METALS' | 'INDICES';

export interface CurrencyStrengthItem {
  currency: string;
  score: number; // 0 to 100
  change24hPct: number;
  intradayPct: number;
  rank: number;
  bias: 'STRONG' | 'NEUTRAL' | 'WEAK';
  pairsUsed: number;
}

export interface ForexSessionInfo {
  id: string;
  name: string;
  status: 'OPEN' | 'CLOSED';
  volatilityNote: string;
  utcWindow: string;
  pktWindow: string;
  overlapWith?: string;
}

export interface CotPositioningData {
  available: boolean;
  status: MarketDataStatus;
  source: string;
  reportDate: string | null;
  delayDisclosure: string;
  marketName: string;
  contractCode?: string;
  nonCommercialLong: number | null;
  nonCommercialShort: number | null;
  nonCommercialNet: number | null;
  commercialLong: number | null;
  commercialShort: number | null;
  commercialNet: number | null;
  openInterestContracts: number | null;
  netLongPct: number | null;
  netShortPct: number | null;
  reason?: string;
}

export interface FuturesContractTelemetry {
  available: boolean;
  status: MarketDataStatus;
  contractSymbol: string;
  exchangeName: string;
  price: number | null;
  volume: number | null;
  openInterest: number | null;
  timestamp: string;
  label: string;
  note: string;
}

export interface ForexRateDifferential {
  baseCurrency: string;
  quoteCurrency: string;
  baseRatePct: number | null;
  quoteRatePct: number | null;
  differentialPct: number | null;
  carryBias: 'LONG_CARRY' | 'SHORT_CARRY' | 'NEUTRAL' | 'UNAVAILABLE';
  note: string;
}

export interface AssetIntelligenceExtra {
  assetProfile: MarketAssetProfile;
  bid: number | null;
  ask: number | null;
  spreadRaw: number | null;
  spreadPips: number | null;
  volumeTypeLabel: 'TICK_VOLUME' | 'FUTURES_VOLUME' | 'EXCHANGE_VOLUME' | 'UNAVAILABLE';
  intradayVolume: number | null;
  sessionHigh: number | null;
  sessionLow: number | null;
  futuresTelemetry?: FuturesContractTelemetry;
  cotPositioning?: CotPositioningData;
  dxyQuote?: {
    price: number | null;
    change24hPct: number | null;
    status: MarketDataStatus;
    timestamp: string;
  };
  currencyStrength?: CurrencyStrengthItem[];
  forexSessions?: ForexSessionInfo[];
  rateDifferential?: ForexRateDifferential;
  upcomingMacroEventsCount?: number;
}

export interface MarketDataBundle {
  symbol: string;
  coin: string | null;
  assetProfile?: MarketAssetProfile;
  isCryptoDerivativesSupported: boolean;
  interval: string;
  contractFilter: 'ALL' | 'PERPETUAL' | 'DELIVERY';
  exchangeFilter: string;
  overview: {
    meta: MarketDataMeta;
    price: number | null;
    change24hPct: number | null;
    high24h: number | null;
    low24h: number | null;
    futuresVol24hUsd: number | null;
    spotVol24hUsd: number | null;
    totalOiUsd: number | null;
    oiChange24hPct: number | null;
    fundingOiWeighted8h: number | null;
    accountLongShortRatio: number | null;
    topPositionLongShortRatio: number | null;
    liq24hTotalUsd: number | null;
    liquidityCondition: string;
    sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'CONFLICTED' | 'UNAVAILABLE';
    sentimentSummary: string;
  };
  openInterest: MarketDataOpenInterest;
  liquidity: MarketDataLiquidity;
  funding: MarketDataFunding;
  longShort: MarketDataLongShort;
  liquidations: MarketDataLiquidations;
  estimatedLiquidationZones: MarketDataEstimatedLiquidationZones;
  liquidationHeatmap: MarketDataLiquidationHeatmap;
  volumeCvd: MarketDataVolumeCvd;
  exchangeComparison: MarketDataExchangeComparisonRow[];
  aiContext: MarketDataAiContext;
  assetExtra?: AssetIntelligenceExtra;
  supportedCoins: Array<{ symbol: string; coin: string; name: string }>;
  availableExchanges: string[];
}

// ==========================================
// BACKTESTING MODULE TYPES (STRICTLY SIMULATED)
// ==========================================
export type BacktestStrategyId = 'AH_AI_INSTITUTIONAL' | 'CUSTOM_USER_STRATEGY';

export interface BacktestConfig {
  assetClass: 'FOREX' | 'CRYPTO' | 'GOLD' | 'INDEX';
  symbol: string;
  timeframe: Timeframe;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  strategyId: BacktestStrategyId;
  initialCapital: number;
  riskPerTradePct: number;
  spreadPipsOrBps: number; // Forex/Gold in pips; Crypto in bps
  commissionPerLotOrPct: number; // Forex/Gold USD per lot round-trip; Crypto % per side
  slippagePipsOrBps: number; // Forex/Gold in pips; Crypto in bps
  partialTpEnabled: boolean;
  moveSlToBeOnTp1: boolean;
}

export interface BacktestTrade {
  id: string;
  tradeNumber: number;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  timeframe: Timeframe;
  entryTime: number;
  entryTimeIso: string;
  exitTime: number;
  exitTimeIso: string;
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  exitPrice: number;
  positionSizeLabel: string;
  unitsOrLots: number;
  riskAmountUsd: number;
  commissionUsd: number;
  slippageCostUsd: number;
  grossPnlUsd: number;
  netPnlUsd: number;
  rMultiple: number;
  balanceAfterUsd: number;
  outcome: 'WIN' | 'LOSS' | 'BREAKEVEN';
  tp1Hit: boolean;
  tp2Hit: boolean;
  tp3Hit: boolean;
  exitReason: string;
  entryReason: string;
  confidenceScore: number;
  methodology: string;
  intrabarAmbiguous?: boolean;
}

export interface BacktestEquityPoint {
  time: number;
  timeIso: string;
  equity: number;
  drawdownPct: number;
}

export interface BacktestMetrics {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePct: number;
  netPnlUsd: number;
  netReturnPct: number;
  grossProfitUsd: number;
  grossLossUsd: number;
  profitFactor: number | null;
  maxDrawdownUsd: number;
  maxDrawdownPct: number;
  avgRiskReward: number;
  expectancyUsd: number;
  finalBalanceUsd: number;
  barsEvaluated: number;
  ambiguousBarsCount?: number;
}

export interface BacktestResult {
  ownerId?: string;
  id: string;
  simulated: true;
  createdAt: string;
  config: BacktestConfig;
  dataSource: string;
  requestedStartIso: string;
  requestedEndIso: string;
  actualCoverageStartIso: string | null;
  actualCoverageEndIso: string | null;
  coverageLimited: boolean;
  coverageMessage?: string;
  dataUnavailable?: boolean;
  metrics: BacktestMetrics;
  equityCurve: BacktestEquityPoint[];
  trades: BacktestTrade[];
  strategyLabel: string;
}

// ==========================================
// PAPER TRADING MODULE TYPES (STRICTLY VIRTUAL)
// ==========================================
export type PaperTradingMode = 'MANUAL' | 'AUTO_AI';

export interface PaperPosition {
  id: string;
  simulated: true;
  symbol: string;
  category: AssetCategory;
  direction: 'LONG' | 'SHORT';
  source: 'MANUAL' | 'AI_AUTO' | 'AI_MANUAL_IMPORT';
  signalId?: string;
  signalTradeCode?: string;
  timeframe: Timeframe;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  effectiveStopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  initialSize: number; // Lots for Forex/Gold, Coin units for Crypto
  remainingSize: number;
  sizeLabel: string;
  leverage: number;
  marginUsedUsd: number;
  spreadApplied: number;
  slippageApplied: number;
  commissionUsd: number;
  unrealizedPnlUsd: number;
  realizedPartialPnlUsd: number;
  tp1Hit: boolean;
  tp2Hit: boolean;
  breakEvenActive: boolean;
  riskAmountUsd: number;
  entryReason: string;
  signalSnapshot?: TradeSignal;
  marketSnapshot?: {
    bid: number;
    ask: number;
    spread: number;
    source: string;
    timestamp: string;
    marketDataVerdict?: string;
  };
  openedAt: string;
  updatedAt: string;
}

export interface PaperClosedTrade {
  id: string;
  simulated: true;
  symbol: string;
  category: AssetCategory;
  direction: 'LONG' | 'SHORT';
  source: 'MANUAL' | 'AI_AUTO' | 'AI_MANUAL_IMPORT';
  signalId?: string;
  signalTradeCode?: string;
  timeframe: Timeframe;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  size: number;
  sizeLabel: string;
  leverage: number;
  riskAmountUsd: number;
  commissionUsd: number;
  grossPnlUsd: number;
  netPnlUsd: number;
  rMultiple: number;
  outcome: 'WIN' | 'LOSS' | 'BREAKEVEN';
  tp1Hit: boolean;
  tp2Hit: boolean;
  tp3Hit: boolean;
  entryReason: string;
  exitReason: string;
  signalSnapshot?: TradeSignal;
  marketSnapshot?: {
    bid: number;
    ask: number;
    spread: number;
    source: string;
    timestamp: string;
    marketDataVerdict?: string;
  };
  openedAt: string;
  closedAt: string;
}

export interface PaperPerformanceStats {
  totalClosedTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePct: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  netPnlUsd: number;
  profitFactor: number | null;
  maxDrawdownUsd: number;
  maxDrawdownPct: number;
  avgRiskReward: number;
}

export interface PaperAccountConfig {
  startingBalanceUsd: number;
  mode: PaperTradingMode;
  defaultRiskPct: number;
  defaultLeverage: number;
  slippagePipsOrBps: number;
  commissionPerLotUsd: number;
  cryptoFeePct: number;
  partialTpEnabled: boolean;
  moveSlToBeOnTp1: boolean;
  autoExecuteMinConfidence: number;
  maxDailyLossPct?: number;
  maxDrawdownPct?: number;
  maxOpenPositions?: number;
  maxCorrelatedExposure?: number;
  antiMartingale?: boolean;
}

export interface PaperAccountState {
  ownerId?: string;
  simulated: true;
  config: PaperAccountConfig;
  availableBalanceUsd: number;
  equityUsd: number;
  usedMarginUsd: number;
  peakEquityUsd: number;
  openPositions: PaperPosition[];
  closedTrades: PaperClosedTrade[];
  stats: PaperPerformanceStats;
  lastTickEvaluatedAt: string | null;
  updatedAt: string;
}

export interface PaperOrderInput {
  symbol: string;
  direction: 'LONG' | 'SHORT';
  timeframe?: Timeframe;
  orderSize?: number; // Lots for FX/Gold, Units for Crypto (optional if riskPct used)
  riskPct?: number;
  leverage?: number;
  stopLoss?: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  entryReason?: string;
}

// ==========================================
// MARKET FEED DIAGNOSTICS & SENTIMENT ENGINE
// ==========================================
export type FeedHealthState =
  | 'Connecting to Market Feed'
  | 'Market Feed Connected'
  | 'Reconnecting to Provider'
  | 'Provider Temporarily Unavailable'
  | 'Insufficient Market Data';

export interface FeedProviderStatusItem {
  id: string;
  name: string;
  assetScope: 'CRYPTO' | 'FOREX' | 'GOLD' | 'MACRO';
  status: 'CONNECTED' | 'RECONNECTING' | 'DEGRADED' | 'UNAVAILABLE';
  label: FeedHealthState;
  latencyMs: number | null;
  lastSuccessAt: string | null;
  lastError?: string | null;
}

export interface MarketFeedHealthSummary {
  overallStatus: FeedHealthState;
  connectedCount: number;
  totalCount: number;
  providers: FeedProviderStatusItem[];
  updatedAt: string;
}

export type SentimentMarketType = 'ALL' | 'CRYPTO' | 'FOREX' | 'GOLD' | 'INDEX';
export type SentimentBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL';
export type SentimentHistoryTimeframe = '1H' | '4H' | '12H' | '24H' | '7D' | '30D';
export type SentimentStrengthLabel = 'STRONG' | 'MODERATE' | 'WEAK';
export type SentimentConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface SentimentTimeframeSummary {
  timeframe: Timeframe;
  score: number;
  bias: SentimentBias;
  strengthLabel: SentimentStrengthLabel;
  confidenceLevel: SentimentConfidenceLevel;
  horizonNote: string;
  priceMomentumPct: number | null;
  candleTrendBias: SentimentBias | 'UNAVAILABLE';
  sourceCoveragePct: number;
}

export interface SentimentComparisonItem {
  symbol: string;
  name: string;
  category: AssetCategory;
  timeframe: Timeframe;
  price: number | null;
  priceChange24hPct: number | null;
  score: number;
  bias: SentimentBias;
  strengthLabel: SentimentStrengthLabel;
  confidenceLevel: SentimentConfidenceLevel;
  retailLongPct: number | null;
  institutionalBias: SentimentBias | 'UNAVAILABLE';
  fearGreedValue: number | null;
  newsBias: SentimentBias | 'UNAVAILABLE';
  divergenceCount: number;
  hasHighDivergence: boolean;
  topDivergenceNote: string | null;
  coveragePct: number;
  updatedAt: string;
}

export interface SentimentSourceMeta {
  status: 'LIVE' | 'STALE' | 'ESTIMATED' | 'UNAVAILABLE';
  source: string;
  timestamp: string;
  freshnessSec: number | null;
  methodologyNote: string;
  unavailableReason?: string;
}

export interface RetailSentimentData {
  meta: SentimentSourceMeta;
  available: boolean;
  longPct: number | null;
  shortPct: number | null;
  longShortRatio: number | null;
  changePct: number | null;
  contrarianSignal: 'BULLISH_CONTRARIAN' | 'BEARISH_CONTRARIAN' | 'NEUTRAL' | 'UNAVAILABLE';
  crowdLabel: string;
  brokerDisclaimer: string;
  venues: Array<{
    venue: string;
    longPct: number;
    shortPct: number;
    ratio: number;
    updatedAt: string | null;
  }>;
}

export interface InstitutionalSentimentData {
  meta: SentimentSourceMeta;
  available: boolean;
  bias: SentimentBias | 'UNAVAILABLE';
  cotMarketName?: string;
  reportDate: string | null;
  delayDisclosure: string;
  commercialLong: number | null;
  commercialShort: number | null;
  commercialNet: number | null;
  nonCommercialLong: number | null;
  nonCommercialShort: number | null;
  nonCommercialNet: number | null;
  openInterestContracts: number | null;
  topTraderLongPct: number | null;
  topTraderShortPct: number | null;
  topTraderRatio: number | null;
  futuresFlowNote: string;
  exchangeBreakdown: Array<{
    exchange: string;
    longPct: number | null;
    shortPct: number | null;
    oiUsd: number | null;
    funding8hPct: number | null;
  }>;
}

export interface NewsSentimentItem {
  id: string;
  title: string;
  source: string;
  publishedAt: string;
  affectedAssets: string[];
  classification: SentimentBias;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  url?: string;
  rationale: string;
}

export interface NewsSentimentSummary {
  meta: SentimentSourceMeta;
  available: boolean;
  bullishCount: number;
  bearishCount: number;
  neutralCount: number;
  overallBias: SentimentBias | 'UNAVAILABLE';
  score: number | null;
  items: NewsSentimentItem[];
}

export interface SocialSentimentData {
  meta: SentimentSourceMeta;
  available: boolean;
  market: SentimentMarketType;
  score: number | null;
  bias: SentimentBias | 'UNAVAILABLE';
  discussionVolume: number;
  volumeChangePct: number | null;
  positiveSharePct: number | null;
  negativeSharePct: number | null;
  topics: string[];
  highlights: Array<{
    title: string;
    source: string;
    publishedAt: string;
    sentiment: SentimentBias;
  }>;
}

export interface FearGreedData {
  meta: SentimentSourceMeta;
  available: boolean;
  value: number | null;
  classification: string;
  previousValue: number | null;
  change: number | null;
  isCryptoNative: boolean;
}

export interface SentimentDivergenceItem {
  id: string;
  type: 'RETAIL_VS_INSTITUTIONAL' | 'PRICE_VS_SENTIMENT' | 'CROWDED_LONG' | 'CROWDED_SHORT' | 'EXTREME_FEAR' | 'EXTREME_GREED';
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  title: string;
  detail: string;
  signalImplication: string;
}

export interface SentimentHistoryPoint {
  timestamp: string;
  score: number;
  bullishPct: number;
  bearishPct: number;
  neutralPct: number;
  price: number | null;
  retailLongPct: number | null;
}

export interface SentimentAlertRule {
  ownerId?: string;
  id: string;
  market: SentimentMarketType;
  symbol: string;
  condition: 'EXTREME_GREED' | 'EXTREME_FEAR' | 'RAPID_SHIFT' | 'SCORE_ABOVE' | 'SCORE_BELOW' | 'DIVERGENCE';
  threshold: number;
  active: boolean;
  lastTriggeredAt?: string;
  lastMessage?: string;
  createdAt: string;
}

export interface SentimentAiContext {
  available: boolean;
  market: SentimentMarketType;
  symbol: string;
  score: number; // 0 - 100
  bias: SentimentBias;
  moodLabel: string;
  summary: string;
  supportingReasons: string[];
  warningReasons: string[];
  contradictsTechnical?: boolean;
  freshnessStatus: 'LIVE' | 'STALE' | 'ESTIMATED' | 'UNAVAILABLE';
  dataCoverageLabel: string;
}

export interface SentimentAnalysisBundle {
  market: SentimentMarketType;
  category: AssetCategory;
  symbol: string;
  instrumentName: string;
  analysisTimeframe: Timeframe;
  price: number | null;
  priceChange24hPct: number | null;
  updatedAt: string;
  dashboard: {
    overallBias: SentimentBias;
    score: number; // 0 to 100
    bullishPct: number;
    bearishPct: number;
    neutralPct: number;
    marketMood: string;
    strengthPct: number;
    strengthLabel: SentimentStrengthLabel;
    confidenceLevel: SentimentConfidenceLevel;
    probabilityDisclaimer: string;
    trendDirection: 'RISING' | 'FALLING' | 'FLAT';
    trendDelta: number;
    coveragePct: number;
    connectedSourcesCount: number;
    totalSourcesCount: number;
    freshnessLabel: string;
    methodology: string;
    componentWeights: Array<{
      component: string;
      status: 'LIVE' | 'ESTIMATED' | 'UNAVAILABLE';
      weightPct: number;
      contributionScore: number | null;
      source: string;
    }>;
  };
  timeframeSentiment: SentimentTimeframeSummary;
  multiTimeframeMatrix: SentimentTimeframeSummary[];
  retail: RetailSentimentData;
  institutional: InstitutionalSentimentData;
  news: NewsSentimentSummary;
  social: SocialSentimentData;
  fearGreed: FearGreedData;
  currencyStrength: CurrencyStrengthItem[];
  divergences: SentimentDivergenceItem[];
  historyTimeframe: SentimentHistoryTimeframe;
  history: SentimentHistoryPoint[];
  aiIntegration: SentimentAiContext;
  supportedSymbols: Array<{ symbol: string; name: string; category: AssetCategory }>;
}

// ==========================================
// PROFESSIONAL FOREX LIQUIDITY HEATMAP TYPES
// (INDEPENDENT MODULE — STRICT OTC ESTIMATION DISCLOSURE)
// ==========================================
export type ForexLiquidityTimeframe = '1m' | '5m' | '15m' | '30m' | '1H' | '4H' | '1D' | '1W';

export type ForexLiquidityCategory =
  | 'BSL'
  | 'SSL'
  | 'EQH'
  | 'EQL'
  | 'PDH_PDL'
  | 'PWH_PWL'
  | 'SESSION_HL'
  | 'SWING_HL'
  | 'SWEEP_AREA'
  | 'STOP_CONCENTRATION'
  | 'HIGH_INTEREST';

export type ForexLiquidityIntensity = 'HIGH' | 'MEDIUM' | 'LOW';
export type ForexLiquidityPairGroup = 'MAJOR' | 'METALS' | 'CROSS';

export interface ForexLiquidityPairInfo {
  symbol: string;
  displayPair: string;
  name: string;
  group: ForexLiquidityPairGroup;
  decimals: number;
  pipSize: number;
  providerLabel: string;
}

export interface ForexLiquidityZone {
  id: string;
  category: ForexLiquidityCategory;
  side: 'ABOVE_PRICE' | 'BELOW_PRICE' | 'AT_PRICE';
  label: string;
  shortTag: string;
  price: number;
  priceLow: number;
  priceHigh: number;
  distancePips: number;
  distancePct: number;
  touches: number;
  score: number; // 0 to 100 algorithmic liquidity density score
  intensity: ForexLiquidityIntensity;
  swept: boolean;
  sweptAtTime: number | null;
  sweptCount: number;
  anchorTimes: number[];
  contributingFactors: string[];
  estimatedDensityLabel: string;
  explanation: string;
  dataType: 'ALGORITHMIC_LIQUIDITY_ESTIMATION';
}

export interface ForexLiquidityDensityBin {
  priceLow: number;
  priceHigh: number;
  priceCenter: number;
  densityScore: number; // 0 to 100
  intensity: ForexLiquidityIntensity;
  dominantSide: 'BUY_SIDE' | 'SELL_SIDE' | 'NEUTRAL';
  dominantCategory: ForexLiquidityCategory;
  categoriesPresent: ForexLiquidityCategory[];
  zoneIds: string[];
}

export interface ForexLiquiditySummary {
  nearestBsl: ForexLiquidityZone | null;
  nearestSsl: ForexLiquidityZone | null;
  strongestAbove: ForexLiquidityZone | null;
  strongestBelow: ForexLiquidityZone | null;
  pdh: number | null;
  pdl: number | null;
  pwh: number | null;
  pwl: number | null;
  asiaHigh: number | null;
  asiaLow: number | null;
  londonHigh: number | null;
  londonLow: number | null;
  nyHigh: number | null;
  nyLow: number | null;
  totalZones: number;
  highIntensityCount: number;
  sweptCount: number;
  dominantBias: 'BUY_SIDE_MAGNET' | 'SELL_SIDE_MAGNET' | 'BALANCED' | 'UNAVAILABLE';
}

export interface ForexLiquidityHeatmapResponse {
  symbol: string;
  displayPair: string;
  pairInfo: ForexLiquidityPairInfo;
  timeframe: ForexLiquidityTimeframe;
  lookbackBars: number;
  status: 'LIVE' | 'DELAYED' | 'UNAVAILABLE';
  errorMessage?: string;
  source: string;
  latencyMs: number;
  lastUpdated: string;
  serverTimeMs: number;
  currentPrice: number | null;
  bid: number | null;
  ask: number | null;
  spreadPips: number | null;
  atr: number | null;
  atrPips: number | null;
  candles: Candle[];
  zones: ForexLiquidityZone[];
  densityBins: ForexLiquidityDensityBin[];
  summary: ForexLiquiditySummary;
  methodology: {
    priceDataType: 'ACTUAL_OHLC_MARKET_DATA';
    liquidityDataType: 'ALGORITHMIC_LIQUIDITY_ESTIMATION';
    title: string;
    calculationSummary: string;
    otcDisclosure: string;
    confidenceLimitations: string[];
  };
  supportedPairs: ForexLiquidityPairInfo[];
  supportedTimeframes: ForexLiquidityTimeframe[];
}

export interface ForexLiquidityPreferences {
  symbol: string;
  timeframe: ForexLiquidityTimeframe;
  lookbackBars: number;
  heatmapOpacity: number;
  intensityFilter: 'ALL' | ForexLiquidityIntensity;
  showZonesOverlay: boolean;
  showDensityBands: boolean;
  showPriceLines: boolean;
  showLabels: boolean;
  showSweptZones: boolean;
  autoRefresh: boolean;
  refreshIntervalSec: 10 | 30 | 60;
  enabledCategories: Record<ForexLiquidityCategory, boolean>;
  categoryColors: Record<ForexLiquidityCategory, string>;
}

// ==========================================
// UNIVERSAL 1,000+ INDICATOR REGISTRY & ENGINE
// ==========================================
export type UniversalIndicatorCategory =
  | 'MOVING_AVERAGES'
  | 'TREND'
  | 'MOMENTUM'
  | 'VOLATILITY'
  | 'VOLUME'
  | 'SUPPORT_RESISTANCE'
  | 'STATISTICAL_QUANT'
  | 'CYCLES_FILTERS'
  | 'MARKET_STRUCTURE_SMC'
  | 'CANDLESTICK_PATTERNS'
  | 'CHART_PATTERNS'
  | 'HARMONIC_PATTERNS'
  | 'WYCKOFF_ELLIOTT'
  | 'DERIVATIVES_FLOW'
  | 'FOREX_MACRO_SENTIMENT'
  | 'CUSTOM_PLUGIN';

export type IndicatorEvalStatus =
  | 'ANALYZED'
  | 'NOT_APPLICABLE'
  | 'DATA_UNAVAILABLE'
  | 'UNSUPPORTED'
  | 'ERROR';

export interface UniversalIndicatorMeta {
  id: string;
  code: string;
  name: string;
  category: UniversalIndicatorCategory;
  family: string;
  description: string;
  formulaSummary: string;
  applicableAssets: ('FOREX' | 'CRYPTO' | 'GOLD' | 'INDEX')[];
  minBarsRequired: number;
  correlationGroup: string;
  defaultParams: Record<string, number | string | boolean>;
  isBuiltIn: boolean;
  enabled: boolean;
}

export interface UniversalIndicatorEvaluation {
  id: string;
  code: string;
  name: string;
  category: UniversalIndicatorCategory;
  family: string;
  correlationGroup: string;
  status: IndicatorEvalStatus;
  signal: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  value: number | null;
  secondaryValue?: number | null;
  score: number; // -1 to +1 normalized directional weight
  reason: string;
}

export interface UniversalIndicatorsSummary {
  registryTotalCount: number;
  evaluatedCount: number;
  analyzedCount: number;
  notApplicableCount: number;
  unavailableCount: number;
  bullishGroupCount: number;
  bearishGroupCount: number;
  neutralGroupCount: number;
  dedupedScore: number; // 0 to 100 after correlation-group deduplication
  dominantBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  categoryBreakdown: Array<{
    category: UniversalIndicatorCategory;
    total: number;
    analyzed: number;
    bullish: number;
    bearish: number;
    neutral: number;
    netBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  }>;
  topActiveSignals: UniversalIndicatorEvaluation[];
}

// ==========================================
// INSTITUTIONAL ENGINE V1-V7 & PREDICTIVE ZONES
// ==========================================
export type MarketRegimeClass =
  | 'STRONG_BULLISH_TREND'
  | 'WEAK_BULLISH_TREND'
  | 'STRONG_BEARISH_TREND'
  | 'WEAK_BEARISH_TREND'
  | 'SIDEWAYS_CONSOLIDATION'
  | 'ACCUMULATION'
  | 'DISTRIBUTION'
  | 'HIGH_VOLATILITY_EXPANSION'
  | 'LOW_VOLATILITY_COMPRESSION'
  | 'BREAKOUT_MODE'
  | 'REVERSAL_TRANSITION'
  | 'NEWS_DRIVEN_VOLATILITY'
  | 'UNCERTAIN_CHOPPY';

export type PredictiveZoneState = 'PREDICTED' | 'WAITING_FOR_CONFIRMATION' | 'CONFIRMED';

export interface PredictiveTradeZone {
  id: string;
  direction: 'BUY' | 'SELL';
  zoneRole: 'UPPER_SELL_ZONE' | 'LOWER_BUY_ZONE';
  state: PredictiveZoneState;
  zoneLow: number;
  zoneHigh: number;
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  riskReward: number;
  confidenceScore: number;
  triggerCondition: string;
  invalidationCondition: string;
  rationale: string;
  arrowPoint: { time: number; price: number };
  projectedPath: Array<{ time: number; price: number }>;
}

export interface BollingerSixSetup {
  activeSetup:
    | 'RANGE_BOUNCE'
    | 'BAND_WALK'
    | 'MIDDLE_BAND_PULLBACK'
    | 'W_BOTTOM_M_TOP'
    | 'SQUEEZE_BREAKOUT'
    | 'FALSE_BREAKOUT_REVERSAL'
    | 'NONE';
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  upper: number;
  middle: number;
  lower: number;
  bandwidthPct: number;
  percentB: number;
  explanation: string;
}

export interface Ema200MasterReport {
  ema200: number | null;
  ema200Slope: 'RISING' | 'FALLING' | 'FLAT' | 'UNAVAILABLE';
  priceVsEma200: 'ABOVE' | 'BELOW' | 'AT_EMA200' | 'UNAVAILABLE';
  distanceAtr: number | null;
  mode:
    | 'TREND_CONTINUATION_PULLBACK'
    | 'EMA200_BREAKOUT'
    | 'EMA200_REVERSAL_WARNING'
    | 'CHOPPY_RANGE_FLAT'
    | 'UNAVAILABLE';
  ribbonAlignment: 'FULL_BULLISH' | 'FULL_BEARISH' | 'MIXED';
  explanation: string;
}

export interface PriceActionPullbackReport {
  swingSequence: 'HH_HL' | 'LH_LL' | 'MIXED_RANGE';
  pullbackState:
    | 'VALID_CONTINUATION_PULLBACK'
    | 'WEAK_LOW_CONVICTION'
    | 'DEEP_EXHAUSTION_RETRACEMENT'
    | 'POTENTIAL_REVERSAL_BREAK'
    | 'IMPULSE_EXTENSION';
  retracementPct: number | null;
  confirmedHighs: number[];
  confirmedLows: number[];
  explanation: string;
}

export interface TrendlineBreakoutFakeoutReport {
  confirmedTrendlinesCount: number;
  breakoutState:
    | 'VALID_AGGRESSIVE_BREAKOUT'
    | 'VALID_RETEST_CONTINUATION'
    | 'CONSERVATIVE_CONFIRMED_BREAKOUT'
    | 'BULL_TRAP_FAKEOUT'
    | 'BEAR_TRAP_FAKEOUT'
    | 'NONE';
  breakoutLevel: number | null;
  explanation: string;
}

export interface MarketPsychologyReport {
  moodState:
    | 'EXTREME_GREED_EUPHORIA'
    | 'GREED_FOMO_CHASING'
    | 'BALANCED_CONFIDENCE'
    | 'ANXIETY_HESITATION'
    | 'FEAR_PANIC_CAPITULATION'
    | 'TRAPPED_BUYERS_SHORT_SQUEEZE_WATCH'
    | 'TRAPPED_SELLERS_LONG_SQUEEZE_WATCH';
  crowdTrapBias: 'LONGS_TRAPPED_ABOVE' | 'SHORTS_TRAPPED_BELOW' | 'NONE';
  roundNumberProximal: number | null;
  fearGreedValue: number | null;
  explanation: string;
}

export interface NewsProtectionReport {
  riskState:
    | 'SAFE'
    | 'PRE_EVENT_CAUTION'
    | 'ACTIVE_EVENT_LOCKDOWN'
    | 'POST_EVENT_REACT_ONLY'
    | 'CALENDAR_STALE'
    | 'CALENDAR_UNAVAILABLE';
  nearestHighImpactEvent: string | null;
  minutesToEvent: number | null;
  bullishScenario: string;
  bearishScenario: string;
  neutralScenario: string;
}

export interface PositionSizingSpec {
  accountEquityUsd: number;
  riskPct: number;
  riskAmountUsd: number;
  stopDistancePrice: number;
  stopDistancePipsOrPct: string;
  recommendedSize: number;
  sizeUnitLabel: string;
  tickOrPipValueNote: string;
}

export interface AllSystemsConsensusReport {
  marketRegime: MarketRegimeClass;
  regimeDetail: string;
  decision: 'BUY' | 'SELL' | 'WAIT' | 'NO_TRADE';
  setupQualityScore: number; // 0-100 independent evidence score
  modelConfidencePct: number; // distinct from win rate
  dataQualityScore: number; // 0-100 feed completeness/freshness
  historicalSampleSize: number;
  historicalWinRatePct: number | null; // honest measured out-of-sample / backtest rate or null
  expectedRR: number;
  agreeingEvidenceGroups: string[];
  opposingEvidenceGroups: string[];
  falseEntryRejectReasons: string[];
  bollingerSix: BollingerSixSetup;
  ema200Master: Ema200MasterReport;
  priceActionPullback: PriceActionPullbackReport;
  trendlineBreakout: TrendlineBreakoutFakeoutReport;
  psychology: MarketPsychologyReport;
  newsProtection: NewsProtectionReport;
  liquiditySweepSummary: string;
  multiTimeframeSync: Array<{ timeframe: Timeframe; trend: string; aligned: boolean }>;
  upperSellZone: PredictiveTradeZone | null;
  lowerBuyZone: PredictiveTradeZone | null;
  positionSizing: PositionSizingSpec | null;
  generatedAt: string;
}

export interface UniversalAiSignalReport {
  signal_id: string;
  timestamp_utc: string;
  asset_class: AssetCategory;
  symbol: string;
  timeframe: Timeframe;
  market_regime: MarketRegimeClass;
  decision: 'BUY' | 'SELL' | 'WAIT' | 'NO_TRADE';
  entry_price: number | null;
  entry_zone: [number, number] | null;
  stop_loss: number | null;
  take_profit_1: number | null;
  take_profit_2: number | null;
  take_profit_3: number | null;
  risk_reward_ratio: number | null;
  position_sizing: PositionSizingSpec | null;
  confluence_score: number;
  model_confidence: number;
  data_quality_score: number;
  historical_win_rate: number | null;
  historical_sample_size: number;
  strategies_aligned: string[];
  indicators_aligned: string[];
  reasons_for: string[];
  reasons_against: string[];
  risk_warnings: string[];
  invalidates_if: string;
  upper_sell_zone: PredictiveTradeZone | null;
  lower_buy_zone: PredictiveTradeZone | null;
}

// ==========================================
// TRACK 3: PROFILE, TRADERS COMMUNITY, OFFICIAL ADMIN & SYNCED ANNOUNCEMENTS
// ==========================================
export type TradersPostCategory =
  | 'DISCUSSION'
  | 'ANALYSIS'
  | 'TRADE_IDEA'
  | 'ANNOUNCEMENT';

export interface TradersMediaRecord {
  id: string;
  ownerId: string;
  ownerUid: string;
  postId?: string;
  filename: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  sizeBytes: number;
  url: string;
  createdAt: string;
}

export interface TradersPostComment {
  id: string;
  postId: string;
  authorId: string;
  authorUid: string;
  authorName: string;
  authorAvatarUrl?: string;
  isOfficialAdmin: boolean;
  text: string;
  createdAt: string;
}

export interface TradersPost {
  id: string;
  authorId: string;
  authorUid: string;
  authorName: string;
  authorAvatarUrl?: string;
  isOfficialAdmin: boolean;
  officialBadgeLabel?: string;
  category: TradersPostCategory;
  announcementCategory?: SyncedAnnouncementCategory;
  announcementId?: string;
  title?: string;
  text: string;
  imageUrl?: string;
  mediaId?: string;
  imageMimeType?: string;
  pinned: boolean;
  likes: string[]; // traderIds
  comments: TradersPostComment[];
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileData {
  traderId: string;
  ahUid: string;
  displayName: string;
  email?: string;
  bio: string;
  avatarUrl: string;
  vipStatus: VipMember['status'];
  vipPlan: VipMember['plan'];
  createdAt: string;
  lastLoginAt: string;
  updatedAt: string;
}

export interface OfficialAdminProfile {
  displayName: string;
  avatarUrl: string;
  description: string;
  badgeLabel: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface SyncedAnnouncementRecord {
  announcementId: string;
  title: string;
  message: string;
  category: SyncedAnnouncementCategory;
  severity: 'INFO' | 'GOLD' | 'WARNING' | 'CRITICAL';
  targetAudience: 'ALL' | 'FREE' | 'PAID' | 'VIP';
  pinInTraders: boolean;
  showTopBanner: boolean;
  active: boolean;
  imageUrl?: string;
  tradersPostId: string;
  bannerId?: string | null;
  deepLinkUrl: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface UserNotificationRecord {
  id: string;
  traderId: string;
  announcementId?: string;
  title: string;
  detail: string;
  category?: SyncedAnnouncementCategory;
  level: 'info' | 'success' | 'warning';
  imageUrl?: string;
  deepLinkUrl?: string;
  read: boolean;
  readAt?: string;
  clicked: boolean;
  clickedAt?: string;
  createdAt: string;
}

// =========================================================================
// GLOBAL VOICE MEETING ROOM TYPES
// =========================================================================

export type MeetingStatus = 'OFFLINE' | 'LIVE' | 'ENDED';

export type MeetingAccessMode =
  | 'FREE_ALL'
  | 'PAID_ONLY'
  | 'SELECTED_USERS'
  | 'LOCKED_DISABLED';

export type MeetingSecurityMode =
  | 'ALL_USERS'
  | 'STAFF_ONLY'
  | 'ROOM_PASSWORD';

export type MeetingConnectionStatus =
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'DISCONNECTED';

export type MeetingMicState = 'MIC_ON' | 'MIC_MUTED';

export interface MeetingParticipant {
  traderId: string;
  ahUid: string;
  displayName: string;
  avatarUrl?: string;
  isHost: boolean;
  isAdmin: boolean;
  micState: MeetingMicState;
  connectionStatus: MeetingConnectionStatus;
  speaking: boolean;
  joinedAt: string;
  lastSeenAt: string;
}

export interface MeetingHostChangeEntry {
  at: string;
  fromUid?: string;
  fromName?: string;
  toUid: string;
  toName: string;
  reason: string;
}

export interface GlobalMeetingState {
  status: MeetingStatus;
  meetingId: string | null;
  title: string;
  enabled: boolean;
  accessMode: MeetingAccessMode;
  securityMode: MeetingSecurityMode;
  staffPasswordConfigured: boolean;
  roomPasswordConfigured: boolean;
  createdByTraderId: string | null;
  createdByUid: string | null;
  createdByName: string | null;
  hostTraderId: string | null;
  hostUid: string | null;
  hostName: string | null;
  startedAt: string | null;
  endedAt: string | null;
  participants: MeetingParticipant[];
  totalActiveCount: number;
  architectureSummary: string;
}

export interface MeetingUserAccessResult {
  allowed: boolean;
  reason?: string;
  accessMode: MeetingAccessMode;
  securityMode: MeetingSecurityMode;
  requiresPassword: boolean;
  passwordType: 'NONE' | 'STAFF_PASSWORD' | 'ROOM_PASSWORD';
  complimentaryFree: boolean;
  explicitlyLocked: boolean;
}

export interface MeetingHistoryRecord {
  meetingId: string;
  title: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  createdByTraderId: string;
  createdByUid: string;
  createdByName: string;
  finalHostUid?: string | null;
  finalHostName?: string | null;
  endedByUid: string;
  endedByName: string;
  endReason: string;
  peakParticipants: number;
  totalJoinedCount: number;
  participants: Array<{
    traderId: string;
    ahUid: string;
    displayName: string;
    joinedAt: string;
    leftAt?: string;
  }>;
  hostChanges: MeetingHostChangeEntry[];
}





