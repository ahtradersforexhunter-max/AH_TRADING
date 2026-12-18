import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { transformSync } from 'esbuild';
import {
  LanguageVariant,
  SyntaxKind,
  computeLineStarts,
  createScanner,
} from 'typescript/ast';
import type { Candle } from '../src/types/trading.ts';
import type {
  CodeDiagnosticItem,
  IndicatorStyleConfig,
  TradingToolStyleDefaultAdmin,
} from '../src/types/admin.ts';

const FORBIDDEN_IDENTIFIERS = new Set<string>([
  'window',
  'document',
  'globalThis',
  'global',
  'self',
  'top',
  'parent',
  'frames',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'eval',
  'Function',
  'AsyncFunction',
  'GeneratorFunction',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'caches',
  'navigator',
  'location',
  'history',
  'cookieStore',
  'importScripts',
  'require',
  'module',
  'process',
  'Buffer',
  'child_process',
  'fs',
  'net',
  'http',
  'https',
  'vm',
  'firebase',
  'firestore',
  'getAuth',
  'initializeApp',
  'alert',
  'confirm',
  'prompt',
  'open',
  'postMessage',
  'Reflect',
  'Proxy',
  '__proto__',
  'constructor',
]);

const FORBIDDEN_PROPERTY_NAMES = new Set<string>([
  'cookie',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  '__proto__',
  'constructor',
  'prototype',
  'eval',
  'Function',
  'importScripts',
  'firebase',
  'auth',
  'accessToken',
  'idToken',
]);

