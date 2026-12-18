import React from 'react';
import type { Candle } from '../types/trading';
import type {
  IndicatorStyleConfig,
  PublishedCustomIndicatorRuntime,
} from '../types/admin';

export const DEFAULT_GOLDEN_INDICATOR_STYLE: IndicatorStyleConfig = {
  color: '#D4AF37',
  secondaryColor: '#F5D76E',
  lineThickness: 2,
  lineStyle: 'solid',
  opacity: 1,
  backgroundColor: '#D4AF37',
  backgroundOpacity: 0.12,
  showLabels: true,
  labelText: '',
  visible: true,
};

export interface CustomIndicatorSeriesOutput {
  id: string;
  title?: string;
  seriesType: 'line' | 'histogram';
  color?: string;
  lineWidth?: 1 | 2 | 3;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  opacity?: number;
  data: Array<{ time: number; value: number; color?: string }>;
}

export interface CustomIndicatorBandOutput {
  fromTime: number;
  toTime: number;
  high: number;
  low: number;
  color?: string;
  opacity?: number;
  label?: string;
}

export interface CustomIndicatorLabelOutput {
  time: number;
  price: number;
  text: string;
  color?: string;
  position?: 'aboveBar' | 'belowBar' | 'inBar';
}

export interface CustomIndicatorExecutionResult {
  ok: boolean;
  lines: CustomIndicatorSeriesOutput[];
  bands?: CustomIndicatorBandOutput[];
  labels?: CustomIndicatorLabelOutput[];
  priceLines?: Array<{ price: number; title?: string; color?: string; lineStyle?: 'solid' | 'dashed' | 'dotted' }>;
  error?: string;
  durationMs: number;
}

export interface UserCustomIndicatorPref {
  enabled: boolean;
  params: Record<string, number | boolean | string>;
  style: IndicatorStyleConfig;
}

const USER_CUSTOM_INDICATOR_PREFS_KEY = 'ah_user_custom_indicator_prefs_v1';

export function loadAllUserCustomIndicatorPrefs(): Record<string, UserCustomIndicatorPref> {
  try {
    const raw = localStorage.getItem(USER_CUSTOM_INDICATOR_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, UserCustomIndicatorPref>) : {};
  } catch {
    return {};
  }
}

export function getEffectiveCustomIndicatorPref(
  ind: Pick<PublishedCustomIndicatorRuntime, 'id' | 'key' | 'defaultParams' | 'defaultStyle'>,
  prefsMap?: Record<string, UserCustomIndicatorPref>
): UserCustomIndicatorPref {
  const all = prefsMap || loadAllUserCustomIndicatorPrefs();
  const saved = all[ind.key] || all[ind.id];
  const baseStyle: IndicatorStyleConfig = {
    ...DEFAULT_GOLDEN_INDICATOR_STYLE,
    ...(ind.defaultStyle || {}),
  };
  const baseParams = { ...(ind.defaultParams || {}) };
  if (!saved) {
    return {
      enabled: false,
      params: baseParams,
      style: baseStyle,
    };
  }
  return {
    enabled: Boolean(saved.enabled),
    params: { ...baseParams, ...(saved.params || {}) },
    style: { ...baseStyle, ...(saved.style || {}) },
  };
}

