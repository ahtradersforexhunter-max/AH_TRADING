import type { ChartDrawing, DrawingLineStyle } from '../types/trading';
import type {
  BuiltInTradingToolConfig,
  PublishedCustomToolRuntime,
  TradingToolCategoryAdmin,
  TradingToolStyleDefaultAdmin,
} from '../types/admin';

export interface CoreDefaultToolSpec {
  id: string;
  label: string;
  category: TradingToolCategoryAdmin;
  defaultColor: string;
}

/**
 * All 20 requested core default trading tools + essential ICT/SMC helpers.
 */
export const CORE_20_DEFAULT_TOOLS: CoreDefaultToolSpec[] = [
  { id: 'trendline', label: 'Trend Line', category: 'TREND', defaultColor: '#D4AF37' },
  { id: 'horizontal', label: 'Horizontal Line', category: 'TREND', defaultColor: '#D4AF37' },
  { id: 'vertical', label: 'Vertical Line', category: 'TREND', defaultColor: '#D4AF37' },
  { id: 'ray', label: 'Ray', category: 'TREND', defaultColor: '#D4AF37' },
  { id: 'extended', label: 'Extended Line', category: 'TREND', defaultColor: '#D4AF37' },
  { id: 'rectangle', label: 'Rectangle', category: 'SHAPE', defaultColor: '#D4AF37' },
  { id: 'circle', label: 'Circle', category: 'SHAPE', defaultColor: '#D4AF37' },
  { id: 'arrow', label: 'Arrow', category: 'TREND', defaultColor: '#D4AF37' },
  { id: 'brush', label: 'Brush', category: 'ANNOTATION', defaultColor: '#D4AF37' },
  { id: 'text', label: 'Text', category: 'ANNOTATION', defaultColor: '#D4AF37' },
  { id: 'fibonacci', label: 'Fibonacci Retracement', category: 'FIBONACCI', defaultColor: '#D4AF37' },
  { id: 'fib_extension', label: 'Fibonacci Extension', category: 'FIBONACCI', defaultColor: '#D4AF37' },
  { id: 'fib_channel', label: 'Fibonacci Channel', category: 'FIBONACCI', defaultColor: '#D4AF37' },
  { id: 'channel', label: 'Parallel Channel', category: 'CHANNEL', defaultColor: '#D4AF37' },
  { id: 'regression_trend', label: 'Regression Trend', category: 'CHANNEL', defaultColor: '#D4AF37' },
  { id: 'long_pos', label: 'Long Position Tool', category: 'POSITION', defaultColor: '#00D68F' },
  { id: 'short_pos', label: 'Short Position Tool', category: 'POSITION', defaultColor: '#FF4D5A' },
  { id: 'price_range', label: 'Price Range', category: 'MEASURE', defaultColor: '#D4AF37' },
  { id: 'date_range', label: 'Date Range', category: 'MEASURE', defaultColor: '#D4AF37' },
  { id: 'measure', label: 'Measure Tool', category: 'MEASURE', defaultColor: '#D4AF37' },
];

export const EXTRA_INSTITUTIONAL_TOOLS: CoreDefaultToolSpec[] = [
  { id: 'ict_fvg', label: 'Fair Value Gap (FVG)', category: 'ICT_SMC', defaultColor: '#D4AF37' },
  { id: 'ict_bull_ob', label: 'Bullish Order Block', category: 'ICT_SMC', defaultColor: '#00D68F' },
  { id: 'ict_bear_ob', label: 'Bearish Order Block', category: 'ICT_SMC', defaultColor: '#FF4D5A' },
  { id: 'ict_bsl', label: 'Buy-Side Liquidity (BSL)', category: 'ICT_SMC', defaultColor: '#D4AF37' },
  { id: 'ict_ssl', label: 'Sell-Side Liquidity (SSL)', category: 'ICT_SMC', defaultColor: '#D4AF37' },
  { id: 'smc_bos', label: 'Break of Structure (BOS)', category: 'ICT_SMC', defaultColor: '#D4AF37' },
  { id: 'smc_choch', label: 'Change of Character (CHoCH)', category: 'ICT_SMC', defaultColor: '#F5D76E' },
  { id: 'rr_tool', label: 'Risk / Reward', category: 'POSITION', defaultColor: '#D4AF37' },
];

export const DEFAULT_GOLDEN_TOOL_STYLE: TradingToolStyleDefaultAdmin = {
  color: '#D4AF37',
  thickness: 2,
  lineStyle: 'solid',
  fillOpacity: 0.14,
  extendLeft: false,
  extendRight: false,
  showLabels: true,
  lockedByDefault: false,
};