const AMBIENT_INDICATOR_ENV_DTS = `
declare interface Array<T> {
  readonly length: number;
  [n: number]: T;
  push(...items: T[]): number;
  pop(): T | undefined;
  slice(start?: number, end?: number): T[];
  map<U>(callbackfn: (value: T, index: number, array: T[]) => U): U[];
  filter(predicate: (value: T, index: number, array: T[]) => boolean): T[];
  reduce<U>(callbackfn: (previousValue: U, currentValue: T, currentIndex: number, array: T[]) => U, initialValue: U): U;
  forEach(callbackfn: (value: T, index: number, array: T[]) => void): void;
  find(predicate: (value: T, index: number, array: T[]) => boolean): T | undefined;
  some(predicate: (value: T, index: number, array: T[]) => boolean): boolean;
  every(predicate: (value: T, index: number, array: T[]) => boolean): boolean;
  join(separator?: string): string;
  reverse(): T[];
  sort(compareFn?: (a: T, b: T) => number): T[];
  includes(searchElement: T): boolean;
}
declare interface ReadonlyArray<T> {
  readonly length: number;
  readonly [n: number]: T;
  slice(start?: number, end?: number): T[];
  map<U>(callbackfn: (value: T, index: number, array: readonly T[]) => U): U[];
  filter(predicate: (value: T, index: number, array: readonly T[]) => boolean): T[];
  forEach(callbackfn: (value: T, index: number, array: readonly T[]) => void): void;
  find(predicate: (value: T, index: number, array: readonly T[]) => boolean): T | undefined;
}
declare interface String {
  readonly length: number;
  trim(): string;
  toUpperCase(): string;
  toLowerCase(): string;
  slice(start?: number, end?: number): string;
  includes(searchString: string): boolean;
  split(separator: string): string[];
}
declare interface Number {
  toFixed(fractionDigits?: number): string;
}
declare interface Boolean {}
declare interface Object {}
declare interface Function {}
declare interface CallableFunction extends Function {}
declare interface NewableFunction extends Function {}
declare interface IArguments {}
declare interface TemplateStringsArray extends ReadonlyArray<string> {
  readonly raw: ReadonlyArray<string>;
}
declare interface RegExp { test(string: string): boolean; }
declare type Record<K extends string | number | symbol, T> = { [P in K]: T };
declare type Partial<T> = { [P in keyof T]?: T[P] };
declare const Math: {
  readonly PI: number;
  abs(x: number): number;
  max(...values: number[]): number;
  min(...values: number[]): number;
  round(x: number): number;
  floor(x: number): number;
  ceil(x: number): number;
  sqrt(x: number): number;
  pow(x: number, y: number): number;
  log(x: number): number;
  exp(x: number): number;
  sin(x: number): number;
  cos(x: number): number;
  atan2(y: number, x: number): number;
  sign(x: number): number;
};
declare const Number: {
  (value?: unknown): number;
  isFinite(number: unknown): boolean;
  isNaN(number: unknown): boolean;
  parseFloat(string: string): number;
  parseInt(string: string, radix?: number): number;
};
declare const String: (value?: unknown) => string;
declare const Boolean: (value?: unknown) => boolean;
declare const Array: {
  isArray(arg: unknown): arg is unknown[];
  from<T>(iterable: ReadonlyArray<T>): T[];
};
declare const Object: {
  keys(o: object): string[];
  values<T>(o: Record<string, T>): T[];
  entries<T>(o: Record<string, T>): [string, T][];
};
declare const JSON: {
  stringify(value: unknown): string;
  parse(text: string): unknown;
};
declare function isNaN(number: number): boolean;
declare function isFinite(number: number): boolean;

declare interface Candle {
  readonly time: number;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly volume: number;
}

declare interface IndicatorStyleConfig {
  readonly color: string;
  readonly secondaryColor?: string;
  readonly lineThickness: 1 | 2 | 3;
  readonly lineStyle: 'solid' | 'dashed' | 'dotted';
  readonly opacity: number;
  readonly backgroundColor: string;
  readonly backgroundOpacity: number;
  readonly showLabels: boolean;
  readonly labelText: string;
  readonly visible: boolean;
}

declare interface IndicatorContext {
  readonly symbol: string;
  readonly timeframe: string;
  readonly candles: ReadonlyArray<Candle>;
  readonly params: Record<string, number | boolean | string>;
  readonly style: IndicatorStyleConfig;
  readonly helpers: {
    sma(values: ReadonlyArray<number>, period: number): Array<number | null>;
    ema(values: ReadonlyArray<number>, period: number): Array<number | null>;
    rsi(values: ReadonlyArray<number>, period?: number): Array<number | null>;
    atr(candles: ReadonlyArray<Candle>, period?: number): Array<number | null>;
  };
}

declare interface IndicatorSeriesPoint {
  time: number;
  value: number;
  color?: string;
}

declare interface IndicatorSeriesOutput {
  id: string;
  title?: string;
  seriesType: 'line' | 'histogram';
  color?: string;
  lineWidth?: 1 | 2 | 3;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  opacity?: number;
  data: IndicatorSeriesPoint[];
}

declare interface IndicatorBandOutput {
  fromTime: number;
  toTime: number;
  high: number;
  low: number;
  color?: string;
  opacity?: number;
  label?: string;
}

declare interface IndicatorLabelOutput {
  time: number;
  price: number;
  text: string;
  color?: string;
  position?: 'aboveBar' | 'belowBar' | 'inBar';
}

declare interface IndicatorOutput {
  lines: IndicatorSeriesOutput[];
  bands?: IndicatorBandOutput[];
  labels?: IndicatorLabelOutput[];
  priceLines?: Array<{ price: number; title?: string; color?: string; lineStyle?: 'solid' | 'dashed' | 'dotted' }>;
}

declare interface ToolPoint {
  readonly time: number;
  readonly price: number;
  readonly x?: number;
  readonly y?: number;
}

declare interface DrawingToolStyleInput {
  readonly color: string;
  readonly thickness: 1 | 2 | 3;
  readonly lineStyle: 'solid' | 'dashed' | 'dotted';
  readonly fillOpacity: number;
  readonly extendLeft: boolean;
  readonly extendRight: boolean;
  readonly showLabels: boolean;
}

declare interface DrawingToolContext {
  readonly symbol: string;
  readonly timeframe: string;
  readonly decimals: number;
  readonly points: ReadonlyArray<ToolPoint>;
  readonly style: DrawingToolStyleInput;
  readonly label?: string;
}

declare type DrawingRenderCommand =
  | { kind: 'line'; p1: ToolPoint; p2: ToolPoint; color?: string; thickness?: number; lineStyle?: 'solid' | 'dashed' | 'dotted'; extendLeft?: boolean; extendRight?: boolean }
  | { kind: 'rect'; p1: ToolPoint; p2: ToolPoint; color?: string; fillOpacity?: number; thickness?: number; lineStyle?: 'solid' | 'dashed' | 'dotted'; label?: string }
  | { kind: 'circle'; center: ToolPoint; edge: ToolPoint; color?: string; fillOpacity?: number; thickness?: number; lineStyle?: 'solid' | 'dashed' | 'dotted' }
  | { kind: 'text'; point: ToolPoint; text: string; color?: string; bgColor?: string; fontSize?: number };

declare interface DrawingToolOutput {
  commands: DrawingRenderCommand[];
}

declare interface SandboxChangeEvent {
  readonly target: {
    readonly value: string;
    readonly checked: boolean;
  };
  preventDefault(): void;
  stopPropagation(): void;
}

declare interface SandboxHtmlAttributes {
  key?: string | number;
  className?: string;
  id?: string;
  title?: string;
  type?: string;
  value?: string | number;
  defaultValue?: string | number;
  checked?: boolean;
  placeholder?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  disabled?: boolean;
  readOnly?: boolean;
  children?: unknown;
  onClick?: (e?: SandboxChangeEvent) => void;
  onChange?: (e: SandboxChangeEvent) => void;
  onInput?: (e: SandboxChangeEvent) => void;
  [prop: string]: unknown;
}

declare namespace JSX {
  type Element = unknown;
  interface IntrinsicElements {
    [elemName: string]: SandboxHtmlAttributes;
  }
}

declare const React: {
  createElement(type: unknown, props: Record<string, unknown> | null, ...children: unknown[]): unknown;
  Fragment: unknown;
};

declare interface IndicatorPanelProps {
  name: string;
  params: Record<string, number | boolean | string>;
  style: IndicatorStyleConfig;
  onChangeParam: (key: string, value: number | boolean | string) => void;
  onChangeStyle: (patch: Partial<IndicatorStyleConfig>) => void;
  onReset: () => void;
}

declare interface ToolPanelProps {
  name: string;
  style: DrawingToolStyleInput;
  label: string;
  onChangeStyle: (patch: Partial<DrawingToolStyleInput>) => void;
  onChangeLabel: (label: string) => void;
  onReset: () => void;
}
`;