export function saveUserCustomIndicatorPref(
  indicatorKey: string,
  pref: UserCustomIndicatorPref
): Record<string, UserCustomIndicatorPref> {
  const all = loadAllUserCustomIndicatorPrefs();
  const next = {
    ...all,
    [indicatorKey]: pref,
  };
  try {
    localStorage.setItem(USER_CUSTOM_INDICATOR_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function resetUserCustomIndicatorPref(
  ind: Pick<PublishedCustomIndicatorRuntime, 'key' | 'defaultParams' | 'defaultStyle'>,
  keepEnabled = true
): Record<string, UserCustomIndicatorPref> {
  return saveUserCustomIndicatorPref(ind.key, {
    enabled: keepEnabled,
    params: { ...(ind.defaultParams || {}) },
    style: { ...DEFAULT_GOLDEN_INDICATOR_STYLE, ...(ind.defaultStyle || {}) },
  });
}

export function colorWithOpacity(hex: string, opacity: number): string {
  const clean = (hex || '#D4AF37').trim();
  const a = Math.max(0, Math.min(1, Number.isFinite(opacity) ? opacity : 1));
  if (!clean.startsWith('#')) return clean;
  const raw = clean.slice(1);
  const full =
    raw.length === 3
      ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
      : raw.length === 6
      ? raw
      : 'D4AF37';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return `rgba(212, 175, 55, ${a})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

const WORKER_BOOTSTRAP_SOURCE = `
"use strict";
// Strip dangerous browser worker capabilities inside sandbox
try { self.fetch = undefined; } catch (e) {}
try { self.XMLHttpRequest = undefined; } catch (e) {}
try { self.WebSocket = undefined; } catch (e) {}
try { self.EventSource = undefined; } catch (e) {}
try { self.importScripts = undefined; } catch (e) {}
try { self.indexedDB = undefined; } catch (e) {}
try { self.caches = undefined; } catch (e) {}
try { self.BroadcastChannel = undefined; } catch (e) {}

function createHelpers() {
  function sma(values, period) {
    var p = Math.max(1, Math.floor(Number(period) || 14));
    var out = new Array(values.length);
    for (var i = 0; i < out.length; i++) out[i] = null;
    var sum = 0;
    for (var i = 0; i < values.length; i++) {
      sum += Number(values[i]) || 0;
      if (i >= p) sum -= Number(values[i - p]) || 0;
      if (i >= p - 1) out[i] = sum / p;
    }
    return out;
  }
  function ema(values, period) {
    var p = Math.max(1, Math.floor(Number(period) || 14));
    var out = new Array(values.length);
    for (var i = 0; i < out.length; i++) out[i] = null;
    if (values.length < p) return out;
    var seed = 0;
    for (var i = 0; i < p; i++) seed += Number(values[i]) || 0;
    var prev = seed / p;
    out[p - 1] = prev;
    var k = 2 / (p + 1);
    for (var i = p; i < values.length; i++) {
      prev = (Number(values[i]) || 0) * k + prev * (1 - k);
      out[i] = prev;
    }
    return out;
  }
  function rsi(values, period) {
    var p = Math.max(2, Math.floor(Number(period) || 14));
    var out = new Array(values.length);
    for (var i = 0; i < out.length; i++) out[i] = null;
    if (values.length <= p) return out;
    var avgGain = 0, avgLoss = 0;
    for (var i = 1; i <= p; i++) {
      var ch = (Number(values[i]) || 0) - (Number(values[i - 1]) || 0);
      if (ch >= 0) avgGain += ch; else avgLoss += Math.abs(ch);
    }
    avgGain /= p; avgLoss /= p;
    out[p] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    for (var i = p + 1; i < values.length; i++) {
      var ch2 = (Number(values[i]) || 0) - (Number(values[i - 1]) || 0);
      var gain = ch2 > 0 ? ch2 : 0;
      var loss = ch2 < 0 ? Math.abs(ch2) : 0;
      avgGain = (avgGain * (p - 1) + gain) / p;
      avgLoss = (avgLoss * (p - 1) + loss) / p;
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
    return out;
  }
  function atr(candles, period) {
    var p = Math.max(2, Math.floor(Number(period) || 14));
    var out = new Array(candles.length);
    for (var i = 0; i < out.length; i++) out[i] = null;
    if (candles.length <= p) return out;
    var trs = new Array(candles.length);
    for (var i = 0; i < candles.length; i++) {
      var c = candles[i];
      if (i === 0) trs[i] = c.high - c.low;
      else {
        var pc = candles[i - 1].close;
        trs[i] = Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
      }
    }
    var sum = 0;
    for (var i = 1; i <= p; i++) sum += trs[i];
    var prev = sum / p;
    out[p] = prev;
    for (var i = p + 1; i < trs.length; i++) {
      prev = (prev * (p - 1) + trs[i]) / p;
      out[i] = prev;
    }
    return out;
  }
  return Object.freeze({ sma: sma, ema: ema, rsi: rsi, atr: atr });
}

var HELPER_API = createHelpers();

self.onmessage = function(evt) {
  var payload = evt.data || {};
  var jobId = payload.jobId;
  var started = Date.now();
  try {
    var exportsObj = {};
    var moduleObj = { exports: exportsObj };
    var candlesFrozen = Object.freeze((payload.candles || []).slice(-1200).map(function(c) {
      return Object.freeze({
        time: Number(c.time),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume || 0)
      });
    }));
    var ctx = Object.freeze({
      symbol: String(payload.symbol || ''),
      timeframe: String(payload.timeframe || ''),
      candles: candlesFrozen,
      params: Object.freeze(Object.assign({}, payload.params || {})),
      style: Object.freeze(Object.assign({}, payload.style || {})),
      helpers: HELPER_API
    });

    // Shadow sensitive globals to undefined inside function scope
    var runner = new Function(
      'exports', 'module',
      'window', 'document', 'globalThis', 'self', 'fetch', 'XMLHttpRequest', 'WebSocket',
      'EventSource', 'importScripts', 'localStorage', 'sessionStorage', 'indexedDB', 'navigator',
      '"use strict";\\n' + String(payload.compiledJs || '') + '\\nreturn exports;'
    );
    var outExports = runner(exportsObj, moduleObj, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined);
    var calcFn = (outExports && typeof outExports.calculate === 'function')
      ? outExports.calculate
      : (moduleObj.exports && typeof moduleObj.exports.calculate === 'function' ? moduleObj.exports.calculate : null);

    if (!calcFn) {
      throw new Error('Indicator does not export calculate(ctx).');
    }

    var result = calcFn(ctx);
    if (!result || typeof result !== 'object' || !Array.isArray(result.lines)) {
      throw new Error('calculate(ctx) must return { lines: [...] }.');
    }

    var cleanLines = result.lines.slice(0, 8).map(function(line, idx) {
      var l = line || {};
      var arr = Array.isArray(l.data) ? l.data.slice(-1500) : [];
      var data = [];
      for (var i = 0; i < arr.length; i++) {
        var pt = arr[i];
        if (pt && Number.isFinite(Number(pt.time)) && Number.isFinite(Number(pt.value))) {
          data.push({
            time: Number(pt.time),
            value: Number(pt.value),
            color: typeof pt.color === 'string' ? pt.color : undefined
          });
        }
      }
      return {
        id: typeof l.id === 'string' && l.id ? l.id : 'line_' + idx,
        title: typeof l.title === 'string' ? l.title.slice(0, 60) : undefined,
        seriesType: l.seriesType === 'histogram' ? 'histogram' : 'line',
        color: typeof l.color === 'string' ? l.color : undefined,
        lineWidth: (l.lineWidth === 1 || l.lineWidth === 2 || l.lineWidth === 3) ? l.lineWidth : undefined,
        lineStyle: (l.lineStyle === 'solid' || l.lineStyle === 'dashed' || l.lineStyle === 'dotted') ? l.lineStyle : undefined,
        opacity: typeof l.opacity === 'number' ? Math.max(0.05, Math.min(1, l.opacity)) : undefined,
        data: data
      };
    });

    var cleanBands = Array.isArray(result.bands) ? result.bands.slice(0, 24) : [];
    var cleanLabels = Array.isArray(result.labels) ? result.labels.slice(0, 40) : [];
    var cleanPriceLines = Array.isArray(result.priceLines) ? result.priceLines.slice(0, 12) : [];

    self.postMessage({
      jobId: jobId,
      ok: true,
      lines: cleanLines,
      bands: cleanBands,
      labels: cleanLabels,
      priceLines: cleanPriceLines,
      durationMs: Date.now() - started
    });
  } catch (err) {
    self.postMessage({
      jobId: jobId,
      ok: false,
      lines: [],
      error: err && err.message ? String(err.message) : String(err || 'Sandbox error'),
      durationMs: Date.now() - started
    });
  }
};
`;

let workerBlobUrl: string | null = null;

function getWorkerBlobUrl(): string {
  if (!workerBlobUrl) {
    const blob = new Blob([WORKER_BOOTSTRAP_SOURCE], { type: 'application/javascript' });
    workerBlobUrl = URL.createObjectURL(blob);
  }
  return workerBlobUrl;
}

export function runCustomIndicatorInWorker(params: {
  compiledJs: string;
  symbol: string;
  timeframe: string;
  candles: Candle[];
  indicatorParams: Record<string, number | boolean | string>;
  style: IndicatorStyleConfig;
  timeoutMs?: number;
}): Promise<CustomIndicatorExecutionResult> {
  const timeoutMs = params.timeoutMs ?? 600;
  if (!params.compiledJs || !params.compiledJs.trim()) {
    return Promise.resolve({
      ok: false,
      lines: [],
      error: 'Indicator is not compiled yet.',
      durationMs: 0,
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    let worker: Worker | null = null;
    const jobId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const cleanup = () => {
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // ignore terminate errors
        }
        worker = null;
      }
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: false,
        lines: [],
        error: `Execution timed out after ${timeoutMs}ms (infinite loop protection).`,
        durationMs: timeoutMs,
      });
    }, timeoutMs);

    try {
      worker = new Worker(getWorkerBlobUrl());
      worker.onmessage = (evt: MessageEvent) => {
        if (settled) return;
        const data = evt.data as CustomIndicatorExecutionResult & { jobId?: string };
        if (data?.jobId !== jobId) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          ok: Boolean(data.ok),
          lines: Array.isArray(data.lines) ? data.lines : [],
          bands: Array.isArray(data.bands) ? data.bands : [],
          labels: Array.isArray(data.labels) ? data.labels : [],
          priceLines: Array.isArray(data.priceLines) ? data.priceLines : [],
          error: data.error,
          durationMs: Number(data.durationMs) || 0,
        });
      };
      worker.onerror = (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          ok: false,
          lines: [],
          error: err.message || 'Worker execution failed.',
          durationMs: 0,
        });
      };
      worker.postMessage({
        jobId,
        compiledJs: params.compiledJs,
        symbol: params.symbol,
        timeframe: params.timeframe,
        candles: params.candles.slice(-1200),
        params: params.indicatorParams,
        style: params.style,
      });
    } catch (err) {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          ok: false,
          lines: [],
          error: err instanceof Error ? err.message : 'Unable to initialize indicator sandbox worker.',
          durationMs: 0,
        });
      }
    }
  });
}

export function instantiateSandboxedReactComponent<P = Record<string, unknown>>(
  compiledUiJs: string
): {
  Component: React.ComponentType<P> | null;
  error?: string;
} {
  if (!compiledUiJs || !compiledUiJs.trim()) {
    return { Component: null, error: 'Compiled React UI code is empty.' };
  }
  try {
    const exportsObj: Record<string, unknown> = {};
    const moduleObj: { exports: Record<string, unknown> } = { exports: exportsObj };
    const fn = new Function(
      'React',
      'exports',
      'module',
      'window',
      'document',
      'globalThis',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'localStorage',
      'sessionStorage',
      'indexedDB',
      `"use strict";\n${compiledUiJs}\nreturn module.exports && module.exports.default ? module.exports.default : exports.default;`
    );
    const Comp = fn(
      React,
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
      undefined
    );
    if (typeof Comp !== 'function') {
      return { Component: null, error: 'TSX did not export a default React component.' };
    }
    return { Component: Comp as React.ComponentType<P> };
  } catch (err) {
    return {
      Component: null,
      error: err instanceof Error ? err.message : 'Failed to load custom React component.',
    };
  }
}