export function buildDefaultBuiltInToolConfigs(nowIso: string): Record<string, BuiltInTradingToolConfig> {
  const out: Record<string, BuiltInTradingToolConfig> = {};
  for (const spec of [...CORE_20_DEFAULT_TOOLS, ...EXTRA_INSTITUTIONAL_TOOLS]) {
    out[spec.id] = {
      id: spec.id,
      label: spec.label,
      category: spec.category,
      enabled: true,
      accessTier: 'FREE',
      defaultStyle: {
        ...DEFAULT_GOLDEN_TOOL_STYLE,
        color: spec.defaultColor,
      },
      updatedAt: nowIso,
    };
  }
  return out;
}

export interface CustomToolRenderCommand {
  kind: 'line' | 'rect' | 'circle' | 'text';
  p1?: { time: number; price: number };
  p2?: { time: number; price: number };
  center?: { time: number; price: number };
  edge?: { time: number; price: number };
  point?: { time: number; price: number };
  text?: string;
  color?: string;
  bgColor?: string;
  fillOpacity?: number;
  thickness?: number;
  lineStyle?: DrawingLineStyle;
  extendLeft?: boolean;
  extendRight?: boolean;
  fontSize?: number;
  label?: string;
}

export function runCustomToolRenderSandbox(params: {
  tool: Pick<PublishedCustomToolRuntime, 'compiledJs' | 'defaultStyle' | 'name'>;
  drawing: Pick<ChartDrawing, 'points' | 'color' | 'thickness' | 'lineStyle' | 'fillOpacity' | 'extendLeft' | 'extendRight' | 'showLabel' | 'label'>;
  symbol: string;
  timeframe: string;
  decimals: number;
}): { ok: boolean; commands: CustomToolRenderCommand[]; error?: string } {
  const { tool, drawing, symbol, timeframe, decimals } = params;
  if (!tool.compiledJs || !tool.compiledJs.trim()) {
    return { ok: false, commands: [], error: 'Custom tool not compiled.' };
  }
  try {
    const exportsObj: Record<string, unknown> = {};
    const moduleObj: { exports: Record<string, unknown> } = { exports: exportsObj };

    const runner = new Function(
      'exports',
      'module',
      'window',
      'document',
      'globalThis',
      'self',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'localStorage',
      'sessionStorage',
      'indexedDB',
      `"use strict";\n${tool.compiledJs}\nreturn module.exports && typeof module.exports.renderTool === 'function' ? module.exports.renderTool : exports.renderTool;`
    );

    const renderToolFn = runner(
      exportsObj,
      moduleObj,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined
    );

    if (typeof renderToolFn !== 'function') {
      return { ok: false, commands: [], error: 'Custom tool does not export renderTool(ctx).' };
    }

    const ctx = Object.freeze({
      symbol,
      timeframe,
      decimals,
      points: Object.freeze((drawing.points || []).map((p) => Object.freeze({ time: p.time, price: p.price }))),
      style: Object.freeze({
        color: drawing.color || tool.defaultStyle.color || '#D4AF37',
        thickness: ((drawing.thickness ?? tool.defaultStyle.thickness ?? 2) as 1 | 2 | 3),
        lineStyle: (drawing.lineStyle === 'dashed' || drawing.lineStyle === 'dotted' ? drawing.lineStyle : 'solid') as 'solid' | 'dashed' | 'dotted',
        fillOpacity: drawing.fillOpacity ?? tool.defaultStyle.fillOpacity ?? 0.14,
        extendLeft: Boolean(drawing.extendLeft ?? tool.defaultStyle.extendLeft),
        extendRight: Boolean(drawing.extendRight ?? tool.defaultStyle.extendRight),
        showLabels: drawing.showLabel ?? tool.defaultStyle.showLabels ?? true,
      }),
      label: drawing.label || '',
    });

    const out = renderToolFn(ctx) as { commands?: unknown[] } | null;
    if (!out || typeof out !== 'object' || !Array.isArray(out.commands)) {
      return { ok: false, commands: [], error: 'renderTool(ctx) must return { commands: [...] }.' };
    }

    const sanitized = out.commands
      .slice(0, 64)
      .filter((c): c is CustomToolRenderCommand => Boolean(c && typeof c === 'object' && 'kind' in c));

    return { ok: true, commands: sanitized };
  } catch (err) {
    return {
      ok: false,
      commands: [],
      error: err instanceof Error ? err.message : 'Custom tool execution error.',
    };
  }
}