export const DEFAULT_CUSTOM_INDICATOR_TS = `export function calculate(ctx: IndicatorContext): IndicatorOutput {
  const { candles, params, style, helpers } = ctx;
  if (!candles || candles.length === 0) {
    return { lines: [] };
  }

  const fastPeriod = Math.max(2, Math.min(200, Number(params.fastPeriod ?? 14)));
  const slowPeriod = Math.max(3, Math.min(500, Number(params.slowPeriod ?? 34)));
  const closes = candles.map((c) => c.close);

  const fastEma = helpers.ema(closes, fastPeriod);
  const slowEma = helpers.ema(closes, slowPeriod);

  const fastData: IndicatorSeriesPoint[] = [];
  const slowData: IndicatorSeriesPoint[] = [];

  for (let i = 0; i < candles.length; i++) {
    const f = fastEma[i];
    const s = slowEma[i];
    if (f !== null && Number.isFinite(f)) {
      fastData.push({ time: candles[i].time, value: f });
    }
    if (s !== null && Number.isFinite(s)) {
      slowData.push({ time: candles[i].time, value: s });
    }
  }

  const last = candles[candles.length - 1];
  const lastFast = fastEma[candles.length - 1];
  const lastSlow = slowEma[candles.length - 1];
  const bull = lastFast !== null && lastSlow !== null && lastFast >= lastSlow;

  return {
    lines: [
      {
        id: 'fast_gold_ribbon',
        title: style.labelText || \`Gold Fast EMA (\${fastPeriod})\`,
        seriesType: 'line' as const,
        color: style.color || '#D4AF37',
        lineWidth: style.lineThickness || 2,
        lineStyle: style.lineStyle || 'solid',
        opacity: style.opacity ?? 1,
        data: fastData,
      },
      {
        id: 'slow_gold_ribbon',
        title: \`Gold Slow EMA (\${slowPeriod})\`,
        seriesType: 'line' as const,
        color: style.secondaryColor || '#F5D76E',
        lineWidth: 1,
        lineStyle: 'dashed' as const,
        opacity: Math.max(0.4, (style.opacity ?? 1) * 0.85),
        data: slowData,
      },
    ],
    labels: style.showLabels && lastFast !== null
      ? [
          {
            time: last.time,
            price: lastFast,
            text: bull ? 'AH BULL RIBBON' : 'AH BEAR RIBBON',
            color: style.color || '#D4AF37',
            position: bull ? ('belowBar' as const) : ('aboveBar' as const),
          },
        ]
      : [],
  };
}
`;

export const DEFAULT_CUSTOM_INDICATOR_TSX = `export default function IndicatorSettingsCard(props: IndicatorPanelProps) {
  const { name, params, style, onChangeParam, onChangeStyle, onReset } = props;
  const fastPeriod = Number(params.fastPeriod ?? 14);
  const slowPeriod = Number(params.slowPeriod ?? 34);

  return (
    <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between border-b border-[#302719] pb-1.5">
        <span className="font-mono font-semibold text-[#F5D76E]">{name}</span>
        <button
          type="button"
          onClick={onReset}
          className="px-2 py-0.5 rounded border border-[#D4AF37]/50 text-[10px] font-mono text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#050505]"
        >
          Reset
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block text-[10px] font-mono text-[#A6A6A6]">Fast EMA</span>
          <input
            type="number"
            min={2}
            max={200}
            value={fastPeriod}
            onChange={(e) => onChangeParam('fastPeriod', Number(e.target.value) || 14)}
            className="w-full h-7 px-2 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5D76E]"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-mono text-[#A6A6A6]">Slow EMA</span>
          <input
            type="number"
            min={3}
            max={500}
            value={slowPeriod}
            onChange={(e) => onChangeParam('slowPeriod', Number(e.target.value) || 34)}
            className="w-full h-7 px-2 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5D76E]"
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[10px] font-mono text-[#A6A6A6]">Golden Accent</span>
        <input
          type="color"
          value={style.color || '#D4AF37'}
          onChange={(e) => onChangeStyle({ color: e.target.value })}
          className="w-7 h-6 rounded border border-[#302719] bg-[#050505]"
        />
      </div>
    </div>
  );
}
`;

export const DEFAULT_CUSTOM_TOOL_TS = `export function renderTool(ctx: DrawingToolContext): DrawingToolOutput {
  const { points, style, decimals, label } = ctx;
  if (!points || points.length < 2) {
    return { commands: [] };
  }

  const p1 = points[0];
  const p2 = points[1];
  const midPrice = (p1.price + p2.price) / 2;
  const midTime = Math.round((p1.time + p2.time) / 2);
  const diff = Math.abs(p2.price - p1.price);

  return {
    commands: [
      {
        kind: 'rect' as const,
        p1,
        p2,
        color: style.color || '#D4AF37',
        fillOpacity: style.fillOpacity ?? 0.14,
        thickness: style.thickness || 2,
        lineStyle: style.lineStyle || 'solid',
        label: label || \`AH Zone Δ \${diff.toFixed(decimals)}\`,
      },
      {
        kind: 'line' as const,
        p1: { time: p1.time, price: midPrice },
        p2: { time: p2.time, price: midPrice },
        color: '#F5D76E',
        thickness: 1,
        lineStyle: 'dashed' as const,
        extendLeft: style.extendLeft,
        extendRight: style.extendRight,
      },
      ...(style.showLabels
        ? [
            {
              kind: 'text' as const,
              point: { time: midTime, price: midPrice },
              text: \`EQ \${midPrice.toFixed(decimals)}\`,
              color: '#F5D76E',
              bgColor: '#0D0D0D',
              fontSize: 10,
            },
          ]
        : []),
    ],
  };
}
`;

