import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type Time,
} from 'lightweight-charts';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  EyeOff,
  History,
  Lock,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
} from 'lucide-react';
import { apiFetch, getSessionToken } from '../../lib/api';

async function postAdminJsonRaw<T>(url: string, payload: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  const token = getSessionToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || `HTTP ${res.status}` };
  }
  return { ok: res.ok, status: res.status, data: data as T };
}
import {
  DEFAULT_GOLDEN_INDICATOR_STYLE,
  colorWithOpacity,
  type CustomIndicatorExecutionResult,
} from '../../lib/indicatorSandbox';
import { CustomUiSandboxRenderer } from '../CustomUiSandboxRenderer';
import type { Candle } from '../../types/trading';
import type {
  BuiltInIndicatorOverride,
  CodeDiagnosticItem,
  CustomIndicatorRecord,
  IndicatorParamSchemaItem,
  IndicatorStyleConfig,
  TradingToolsAndIndicatorsControl,
} from '../../types/admin';

const BUILT_IN_INDICATORS: Array<{ key: string; label: string; defaultColor: string; group: string }> = [
  { key: 'ema8', label: 'EMA 8', defaultColor: '#D4AF37', group: 'Moving Averages' },
  { key: 'ema13', label: 'EMA 13', defaultColor: '#F5D76E', group: 'Moving Averages' },
  { key: 'ema20', label: 'EMA 20', defaultColor: '#22D3EE', group: 'Moving Averages' },
  { key: 'ema50', label: 'EMA 50', defaultColor: '#3B82F6', group: 'Moving Averages' },
  { key: 'ema100', label: 'EMA 100', defaultColor: '#8B5CF6', group: 'Moving Averages' },
  { key: 'ema200', label: 'EMA 200', defaultColor: '#EC4899', group: 'Moving Averages' },
  { key: 'ema500', label: 'EMA 500', defaultColor: '#94A3B8', group: 'Moving Averages' },
  { key: 'bollinger', label: 'Bollinger Bands', defaultColor: '#60A5FA', group: 'Volatility' },
  { key: 'supertrend', label: 'SuperTrend', defaultColor: '#00D68F', group: 'Trend' },
  { key: 'vwap', label: 'Session VWAP', defaultColor: '#D4AF37', group: 'Volume & Flow' },
  { key: 'rsi', label: 'RSI (14)', defaultColor: '#A855F7', group: 'Oscillators' },
  { key: 'macd', label: 'MACD (12,26,9)', defaultColor: '#D4AF37', group: 'Oscillators' },
  { key: 'atr', label: 'ATR (14)', defaultColor: '#F97316', group: 'Volatility' },
  { key: 'volume', label: 'Volume Histogram', defaultColor: '#D4AF37', group: 'Volume & Flow' },
];

const TEST_SYMBOLS = ['XAUUSD', 'BTCUSDT', 'EURUSD', 'ETHUSDT', 'NAS100', 'GBPUSD'];
const TEST_TIMEFRAMES = ['5M', '15M', '1H', '4H', '1D'];

function mapLineStyle(style?: IndicatorStyleConfig['lineStyle']): LineStyle {
  if (style === 'dashed') return LineStyle.Dashed;
  if (style === 'dotted') return LineStyle.Dotted;
  return LineStyle.Solid;
}

function LightIndicatorPreviewChart({
  candles,
  output,
  style,
  placement,
}: {
  candles: Candle[];
  output: CustomIndicatorExecutionResult;
  style: IndicatorStyleConfig;
  placement: 'OVERLAY' | 'PANE';
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: placement === 'PANE' ? 320 : 260,
      layout: {
        background: { type: ColorType.Solid, color: '#060608' },
        textColor: '#A6A6A6',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: '#171410' },
        horzLines: { color: '#171410' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#302719' },
      timeScale: { borderColor: '#302719', timeVisible: true },
    });
    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00D68F',
      downColor: '#FF4D5A',
      borderUpColor: '#00D68F',
      borderDownColor: '#FF4D5A',
      wickUpColor: '#00D68F',
      wickDownColor: '#FF4D5A',
    });

    const sortedCandles = [...candles]
      .filter((c) => Number.isFinite(c.time))
      .sort((a, b) => a.time - b.time);

    candleSeries.setData(
      sortedCandles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const targetPaneIndex = placement === 'PANE' ? 1 : 0;

    if (style.visible !== false) {
      output.lines.forEach((line, idx) => {
        const lineColor = colorWithOpacity(
          line.color || (idx === 0 ? style.color : style.secondaryColor) || '#D4AF37',
          line.opacity ?? style.opacity ?? 1
        );
        const pts = (line.data || [])
          .filter((d) => Number.isFinite(d.time) && Number.isFinite(d.value))
          .sort((a, b) => a.time - b.time);

        if (pts.length === 0) return;

        if (line.seriesType === 'histogram') {
          const hist = chart.addSeries(
            HistogramSeries,
            {
              color: lineColor,
              title: style.showLabels ? line.title || style.labelText || line.id : '',
              priceLineVisible: false,
            },
            targetPaneIndex
          );
          hist.setData(
            pts.map((p) => ({
              time: p.time as Time,
              value: p.value,
              color: p.color ? colorWithOpacity(p.color, line.opacity ?? style.opacity ?? 1) : lineColor,
            }))
          );
        } else {
          const ls = chart.addSeries(
            LineSeries,
            {
              color: lineColor,
              lineWidth: (line.lineWidth || style.lineThickness || 2) as 1 | 2 | 3,
              lineStyle: mapLineStyle(line.lineStyle || style.lineStyle),
              title: style.showLabels ? line.title || style.labelText || line.id : '',
              priceLineVisible: false,
            },
            targetPaneIndex
          );
          ls.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
        }
      });

      if (output.priceLines && output.priceLines.length > 0 && placement === 'OVERLAY') {
        output.priceLines.slice(0, 6).forEach((pl) => {
          candleSeries.createPriceLine({
            price: pl.price,
            color: pl.color || style.color || '#D4AF37',
            lineWidth: style.lineThickness || 1,
            lineStyle: mapLineStyle(pl.lineStyle || style.lineStyle),
            axisLabelVisible: style.showLabels !== false,
            title: style.showLabels ? pl.title || '' : '',
          });
        });
      }
    }

    if (placement === 'PANE') {
      const panes = chart.panes();
      if (panes.length > 1) {
        panes[1].setHeight(110);
      }
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (el && chartRef.current) {
        chartRef.current.applyOptions({ width: el.clientWidth });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, output, style, placement]);

  return (
    <div
      className="rounded-lg border border-[#302719] overflow-hidden"
      style={{
        backgroundColor: colorWithOpacity(style.backgroundColor || '#D4AF37', Math.min(0.18, style.backgroundOpacity || 0.04)),
      }}
    >
      <div ref={containerRef} className="w-full" />
    </div>
  );
}

