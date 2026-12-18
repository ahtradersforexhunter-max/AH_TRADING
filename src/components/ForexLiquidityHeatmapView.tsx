import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from 'lightweight-charts';
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Filter,
  Flame,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { APP_THEME_CHANGE_EVENT, loadAppThemeMode, type AppThemeMode } from '../lib/appTheme';
import type {
  ForexLiquidityCategory,
  ForexLiquidityHeatmapResponse,
  ForexLiquidityIntensity,
  ForexLiquidityPairInfo,
  ForexLiquidityPreferences,
  ForexLiquidityTimeframe,
  ForexLiquidityZone,
} from '../types/trading';
import AssetLogo from './AssetLogo';

const PREFS_STORAGE_KEY = 'ah_forex_heatmap_prefs_v1';

const CATEGORY_META: Array<{
  id: ForexLiquidityCategory;
  short: string;
  label: string;
  defaultColor: string;
}> = [
  { id: 'BSL', short: 'BSL', label: 'Buy-Side Liquidity', defaultColor: '#00D68F' },
  { id: 'SSL', short: 'SSL', label: 'Sell-Side Liquidity', defaultColor: '#FF4D5A' },
  { id: 'EQH', short: 'EQH', label: 'Equal Highs', defaultColor: '#22D3EE' },
  { id: 'EQL', short: 'EQL', label: 'Equal Lows', defaultColor: '#F97316' },
  { id: 'PDH_PDL', short: 'PDH/L', label: 'Prev Day H/L', defaultColor: '#D4AF37' },
  { id: 'PWH_PWL', short: 'PWH/L', label: 'Prev Week H/L', defaultColor: '#F5D76E' },
  { id: 'SESSION_HL', short: 'SESS', label: 'Session H/L', defaultColor: '#A78BFA' },
  { id: 'SWING_HL', short: 'SWING', label: 'Swing H/L', defaultColor: '#38BDF8' },
  { id: 'SWEEP_AREA', short: 'SWEEP', label: 'Liquidity Sweeps', defaultColor: '#FB7185' },
  { id: 'STOP_CONCENTRATION', short: 'STOPS', label: 'Stop Concentration', defaultColor: '#F59E0B' },
  { id: 'HIGH_INTEREST', short: 'HOT', label: 'High Interest', defaultColor: '#E879F9' },
];

const DEFAULT_ENABLED_CATEGORIES: Record<ForexLiquidityCategory, boolean> = {
  BSL: true,
  SSL: true,
  EQH: true,
  EQL: true,
  PDH_PDL: true,
  PWH_PWL: true,
  SESSION_HL: true,
  SWING_HL: true,
  SWEEP_AREA: true,
  STOP_CONCENTRATION: true,
  HIGH_INTEREST: true,
};

const DEFAULT_CATEGORY_COLORS: Record<ForexLiquidityCategory, string> = {
  BSL: '#00D68F',
  SSL: '#FF4D5A',
  EQH: '#22D3EE',
  EQL: '#F97316',
  PDH_PDL: '#D4AF37',
  PWH_PWL: '#F5D76E',
  SESSION_HL: '#A78BFA',
  SWING_HL: '#38BDF8',
  SWEEP_AREA: '#FB7185',
  STOP_CONCENTRATION: '#F59E0B',
  HIGH_INTEREST: '#E879F9',
};

const DEFAULT_PREFS: ForexLiquidityPreferences = {
  symbol: 'EURUSD',
  timeframe: '1H',
  lookbackBars: 220,
  heatmapOpacity: 0.45,
  intensityFilter: 'ALL',
  showZonesOverlay: true,
  showDensityBands: true,
  showPriceLines: true,
  showLabels: true,
  showSweptZones: true,
  autoRefresh: true,
  refreshIntervalSec: 30,
  enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
  categoryColors: { ...DEFAULT_CATEGORY_COLORS },
};