export const DEFAULT_CUSTOM_TOOL_TSX = `export default function CustomToolInspector(props: ToolPanelProps) {
  const { name, style, label, onChangeStyle, onChangeLabel, onReset } = props;

  return (
    <div className="rounded-lg border border-[#302719] bg-[#0D0D0D] p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between border-b border-[#302719] pb-1">
        <span className="font-mono font-semibold text-[#F5D76E]">{name}</span>
        <button
          type="button"
          onClick={onReset}
          className="px-2 py-0.5 rounded border border-[#D4AF37]/50 text-[10px] font-mono text-[#D4AF37]"
        >
          Reset
        </button>
      </div>
      <input
        type="text"
        value={label}
        onChange={(e) => onChangeLabel(e.target.value)}
        placeholder="Tool Label..."
        className="w-full h-7 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono text-[#A6A6A6]">Line Thickness</span>
        <div className="flex gap-1">
          {[1, 2, 3].map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onChangeStyle({ thickness: w as 1 | 2 | 3 })}
              className="px-2 py-0.5 rounded border border-[#302719] text-[10px] font-mono text-[#F5D76E]"
            >
              {w}px
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
`;

function offsetToLineCol(lineStarts: number[], offset: number): { line: number; column: number } {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid] <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const idx = Math.max(0, high);
  return {
    line: idx + 1,
    column: offset - lineStarts[idx] + 1,
  };
}

function scanSourceSecurityTokens(
  sourceText: string,
  fileName: string,
  sourceTag: 'ts' | 'tsx'
): CodeDiagnosticItem[] {
  const issues: CodeDiagnosticItem[] = [];
  const lineStarts = computeLineStarts(sourceText);
  const scanner = createScanner(
    true,
    sourceTag === 'tsx' ? LanguageVariant.JSX : LanguageVariant.Standard,
    sourceText
  );

  const pushIssue = (offset: number, message: string) => {
    const pos = offsetToLineCol(lineStarts, offset);
    issues.push({
      source: 'security',
      file: fileName,
      severity: 'error',
      line: pos.line,
      column: pos.column,
      message: `[${sourceTag.toUpperCase()} Security] ${message}`,
      code: 'SEC_POLICY',
    });
  };

  let prevTok = SyntaxKind.Unknown;
  let prevPrevTok = SyntaxKind.Unknown;
  let braceDepth = 0;
  let tok = scanner.scan();

  while (tok !== SyntaxKind.EndOfFile) {
    const tokenText = scanner.getTokenText();
    const tokenStart = scanner.getTokenStart();

    if (tok === SyntaxKind.OpenBraceToken) braceDepth++;
    if (tok === SyntaxKind.CloseBraceToken) braceDepth = Math.max(0, braceDepth - 1);

    if (tok === SyntaxKind.ImportKeyword) {
      // Allow TS type-only or block import declarations / dynamic import()
      pushIssue(tokenStart, 'External imports and dynamic import() are forbidden in sandbox.');
    } else if (tok === SyntaxKind.DebuggerKeyword) {
      pushIssue(tokenStart, 'debugger statement is forbidden.');
    } else if (tok === SyntaxKind.Identifier) {
      const afterDot = prevTok === SyntaxKind.DotToken || prevTok === SyntaxKind.QuestionDotToken;
      if (afterDot) {
        if (FORBIDDEN_PROPERTY_NAMES.has(tokenText)) {
          pushIssue(tokenStart, `Access to restricted property "${tokenText}" is blocked.`);
        }
      } else if (FORBIDDEN_IDENTIFIERS.has(tokenText)) {
        // Look ahead one token to see if it's purely an object literal key (`{ fetch: ... }`) or property/type signature (`fetch: ...;`)
        const nextTok = scanner.lookAhead(() => scanner.scan());
        const isPropDeclOrKey =
          (prevTok === SyntaxKind.OpenBraceToken || prevTok === SyntaxKind.CommaToken || prevTok === SyntaxKind.SemicolonToken) &&
          (nextTok === SyntaxKind.ColonToken || nextTok === SyntaxKind.QuestionToken);
        const isJsxTagProp = prevPrevTok === SyntaxKind.LessThanToken && nextTok === SyntaxKind.EqualsToken;
        if (!isPropDeclOrKey && !isJsxTagProp) {
          pushIssue(tokenStart, `Use of restricted identifier "${tokenText}" is blocked in sandbox.`);
        }
      }
    } else if (tok === SyntaxKind.StringLiteral) {
      if (prevTok === SyntaxKind.OpenBracketToken) {
        const keyName = scanner.getTokenValue();
        if (FORBIDDEN_IDENTIFIERS.has(keyName) || FORBIDDEN_PROPERTY_NAMES.has(keyName)) {
          pushIssue(tokenStart, `Bracket access to restricted key "${keyName}" is blocked.`);
        }
      }
    }

    prevPrevTok = prevTok;
    prevTok = tok;
    tok = scanner.scan();
  }

  return issues;
}