interface EditorDraft {
  id?: string;
  key: string;
  name: string;
  description: string;
  placement: 'OVERLAY' | 'PANE';
  tsSource: string;
  reactSource: string;
  tailwindClasses: string;
  compiledJs: string;
  compiledUiJs: string;
  paramsSchema: IndicatorParamSchemaItem[];
  defaultParams: Record<string, number | boolean | string>;
  defaultStyle: IndicatorStyleConfig;
  enabled: boolean;
  published: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  versionNote: string;
}

export default function AdminIndicatorsControlCenter({
  controls,
  onSaveControls,
  onPolicyUpdated,
}: {
  controls: TradingToolsAndIndicatorsControl;
  onSaveControls: (patch: Partial<TradingToolsAndIndicatorsControl>) => Promise<void>;
  onPolicyUpdated: () => void;
}) {
  const [subTab, setSubTab] = useState<'CUSTOM' | 'BUILTIN'>('CUSTOM');
  const [indicators, setIndicators] = useState<CustomIndicatorRecord[]>([]);
  const [templates, setTemplates] = useState<{ tsSource: string; reactSource: string }>({
    tsSource: '',
    reactSource: '',
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'PUBLISHED' | 'DRAFT' | 'ERROR'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState<'TS' | 'TSX' | 'PARAMS' | 'STYLE' | 'VERSIONS'>('TS');

  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [compileOk, setCompileOk] = useState(false);
  const [compiledForSignature, setCompiledForSignature] = useState('');
  const [diagnostics, setDiagnostics] = useState<CodeDiagnosticItem[]>([]);
  const [securityIssues, setSecurityIssues] = useState<string[]>([]);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [testSymbol, setTestSymbol] = useState('XAUUSD');
  const [testTimeframe, setTestTimeframe] = useState('1H');
  const [testResult, setTestResult] = useState<{
    durationMs: number;
    dataSource: string;
    candles: Candle[];
    output: CustomIndicatorExecutionResult;
    lastTestedAt: string;
    summary: string;
  } | null>(null);

  const sourceSignature = useMemo(() => {
    if (!draft) return '';
    return `${draft.tsSource}\n---TSX---\n${draft.reactSource}`;
  }, [draft]);

  const isSourceCompiledCurrent = Boolean(compileOk && sourceSignature === compiledForSignature);

  const loadIndicators = useCallback(async (selectIdAfter?: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        indicators: CustomIndicatorRecord[];
        templates: { tsSource: string; reactSource: string };
      }>('/api/admin-center/custom-indicators');
      setIndicators(res.indicators || []);
      setTemplates(res.templates || { tsSource: '', reactSource: '' });
      if (selectIdAfter) {
        const match = (res.indicators || []).find((i) => i.id === selectIdAfter);
        if (match) {
          selectExistingRecord(match);
        }
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Failed to load custom indicators.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIndicators();
  }, [loadIndicators]);

  const selectExistingRecord = (rec: CustomIndicatorRecord) => {
    setSelectedId(rec.id);
    setDraft({
      id: rec.id,
      key: rec.key,
      name: rec.name,
      description: rec.description || '',
      placement: rec.placement || 'OVERLAY',
      tsSource: rec.tsSource || '',
      reactSource: rec.reactSource || '',
      tailwindClasses: rec.tailwindClasses || '',
      compiledJs: rec.compiledJs || '',
      compiledUiJs: rec.compiledUiJs || '',
      paramsSchema: rec.paramsSchema || [],
      defaultParams: rec.defaultParams || {},
      defaultStyle: { ...DEFAULT_GOLDEN_INDICATOR_STYLE, ...(rec.defaultStyle || {}) },
      enabled: rec.enabled !== false,
      published: Boolean(rec.published),
      accessTier: rec.accessTier === 'LOCK_AH' ? 'LOCK_AH' : 'FREE',
      versionNote: '',
    });
    const sig = `${rec.tsSource || ''}\n---TSX---\n${rec.reactSource || ''}`;
    const compiledOk = rec.status === 'COMPILED' && Boolean(rec.compiledJs);
    setCompileOk(compiledOk);
    setCompiledForSignature(compiledOk ? sig : '');
    setDiagnostics(rec.lastCompileDiagnostics || []);
    setSecurityIssues(rec.securityIssues || []);
    setTestResult(null);
    setFeedback(null);
  };

  const handleCreateNew = () => {
    const num = indicators.length + 1;
    const starterTs = templates.tsSource || '';
    const starterTsx = templates.reactSource || '';
    setSelectedId('__new__');
    setDraft({
      key: `ah_custom_${num}`,
      name: `AH Golden Indicator ${num}`,
      description: 'Custom TypeScript + React indicator with AH Golden terminal theme.',
      placement: 'OVERLAY',
      tsSource: starterTs,
      reactSource: starterTsx,
      tailwindClasses: 'bg-[#0D0D0D] border border-[#D4AF37]/40 rounded-lg p-3 text-[#F5F5F5]',
      compiledJs: '',
      compiledUiJs: '',
      paramsSchema: [
        { key: 'length', label: 'Period Length', type: 'number', defaultValue: 20, min: 2, max: 500, step: 1 },
        { key: 'showSignalMarkers', label: 'Show Markers', type: 'boolean', defaultValue: true },
      ],
      defaultParams: { length: 20, showSignalMarkers: true },
      defaultStyle: { ...DEFAULT_GOLDEN_INDICATOR_STYLE },
      enabled: true,
      published: false,
      accessTier: 'FREE',
      versionNote: 'Initial golden template',
    });
    setCompileOk(false);
    setCompiledForSignature('');
    setDiagnostics([]);
    setSecurityIssues([]);
    setTestResult(null);
    setFeedback(null);
    setEditorTab('TS');
  };

  const runCompileCheck = async (): Promise<boolean> => {
    if (!draft) return false;
    setBusyAction('compile');
    setFeedback(null);
    try {
      const resp = await postAdminJsonRaw<{
        ok?: boolean;
        error?: string;
        compiledJs?: string;
        compiledUiJs?: string;
        diagnostics?: CodeDiagnosticItem[];
        securityIssues?: string[];
      }>('/api/admin-center/custom-indicators/compile', {
        tsSource: draft.tsSource,
        reactSource: draft.reactSource,
      });

      const res = resp.data;
      setDiagnostics(res.diagnostics || []);
      setSecurityIssues(res.securityIssues || []);

      if (!resp.ok || !res.ok || !res.compiledJs) {
        setCompileOk(false);
        setCompiledForSignature('');
        setFeedback({
          ok: false,
          text: `Compilation / Security Failed: ${res.error || 'Fix the highlighted TypeScript or sandbox issues.'}`,
        });
        return false;
      }

      setCompileOk(true);
      setCompiledForSignature(`${draft.tsSource}\n---TSX---\n${draft.reactSource}`);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              compiledJs: res.compiledJs || '',
              compiledUiJs: res.compiledUiJs || '',
            }
          : prev
      );
      setFeedback({ ok: true, text: 'TypeScript compilation, type checks, and security sandbox scan passed cleanly.' });
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Compilation failed.';
      setCompileOk(false);
      setCompiledForSignature('');
      setFeedback({ ok: false, text: `Compilation / Security Failed: ${msg}` });
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const runLiveTestAndPreview = async () => {
    if (!draft) return;
    setBusyAction('test');
    setFeedback(null);
    try {
      const resp = await postAdminJsonRaw<{
        ok?: boolean;
        error?: string;
        diagnostics?: CodeDiagnosticItem[];
        securityIssues?: string[];
        compile?: {
          ok: boolean;
          compiledJs: string;
          compiledUiJs: string;
          diagnostics: CodeDiagnosticItem[];
          securityIssues: string[];
        };
        durationMs?: number;
        output?: CustomIndicatorExecutionResult;
        candlesSample?: Candle[];
        dataSource?: string;
      }>('/api/admin-center/custom-indicators/test', {
        symbol: testSymbol,
        timeframe: testTimeframe,
        tsSource: draft.tsSource,
        reactSource: draft.reactSource,
        defaultParams: draft.defaultParams,
        defaultStyle: draft.defaultStyle,
      });

      const res = resp.data;
      const diags = res.compile?.diagnostics || res.diagnostics || [];
      const sec = res.compile?.securityIssues || res.securityIssues || [];
      setDiagnostics(diags);
      setSecurityIssues(sec);

      if (!resp.ok || !res.ok || !res.compile || !res.output) {
        setTestResult(null);
        setCompileOk(false);
        setCompiledForSignature('');
        setFeedback({
          ok: false,
          text: res.error || 'Test execution against market data failed.',
        });
        return;
      }

      setCompileOk(true);
      setCompiledForSignature(`${draft.tsSource}\n---TSX---\n${draft.reactSource}`);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              compiledJs: res.compile!.compiledJs,
              compiledUiJs: res.compile!.compiledUiJs,
            }
          : prev
      );

      const linePoints = res.output.lines.reduce((acc, l) => acc + (l.data?.length || 0), 0);
      const testedAt = new Date().toISOString();
      const summary = `${testSymbol} ${testTimeframe} (${res.dataSource || 'LIVE'}) • ${res.output.lines.length} series / ${linePoints} pts in ${res.durationMs || 0}ms`;

      setTestResult({
        durationMs: res.durationMs || 0,
        dataSource: res.dataSource || 'LIVE',
        candles: res.candlesSample || [],
        output: res.output,
        lastTestedAt: testedAt,
        summary,
      });

      setFeedback({ ok: true, text: `Sandbox test executed cleanly: ${summary}` });
    } catch (err) {
      setTestResult(null);
      setCompileOk(false);
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Test execution against market data failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveOrPublish = async (publishTarget: boolean) => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setFeedback({ ok: false, text: 'Indicator Name is required before saving.' });
      return;
    }

    setBusyAction(publishTarget ? 'publish' : 'save');
    setFeedback(null);

    try {
      const res = await apiFetch<{
        indicator: CustomIndicatorRecord;
        compile: {
          ok: boolean;
          diagnostics: CodeDiagnosticItem[];
          securityIssues: string[];
        };
      }>('/api/admin-center/custom-indicators', {
        method: 'POST',
        body: JSON.stringify({
          id: draft.id,
          key: draft.key,
          name: draft.name,
          description: draft.description,
          placement: draft.placement,
          tsSource: draft.tsSource,
          reactSource: draft.reactSource,
          tailwindClasses: draft.tailwindClasses,
          paramsSchema: draft.paramsSchema,
          defaultParams: draft.defaultParams,
          defaultStyle: draft.defaultStyle,
          enabled: draft.enabled,
          published: publishTarget,
          accessTier: draft.accessTier,
          lastTestedAt: testResult?.lastTestedAt,
          lastTestSummary: testResult?.summary,
          versionNote: draft.versionNote || (publishTarget ? 'Published validated build' : 'Saved source revision'),
        }),
      });

      setDiagnostics(res.compile.diagnostics || []);
      setSecurityIssues(res.compile.securityIssues || []);

      if (!res.compile.ok) {
        setFeedback({
          ok: false,
          text: publishTarget
            ? 'Publishing blocked: compilation or security validation failed.'
            : 'Source saved as ERROR draft because compilation failed. Fix diagnostics before publishing.',
        });
      } else {
        setFeedback({
          ok: true,
          text: publishTarget
            ? `${res.indicator.name} v${res.indicator.version} compiled, verified, and published to User Indicators Library.`
            : `${res.indicator.name} v${res.indicator.version} saved & compiled successfully.`,
        });
      }

      await loadIndicators(res.indicator.id);
      onPolicyUpdated();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : publishTarget ? 'Publish failed.' : 'Save failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleMeta = async (rec: CustomIndicatorRecord, patch: Record<string, unknown>) => {
    setFeedback(null);
    try {
      const res = await apiFetch<{ indicator: CustomIndicatorRecord }>(
        `/api/admin-center/custom-indicators/${encodeURIComponent(rec.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      setFeedback({
        ok: true,
        text: `${res.indicator.name} updated (published=${res.indicator.published}, enabled=${res.indicator.enabled}, tier=${res.indicator.accessTier}).`,
      });
      await loadIndicators(selectedId === rec.id ? rec.id : undefined);
      onPolicyUpdated();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleDuplicate = async (rec: CustomIndicatorRecord) => {
    setFeedback(null);
    try {
      const res = await apiFetch<{ indicator: CustomIndicatorRecord }>(
        `/api/admin-center/custom-indicators/${encodeURIComponent(rec.id)}/duplicate`,
        { method: 'POST' }
      );
      setFeedback({ ok: true, text: `Duplicated into "${res.indicator.name}".` });
      await loadIndicators(res.indicator.id);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Duplicate failed.' });
    }
  };

  const handleDelete = async (rec: CustomIndicatorRecord) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/admin-center/custom-indicators/${encodeURIComponent(rec.id)}`, {
        method: 'DELETE',
      });
      if (selectedId === rec.id) {
        setSelectedId(null);
        setDraft(null);
      }
      setFeedback({ ok: true, text: `Deleted indicator "${rec.name}".` });
      await loadIndicators();
      onPolicyUpdated();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleRollback = async (indicatorId: string, version: number) => {
    setFeedback(null);
    try {
      const res = await apiFetch<{ indicator: CustomIndicatorRecord }>(
        `/api/admin-center/custom-indicators/${encodeURIComponent(indicatorId)}/rollback`,
        {
          method: 'POST',
          body: JSON.stringify({ version }),
        }
      );
      setFeedback({ ok: true, text: `Safely rolled back to snapshot v${version} (now v${res.indicator.version}).` });
      await loadIndicators(res.indicator.id);
      onPolicyUpdated();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Rollback failed.' });
    }
  };

  const filteredIndicators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return indicators.filter((ind) => {
      if (filterMode === 'PUBLISHED' && !ind.published) return false;
      if (filterMode === 'DRAFT' && (ind.published || ind.status === 'ERROR')) return false;
      if (filterMode === 'ERROR' && ind.status !== 'ERROR') return false;
      if (!q) return true;
      return (
        ind.name.toLowerCase().includes(q) ||
        ind.key.toLowerCase().includes(q) ||
        ind.description.toLowerCase().includes(q)
      );
    });
  }, [indicators, searchQuery, filterMode]);

  const currentRecord = useMemo(
    () => (draft?.id ? indicators.find((i) => i.id === draft.id) || null : null),
    [indicators, draft?.id]
  );

  const toggleBuiltInList = (list: string[], key: string) =>
    list.includes(key) ? list.filter((x) => x !== key) : [...list, key];

  const updateBuiltInStyle = async (key: string, patch: Partial<BuiltInIndicatorOverride>) => {
    const baseSpec = BUILT_IN_INDICATORS.find((b) => b.key === key);
    const prev = controls.builtInIndicatorOverrides?.[key];
    const existing: BuiltInIndicatorOverride = prev || {
      id: key,
      key,
      label: baseSpec?.label || key,
      color: baseSpec?.defaultColor || '#D4AF37',
      lineThickness: 2,
      lineStyle: 'solid',
      opacity: 1,
      defaultStyle: {
        ...DEFAULT_GOLDEN_INDICATOR_STYLE,
        color: baseSpec?.defaultColor || '#D4AF37',
      },
      updatedAt: new Date().toISOString(),
    };
    const nextOverride: BuiltInIndicatorOverride = {
      ...existing,
      ...patch,
      id: existing.id || key,
      key,
      defaultStyle: {
        ...existing.defaultStyle,
        ...(patch.defaultStyle || {}),
        ...(patch.color ? { color: patch.color } : {}),
        ...(patch.lineThickness ? { lineThickness: patch.lineThickness } : {}),
        ...(patch.lineStyle ? { lineStyle: patch.lineStyle } : {}),
        ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
      },
      updatedAt: new Date().toISOString(),
    };
    await onSaveControls({
      builtInIndicatorOverrides: {
        ...(controls.builtInIndicatorOverrides || {}),
        [key]: nextOverride,
      },
    });
  };

  const lineCount = useMemo(() => {
    if (!draft) return 0;
    const text = editorTab === 'TS' ? draft.tsSource : draft.reactSource;
    return Math.max(1, text.split('\n').length);
  }, [draft, editorTab]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0D0D0D] border border-[#302719] rounded-xl p-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">
            19 · Master Indicators Control Center
          </h2>
          <p className="text-xs text-[#A6A6A6] mt-0.5">
            Create, compile, validate, preview, version &amp; publish TypeScript + React indicators directly to AH TRADING charts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('CUSTOM')}
            className={`h-8 px-3 rounded border text-xs font-mono cursor-pointer transition ${
              subTab === 'CUSTOM'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] border-[#F5D76E] font-bold'
                : 'bg-[#050505] border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E]'
            }`}
          >
            Custom Studio ({indicators.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('BUILTIN')}
            className={`h-8 px-3 rounded border text-xs font-mono cursor-pointer transition ${
              subTab === 'BUILTIN'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] border-[#F5D76E] font-bold'
                : 'bg-[#050505] border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E]'
            }`}
          >
            Built-in Indicators ({BUILT_IN_INDICATORS.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs font-mono flex items-start gap-2 ${
            feedback.ok
              ? 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#00D68F]'
              : 'bg-[#FF4D5A]/10 border-[#FF4D5A]/50 text-[#FF8A93]'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {subTab === 'CUSTOM' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left Library List */}
          <div className="xl:col-span-4 bg-[#0D0D0D] border border-[#302719] rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold text-[#F5D76E]">INDICATOR LIBRARY</span>
              <button
                type="button"
                onClick={handleCreateNew}
                className="h-8 px-3 rounded bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Indicator</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#A6A6A6] absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search custom indicators..."
                className="w-full h-8 pl-8 pr-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(['ALL', 'PUBLISHED', 'DRAFT', 'ERROR'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterMode(f)}
                  className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer ${
                    filterMode === f
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5D76E]'
                      : 'bg-[#050505] border-[#302719] text-[#A6A6A6]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="text-xs font-mono text-[#A6A6A6] py-6 text-center">Loading indicators...</div>
            ) : filteredIndicators.length === 0 ? (
              <div className="p-4 rounded border border-dashed border-[#302719] text-center space-y-2">
                <p className="text-xs text-[#A6A6A6]">No custom TypeScript indicators yet.</p>
                <button
                  type="button"
                  onClick={handleCreateNew}
                  className="text-xs font-mono text-[#F5D76E] underline cursor-pointer"
                >
                  Create your first golden indicator
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
                {filteredIndicators.map((ind) => {
                  const selected = selectedId === ind.id;
                  return (
                    <div
                      key={ind.id}
                      onClick={() => selectExistingRecord(ind)}
                      className={`p-3 rounded-lg border transition cursor-pointer space-y-2 ${
                        selected
                          ? 'bg-[#171209] border-[#D4AF37]'
                          : 'bg-[#050505] border-[#302719] hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                              style={{ backgroundColor: ind.defaultStyle?.color || '#D4AF37' }}
                            />
                            <span className="text-xs font-bold text-[#F5F5F5] truncate">{ind.name}</span>
                          </div>
                          <div className="text-[10px] font-mono text-[#A6A6A6] truncate mt-0.5">
                            {ind.key} · {ind.placement} · v{ind.version}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {ind.published && (
                            <span className="px-1.5 py-0.5 rounded bg-[#00D68F]/15 border border-[#00D68F]/40 text-[9px] font-mono text-[#00D68F]">
                              LIVE
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${
                              ind.status === 'COMPILED'
                                ? 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#F5D76E]'
                                : ind.status === 'ERROR'
                                ? 'bg-[#FF4D5A]/15 border-[#FF4D5A]/40 text-[#FF8A93]'
                                : 'bg-[#161616] border-[#302719] text-[#A6A6A6]'
                            }`}
                          >
                            {ind.status}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1D1810]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleMeta(ind, { enabled: !ind.enabled })}
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                            ind.enabled
                              ? 'border-[#00D68F]/40 text-[#00D68F] bg-[#00D68F]/10'
                              : 'border-[#FF4D5A]/40 text-[#FF8A93] bg-[#FF4D5A]/10'
                          }`}
                        >
                          {ind.enabled ? 'Enabled' : 'Disabled'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleMeta(ind, { published: !ind.published })}
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                            ind.published
                              ? 'border-[#D4AF37] text-[#F5D76E] bg-[#D4AF37]/15'
                              : 'border-[#302719] text-[#A6A6A6] bg-[#0A0A0C]'
                          }`}
                        >
                          {ind.published ? 'Unpublish' : 'Publish'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleToggleMeta(ind, {
                              accessTier: ind.accessTier === 'LOCK_AH' ? 'FREE' : 'LOCK_AH',
                            })
                          }
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono inline-flex items-center gap-1 cursor-pointer ${
                            ind.accessTier === 'LOCK_AH'
                              ? 'border-[#D4AF37] text-[#F5D76E] bg-[#D4AF37]/10'
                              : 'border-[#302719] text-[#A6A6A6]'
                          }`}
                        >
                          {ind.accessTier === 'LOCK_AH' ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                          <span>{ind.accessTier}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDuplicate(ind)}
                          title="Duplicate"
                          className="p-1 rounded border border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E] cursor-pointer ml-auto"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(ind)}
                          title="Delete"
                          className="p-1 rounded border border-[#302719] text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Pro Studio Editor */}
          <div className="xl:col-span-8 bg-[#0D0D0D] border border-[#302719] rounded-xl p-4 space-y-4">
            {!draft ? (
              <div className="py-16 text-center space-y-3">
                <Code2 className="w-10 h-10 text-[#D4AF37] mx-auto opacity-80" />
                <div className="text-sm font-display font-bold text-[#F5D76E]">
                  Select an Indicator or Create a New One
                </div>
                <p className="text-xs text-[#A6A6A6] max-w-md mx-auto">
                  Write TypeScript calculation logic (.ts) and React UI panels (.tsx), validate types &amp; security, test against live market candles, preview on Lightweight Charts, and publish to users.
                </p>
                <button
                  type="button"
                  onClick={handleCreateNew}
                  className="h-9 px-4 rounded bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Custom Indicator</span>
                </button>
              </div>
            ) : (
              <>
                {/* Metadata Header */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Indicator Name</label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Registry Key</label>
                    <input
                      type="text"
                      value={draft.key}
                      onChange={(e) =>
                        setDraft({ ...draft, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })
                      }
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Placement</label>
                    <select
                      value={draft.placement}
                      onChange={(e) =>
                        setDraft({ ...draft, placement: e.target.value === 'PANE' ? 'PANE' : 'OVERLAY' })
                      }
                      className="w-full h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
                    >
                      <option value="OVERLAY">OVERLAY</option>
                      <option value="PANE">PANE</option>
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Access Control</label>
                    <select
                      value={draft.accessTier}
                      onChange={(e) =>
                        setDraft({ ...draft, accessTier: e.target.value === 'LOCK_AH' ? 'LOCK_AH' : 'FREE' })
                      }
                      className="w-full h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
                    >
                      <option value="FREE">FREE (All Users)</option>
                      <option value="LOCK_AH">LOCK AH (Premium / VIP)</option>
                    </select>
                  </div>
                  <div className="md:col-span-8">
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Description</label>
                    <input
                      type="text"
                      value={draft.description}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Version Note</label>
                    <input
                      type="text"
                      value={draft.versionNote}
                      placeholder="What changed in this revision?"
                      onChange={(e) => setDraft({ ...draft, versionNote: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
                    />
                  </div>
                </div>

                {/* Editor Sub-tabs */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#302719] pb-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'TS', label: 'TypeScript (.ts)', icon: Code2 },
                      { id: 'TSX', label: 'React UI (.tsx)', icon: Code2 },
                      { id: 'PARAMS', label: `Params (${draft.paramsSchema.length})`, icon: Sliders },
                      { id: 'STYLE', label: 'Golden Style', icon: Palette },
                      { id: 'VERSIONS', label: `Versions (${currentRecord?.versionHistory?.length || 0})`, icon: History },
                    ].map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setEditorTab(t.id as typeof editorTab)}
                          className={`h-8 px-3 rounded border text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer ${
                            editorTab === t.id
                              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5D76E] font-bold'
                              : 'bg-[#050505] border-[#302719] text-[#A6A6A6] hover:text-[#F5F5F5]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 text-[10px] font-mono">
                    {isSourceCompiledCurrent ? (
                      <span className="inline-flex items-center gap-1 text-[#00D68F]">
                        <ShieldCheck className="w-3.5 h-3.5" /> Compiled &amp; Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#F5D76E]">
                        <ShieldAlert className="w-3.5 h-3.5" /> Needs Compile
                      </span>
                    )}
                  </div>
                </div>

                {/* Code Editor (.ts or .tsx) */}
                {(editorTab === 'TS' || editorTab === 'TSX') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#A6A6A6]">
                      <span>
                        {editorTab === 'TS'
                          ? 'Required export: export function calculate(ctx: IndicatorContext) => { lines, bands?, labels?, priceLines? }'
                          : 'Required export: export default function Panel({ symbol, timeframe, latestValues, style })'}
                      </span>
                      <span className="text-[#D4AF37]">Restricted Sandbox Runtime</span>
                    </div>

                    <div className="flex rounded-lg border border-[#302719] bg-[#0A0A0C] overflow-hidden font-mono text-xs">
                      <div className="py-3 px-2.5 bg-[#060608] border-r border-[#1F1A12] text-[#666] select-none text-right leading-5 min-w-[40px]">
                        {Array.from({ length: lineCount }).map((_, idx) => (
                          <div key={idx}>{idx + 1}</div>
                        ))}
                      </div>
                      <textarea
                        spellCheck={false}
                        value={editorTab === 'TS' ? draft.tsSource : draft.reactSource}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraft((prev) =>
                            prev
                              ? editorTab === 'TS'
                                ? { ...prev, tsSource: val }
                                : { ...prev, reactSource: val }
                              : prev
                          );
                        }}
                        rows={16}
                        className="w-full bg-[#0A0A0C] text-[#F5E6B8] p-3 leading-5 resize-y focus:outline-none font-mono text-xs"
                      />
                    </div>

                    {editorTab === 'TSX' && (
                      <div>
                        <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">
                          Tailwind CSS Container Classes
                        </label>
                        <input
                          type="text"
                          value={draft.tailwindClasses}
                          onChange={(e) => setDraft({ ...draft, tailwindClasses: e.target.value })}
                          className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#D4AF37]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Parameters Schema Builder */}
                {editorTab === 'PARAMS' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-[#F5D76E]">Indicator Mathematical Parameters</span>
                      <button
                        type="button"
                        onClick={() => {
                          const nextKey = `param_${draft.paramsSchema.length + 1}`;
                          setDraft({
                            ...draft,
                            paramsSchema: [
                              ...draft.paramsSchema,
                              { key: nextKey, label: 'New Parameter', type: 'number', defaultValue: 14, min: 1, max: 500, step: 1 },
                            ],
                            defaultParams: { ...draft.defaultParams, [nextKey]: 14 },
                          });
                        }}
                        className="h-7 px-2.5 rounded bg-[#16120B] border border-[#D4AF37]/50 text-[11px] font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add Parameter
                      </button>
                    </div>

                    <div className="space-y-2">
                      {draft.paramsSchema.map((param, idx) => (
                        <div
                          key={`${param.key}_${idx}`}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono items-center"
                        >
                          <input
                            type="text"
                            value={param.key}
                            placeholder="key"
                            onChange={(e) => {
                              const oldKey = param.key;
                              const nextKey = e.target.value.replace(/[^a-zA-Z0-9_]/g, '_');
                              const nextSchema = [...draft.paramsSchema];
                              nextSchema[idx] = { ...param, key: nextKey };
                              const nextDefaults = { ...draft.defaultParams };
                              if (oldKey in nextDefaults && nextKey !== oldKey) {
                                nextDefaults[nextKey] = nextDefaults[oldKey];
                                delete nextDefaults[oldKey];
                              }
                              setDraft({ ...draft, paramsSchema: nextSchema, defaultParams: nextDefaults });
                            }}
                            className="sm:col-span-3 h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5D76E]"
                          />
                          <input
                            type="text"
                            value={param.label}
                            placeholder="Label"
                            onChange={(e) => {
                              const nextSchema = [...draft.paramsSchema];
                              nextSchema[idx] = { ...param, label: e.target.value };
                              setDraft({ ...draft, paramsSchema: nextSchema });
                            }}
                            className="sm:col-span-3 h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5F5F5]"
                          />
                          <select
                            value={param.type}
                            onChange={(e) => {
                              const t = e.target.value as IndicatorParamSchemaItem['type'];
                              const def = t === 'boolean' ? true : t === 'color' ? '#D4AF37' : 14;
                              const nextSchema = [...draft.paramsSchema];
                              nextSchema[idx] = { ...param, type: t, defaultValue: def };
                              setDraft({
                                ...draft,
                                paramsSchema: nextSchema,
                                defaultParams: { ...draft.defaultParams, [param.key]: def },
                              });
                            }}
                            className="sm:col-span-2 h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5F5F5]"
                          >
                            <option value="number">number</option>
                            <option value="boolean">boolean</option>
                            <option value="color">color</option>
                            <option value="select">select</option>
                          </select>
                          <div className="sm:col-span-3">
                            {param.type === 'boolean' ? (
                              <label className="inline-flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(draft.defaultParams[param.key] ?? param.defaultValue)}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      defaultParams: { ...draft.defaultParams, [param.key]: e.target.checked },
                                    })
                                  }
                                  className="accent-[#D4AF37]"
                                />
                                <span>Default: {String(Boolean(draft.defaultParams[param.key]))}</span>
                              </label>
                            ) : (
                              <input
                                type={param.type === 'number' ? 'number' : 'text'}
                                value={String(draft.defaultParams[param.key] ?? param.defaultValue)}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const val = param.type === 'number' ? Number(raw) : raw;
                                  setDraft({
                                    ...draft,
                                    defaultParams: { ...draft.defaultParams, [param.key]: val },
                                  });
                                }}
                                className="w-full h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5F5F5]"
                              />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextSchema = draft.paramsSchema.filter((_, i) => i !== idx);
                              const nextDefaults = { ...draft.defaultParams };
                              delete nextDefaults[param.key];
                              setDraft({ ...draft, paramsSchema: nextSchema, defaultParams: nextDefaults });
                            }}
                            className="sm:col-span-1 h-8 rounded border border-[#302719] text-[#A6A6A6] hover:text-[#FF4D5A] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Golden Customization Defaults */}
                {editorTab === 'STYLE' && (
                  <div className="p-4 rounded-lg bg-[#050505] border border-[#302719] space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-[#F5D76E]">
                        Golden Default Appearance &amp; User Controls
                      </span>
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, defaultStyle: { ...DEFAULT_GOLDEN_INDICATOR_STYLE } })}
                        className="h-7 px-2.5 rounded border border-[#302719] text-[11px] font-mono text-[#D4AF37] inline-flex items-center gap-1 cursor-pointer hover:border-[#D4AF37]"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset Golden Defaults
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                      <div>
                        <label className="block text-[10px] text-[#A6A6A6] mb-1">Primary Color (Golden Default)</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.defaultStyle.color}
                            onChange={(e) =>
                              setDraft({ ...draft, defaultStyle: { ...draft.defaultStyle, color: e.target.value } })
                            }
                            className="h-8 w-10 rounded bg-transparent border border-[#302719] cursor-pointer"
                          />
                          <input
                            type="text"
                            value={draft.defaultStyle.color}
                            onChange={(e) =>
                              setDraft({ ...draft, defaultStyle: { ...draft.defaultStyle, color: e.target.value } })
                            }
                            className="flex-1 h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5D76E]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#A6A6A6] mb-1">Secondary Color</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.defaultStyle.secondaryColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                defaultStyle: { ...draft.defaultStyle, secondaryColor: e.target.value },
                              })
                            }
                            className="h-8 w-10 rounded bg-transparent border border-[#302719] cursor-pointer"
                          />
                          <input
                            type="text"
                            value={draft.defaultStyle.secondaryColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                defaultStyle: { ...draft.defaultStyle, secondaryColor: e.target.value },
                              })
                            }
                            className="flex-1 h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5F5F5]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#A6A6A6] mb-1">Line Thickness</label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {([1, 2, 3] as const).map((px) => (
                            <button
                              key={px}
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  defaultStyle: { ...draft.defaultStyle, lineThickness: px },
                                })
                              }
                              className={`h-8 rounded border cursor-pointer ${
                                draft.defaultStyle.lineThickness === px
                                  ? 'bg-[#D4AF37] text-[#050505] border-[#F5D76E] font-bold'
                                  : 'bg-[#0A0A0C] border-[#302719] text-[#A6A6A6]'
                              }`}
                            >
                              {px}px
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#A6A6A6] mb-1">Line Style</label>
                        <select
                          value={draft.defaultStyle.lineStyle}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              defaultStyle: {
                                ...draft.defaultStyle,
                                lineStyle: e.target.value as IndicatorStyleConfig['lineStyle'],
                              },
                            })
                          }
                          className="w-full h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5F5F5]"
                        >
                          <option value="solid">Solid</option>
                          <option value="dashed">Dashed</option>
                          <option value="dotted">Dotted</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#A6A6A6] mb-1">
                          Line Transparency ({Math.round((draft.defaultStyle.opacity ?? 1) * 100)}%)
                        </label>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={draft.defaultStyle.opacity ?? 1}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              defaultStyle: { ...draft.defaultStyle, opacity: Number(e.target.value) },
                            })
                          }
                          className="w-full accent-[#D4AF37]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#A6A6A6] mb-1">
                          Background Color &amp; Opacity ({Math.round((draft.defaultStyle.backgroundOpacity ?? 0.12) * 100)}%)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.defaultStyle.backgroundColor}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                defaultStyle: { ...draft.defaultStyle, backgroundColor: e.target.value },
                              })
                            }
                            className="h-8 w-10 rounded bg-transparent border border-[#302719] cursor-pointer"
                          />
                          <input
                            type="range"
                            min={0}
                            max={0.6}
                            step={0.02}
                            value={draft.defaultStyle.backgroundOpacity ?? 0.12}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                defaultStyle: {
                                  ...draft.defaultStyle,
                                  backgroundOpacity: Number(e.target.value),
                                },
                              })
                            }
                            className="flex-1 accent-[#D4AF37]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#A6A6A6] mb-1">Label Prefix Text</label>
                        <input
                          type="text"
                          value={draft.defaultStyle.labelText}
                          placeholder={draft.name}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              defaultStyle: { ...draft.defaultStyle, labelText: e.target.value },
                            })
                          }
                          className="w-full h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5F5F5]"
                        />
                      </div>

                      <div className="flex items-center gap-4 pt-4">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.defaultStyle.showLabels !== false}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                defaultStyle: { ...draft.defaultStyle, showLabels: e.target.checked },
                              })
                            }
                            className="accent-[#D4AF37]"
                          />
                          <span>Show Labels</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.defaultStyle.visible !== false}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                defaultStyle: { ...draft.defaultStyle, visible: e.target.checked },
                              })
                            }
                            className="accent-[#D4AF37]"
                          />
                          <span>Visible</span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Versions & Safe Rollback */}
                {editorTab === 'VERSIONS' && (
                  <div className="space-y-2">
                    {!currentRecord || currentRecord.versionHistory.length === 0 ? (
                      <div className="p-4 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#A6A6A6]">
                        Save this indicator first to start tracking version snapshots for instant safe rollback.
                      </div>
                    ) : (
                      currentRecord.versionHistory.map((ver) => (
                        <div
                          key={ver.version}
                          className="p-3 rounded bg-[#050505] border border-[#302719] flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                        >
                          <div>
                            <div className="text-[#F5D76E] font-bold">
                              v{ver.version}
                            </div>
                            <div className="text-[11px] text-[#A6A6A6]">
                              {ver.note || 'Snapshot'} · {ver.savedBy} · {new Date(ver.savedAt).toLocaleString()}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRollback(currentRecord.id, ver.version)}
                            className="h-8 px-3 rounded border border-[#D4AF37]/50 bg-[#171209] text-[#F5D76E] hover:bg-[#D4AF37] hover:text-[#050505] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Rollback to v{ver.version}</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Build, Security & Compile Diagnostics */}
                {(diagnostics.length > 0 || securityIssues.length > 0) && (
                  <div className="p-3 rounded-lg bg-[#050505] border border-[#302719] space-y-1.5 text-xs font-mono">
                    {securityIssues.map((issue, i) => (
                      <div key={`sec-${i}`} className="text-[#FF8A93] flex items-start gap-2">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FF4D5A]" />
                        <span>Security Violation: {issue}</span>
                      </div>
                    ))}
                    {diagnostics.map((d, i) => (
                      <div
                        key={`diag-${i}`}
                        className={`flex items-start gap-2 ${
                          d.severity === 'error' ? 'text-[#FF8A93]' : 'text-[#F5D76E]'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          [{d.file || d.source}
                          {d.line ? `:${d.line}:${d.column}` : ''}] {d.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Action Workflow Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#302719]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleSaveOrPublish(false)}
                      className="h-9 px-3 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-xs font-mono text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>{busyAction === 'save' ? 'Saving...' : 'Save Source'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={runCompileCheck}
                      className="h-9 px-3 rounded border border-[#D4AF37]/60 bg-[#171209] hover:bg-[#D4AF37]/20 text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'compile' ? 'animate-spin' : ''}`} />
                      <span>{busyAction === 'compile' ? 'Compiling...' : 'Compile & Security Check'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={testSymbol}
                      onChange={(e) => setTestSymbol(e.target.value)}
                      className="h-9 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
                    >
                      {TEST_SYMBOLS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      value={testTimeframe}
                      onChange={(e) => setTestTimeframe(e.target.value)}
                      className="h-9 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
                    >
                      {TEST_TIMEFRAMES.map((tf) => (
                        <option key={tf} value={tf}>{tf}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={runLiveTestAndPreview}
                      className="h-9 px-3 rounded border border-[#00D68F]/50 bg-[#00D68F]/10 hover:bg-[#00D68F]/20 text-xs font-mono text-[#00D68F] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{busyAction === 'test' ? 'Testing...' : 'Test & Preview'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleSaveOrPublish(true)}
                      className="h-9 px-4 rounded bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-50"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>{busyAction === 'publish' ? 'Publishing...' : 'Publish to Users'}</span>
                    </button>
                  </div>
                </div>

                {/* Live Chart & Sandboxed TSX UI Preview */}
                {testResult && (
                  <div className="space-y-3 pt-2 border-t border-[#302719]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-[#F5D76E] font-bold">LIVE CHART SANDBOX PREVIEW</span>
                      <span className="text-[#A6A6A6]">{testResult.summary}</span>
                    </div>

                    <LightIndicatorPreviewChart
                      candles={testResult.candles}
                      output={testResult.output}
                      style={draft.defaultStyle}
                      placement={draft.placement}
                    />

                    {draft.compiledUiJs && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono text-[#A6A6A6]">
                          SANDBOXED REACT UI PANEL (.tsx) PREVIEW
                        </div>
                        <div className={draft.tailwindClasses || 'rounded-lg border border-[#302719] bg-[#050505] p-3'}>
                          <CustomUiSandboxRenderer
                            compiledUiJs={draft.compiledUiJs}
                            fallbackTitle={`${draft.name} UI Preview Error`}
                            componentProps={{
                              symbol: testSymbol,
                              timeframe: testTimeframe,
                              style: draft.defaultStyle,
                              params: draft.defaultParams,
                              latestValues: testResult.output.lines.map((l) => {
                                const last = l.data[l.data.length - 1];
                                return {
                                  id: l.id,
                                  title: l.title || l.id,
                                  value: last ? Number(last.value.toFixed(4)) : null,
                                  color: l.color || draft.defaultStyle.color,
                                };
                              }),
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {subTab === 'BUILTIN' && (
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-display font-bold text-[#F5D76E]">
                Built-in Platform Indicators Control &amp; Golden Styling
              </h3>
              <p className="text-xs text-[#A6A6A6]">
                Enable/Disable, apply LOCK AH gating, or override default colors &amp; thickness across user charts.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {BUILT_IN_INDICATORS.map((ind) => {
              const disabled = controls.disabledIndicators.includes(ind.key);
              const locked = controls.lockedIndicators.includes(ind.key);
              const override = controls.builtInIndicatorOverrides?.[ind.key];
              const effectiveColor = override?.color || ind.defaultColor;
              const thickness = override?.lineThickness || 2;
              const lineStyle = override?.lineStyle || 'solid';

              return (
                <div
                  key={ind.key}
                  className="p-3 rounded-lg bg-[#050505] border border-[#302719] space-y-2.5 text-xs font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full border border-white/20"
                        style={{ backgroundColor: effectiveColor }}
                      />
                      <div>
                        <div className="font-bold text-[#F5F5F5]">{ind.label}</div>
                        <div className="text-[10px] text-[#A6A6A6]">{ind.group} · {ind.key}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveControls({
                            disabledIndicators: toggleBuiltInList(controls.disabledIndicators, ind.key),
                          })
                        }
                        className={`px-2.5 py-1 rounded border text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                          disabled
                            ? 'bg-[#FF4D5A]/15 border-[#FF4D5A]/50 text-[#FF8A93]'
                            : 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#00D68F]'
                        }`}
                      >
                        {disabled ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>{disabled ? 'Disabled' : 'Enabled'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onSaveControls({
                            lockedIndicators: toggleBuiltInList(controls.lockedIndicators, ind.key),
                          })
                        }
                        className={`px-2.5 py-1 rounded border text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                          locked
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5D76E]'
                            : 'bg-[#0A0A0C] border-[#302719] text-[#A6A6A6]'
                        }`}
                      >
                        {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        <span>LOCK AH</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1D1810]">
                    <input
                      type="color"
                      value={effectiveColor}
                      onChange={(e) => updateBuiltInStyle(ind.key, { color: e.target.value })}
                      className="h-7 w-8 rounded bg-transparent border border-[#302719] cursor-pointer"
                    />
                    <select
                      value={thickness}
                      onChange={(e) =>
                        updateBuiltInStyle(ind.key, { lineThickness: Number(e.target.value) as 1 | 2 | 3 })
                      }
                      className="h-7 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[11px] text-[#F5F5F5]"
                    >
                      <option value={1}>1px</option>
                      <option value={2}>2px</option>
                      <option value={3}>3px</option>
                    </select>
                    <select
                      value={lineStyle}
                      onChange={(e) =>
                        updateBuiltInStyle(ind.key, {
                          lineStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                        })
                      }
                      className="h-7 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[11px] text-[#F5F5F5]"
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="dotted">Dotted</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        updateBuiltInStyle(ind.key, {
                          color: ind.defaultColor,
                          lineThickness: 2,
                          lineStyle: 'solid',
                          opacity: 1,
                        })
                      }
                      className="ml-auto text-[10px] text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