const FALLBACK_PAIRS: ForexLiquidityPairInfo[] = [
  { symbol: 'EURUSD', displayPair: 'EUR/USD', name: 'Euro / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:EUR_USD' },
  { symbol: 'GBPUSD', displayPair: 'GBP/USD', name: 'British Pound / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:GBP_USD' },
  { symbol: 'USDJPY', displayPair: 'USD/JPY', name: 'US Dollar / Japanese Yen', group: 'MAJOR', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:USD_JPY' },
  { symbol: 'USDCHF', displayPair: 'USD/CHF', name: 'US Dollar / Swiss Franc', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:USD_CHF' },
  { symbol: 'AUDUSD', displayPair: 'AUD/USD', name: 'Australian Dollar / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:AUD_USD' },
  { symbol: 'USDCAD', displayPair: 'USD/CAD', name: 'US Dollar / Canadian Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:USD_CAD' },
  { symbol: 'NZDUSD', displayPair: 'NZD/USD', name: 'New Zealand Dollar / US Dollar', group: 'MAJOR', decimals: 5, pipSize: 0.0001, providerLabel: 'OANDA:NZD_USD' },
  { symbol: 'XAUUSD', displayPair: 'XAU/USD', name: 'Gold / US Dollar (Spot)', group: 'METALS', decimals: 2, pipSize: 0.1, providerLabel: 'OANDA:XAU_USD Spot' },
  { symbol: 'XAGUSD', displayPair: 'XAG/USD', name: 'Silver / US Dollar (Spot)', group: 'METALS', decimals: 3, pipSize: 0.01, providerLabel: 'OANDA:XAG_USD Spot' },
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

const TIMEFRAMES: ForexLiquidityTimeframe[] = ['1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W'];

function loadPrefs(): ForexLiquidityPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<ForexLiquidityPreferences>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      enabledCategories: {
        ...DEFAULT_ENABLED_CATEGORIES,
        ...(parsed.enabledCategories || {}),
      },
      categoryColors: {
        ...DEFAULT_CATEGORY_COLORS,
        ...(parsed.categoryColors || {}),
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#D4AF37').replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }
  return `rgba(212, 175, 55, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

interface ForexLiquidityHeatmapViewProps {
  defaultSymbol?: string;
  onOpenCharts?: (symbol: string, timeframe: ForexLiquidityTimeframe) => void;
}

export default function ForexLiquidityHeatmapView({
  defaultSymbol,
  onOpenCharts,
}: ForexLiquidityHeatmapViewProps) {
  const [prefs, setPrefs] = useState<ForexLiquidityPreferences>(() => {
    const p = loadPrefs();
    if (defaultSymbol && FALLBACK_PAIRS.some((fp) => fp.symbol === defaultSymbol)) {
      return { ...p, symbol: defaultSymbol };
    }
    return p;
  });

  const [themeMode, setThemeMode] = useState<AppThemeMode>(() => loadAppThemeMode());
  const [data, setData] = useState<ForexLiquidityHeatmapResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string>('');
  const [selectedZone, setSelectedZone] = useState<ForexLiquidityZone | null>(null);
  const [hoveredZone, setHoveredZone] = useState<ForexLiquidityZone | null>(null);
  const [hoverPointer, setHoverPointer] = useState<{ x: number; y: number } | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pairSearch, setPairSearch] = useState('');

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const chartBoxRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawRafRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  // Sync global light/dark mode
  useEffect(() => {
    const onTheme = (e: Event) => {
      const next = (e as CustomEvent<AppThemeMode>).detail;
      setThemeMode(next || loadAppThemeMode());
    };
    window.addEventListener(APP_THEME_CHANGE_EVENT, onTheme);
    return () => window.removeEventListener(APP_THEME_CHANGE_EVENT, onTheme);
  }, []);

  // Persist user preferences cleanly
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota issues
    }
  }, [prefs]);

  const fetchHeatmap = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setRefreshing(true);
      else setLoading((prev) => (data ? prev : true));

      try {
        const res = await apiFetch<ForexLiquidityHeatmapResponse>(
          `/api/forex-liquidity/heatmap?symbol=${encodeURIComponent(prefs.symbol)}&timeframe=${encodeURIComponent(
            prefs.timeframe
          )}&lookback=${prefs.lookbackBars}${forceRefresh ? '&refresh=1' : ''}`
        );
        setData(res);
        setFetchError(res.status === 'UNAVAILABLE' ? res.errorMessage || 'Market data unavailable.' : '');
        setSelectedZone((prev) => {
          if (!prev) return res.zones[0] || null;
          return res.zones.find((z) => z.id === prev.id) || res.zones[0] || null;
        });
      } catch (err) {
        setFetchError(err instanceof Error ? err.message : 'Unable to reach Forex Liquidity service.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [prefs.symbol, prefs.timeframe, prefs.lookbackBars] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    void fetchHeatmap(false);
  }, [fetchHeatmap]);

  // Auto-refresh scheduler
  useEffect(() => {
    if (!prefs.autoRefresh) return;
    const ms = prefs.refreshIntervalSec * 1000;
    const timer = setInterval(() => {
      void fetchHeatmap(true);
    }, ms);
    return () => clearInterval(timer);
  }, [prefs.autoRefresh, prefs.refreshIntervalSec, fetchHeatmap]);

  // Escape exits fullscreen cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const pairsList = useMemo(
    () => (data?.supportedPairs && data.supportedPairs.length > 0 ? data.supportedPairs : FALLBACK_PAIRS),
    [data?.supportedPairs]
  );

  const groupedPairs = useMemo(() => {
    const q = pairSearch.trim().toLowerCase();
    const match = (p: ForexLiquidityPairInfo) =>
      !q ||
      p.symbol.toLowerCase().includes(q) ||
      p.displayPair.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q);
    return {
      MAJOR: pairsList.filter((p) => p.group === 'MAJOR' && match(p)),
      METALS: pairsList.filter((p) => p.group === 'METALS' && match(p)),
      CROSS: pairsList.filter((p) => p.group === 'CROSS' && match(p)),
    };
  }, [pairsList, pairSearch]);

  const filteredZones = useMemo(() => {
    const all = data?.zones || [];
    return all.filter((z) => {
      if (!prefs.enabledCategories[z.category]) return false;
      if (!prefs.showSweptZones && z.swept) return false;
      if (prefs.intensityFilter !== 'ALL' && z.intensity !== prefs.intensityFilter) return false;
      return true;
    });
  }, [data?.zones, prefs.enabledCategories, prefs.showSweptZones, prefs.intensityFilter]);

  const filteredBins = useMemo(() => {
    const all = data?.densityBins || [];
    return all.filter((b) => {
      if (prefs.intensityFilter !== 'ALL' && b.intensity !== prefs.intensityFilter) return false;
      return b.categoriesPresent.some((c) => prefs.enabledCategories[c]) || prefs.enabledCategories[b.dominantCategory];
    });
  }, [data?.densityBins, prefs.enabledCategories, prefs.intensityFilter]);

  const drawOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    const container = chartBoxRef.current;
    if (!canvas || !chart || !series || !container) return;

    const rect = container.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w <= 0 || h <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!data || data.status === 'UNAVAILABLE' || data.candles.length === 0) return;

    const rightMargin = 72;
    const plotW = Math.max(80, w - rightMargin);
    const isLight = themeMode === 'light';
    const baseOpacity = prefs.heatmapOpacity;
    const dec = data.pairInfo.decimals;

    // 1. Thermal Price-Level Density Heatmap Bands across plot
    if (prefs.showDensityBands && filteredBins.length > 0) {
      for (const bin of filteredBins) {
        const yTop = series.priceToCoordinate(bin.priceHigh);
        const yBot = series.priceToCoordinate(bin.priceLow);
        if (yTop === null || yBot === null) continue;
        const top = Math.min(yTop, yBot);
        const bandH = Math.max(2, Math.abs(yBot - yTop));
        if (top + bandH < 0 || top > h) continue;

        const norm = Math.max(0.08, Math.min(1, bin.densityScore / 100));
        const baseHex =
          prefs.categoryColors[bin.dominantCategory] ||
          (bin.dominantSide === 'BUY_SIDE' ? '#00D68F' : bin.dominantSide === 'SELL_SIDE' ? '#FF4D5A' : '#D4AF37');

        const barW = Math.max(plotW * 0.16, plotW * (0.22 + norm * 0.78));
        const grad = ctx.createLinearGradient(plotW, 0, plotW - barW, 0);
        grad.addColorStop(0, hexToRgba(baseHex, baseOpacity * (0.35 + norm * 0.55)));
        grad.addColorStop(0.55, hexToRgba(baseHex, baseOpacity * (0.16 + norm * 0.32)));
        grad.addColorStop(1, hexToRgba(baseHex, 0.02));

        ctx.fillStyle = grad;
        ctx.fillRect(plotW - barW, top, barW, bandH);
      }
    }

    // 2. Highlighted Algorithmic Liquidity Zones (BSL/SSL/EQH/EQL/PDH/PWH/Sessions/Sweeps/Stops/High Interest)
    if (prefs.showZonesOverlay && filteredZones.length > 0) {
      // Avoid vertical text collisions
      const placedLabelYs: number[] = [];

      for (const z of filteredZones) {
        const yCenter = series.priceToCoordinate(z.price);
        if (yCenter === null || yCenter < -20 || yCenter > h + 20) continue;

        const yTopRaw = series.priceToCoordinate(z.priceHigh);
        const yBotRaw = series.priceToCoordinate(z.priceLow);
        const color = prefs.categoryColors[z.category] || '#D4AF37';
        const isSelected = selectedZone?.id === z.id;
        const isHovered = hoveredZone?.id === z.id;

        if (yTopRaw !== null && yBotRaw !== null) {
          const top = Math.min(yTopRaw, yBotRaw);
          const bandH = Math.max(4, Math.abs(yBotRaw - yTopRaw));
          const zoneAlpha = z.swept
            ? baseOpacity * 0.25
            : isSelected || isHovered
            ? Math.min(0.62, baseOpacity * 1.15)
            : baseOpacity * (z.intensity === 'HIGH' ? 0.52 : z.intensity === 'MEDIUM' ? 0.34 : 0.2);

          ctx.fillStyle = hexToRgba(color, zoneAlpha);
          ctx.fillRect(0, top, plotW, bandH);

          if (isSelected || isHovered) {
            ctx.strokeStyle = color;
            ctx.lineWidth = isSelected ? 1.5 : 1;
            ctx.strokeRect(0.5, top, plotW - 1, bandH);
          }
        }

        // Price line across chart
        if (prefs.showPriceLines) {
          ctx.save();
          if (z.swept) ctx.setLineDash([3, 4]);
          else if (z.category === 'PDH_PDL' || z.category === 'PWH_PWL' || z.category === 'SESSION_HL') {
            ctx.setLineDash([6, 4]);
          } else {
            ctx.setLineDash([2, 2]);
          }
          ctx.strokeStyle = hexToRgba(color, isSelected || isHovered ? 0.95 : z.swept ? 0.45 : 0.72);
          ctx.lineWidth = isSelected ? 1.6 : z.intensity === 'HIGH' ? 1.25 : 0.9;
          ctx.beginPath();
          ctx.moveTo(0, yCenter);
          ctx.lineTo(plotW, yCenter);
          ctx.stroke();
          ctx.restore();
        }

        // Right-aligned crisp zone tag (de-collided)
        if (prefs.showLabels) {
          const needsDraw =
            isSelected ||
            isHovered ||
            (z.score >= 52 && placedLabelYs.every((py) => Math.abs(py - yCenter) >= 16));
          if (needsDraw) {
            placedLabelYs.push(yCenter);
            const tag = `${z.shortTag} · ${z.price.toFixed(dec)} · ${z.score}${z.swept ? ' (SWEPT)' : ''}`;
            ctx.font = `${isSelected ? 'bold ' : ''}10px ui-monospace, SFMono-Regular, Menlo, monospace`;
            const tw = ctx.measureText(tag).width + 10;
            const bx = Math.max(8, plotW - tw - 8);
            const by = Math.max(4, Math.min(h - 18, yCenter - 8));

            ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(10,10,10,0.88)';
            ctx.fillRect(bx, by, tw, 16);
            ctx.strokeStyle = hexToRgba(color, isSelected ? 1 : 0.75);
            ctx.lineWidth = 1;
            ctx.strokeRect(bx, by, tw, 16);

            ctx.fillStyle = isSelected ? '#F5D76E' : color;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(tag, bx + 5, by + 8.5);
          }
        }
      }
    }
  }, [data, filteredBins, filteredZones, hoveredZone?.id, prefs.categoryColors, prefs.heatmapOpacity, prefs.showDensityBands, prefs.showLabels, prefs.showPriceLines, prefs.showZonesOverlay, selectedZone?.id, themeMode]);

  const scheduleOverlayDraw = useCallback(() => {
    if (drawRafRef.current !== null) return;
    drawRafRef.current = requestAnimationFrame(() => {
      drawRafRef.current = null;
      drawOverlay();
    });
  }, [drawOverlay]);

  // Initialize lightweight-charts instance
  useEffect(() => {
    const el = chartBoxRef.current;
    if (!el) return;

    const isLight = themeMode === 'light';
    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: isLight ? '#FFFFFF' : '#050505' },
        textColor: isLight ? '#374151' : '#A6A6A6',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isLight ? 'rgba(209,213,219,0.5)' : 'rgba(48, 39, 25, 0.35)' },
        horzLines: { color: isLight ? 'rgba(209,213,219,0.5)' : 'rgba(48, 39, 25, 0.35)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(212, 175, 55, 0.55)', labelBackgroundColor: '#D4AF37' },
        horzLine: { color: 'rgba(212, 175, 55, 0.55)', labelBackgroundColor: '#D4AF37' },
      },
      rightPriceScale: {
        borderColor: isLight ? '#D1D5DB' : '#302719',
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        borderColor: isLight ? '#D1D5DB' : '#302719',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScale: true,
      handleScroll: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00D68F',
      downColor: '#FF4D5A',
      borderUpColor: '#00D68F',
      borderDownColor: '#FF4D5A',
      wickUpColor: '#00D68F',
      wickDownColor: '#FF4D5A',
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;

    const unsubRange = chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      scheduleOverlayDraw();
    });
    const unsubCrosshair = chart.subscribeCrosshairMove(() => {
      scheduleOverlayDraw();
    });

    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        chart.applyOptions({ width: Math.floor(r.width), height: Math.floor(r.height) });
        scheduleOverlayDraw();
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      if (typeof unsubRange === 'function') (unsubRange as () => void)();
      if (typeof unsubCrosshair === 'function') (unsubCrosshair as () => void)();
      if (drawRafRef.current !== null) cancelAnimationFrame(drawRafRef.current);
      drawRafRef.current = null;
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
    };
  }, [scheduleOverlayDraw, themeMode]);

  // Feed candles into series on data update
  useEffect(() => {
    const series = candleSeriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart || !data) return;

    const dec = data.pairInfo.decimals;
    series.applyOptions({
      priceFormat: {
        type: 'price',
        precision: dec,
        minMove: Number(Math.pow(10, -dec).toFixed(dec)),
      },
    });

    if (data.candles.length > 0) {
      series.setData(
        data.candles.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
      chart.timeScale().fitContent();
    } else {
      series.setData([]);
    }
    setTimeout(scheduleOverlayDraw, 30);
  }, [data, scheduleOverlayDraw]);

  // Redraw overlay whenever filters/colours/opacity change
  useEffect(() => {
    scheduleOverlayDraw();
  }, [scheduleOverlayDraw, drawOverlay]);

  const findNearestZoneAtY = useCallback(
    (localY: number): ForexLiquidityZone | null => {
      const series = candleSeriesRef.current;
      if (!series || filteredZones.length === 0) return null;
      const priceAtY = series.coordinateToPrice(localY);
      if (priceAtY === null || !Number.isFinite(priceAtY)) return null;

      let best: ForexLiquidityZone | null = null;
      let bestPixelDist = 18; // within 18px
      for (const z of filteredZones) {
        const yZone = series.priceToCoordinate(z.price);
        if (yZone === null) continue;
        const dist = Math.abs(yZone - localY);
        if (dist <= bestPixelDist) {
          bestPixelDist = dist;
          best = z;
        }
      }
      if (!best) {
        best =
          filteredZones.find((z) => priceAtY >= z.priceLow && priceAtY <= z.priceHigh) || null;
      }
      return best;
    },
    [filteredZones]
  );

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = chartBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = findNearestZoneAtY(y);
    setHoveredZone(hit);
    setHoverPointer(hit ? { x, y } : null);
  };

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleViewportClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const down = pointerDownPosRef.current;
    if (down) {
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved > 6) return; // Ignore drags/pans
    }
    const box = chartBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const hit = findNearestZoneAtY(e.clientY - rect.top);
    if (hit) setSelectedZone(hit);
  };

  const handleZoom = (direction: 'in' | 'out') => {
    const chart = chartRef.current;
    if (!chart) return;
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const span = range.to - range.from;
    const delta = span * (direction === 'in' ? 0.18 : -0.22);
    chart.timeScale().setVisibleLogicalRange({
      from: range.from + delta,
      to: range.to - delta * 0.25,
    });
    scheduleOverlayDraw();
  };

  const handleResetView = () => {
    chartRef.current?.timeScale().fitContent();
    scheduleOverlayDraw();
  };

  const activePair =
    pairsList.find((p) => p.symbol === prefs.symbol) || data?.pairInfo || FALLBACK_PAIRS[0];
  const decimals = activePair.decimals;

  return (
    <div
      ref={wrapperRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[85] overflow-y-auto bg-[#050505] p-3 sm:p-4 space-y-3'
          : 'p-4 lg:p-6 space-y-4 max-w-[1680px] mx-auto w-full'
      }
    >
      {/* Top Header Strip */}
      <div className="rounded-lg border border-[#D4AF37]/45 bg-[#0D0D0D] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Flame className="w-5 h-5 text-[#D4AF37]" />
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#F5D76E] tracking-tight">
                AH FOREX LIQUIDITY HEATMAP
              </h1>
              <span className="px-2 py-0.5 rounded border border-[#D4AF37]/60 bg-[#1A1710] text-[10px] font-mono font-semibold text-[#F5D76E]">
                {activePair.displayPair} · {prefs.timeframe}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${
                  data?.status === 'LIVE'
                    ? 'border-[#00D68F]/50 bg-[#0B1C16] text-[#00D68F]'
                    : data?.status === 'DELAYED'
                    ? 'border-[#D4AF37]/60 bg-[#1A1710] text-[#F5D76E]'
                    : 'border-[#FF4D5A]/50 bg-[#1F0B0D] text-[#FF4D5A]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    data?.status === 'LIVE'
                      ? 'bg-[#00D68F]'
                      : data?.status === 'DELAYED'
                      ? 'bg-[#D4AF37]'
                      : 'bg-[#FF4D5A]'
                  }`}
                />
                <span>{data?.status || (loading ? 'CONNECTING' : 'UNAVAILABLE')}</span>
              </span>
            </div>
            <p className="text-xs text-[#A6A6A6]">
              Algorithmic liquidity density, stop-loss clusters, Equal Highs/Lows, Session &amp; HTF Sweep Zones computed strictly from verified FX/Metals OHLC candles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <span className="px-2 py-1 rounded border border-[#302719] bg-[#050505] text-[#A6A6A6]">
              Source: <strong className="text-[#F5F5F5]">{data?.source || 'OANDA Spot'}</strong>
            </span>
            <span className="px-2 py-1 rounded border border-[#302719] bg-[#050505] text-[#A6A6A6]">
              Updated:{' '}
              <strong className="text-[#F5D76E]">
                {data?.lastUpdated ? new Date(data.lastUpdated).toLocaleTimeString() : '—'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => void fetchHeatmap(true)}
              disabled={refreshing}
              className="h-7 px-2.5 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#F5F5F5] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 text-[#D4AF37] ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              className={`h-7 px-2.5 rounded border inline-flex items-center gap-1 cursor-pointer ${
                customizeOpen
                  ? 'border-[#D4AF37] bg-[#1A1710] text-[#F5D76E]'
                  : 'border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#F5F5F5]'
              }`}
            >
              <Palette className="w-3 h-3 text-[#D4AF37]" />
              <span>Customize</span>
            </button>
            <button
              type="button"
              onClick={() => setMethodologyOpen((v) => !v)}
              className={`h-7 px-2.5 rounded border inline-flex items-center gap-1 cursor-pointer ${
                methodologyOpen
                  ? 'border-[#D4AF37] bg-[#1A1710] text-[#F5D76E]'
                  : 'border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#A6A6A6]'
              }`}
            >
              <Info className="w-3 h-3 text-[#D4AF37]" />
              <span>Methodology</span>
            </button>
            {onOpenCharts && (
              <button
                type="button"
                onClick={() => onOpenCharts(prefs.symbol, prefs.timeframe)}
                className="h-7 px-2.5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] font-semibold cursor-pointer"
              >
                Open Terminal Chart
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              className="h-7 w-7 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#F5D76E] flex items-center justify-center cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Control Toolbar */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 pt-2 border-t border-[#302719] font-mono text-xs items-end">
          {/* Grouped Pair Selector */}
          <div className="xl:col-span-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#A6A6A6]">
              <span>FOREX / METALS PAIR (19+)</span>
              <input
                type="text"
                value={pairSearch}
                onChange={(e) => setPairSearch(e.target.value)}
                placeholder="Filter..."
                className="w-24 h-5 px-1.5 rounded bg-[#050505] border border-[#302719] text-[10px] text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <AssetLogo symbol={prefs.symbol} size="sm" />
              <select
                value={prefs.symbol}
                onChange={(e) => setPrefs((p) => ({ ...p, symbol: e.target.value }))}
                className="flex-1 min-w-0 h-8 px-2 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] text-[#F5D76E] font-semibold focus:outline-none cursor-pointer"
              >
              {groupedPairs.MAJOR.length > 0 && (
                <optgroup label="Major Forex Pairs">
                  {groupedPairs.MAJOR.map((p) => (
                    <option key={p.symbol} value={p.symbol}>
                      {p.displayPair} — {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {groupedPairs.METALS.length > 0 && (
                <optgroup label="Gold & Silver">
                  {groupedPairs.METALS.map((p) => (
                    <option key={p.symbol} value={p.symbol}>
                      {p.displayPair} — {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {groupedPairs.CROSS.length > 0 && (
                <optgroup label="Minor & Cross Pairs">
                  {groupedPairs.CROSS.map((p) => (
                    <option key={p.symbol} value={p.symbol}>
                      {p.displayPair} — {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              </select>
            </div>
          </div>

          {/* 8 Timeframes */}
          <div className="xl:col-span-4 space-y-1">
            <span className="block text-[10px] text-[#A6A6A6]">TIMEFRAME</span>
            <div className="grid grid-cols-8 gap-1">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, timeframe: tf }))}
                  className={`h-8 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                    prefs.timeframe === tf
                      ? 'border-[#D4AF37] bg-[#D4AF37] text-[#050505]'
                      : 'border-[#302719] bg-[#050505] text-[#A6A6A6] hover:text-[#F5D76E]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          {/* Lookback & Intensity Filter */}
          <div className="xl:col-span-3 grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="block text-[10px] text-[#A6A6A6]">LOOKBACK BARS</span>
              <select
                value={prefs.lookbackBars}
                onChange={(e) => setPrefs((p) => ({ ...p, lookbackBars: Number(e.target.value) }))}
                className="w-full h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
              >
                <option value={120}>120 Bars</option>
                <option value={220}>220 Bars</option>
                <option value={320}>320 Bars</option>
                <option value={450}>450 Bars</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] text-[#A6A6A6]">INTENSITY FILTER</span>
              <select
                value={prefs.intensityFilter}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    intensityFilter: e.target.value as 'ALL' | ForexLiquidityIntensity,
                  }))
                }
                className="w-full h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="ALL">All Intensities</option>
                <option value="HIGH">High Only (≥70)</option>
                <option value="MEDIUM">Medium (42–69)</option>
                <option value="LOW">Low (&lt;42)</option>
              </select>
            </label>
          </div>

          {/* Auto Refresh & Zoom */}
          <div className="xl:col-span-2 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, autoRefresh: !p.autoRefresh }))}
              className={`h-8 px-2 rounded border text-[10px] cursor-pointer ${
                prefs.autoRefresh
                  ? 'border-[#00D68F]/50 bg-[#0B1C16] text-[#00D68F]'
                  : 'border-[#302719] bg-[#050505] text-[#A6A6A6]'
              }`}
              title="Toggle Auto Refresh"
            >
              Auto {prefs.autoRefresh ? `${prefs.refreshIntervalSec}s` : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => handleZoom('in')}
              title="Zoom In"
              className="w-8 h-8 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#F5F5F5] flex items-center justify-center cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom('out')}
              title="Zoom Out"
              className="w-8 h-8 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#F5F5F5] flex items-center justify-center cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              title="Reset Chart Zoom & Pan"
              className="w-8 h-8 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#F5D76E] flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quick Pair Switch Strip */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[10px] font-mono">
          <span className="text-[#A6A6A6] shrink-0 mr-1">QUICK PAIRS:</span>
          {pairsList.map((p) => (
            <button
              key={p.symbol}
              type="button"
              onClick={() => setPrefs((prev) => ({ ...prev, symbol: p.symbol }))}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                prefs.symbol === p.symbol
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-[#050505] font-bold'
                  : 'border-[#302719] bg-[#050505] text-[#A6A6A6] hover:text-[#F5D76E] hover:border-[#D4AF37]/50'
              }`}
            >
              <AssetLogo symbol={p.symbol} size="xs" />
              <span>{p.displayPair}</span>
            </button>
          ))}
        </div>

        {/* Category Filters & Opacity Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#302719]/80 text-[10px] font-mono">
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 text-[#A6A6A6] mr-1">
              <Filter className="w-3 h-3 text-[#D4AF37]" />
              <span>ZONES:</span>
            </span>
            {CATEGORY_META.map((cat) => {
              const active = prefs.enabledCategories[cat.id];
              const color = prefs.categoryColors[cat.id] || cat.defaultColor;
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={cat.label}
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      enabledCategories: { ...p.enabledCategories, [cat.id]: !active },
                    }))
                  }
                  className={`px-2 py-0.5 rounded border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#121212] text-[#F5F5F5]'
                      : 'border-[#302719] bg-[#050505] text-[#666666] opacity-70'
                  }`}
                  style={active ? { borderColor: color } : undefined}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? color : '#555555' }}
                  />
                  <span>{cat.short}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, showDensityBands: !p.showDensityBands }))}
              className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 cursor-pointer ${
                prefs.showDensityBands
                  ? 'border-[#D4AF37]/60 bg-[#1A1710] text-[#F5D76E]'
                  : 'border-[#302719] bg-[#050505] text-[#A6A6A6]'
              }`}
            >
              {prefs.showDensityBands ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>Heatmap</span>
            </button>
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, showSweptZones: !p.showSweptZones }))}
              className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 cursor-pointer ${
                prefs.showSweptZones
                  ? 'border-[#FB7185]/60 bg-[#1E0E13] text-[#FB7185]'
                  : 'border-[#302719] bg-[#050505] text-[#A6A6A6]'
              }`}
            >
              <span>Swept Levels</span>
            </button>
            <label className="inline-flex items-center gap-1.5 text-[#A6A6A6]">
              <span>Opacity {Math.round(prefs.heatmapOpacity * 100)}%</span>
              <input
                type="range"
                min={10}
                max={90}
                step={5}
                value={Math.round(prefs.heatmapOpacity * 100)}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, heatmapOpacity: Number(e.target.value) / 100 }))
                }
                className="w-20 accent-[#D4AF37] cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Customization Drawer */}
        {customizeOpen && (
          <div className="rounded border border-[#D4AF37]/60 bg-[#050505] p-3 space-y-3 text-xs font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#302719] pb-2">
              <div className="flex items-center gap-2 text-[#F5D76E] font-semibold">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Heatmap Colours, Overlays &amp; Refresh Preferences</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      categoryColors: { ...DEFAULT_CATEGORY_COLORS },
                      enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
                      heatmapOpacity: 0.45,
                      showZonesOverlay: true,
                      showDensityBands: true,
                      showPriceLines: true,
                      showLabels: true,
                      showSweptZones: true,
                    }))
                  }
                  className="px-2 py-0.5 rounded border border-[#302719] hover:border-[#D4AF37] text-[#A6A6A6] hover:text-[#F5D76E] cursor-pointer"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {CATEGORY_META.map((cat) => (
                <label
                  key={cat.id}
                  className="flex items-center justify-between gap-2 p-1.5 rounded border border-[#302719] bg-[#0D0D0D] cursor-pointer"
                >
                  <span className="text-[10px] text-[#F5F5F5] truncate">{cat.label}</span>
                  <input
                    type="color"
                    value={prefs.categoryColors[cat.id] || cat.defaultColor}
                    onChange={(e) =>
                      setPrefs((p) => ({
                        ...p,
                        categoryColors: { ...p.categoryColors, [cat.id]: e.target.value.toUpperCase() },
                      }))
                    }
                    className="w-6 h-5 p-0 border border-[#302719] rounded bg-transparent cursor-pointer shrink-0"
                  />
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[#F5F5F5]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.showZonesOverlay}
                  onChange={(e) => setPrefs((p) => ({ ...p, showZonesOverlay: e.target.checked }))}
                  className="accent-[#D4AF37]"
                />
                <span>Show Zone Bands</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.showPriceLines}
                  onChange={(e) => setPrefs((p) => ({ ...p, showPriceLines: e.target.checked }))}
                  className="accent-[#D4AF37]"
                />
                <span>Show Price Lines</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.showLabels}
                  onChange={(e) => setPrefs((p) => ({ ...p, showLabels: e.target.checked }))}
                  className="accent-[#D4AF37]"
                />
                <span>Show Chart Labels</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <span className="text-[#A6A6A6]">Auto-Refresh Interval:</span>
                <select
                  value={prefs.refreshIntervalSec}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, refreshIntervalSec: Number(e.target.value) as 10 | 30 | 60 }))
                  }
                  className="h-6 px-2 rounded bg-[#0D0D0D] border border-[#302719] text-[#F5D76E]"
                >
                  <option value={10}>10 sec</option>
                  <option value={30}>30 sec</option>
                  <option value={60}>60 sec</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {/* OTC Methodology & Confidence Notice */}
        {methodologyOpen && data?.methodology && (
          <div className="rounded border border-[#D4AF37]/60 bg-[#1A1710] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-[#F5D76E] flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />
                <span>{data.methodology.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setMethodologyOpen(false)}
                className="text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[#F5F5F5] leading-relaxed">{data.methodology.calculationSummary}</p>
            <p className="text-[#F5D76E] font-medium leading-relaxed">{data.methodology.otcDisclosure}</p>
            <ul className="list-disc pl-5 text-[#D0D0D0] space-y-1 text-[11px]">
              {data.methodology.confidenceLimitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Key Live Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 font-mono text-xs">
        <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] p-3">
          <div className="text-[10px] text-[#A6A6A6]">SPOT PRICE ({activePair.displayPair})</div>
          <div className="mt-1 text-base font-bold text-[#F5D76E] tabular-nums">
            {data?.currentPrice ? data.currentPrice.toFixed(decimals) : '—'}
          </div>
          <div className="text-[10px] text-[#A6A6A6]">
            Spread: {data?.spreadPips !== null && data?.spreadPips !== undefined ? `${data.spreadPips}p` : '—'} · ATR(14):{' '}
            {data?.atrPips ? `${data.atrPips}p` : '—'}
          </div>
        </div>

        <div className="rounded-lg border border-[#00D68F]/35 bg-[#0D0D0D] p-3">
          <div className="text-[10px] text-[#00D68F]">NEAREST BUY-SIDE (ABOVE)</div>
          <div className="mt-1 text-base font-bold text-[#F5F5F5] tabular-nums">
            {data?.summary.nearestBsl ? data.summary.nearestBsl.price.toFixed(decimals) : '—'}
          </div>
          <div className="text-[10px] text-[#A6A6A6] truncate">
            {data?.summary.nearestBsl
              ? `+${data.summary.nearestBsl.distancePips}p · Score ${data.summary.nearestBsl.score}/100`
              : 'None active above spot'}
          </div>
        </div>

        <div className="rounded-lg border border-[#FF4D5A]/35 bg-[#0D0D0D] p-3">
          <div className="text-[10px] text-[#FF4D5A]">NEAREST SELL-SIDE (BELOW)</div>
          <div className="mt-1 text-base font-bold text-[#F5F5F5] tabular-nums">
            {data?.summary.nearestSsl ? data.summary.nearestSsl.price.toFixed(decimals) : '—'}
          </div>
          <div className="text-[10px] text-[#A6A6A6] truncate">
            {data?.summary.nearestSsl
              ? `${data.summary.nearestSsl.distancePips}p · Score ${data.summary.nearestSsl.score}/100`
              : 'None active below spot'}
          </div>
        </div>

        <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] p-3">
          <div className="text-[10px] text-[#D4AF37]">PREV DAY HIGH / LOW</div>
          <div className="mt-1 text-xs font-bold text-[#F5F5F5] tabular-nums">
            H: {data?.summary.pdh ? data.summary.pdh.toFixed(decimals) : '—'}
          </div>
          <div className="text-xs font-bold text-[#A6A6A6] tabular-nums">
            L: {data?.summary.pdl ? data.summary.pdl.toFixed(decimals) : '—'}
          </div>
        </div>

        <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] p-3">
          <div className="text-[10px] text-[#F5D76E]">PREV WEEK HIGH / LOW</div>
          <div className="mt-1 text-xs font-bold text-[#F5F5F5] tabular-nums">
            H: {data?.summary.pwh ? data.summary.pwh.toFixed(decimals) : '—'}
          </div>
          <div className="text-xs font-bold text-[#A6A6A6] tabular-nums">
            L: {data?.summary.pwl ? data.summary.pwl.toFixed(decimals) : '—'}
          </div>
        </div>

        <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] p-3">
          <div className="text-[10px] text-[#A6A6A6]">ESTIMATED LIQUIDITY DRAW</div>
          <div className="mt-1 text-sm font-bold text-[#F5D76E]">
            {data?.summary.dominantBias.replace(/_/g, ' ') || '—'}
          </div>
          <div className="text-[10px] text-[#A6A6A6]">
            {filteredZones.length} visible zones · {data?.summary.sweptCount ?? 0} swept
          </div>
        </div>
      </div>

      {/* Interactive Chart + Zone Details Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-9 rounded-lg border border-[#302719] bg-[#0D0D0D] overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-[#302719] bg-[#080808] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="text-[#F5D76E] font-semibold">
                {activePair.displayPair} · {prefs.timeframe} · Real OHLC + Liquidity Overlay
              </span>
              <span className="text-[#A6A6A6] hidden sm:inline">
                (Scroll to zoom · Drag to pan · Click any level/band to inspect)
              </span>
            </div>
            <span className="text-[10px] text-[#A6A6A6]">
              Actual OHLC Bars: {data?.candles.length ?? 0} | Est. Liquidity Zones: {filteredZones.length}
            </span>
          </div>

          {fetchError && (!data || data.candles.length === 0) ? (
            <div className="h-[480px] flex flex-col items-center justify-center p-6 text-center space-y-3 bg-[#050505]">
              <AlertTriangle className="w-8 h-8 text-[#FF4D5A]" />
              <div className="text-sm font-semibold text-[#F5F5F5]">
                Forex Market Feed Unavailable
              </div>
              <div className="text-xs text-[#A6A6A6] max-w-md">{fetchError}</div>
              <button
                type="button"
                onClick={() => void fetchHeatmap(true)}
                className="h-8 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-semibold cursor-pointer"
              >
                Retry Live Connection
              </button>
            </div>
          ) : (
            <div
              className={`relative w-full ${isFullscreen ? 'h-[62vh] min-h-[460px]' : 'h-[520px] sm:h-[580px]'}`}
              onMouseMove={handleViewportMouseMove}
              onMouseDown={handleViewportMouseDown}
              onClick={handleViewportClick}
              onMouseLeave={() => {
                setHoveredZone(null);
                setHoverPointer(null);
              }}
            >
              {loading && (!data || data.candles.length === 0) && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#050505]/90 text-xs font-mono text-[#F5D76E]">
                  Fetching verified OHLC candles &amp; calculating Forex liquidity structure...
                </div>
              )}
              <div ref={chartBoxRef} className="w-full h-full" />
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute inset-0 w-full h-full z-10"
              />

              {/* Hover Zone Floating Readout */}
              {hoveredZone && hoverPointer && (
                <div
                  className="pointer-events-none absolute z-20 w-72 rounded border border-[#D4AF37]/80 bg-[#0D0D0D]/95 p-2.5 shadow-2xl font-mono text-[11px] space-y-1"
                  style={{
                    left: Math.min(Math.max(12, hoverPointer.x + 16), 620),
                    top: Math.max(12, Math.min(hoverPointer.y - 20, 420)),
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-bold text-[#050505]"
                      style={{ backgroundColor: prefs.categoryColors[hoveredZone.category] || '#D4AF37' }}
                    >
                      {hoveredZone.shortTag} · {hoveredZone.intensity}
                    </span>
                    <span className="text-[#F5D76E] font-bold tabular-nums">
                      Score {hoveredZone.score}/100
                    </span>
                  </div>
                  <div className="text-[#F5F5F5] font-semibold">{hoveredZone.label}</div>
                  <div className="flex justify-between text-[#A6A6A6]">
                    <span>Price: {hoveredZone.price.toFixed(decimals)}</span>
                    <span>
                      Dist: {hoveredZone.distancePips >= 0 ? '+' : ''}
                      {hoveredZone.distancePips}p ({hoveredZone.distancePct}%)
                    </span>
                  </div>
                  <div className="text-[10px] text-[#A6A6A6]">
                    Touches: {hoveredZone.touches} · {hoveredZone.swept ? 'SWEPT' : 'UNTAPPED'} · Est. Algorithmic Zone
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Panel: Selected Zone Inspector + Session Levels */}
        <div className="xl:col-span-3 space-y-3">
          <div className="rounded-lg border border-[#D4AF37]/45 bg-[#0D0D0D] p-3.5 space-y-2.5 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#302719] pb-2">
              <span className="text-[#F5D76E] font-semibold uppercase tracking-wider text-[11px]">
                Liquidity Zone Inspector
              </span>
              {selectedZone && (
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-[#050505]"
                  style={{ backgroundColor: prefs.categoryColors[selectedZone.category] || '#D4AF37' }}
                >
                  {selectedZone.intensity}
                </span>
              )}
            </div>

            {selectedZone ? (
              <div className="space-y-2">
                <div>
                  <div className="text-sm font-bold text-[#F5F5F5] font-sans">{selectedZone.label}</div>
                  <div className="text-[10px] text-[#A6A6A6] mt-0.5">
                    Category: {selectedZone.category.replace(/_/g, ' ')} · Algorithmic Estimation
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 bg-[#050505] border border-[#302719] rounded p-2 text-[11px]">
                  <div>
                    <div className="text-[9px] text-[#A6A6A6]">LEVEL PRICE</div>
                    <div className="font-bold text-[#F5D76E] tabular-nums">
                      {selectedZone.price.toFixed(decimals)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-[#A6A6A6]">DENSITY SCORE</div>
                    <div className="font-bold text-[#F5F5F5] tabular-nums">{selectedZone.score}/100</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-[#A6A6A6]">ZONE RANGE</div>
                    <div className="text-[#F5F5F5] tabular-nums text-[10px]">
                      {selectedZone.priceLow.toFixed(decimals)}–{selectedZone.priceHigh.toFixed(decimals)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-[#A6A6A6]">DISTANCE</div>
                    <div className="text-[#F5F5F5] tabular-nums">
                      {selectedZone.distancePips >= 0 ? '+' : ''}
                      {selectedZone.distancePips} pips
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-[#A6A6A6]">TOUCHES</div>
                    <div className="text-[#F5F5F5] tabular-nums">{selectedZone.touches}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-[#A6A6A6]">SWEEP STATUS</div>
                    <div className={selectedZone.swept ? 'text-[#FB7185] font-semibold' : 'text-[#00D68F] font-semibold'}>
                      {selectedZone.swept ? `SWEPT (${selectedZone.sweptCount}x)` : 'UNTAPPED'}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] text-[#A6A6A6]">CONTRIBUTING FACTORS</div>
                  <div className="flex flex-wrap gap-1">
                    {selectedZone.contributingFactors.map((f, i) => (
                      <span
                        key={i}
                        className="px-1.5 py-0.5 rounded bg-[#050505] border border-[#302719] text-[10px] text-[#F5F5F5] inline-flex items-center gap-1"
                      >
                        <Check className="w-2.5 h-2.5 text-[#D4AF37]" />
                        <span>{f}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <p className="font-sans text-[11px] text-[#D0D0D0] leading-relaxed border-t border-[#302719] pt-2">
                  {selectedZone.explanation}
                </p>
              </div>
            ) : (
              <div className="text-[#A6A6A6] text-[11px] py-4">
                Click any liquidity band or level on the chart to inspect full zone metrics.
              </div>
            )}
          </div>

          {/* Session Extremes Reference Card */}
          <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] p-3.5 space-y-2 font-mono text-xs">
            <div className="text-[11px] font-semibold text-[#F5D76E] uppercase tracking-wider border-b border-[#302719] pb-1.5">
              Completed Session Extremes (UTC)
            </div>
            <div className="space-y-1.5 text-[11px]">
              {[
                { name: 'Asia (00–07)', hi: data?.summary.asiaHigh, lo: data?.summary.asiaLow },
                { name: 'London (07–13)', hi: data?.summary.londonHigh, lo: data?.summary.londonLow },
                { name: 'New York (13–21)', hi: data?.summary.nyHigh, lo: data?.summary.nyLow },
              ].map((s) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between px-2 py-1.5 rounded bg-[#050505] border border-[#302719]"
                >
                  <span className="text-[#A6A6A6]">{s.name}</span>
                  <span className="text-[#F5F5F5] tabular-nums">
                    {s.hi ? s.hi.toFixed(decimals) : '—'} / {s.lo ? s.lo.toFixed(decimals) : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Filterable Estimated Liquidity Levels Table */}
      <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#302719] bg-[#080808] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono font-semibold text-[#F5D76E]">
            ACTIVE FOREX LIQUIDITY LEVELS &amp; CLUSTERS ({filteredZones.length})
          </div>
          <div className="text-[10px] font-mono text-[#A6A6A6]">
            Click any row to highlight &amp; inspect on the heatmap
          </div>
        </div>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left border-collapse font-mono text-[11px]">
            <thead className="bg-[#050505] text-[#A6A6A6] sticky top-0 border-b border-[#302719]">
              <tr>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Level Name</th>
                <th className="py-2 px-3 text-right">Price</th>
                <th className="py-2 px-3 text-right">Dist (Pips)</th>
                <th className="py-2 px-3 text-center">Intensity</th>
                <th className="py-2 px-3 text-right">Score</th>
                <th className="py-2 px-3 text-right">Touches</th>
                <th className="py-2 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302719]/60">
              {filteredZones.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[#A6A6A6]">
                    No liquidity zones match the active category/intensity filters.
                  </td>
                </tr>
              ) : (
                filteredZones.map((z) => {
                  const isSel = selectedZone?.id === z.id;
                  const catColor = prefs.categoryColors[z.category] || '#D4AF37';
                  return (
                    <tr
                      key={z.id}
                      onClick={() => setSelectedZone(z)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-[#1A1710]' : 'hover:bg-[#121212]'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-[#050505]"
                          style={{ backgroundColor: catColor }}
                        >
                          {z.shortTag}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-sans text-[#F5F5F5] font-medium">{z.label}</td>
                      <td className="py-2 px-3 text-right text-[#F5D76E] tabular-nums font-semibold">
                        {z.price.toFixed(decimals)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#F5F5F5]">
                        {z.distancePips >= 0 ? '+' : ''}
                        {z.distancePips}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                            z.intensity === 'HIGH'
                              ? 'border-[#D4AF37] bg-[#1A1710] text-[#F5D76E]'
                              : z.intensity === 'MEDIUM'
                              ? 'border-[#38BDF8]/50 bg-[#0B1722] text-[#38BDF8]'
                              : 'border-[#302719] bg-[#050505] text-[#A6A6A6]'
                          }`}
                        >
                          {z.intensity}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#F5F5F5] font-bold">
                        {z.score}/100
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#A6A6A6]">{z.touches}</td>
                      <td className="py-2 px-3">
                        <span className={z.swept ? 'text-[#FB7185]' : 'text-[#00D68F]'}>
                          {z.swept ? 'SWEPT' : 'UNTAPPED'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Permanent OTC Analytical Disclosure Footer */}
      <div className="rounded-lg border border-[#D4AF37]/40 bg-[#1A1710] px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-[#F5D76E]">
        <ShieldAlert className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
        <div>
          <strong>OTC FOREX HONESTY &amp; PROVENANCE NOTICE:</strong> Price bars above are actual FX/Spot Metals OHLC data (<strong>{data?.source || 'OANDA / Spot Fallback'}</strong>). Liquidity clusters (BSL, SSL, EQH, EQL, PDH/PDL, PWH/PWL, Session H/L, Stop Concentration, Sweeps) are <strong>algorithmically estimated from historical &amp; live OHLC structure</strong> — never copied from crypto exchange feeds or fabricated institutional order books.
        </div>
      </div>
    </div>
  );
}