const TSC_BIN_PATH = path.resolve(process.cwd(), 'node_modules', '.bin', 'tsc');

function runStrictTypeCheckWithTsc(params: {
  fileName: string;
  sourceText: string;
  sourceTag: 'ts' | 'tsx';
  expectedExport?: string;
}): CodeDiagnosticItem[] {
  const { fileName, sourceText, sourceTag, expectedExport } = params;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-tsc-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'ah_sandbox_env.d.ts'), AMBIENT_INDICATOR_ENV_DTS, 'utf8');
    fs.writeFileSync(path.join(tmpDir, fileName), sourceText, 'utf8');

    const filesList = ['ah_sandbox_env.d.ts', fileName];
    const moduleStem = fileName.replace(/\.(ts|tsx)$/i, '');
    if (expectedExport === 'calculate') {
      fs.writeFileSync(
        path.join(tmpDir, 'contract_check.ts'),
        `import { calculate } from './${moduleStem}';\nconst __contractCheck: (ctx: IndicatorContext) => IndicatorOutput = calculate;\n`,
        'utf8'
      );
      filesList.push('contract_check.ts');
    } else if (expectedExport === 'renderTool') {
      fs.writeFileSync(
        path.join(tmpDir, 'contract_check.ts'),
        `import { renderTool } from './${moduleStem}';\nconst __contractCheck: (ctx: DrawingToolContext) => DrawingToolOutput = renderTool;\n`,
        'utf8'
      );
      filesList.push('contract_check.ts');
    }

    fs.writeFileSync(
      path.join(tmpDir, 'tsconfig.json'),
      JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2020',
            module: 'CommonJS',
            jsx: 'react',
            noLib: true,
            strict: true,
            noImplicitAny: true,
            strictNullChecks: true,
            noEmit: true,
            skipLibCheck: true,
          },
          files: filesList,
        },
        null,
        2
      ),
      'utf8'
    );

    execFileSync(TSC_BIN_PATH, ['-p', path.join(tmpDir, 'tsconfig.json'), '--pretty', 'false'], {
      cwd: tmpDir,
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return [];
  } catch (err: unknown) {
    const execErr = err as { stdout?: string | Buffer; stderr?: string | Buffer; message?: string };
    const output = `${String(execErr.stdout || '')}\n${String(execErr.stderr || '')}`.trim();
    const diags: CodeDiagnosticItem[] = [];
    const lines = output.split(/\r?\n/).filter(Boolean);
    const pattern = /^(.+?)\((\d+),(\d+)\):\s+(error|warning)\s+(TS\d+):\s+(.+)$/;

    for (const ln of lines) {
      const m = ln.match(pattern);
      if (!m) continue;
      const reportedFile = path.basename(m[1]);
      if (reportedFile !== fileName && reportedFile !== 'contract_check.ts') continue;
      diags.push({
        source: sourceTag,
        file: fileName,
        severity: m[4] === 'warning' ? 'warning' : 'error',
        line: reportedFile === 'contract_check.ts' ? 1 : Number(m[2]),
        column: reportedFile === 'contract_check.ts' ? 1 : Number(m[3]),
        code: m[5],
        message: reportedFile === 'contract_check.ts' ? `Contract signature mismatch: ${m[6]}` : m[6],
      });
    }

    if (diags.length === 0 && output) {
      diags.push({
        source: sourceTag,
        file: fileName,
        severity: 'error',
        line: 1,
        column: 1,
        message: output.slice(0, 400),
      });
    }
    return diags;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}

function compileSingleSource(params: {
  fileName: string;
  sourceText: string;
  sourceTag: 'ts' | 'tsx';
  expectedExport?: string;
}): {
  ok: boolean;
  compiledJs: string;
  diagnostics: CodeDiagnosticItem[];
  securityIssues: string[];
} {
  const { fileName, sourceText, sourceTag, expectedExport } = params;
  const trimmed = (sourceText || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      compiledJs: '',
      diagnostics: [
        {
          source: sourceTag,
          file: fileName,
          severity: 'error',
          line: 1,
          column: 1,
          message: `${sourceTag.toUpperCase()} source code cannot be empty.`,
        },
      ],
      securityIssues: [],
    };
  }

  if (trimmed.length > 64_000) {
    return {
      ok: false,
      compiledJs: '',
      diagnostics: [
        {
          source: 'security',
          file: fileName,
          severity: 'error',
          message: `${sourceTag.toUpperCase()} source exceeds 64KB sandbox size limit.`,
        },
      ],
      securityIssues: ['Source exceeds 64KB size limit.'],
    };
  }

  // 1. AST/token-level security validation
  const securityDiags = scanSourceSecurityTokens(trimmed, fileName, sourceTag);
  const diagnostics: CodeDiagnosticItem[] = [...securityDiags];

  // 2. Strict TypeScript compiler type check (tsc --noEmit)
  const tscDiags = runStrictTypeCheckWithTsc({ fileName, sourceText: trimmed, sourceTag, expectedExport });
  diagnostics.push(...tscDiags);

  if (diagnostics.some((d) => d.severity === 'error')) {
    return {
      ok: false,
      compiledJs: '',
      diagnostics,
      securityIssues: securityDiags.map((s) => s.message),
    };
  }

  // 3. Emit CommonJS ES2020 JavaScript via esbuild
  let emittedJs = '';
  try {
    const transformed = transformSync(trimmed, {
      loader: sourceTag === 'tsx' ? 'tsx' : 'ts',
      format: 'cjs',
      target: 'es2020',
      jsx: 'transform',
      jsxFactory: 'React.createElement',
      jsxFragment: 'React.Fragment',
      sourcefile: fileName,
    });
    emittedJs = transformed.code || '';
  } catch (err: unknown) {
    const e = err as { errors?: Array<{ text: string; location?: { line: number; column: number } }>; message?: string };
    if (Array.isArray(e.errors) && e.errors.length > 0) {
      for (const item of e.errors) {
        diagnostics.push({
          source: sourceTag,
          file: fileName,
          severity: 'error',
          line: item.location?.line,
          column: item.location?.column ? item.location.column + 1 : undefined,
          message: item.text,
        });
      }
    } else {
      diagnostics.push({
        source: sourceTag,
        file: fileName,
        severity: 'error',
        line: 1,
        column: 1,
        message: e.message || 'TypeScript emit failed.',
      });
    }
    return {
      ok: false,
      compiledJs: '',
      diagnostics,
      securityIssues: securityDiags.map((s) => s.message),
    };
  }

  if (!emittedJs.trim()) {
    return {
      ok: false,
      compiledJs: '',
      diagnostics: [{ source: sourceTag, file: fileName, severity: 'error', message: 'TypeScript emit produced empty output.' }],
      securityIssues: securityDiags.map((s) => s.message),
    };
  }

  // 4. Verify expected export inside a minimal frozen VM context
  if (expectedExport) {
    try {
      const exportsObj: Record<string, unknown> = {};
      const moduleObj: { exports: Record<string, unknown> } = { exports: exportsObj };
      const reactStub = {
        createElement: () => null,
        Fragment: 'Fragment',
      };
      const vmCtx = vm.createContext({
        exports: exportsObj,
        module: moduleObj,
        React: reactStub,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        JSON,
      });
      vm.runInContext(emittedJs, vmCtx, { timeout: 150 });
      const resolvedExports = moduleObj.exports || exportsObj;
      const candidate = resolvedExports[expectedExport];
      if (typeof candidate !== 'function') {
        diagnostics.push({
          source: sourceTag,
          file: fileName,
          severity: 'error',
          line: 1,
          column: 1,
          message:
            expectedExport === 'default'
              ? 'React file (.tsx) must export a default component function (export default function ...).'
              : `TypeScript file (.ts) must export function "${expectedExport}(ctx)".`,
        });
        return {
          ok: false,
          compiledJs: '',
          diagnostics,
          securityIssues: securityDiags.map((s) => s.message),
        };
      }
    } catch (err: unknown) {
      diagnostics.push({
        source: sourceTag,
        file: fileName,
        severity: 'error',
        line: 1,
        column: 1,
        message: `Top-level sandbox initialization failed: ${err instanceof Error ? err.message : String(err)}`,
      });
      return {
        ok: false,
        compiledJs: '',
        diagnostics,
        securityIssues: securityDiags.map((s) => s.message),
      };
    }
  }

  return {
    ok: true,
    compiledJs: emittedJs,
    diagnostics,
    securityIssues: [],
  };
}

export function compileCustomIndicatorBundle(params: {
  tsSource: string;
  reactSource: string;
}): {
  ok: boolean;
  compiledJs: string;
  compiledUiJs: string;
  diagnostics: CodeDiagnosticItem[];
  securityIssues: string[];
} {
  const tsRes = compileSingleSource({
    fileName: 'custom_indicator.ts',
    sourceText: params.tsSource,
    sourceTag: 'ts',
    expectedExport: 'calculate',
  });
  const tsxRes = compileSingleSource({
    fileName: 'custom_indicator_ui.tsx',
    sourceText: params.reactSource,
    sourceTag: 'tsx',
    expectedExport: 'default',
  });

  const diagnostics = [...tsRes.diagnostics, ...tsxRes.diagnostics];
  const securityIssues = [...tsRes.securityIssues, ...tsxRes.securityIssues];
  const ok = tsRes.ok && tsxRes.ok && diagnostics.every((d) => d.severity !== 'error');

  return {
    ok,
    compiledJs: ok ? tsRes.compiledJs : '',
    compiledUiJs: ok ? tsxRes.compiledJs : '',
    diagnostics,
    securityIssues,
  };
}

export function compileCustomToolBundle(params: {
  tsSource: string;
  reactSource: string;
}): {
  ok: boolean;
  compiledJs: string;
  compiledUiJs: string;
  diagnostics: CodeDiagnosticItem[];
  securityIssues: string[];
} {
  const tsRes = compileSingleSource({
    fileName: 'custom_tool.ts',
    sourceText: params.tsSource,
    sourceTag: 'ts',
    expectedExport: 'renderTool',
  });
  const tsxRes = compileSingleSource({
    fileName: 'custom_tool_ui.tsx',
    sourceText: params.reactSource,
    sourceTag: 'tsx',
    expectedExport: 'default',
  });

  const diagnostics = [...tsRes.diagnostics, ...tsxRes.diagnostics];
  const securityIssues = [...tsRes.securityIssues, ...tsxRes.securityIssues];
  const ok = tsRes.ok && tsxRes.ok && diagnostics.every((d) => d.severity !== 'error');

  return {
    ok,
    compiledJs: ok ? tsRes.compiledJs : '',
    compiledUiJs: ok ? tsxRes.compiledJs : '',
    diagnostics,
    securityIssues,
  };
}

function createIndicatorMathHelpers() {
  const sma = (values: number[], period: number): Array<number | null> => {
    const p = Math.max(1, Math.floor(period));
    const out: Array<number | null> = new Array(values.length).fill(null);
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= p) sum -= values[i - p];
      if (i >= p - 1) out[i] = sum / p;
    }
    return out;
  };
  const ema = (values: number[], period: number): Array<number | null> => {
    const p = Math.max(1, Math.floor(period));
    const out: Array<number | null> = new Array(values.length).fill(null);
    if (values.length < p) return out;
    let seed = 0;
    for (let i = 0; i < p; i++) seed += values[i];
    let prev = seed / p;
    out[p - 1] = prev;
    const k = 2 / (p + 1);
    for (let i = p; i < values.length; i++) {
      prev = values[i] * k + prev * (1 - k);
      out[i] = prev;
    }
    return out;
  };
  const rsi = (values: number[], period = 14): Array<number | null> => {
    const p = Math.max(2, Math.floor(period));
    const out: Array<number | null> = new Array(values.length).fill(null);
    if (values.length <= p) return out;
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i <= p; i++) {
      const ch = values[i] - values[i - 1];
      if (ch >= 0) avgGain += ch;
      else avgLoss += Math.abs(ch);
    }
    avgGain /= p;
    avgLoss /= p;
    out[p] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    for (let i = p + 1; i < values.length; i++) {
      const ch = values[i] - values[i - 1];
      const gain = ch > 0 ? ch : 0;
      const loss = ch < 0 ? Math.abs(ch) : 0;
      avgGain = (avgGain * (p - 1) + gain) / p;
      avgLoss = (avgLoss * (p - 1) + loss) / p;
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
    return out;
  };
  const atr = (candles: Candle[], period = 14): Array<number | null> => {
    const p = Math.max(2, Math.floor(period));
    const out: Array<number | null> = new Array(candles.length).fill(null);
    if (candles.length <= p) return out;
    const trs: number[] = candles.map((c, idx) => {
      if (idx === 0) return c.high - c.low;
      const prevClose = candles[idx - 1].close;
      return Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
    });
    let sum = 0;
    for (let i = 1; i <= p; i++) sum += trs[i];
    let prev = sum / p;
    out[p] = prev;
    for (let i = p + 1; i < trs.length; i++) {
      prev = (prev * (p - 1) + trs[i]) / p;
      out[i] = prev;
    }
    return out;
  };
  return { sma, ema, rsi, atr };
}

export function testCompiledIndicatorInSandbox(params: {
  compiledJs: string;
  symbol: string;
  timeframe: string;
  candles: Candle[];
  indicatorParams: Record<string, number | boolean | string>;
  style: IndicatorStyleConfig;
}): {
  ok: boolean;
  durationMs: number;
  output?: {
    lines: Array<{
      id: string;
      title?: string;
      seriesType: 'line' | 'histogram';
      color?: string;
      lineWidth?: 1 | 2 | 3;
      lineStyle?: 'solid' | 'dashed' | 'dotted';
      opacity?: number;
      data: Array<{ time: number; value: number; color?: string }>;
    }>;
    labels?: Array<{ time: number; price: number; text: string; color?: string; position?: string }>;
    priceLines?: Array<{ price: number; title?: string; color?: string; lineStyle?: string }>;
  };
  error?: string;
} {
  const startedAt = Date.now();
  try {
    const exportsObj: Record<string, unknown> = {};
    const frozenCandles = Object.freeze(
      params.candles.slice(-1000).map((c) => Object.freeze({ ...c }))
    );
    const contextPayload = Object.freeze({
      symbol: params.symbol,
      timeframe: params.timeframe,
      candles: frozenCandles,
      params: Object.freeze({ ...params.indicatorParams }),
      style: Object.freeze({ ...params.style }),
      helpers: Object.freeze(createIndicatorMathHelpers()),
    });

    const sandboxGlobals: Record<string, unknown> = {
      exports: exportsObj,
      module: { exports: exportsObj },
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      JSON,
      isNaN,
      isFinite,
      __ctx: contextPayload,
    };

    const vmContext = vm.createContext(sandboxGlobals);
    const runnerScript = `
      "use strict";
      ${params.compiledJs}
      var __fn = (module && module.exports && typeof module.exports.calculate === "function")
        ? module.exports.calculate
        : (typeof exports.calculate === "function" ? exports.calculate : null);
      if (typeof __fn !== "function") {
        throw new Error("Compiled code does not export calculate(ctx).");
      }
      __fn(__ctx);
    `;
    const rawOutput = vm.runInContext(runnerScript, vmContext, {
      timeout: 300,
      filename: 'custom_indicator_sandbox.js',
    }) as {
      lines?: unknown[];
      labels?: unknown[];
      priceLines?: unknown[];
    } | null;

    const durationMs = Date.now() - startedAt;
    if (!rawOutput || typeof rawOutput !== 'object' || !Array.isArray(rawOutput.lines)) {
      return {
        ok: false,
        durationMs,
        error: 'calculate(ctx) must return { lines: [...] }.',
      };
    }

    const lines = rawOutput.lines.slice(0, 8).map((rawLine, idx) => {
      const l = (rawLine || {}) as Record<string, unknown>;
      const dataArr = Array.isArray(l.data) ? l.data : [];
      const sanitizedData = dataArr
        .slice(-1500)
        .map((pt) => {
          const p = (pt || {}) as Record<string, unknown>;
          return {
            time: Number(p.time),
            value: Number(p.value),
            ...(typeof p.color === 'string' ? { color: p.color } : {}),
          };
        })
        .filter((pt) => Number.isFinite(pt.time) && Number.isFinite(pt.value));

      return {
        id: typeof l.id === 'string' && l.id.trim() ? l.id.trim() : `line_${idx}`,
        title: typeof l.title === 'string' ? l.title.slice(0, 60) : undefined,
        seriesType: (l.seriesType === 'histogram' ? 'histogram' : 'line') as 'line' | 'histogram',
        color: typeof l.color === 'string' ? l.color : undefined,
        lineWidth: ([1, 2, 3].includes(Number(l.lineWidth)) ? Number(l.lineWidth) : undefined) as 1 | 2 | 3 | undefined,
        lineStyle: (['solid', 'dashed', 'dotted'].includes(String(l.lineStyle))
          ? String(l.lineStyle)
          : undefined) as 'solid' | 'dashed' | 'dotted' | undefined,
        opacity: typeof l.opacity === 'number' ? Math.max(0.05, Math.min(1, l.opacity)) : undefined,
        data: sanitizedData,
      };
    });

    return {
      ok: true,
      durationMs,
      output: {
        lines,
        labels: Array.isArray(rawOutput.labels) ? rawOutput.labels.slice(0, 40) as Array<{ time: number; price: number; text: string; color?: string; position?: string }> : [],
        priceLines: Array.isArray(rawOutput.priceLines) ? rawOutput.priceLines.slice(0, 12) as Array<{ price: number; title?: string; color?: string; lineStyle?: string }> : [],
      },
    };
  } catch (err) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function testCompiledToolInSandbox(params: {
  compiledJs: string;
  symbol: string;
  timeframe: string;
  decimals: number;
  points: Array<{ time: number; price: number }>;
  style: TradingToolStyleDefaultAdmin;
  label?: string;
}): {
  ok: boolean;
  durationMs: number;
  commandCount: number;
  commands?: Array<Record<string, unknown>>;
  error?: string;
} {
  const startedAt = Date.now();
  try {
    const exportsObj: Record<string, unknown> = {};
    const contextPayload = Object.freeze({
      symbol: params.symbol,
      timeframe: params.timeframe,
      decimals: params.decimals,
      points: Object.freeze(params.points.map((p) => Object.freeze({ ...p }))),
      style: Object.freeze({ ...params.style }),
      label: params.label || '',
    });

    const vmContext = vm.createContext({
      exports: exportsObj,
      module: { exports: exportsObj },
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      JSON,
      isNaN,
      isFinite,
      __ctx: contextPayload,
    });

    const runnerScript = `
      "use strict";
      ${params.compiledJs}
      var __fn = (module && module.exports && typeof module.exports.renderTool === "function")
        ? module.exports.renderTool
        : (typeof exports.renderTool === "function" ? exports.renderTool : null);
      if (typeof __fn !== "function") {
        throw new Error("Compiled tool does not export renderTool(ctx).");
      }
      __fn(__ctx);
    `;

    const rawOut = vm.runInContext(runnerScript, vmContext, {
      timeout: 250,
      filename: 'custom_tool_sandbox.js',
    }) as { commands?: unknown[] } | null;

    const durationMs = Date.now() - startedAt;
    if (!rawOut || typeof rawOut !== 'object' || !Array.isArray(rawOut.commands)) {
      return {
        ok: false,
        durationMs,
        commandCount: 0,
        error: 'renderTool(ctx) must return { commands: [...] }.',
      };
    }

    const commands = rawOut.commands.slice(0, 64) as Array<Record<string, unknown>>;
    return {
      ok: true,
      durationMs,
      commandCount: commands.length,
      commands,
    };
  } catch (err) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      commandCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
