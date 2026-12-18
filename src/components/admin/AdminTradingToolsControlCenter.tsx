import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Trash2,
  Unlock,
  Wrench,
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
  CORE_20_DEFAULT_TOOLS,
  DEFAULT_GOLDEN_TOOL_STYLE,
  EXTRA_INSTITUTIONAL_TOOLS,
  type CustomToolRenderCommand,
} from '../../lib/toolSandbox';
import { CustomUiSandboxRenderer } from '../CustomUiSandboxRenderer';
import type { Candle } from '../../types/trading';
import type {
  BuiltInTradingToolConfig,
  CodeDiagnosticItem,
  CustomTradingToolRecord,
  TradingToolCategoryAdmin,
  TradingToolStyleDefaultAdmin,
  TradingToolsAndIndicatorsControl,
} from '../../types/admin';

const ALL_TOOL_SPECS = [...CORE_20_DEFAULT_TOOLS, ...EXTRA_INSTITUTIONAL_TOOLS];
const TOOL_CATEGORIES: Array<'ALL' | TradingToolCategoryAdmin> = [
  'ALL',
  'TREND',
  'SHAPE',
  'ANNOTATION',
  'FIBONACCI',
  'CHANNEL',
  'POSITION',
  'MEASURE',
  'ICT_SMC',
  'CUSTOM',
];

function ToolSandboxCanvasPreview({
  candles,
  commands,
  style,
}: {
  candles: Candle[];
  commands: CustomToolRenderCommand[];
  style: TradingToolStyleDefaultAdmin;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060608';
    ctx.fillRect(0, 0, w, h);

    // Draw faint grid
    ctx.strokeStyle = '#18140E';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < w; gx += 60) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 30; gy < h; gy += 45) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const slice = candles.slice(-60);
    if (slice.length < 2) return;

    const minTime = slice[0].time;
    const maxTime = slice[slice.length - 1].time || minTime + 1;
    const low = Math.min(...slice.map((c) => c.low));
    const high = Math.max(...slice.map((c) => c.high));
    const pad = Math.max((high - low) * 0.12, 1e-6);
    const minP = low - pad;
    const maxP = high + pad;

    const toX = (t: number) => 24 + ((t - minTime) / Math.max(1, maxTime - minTime)) * (w - 48);
    const toY = (p: number) => h - 20 - ((p - minP) / Math.max(1e-6, maxP - minP)) * (h - 40);

    // Draw sample candles
    const bw = Math.max(2, Math.min(8, (w - 48) / slice.length - 2));
    for (const c of slice) {
      const cx = toX(c.time);
      const isUp = c.close >= c.open;
      ctx.strokeStyle = isUp ? '#00D68F55' : '#FF4D5A55';
      ctx.beginPath();
      ctx.moveTo(cx, toY(c.high));
      ctx.lineTo(cx, toY(c.low));
      ctx.stroke();

      const oy = toY(c.open);
      const cy = toY(c.close);
      ctx.fillStyle = isUp ? '#00D68F44' : '#FF4D5A44';
      ctx.fillRect(cx - bw / 2, Math.min(oy, cy), bw, Math.max(1.5, Math.abs(cy - oy)));
    }

    // Execute tool render commands safely
    for (const cmd of commands) {
      const col = cmd.color || style.color || '#D4AF37';
      const lw = cmd.thickness || style.thickness || 2;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = lw;
      if (cmd.lineStyle === 'dashed' || (!cmd.lineStyle && style.lineStyle === 'dashed')) {
        ctx.setLineDash([6, 4]);
      } else if (cmd.lineStyle === 'dotted' || (!cmd.lineStyle && style.lineStyle === 'dotted')) {
        ctx.setLineDash([2, 3]);
      }

      if (cmd.kind === 'line' && cmd.p1 && cmd.p2) {
        ctx.beginPath();
        ctx.moveTo(toX(cmd.p1.time), toY(cmd.p1.price));
        ctx.lineTo(toX(cmd.p2.time), toY(cmd.p2.price));
        ctx.stroke();
      } else if (cmd.kind === 'rect' && cmd.p1 && cmd.p2) {
        const x1 = toX(cmd.p1.time);
        const y1 = toY(cmd.p1.price);
        const x2 = toX(cmd.p2.time);
        const y2 = toY(cmd.p2.price);
        ctx.globalAlpha = cmd.fillOpacity ?? style.fillOpacity ?? 0.14;
        ctx.fillStyle = cmd.bgColor || col;
        ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
        ctx.globalAlpha = 1;
        ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      } else if (cmd.kind === 'circle' && cmd.center && cmd.edge) {
        const cx = toX(cmd.center.time);
        const cy = toY(cmd.center.price);
        const rx = toX(cmd.edge.time) - cx;
        const ry = toY(cmd.edge.price) - cy;
        const r = Math.hypot(rx, ry);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.globalAlpha = cmd.fillOpacity ?? style.fillOpacity ?? 0.14;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
      } else if (cmd.kind === 'text' && cmd.point && cmd.text) {
        ctx.font = `bold ${cmd.fontSize || 11}px JetBrains Mono, monospace`;
        ctx.fillText(cmd.text, toX(cmd.point.time) + 4, toY(cmd.point.price) - 4);
      }
      ctx.restore();
    }
  }, [candles, commands, style]);

  return (
    <canvas
      ref={canvasRef}
      width={680}
      height={240}
      className="w-full h-[240px] rounded-lg border border-[#302719] bg-[#060608]"
    />
  );
}

interface ToolDraft {
  id?: string;
  key: string;
  name: string;
  description: string;
  category: TradingToolCategoryAdmin;
  requiredPoints: 1 | 2 | 3;
  tsSource: string;
  reactSource: string;
  tailwindClasses: string;
  compiledJs: string;
  compiledUiJs: string;
  defaultStyle: TradingToolStyleDefaultAdmin;
  enabled: boolean;
  published: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  versionNote: string;
}

export default function AdminTradingToolsControlCenter({
  controls,
  onSaveControls,
  onPolicyUpdated,
}: {
  controls: TradingToolsAndIndicatorsControl;
  onSaveControls: (patch: Partial<TradingToolsAndIndicatorsControl>) => Promise<void>;
  onPolicyUpdated: () => void;
}) {
  const [subTab, setSubTab] = useState<'BUILTIN' | 'CUSTOM'>('BUILTIN');
  const [builtInSearch, setBuiltInSearch] = useState('');
  const [builtInCat, setBuiltInCat] = useState<'ALL' | TradingToolCategoryAdmin>('ALL');

  const [customTools, setCustomTools] = useState<CustomTradingToolRecord[]>([]);
  const [templates, setTemplates] = useState<{ tsSource: string; reactSource: string }>({
    tsSource: '',
    reactSource: '',
  });
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState<'TS' | 'TSX' | 'STYLE' | 'VERSIONS'>('TS');
  const [draft, setDraft] = useState<ToolDraft | null>(null);
  const [diagnostics, setDiagnostics] = useState<CodeDiagnosticItem[]>([]);
  const [securityIssues, setSecurityIssues] = useState<string[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [testResult, setTestResult] = useState<{
    durationMs: number;
    commandCount: number;
    commands: CustomToolRenderCommand[];
    candles: Candle[];
    lastTestedAt: string;
    summary: string;
  } | null>(null);

  const loadTools = useCallback(async (selectIdAfter?: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        customTools: CustomTradingToolRecord[];
        templates: { tsSource: string; reactSource: string };
      }>('/api/admin-center/trading-tools');
      setCustomTools(res.customTools || []);
      setTemplates(res.templates || { tsSource: '', reactSource: '' });
      if (selectIdAfter) {
        const found = (res.customTools || []).find((t) => t.id === selectIdAfter);
        if (found) selectRecord(found);
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Failed to load custom tools.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTools();
  }, [loadTools]);

  const selectRecord = (rec: CustomTradingToolRecord) => {
    setSelectedId(rec.id);
    setDraft({
      id: rec.id,
      key: rec.key,
      name: rec.name,
      description: rec.description || '',
      category: rec.category || 'CUSTOM',
      requiredPoints: rec.requiredPoints || 2,
      tsSource: rec.tsSource || '',
      reactSource: rec.reactSource || '',
      tailwindClasses: rec.tailwindClasses || '',
      compiledJs: rec.compiledJs || '',
      compiledUiJs: rec.compiledUiJs || '',
      defaultStyle: { ...DEFAULT_GOLDEN_TOOL_STYLE, ...(rec.defaultStyle || {}) },
      enabled: rec.enabled !== false,
      published: Boolean(rec.published),
      accessTier: rec.accessTier === 'LOCK_AH' ? 'LOCK_AH' : 'FREE',
      versionNote: '',
    });
    setDiagnostics(rec.lastCompileDiagnostics || []);
    setSecurityIssues(rec.securityIssues || []);
    setTestResult(null);
    setFeedback(null);
  };

  const handleCreateNewTool = () => {
    const num = customTools.length + 1;
    setSelectedId('__new__');
    setDraft({
      key: `ah_tool_${num}`,
      name: `AH Golden Tool ${num}`,
      description: 'Custom interactive TypeScript + React chart drawing tool.',
      category: 'ICT_SMC',
      requiredPoints: 2,
      tsSource: templates.tsSource || '',
      reactSource: templates.reactSource || '',
      tailwindClasses: 'bg-[#0D0D0D] border border-[#D4AF37]/40 rounded-lg p-3 text-[#F5F5F5]',
      compiledJs: '',
      compiledUiJs: '',
      defaultStyle: { ...DEFAULT_GOLDEN_TOOL_STYLE },
      enabled: true,
      published: false,
      accessTier: 'FREE',
      versionNote: 'Initial golden tool template',
    });
    setDiagnostics([]);
    setSecurityIssues([]);
    setTestResult(null);
    setFeedback(null);
    setEditorTab('TS');
  };

  const toggleItem = (list: string[], key: string) =>
    list.includes(key) ? list.filter((x) => x !== key) : [...list, key];

  const updateBuiltInTool = async (
    spec: (typeof ALL_TOOL_SPECS)[number],
    patch: Partial<BuiltInTradingToolConfig> & { stylePatch?: Partial<TradingToolStyleDefaultAdmin> }
  ) => {
    const prevMap = controls.builtInToolConfigs || {};
    const existing: BuiltInTradingToolConfig = prevMap[spec.id] || {
      id: spec.id,
      label: spec.label,
      category: spec.category,
      enabled: !controls.disabledTools.includes(spec.id),
      accessTier: controls.lockedTools.includes(spec.id) ? 'LOCK_AH' : 'FREE',
      defaultStyle: { ...DEFAULT_GOLDEN_TOOL_STYLE, color: spec.defaultColor },
      updatedAt: new Date().toISOString(),
    };
    const nextCfg: BuiltInTradingToolConfig = {
      ...existing,
      ...patch,
      defaultStyle: {
        ...existing.defaultStyle,
        ...(patch.stylePatch || {}),
      },
      updatedAt: new Date().toISOString(),
    };

    const nextDisabled =
      nextCfg.enabled === false
        ? Array.from(new Set([...controls.disabledTools, spec.id]))
        : controls.disabledTools.filter((x) => x !== spec.id);

    const nextLocked =
      nextCfg.accessTier === 'LOCK_AH'
        ? Array.from(new Set([...controls.lockedTools, spec.id]))
        : controls.lockedTools.filter((x) => x !== spec.id);

    await onSaveControls({
      disabledTools: nextDisabled,
      lockedTools: nextLocked,
      builtInToolConfigs: {
        ...prevMap,
        [spec.id]: nextCfg,
      },
    });
  };

  const filteredBuiltInSpecs = useMemo(() => {
    const q = builtInSearch.trim().toLowerCase();
    return ALL_TOOL_SPECS.filter((t) => {
      if (builtInCat !== 'ALL' && t.category !== builtInCat) return false;
      if (!q) return true;
      return t.label.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
    });
  }, [builtInSearch, builtInCat]);

  const handleCompileTool = async () => {
    if (!draft) return;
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
      }>('/api/admin-center/trading-tools/compile', {
        tsSource: draft.tsSource,
        reactSource: draft.reactSource,
      });
      const res = resp.data;
      setDiagnostics(res.diagnostics || []);
      setSecurityIssues(res.securityIssues || []);
      if (!resp.ok || !res.ok || !res.compiledJs) {
        setFeedback({
          ok: false,
          text: `Tool compilation / security failed: ${res.error || 'Fix diagnostics before publishing.'}`,
        });
        return;
      }
      setDraft({ ...draft, compiledJs: res.compiledJs || '', compiledUiJs: res.compiledUiJs || '' });
      setFeedback({ ok: true, text: 'Trading tool compiled & passed AST security verification cleanly.' });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Tool compilation failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestTool = async () => {
    if (!draft) return;
    setBusyAction('test');
    setFeedback(null);
    try {
      const resp = await postAdminJsonRaw<{
        ok?: boolean;
        error?: string;
        diagnostics?: CodeDiagnosticItem[];
        securityIssues?: string[];
        compile?: { compiledJs: string; compiledUiJs: string; diagnostics: CodeDiagnosticItem[]; securityIssues: string[] };
        durationMs?: number;
        commandCount?: number;
        commands?: CustomToolRenderCommand[];
        candlesSample?: Candle[];
      }>('/api/admin-center/trading-tools/test', {
        name: draft.name,
        tsSource: draft.tsSource,
        reactSource: draft.reactSource,
        defaultStyle: draft.defaultStyle,
      });
      const res = resp.data;
      setDiagnostics(res.compile?.diagnostics || res.diagnostics || []);
      setSecurityIssues(res.compile?.securityIssues || res.securityIssues || []);
      if (!resp.ok || !res.ok || !res.compile) {
        setTestResult(null);
        setFeedback({ ok: false, text: res.error || 'Tool test failed.' });
        return;
      }
      setDraft({ ...draft, compiledJs: res.compile.compiledJs, compiledUiJs: res.compile.compiledUiJs });
      const summary = `${res.commandCount || 0} render primitives in ${res.durationMs || 0}ms`;
      setTestResult({
        durationMs: res.durationMs || 0,
        commandCount: res.commandCount || 0,
        commands: res.commands || [],
        candles: res.candlesSample || [],
        lastTestedAt: new Date().toISOString(),
        summary,
      });
      setFeedback({ ok: true, text: `Tool sandbox preview succeeded (${summary}).` });
    } catch (err) {
      setTestResult(null);
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Tool test failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTool = async (publishTarget: boolean) => {
    if (!draft || !draft.name.trim()) {
      setFeedback({ ok: false, text: 'Tool Name is required.' });
      return;
    }
    setBusyAction(publishTarget ? 'publish' : 'save');
    setFeedback(null);
    try {
      const res = await apiFetch<{
        tool: CustomTradingToolRecord;
        compile: { ok: boolean; diagnostics: CodeDiagnosticItem[]; securityIssues: string[] };
      }>('/api/admin-center/trading-tools', {
        method: 'POST',
        body: JSON.stringify({
          id: draft.id,
          key: draft.key,
          name: draft.name,
          description: draft.description,
          category: draft.category,
          requiredPoints: draft.requiredPoints,
          tsSource: draft.tsSource,
          reactSource: draft.reactSource,
          tailwindClasses: draft.tailwindClasses,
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
            ? 'Publish blocked because TypeScript or security check failed.'
            : 'Saved with compilation errors. Fix diagnostics before publishing.',
        });
      } else {
        setFeedback({
          ok: true,
          text: publishTarget
            ? `${res.tool.name} v${res.tool.version} published to Live Chart Drawing Toolbar.`
            : `${res.tool.name} v${res.tool.version} saved cleanly.`,
        });
      }
      await loadTools(res.tool.id);
      onPolicyUpdated();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Save/publish failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePatchToolMeta = async (tool: CustomTradingToolRecord, patch: Record<string, unknown>) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/admin-center/trading-tools/${encodeURIComponent(tool.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadTools(selectedId === tool.id ? tool.id : undefined);
      onPolicyUpdated();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Tool update failed.' });
    }
  };

  const handleDuplicateTool = async (tool: CustomTradingToolRecord) => {
    try {
      const res = await apiFetch<{ tool: CustomTradingToolRecord }>(
        `/api/admin-center/trading-tools/${encodeURIComponent(tool.id)}/duplicate`,
        { method: 'POST' }
      );
      await loadTools(res.tool.id);
      setFeedback({ ok: true, text: `Duplicated into "${res.tool.name}".` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Duplicate failed.' });
    }
  };

  const handleDeleteTool = async (tool: CustomTradingToolRecord) => {
    try {
      await apiFetch(`/api/admin-center/trading-tools/${encodeURIComponent(tool.id)}`, { method: 'DELETE' });
      if (selectedId === tool.id) {
        setSelectedId(null);
        setDraft(null);
      }
      await loadTools();
      onPolicyUpdated();
      setFeedback({ ok: true, text: `Deleted custom tool "${tool.name}".` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleRollbackTool = async (toolId: string, version: number) => {
    try {
      const res = await apiFetch<{ tool: CustomTradingToolRecord }>(
        `/api/admin-center/trading-tools/${encodeURIComponent(toolId)}/rollback`,
        {
          method: 'POST',
          body: JSON.stringify({ version }),
        }
      );
      await loadTools(res.tool.id);
      onPolicyUpdated();
      setFeedback({ ok: true, text: `Rolled back to snapshot v${version} (now v${res.tool.version}).` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Rollback failed.' });
    }
  };

  const currentCustomTool = useMemo(
    () => (draft?.id ? customTools.find((t) => t.id === draft.id) || null : null),
    [customTools, draft?.id]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0D0D0D] border border-[#302719] rounded-xl p-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">
            20 · Trading Tools Control Center
          </h2>
          <p className="text-xs text-[#A6A6A6] mt-0.5">
            Control all 20 built-in interactive chart drawing tools + author custom TypeScript &amp; React drawing tools.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('BUILTIN')}
            className={`h-8 px-3 rounded border text-xs font-mono cursor-pointer ${
              subTab === 'BUILTIN'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] border-[#F5D76E] font-bold'
                : 'bg-[#050505] border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E]'
            }`}
          >
            Core &amp; Pro Tools ({ALL_TOOL_SPECS.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('CUSTOM')}
            className={`h-8 px-3 rounded border text-xs font-mono cursor-pointer ${
              subTab === 'CUSTOM'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] border-[#F5D76E] font-bold'
                : 'bg-[#050505] border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E]'
            }`}
          >
            Custom Tools Studio ({customTools.length})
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

      {subTab === 'BUILTIN' && (
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#302719]">
            <label className="inline-flex items-center gap-2 text-xs font-mono text-[#F5F5F5] cursor-pointer">
              <input
                type="checkbox"
                checked={controls.drawingToolsEnabled}
                onChange={(e) => onSaveControls({ drawingToolsEnabled: e.target.checked })}
                className="accent-[#D4AF37]"
              />
              <span>Global Chart Drawing Toolbar Enabled</span>
            </label>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <div className="flex items-center gap-1.5">
                <span className="text-[#A6A6A6]">Max Drawings/Chart:</span>
                <input
                  type="number"
                  min={5}
                  defaultValue={controls.maxDrawingsPerChart}
                  onBlur={(e) => onSaveControls({ maxDrawingsPerChart: Number(e.target.value) || 120 })}
                  className="w-20 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5D76E]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#A6A6A6]">AI Cooldown(s):</span>
                <input
                  type="number"
                  min={0}
                  defaultValue={controls.aiCooldownSeconds}
                  onBlur={(e) => onSaveControls({ aiCooldownSeconds: Number(e.target.value) || 0 })}
                  className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#A6A6A6]">AI Daily Limit:</span>
                <input
                  type="number"
                  min={1}
                  defaultValue={controls.aiDailyLimitPerUser}
                  onBlur={(e) => onSaveControls({ aiDailyLimitPerUser: Number(e.target.value) || 100 })}
                  className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#A6A6A6] absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={builtInSearch}
                onChange={(e) => setBuiltInSearch(e.target.value)}
                placeholder="Search Trend Line, Fibonacci, Long Position, FVG..."
                className="w-full h-8 pl-8 pr-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {TOOL_CATEGORIES.filter((c) => c !== 'CUSTOM').map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBuiltInCat(cat)}
                  className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer ${
                    builtInCat === cat
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5D76E]'
                      : 'bg-[#050505] border-[#302719] text-[#A6A6A6]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredBuiltInSpecs.map((spec) => {
              const cfg = controls.builtInToolConfigs?.[spec.id];
              const disabled = controls.disabledTools.includes(spec.id) || cfg?.enabled === false;
              const locked = controls.lockedTools.includes(spec.id) || cfg?.accessTier === 'LOCK_AH';
              const style = cfg?.defaultStyle || { ...DEFAULT_GOLDEN_TOOL_STYLE, color: spec.defaultColor };

              return (
                <div
                  key={spec.id}
                  className="p-3 rounded-lg bg-[#050505] border border-[#302719] space-y-2.5 text-xs font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: style.color }}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-[#F5F5F5] truncate">{spec.label}</div>
                        <div className="text-[10px] text-[#A6A6A6]">
                          {spec.category} · {spec.id}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateBuiltInTool(spec, { enabled: disabled })}
                        className={`px-2 py-1 rounded border text-[10px] inline-flex items-center gap-1 cursor-pointer ${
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
                        onClick={() => updateBuiltInTool(spec, { accessTier: locked ? 'FREE' : 'LOCK_AH' })}
                        className={`px-2 py-1 rounded border text-[10px] inline-flex items-center gap-1 cursor-pointer ${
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
                      value={style.color}
                      onChange={(e) => updateBuiltInTool(spec, { stylePatch: { color: e.target.value } })}
                      className="h-7 w-8 rounded bg-transparent border border-[#302719] cursor-pointer"
                    />
                    <select
                      value={style.thickness}
                      onChange={(e) =>
                        updateBuiltInTool(spec, { stylePatch: { thickness: Number(e.target.value) as 1 | 2 | 3 } })
                      }
                      className="h-7 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[11px] text-[#F5F5F5]"
                    >
                      <option value={1}>1px</option>
                      <option value={2}>2px</option>
                      <option value={3}>3px</option>
                    </select>
                    <select
                      value={style.lineStyle}
                      onChange={(e) =>
                        updateBuiltInTool(spec, {
                          stylePatch: { lineStyle: e.target.value as 'solid' | 'dashed' | 'dotted' },
                        })
                      }
                      className="h-7 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[11px] text-[#F5F5F5]"
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="dotted">Dotted</option>
                    </select>
                    <label className="inline-flex items-center gap-1 text-[10px] text-[#A6A6A6] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={style.extendRight}
                        onChange={(e) => updateBuiltInTool(spec, { stylePatch: { extendRight: e.target.checked } })}
                        className="accent-[#D4AF37]"
                      />
                      <span>Extend</span>
                    </label>
                    <label className="inline-flex items-center gap-1 text-[10px] text-[#A6A6A6] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={style.showLabels}
                        onChange={(e) => updateBuiltInTool(spec, { stylePatch: { showLabels: e.target.checked } })}
                        className="accent-[#D4AF37]"
                      />
                      <span>Labels</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateBuiltInTool(spec, {
                          stylePatch: { ...DEFAULT_GOLDEN_TOOL_STYLE, color: spec.defaultColor },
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

      {subTab === 'CUSTOM' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-4 bg-[#0D0D0D] border border-[#302719] rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold text-[#F5D76E]">CUSTOM TOOLS LIBRARY</span>
              <button
                type="button"
                onClick={handleCreateNewTool}
                className="h-8 px-3 rounded bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Custom Tool</span>
              </button>
            </div>

            {loading ? (
              <div className="text-xs font-mono text-[#A6A6A6] py-6 text-center">Loading tools...</div>
            ) : customTools.length === 0 ? (
              <div className="p-4 rounded border border-dashed border-[#302719] text-center space-y-2">
                <p className="text-xs text-[#A6A6A6]">No custom drawing tools authored yet.</p>
                <button
                  type="button"
                  onClick={handleCreateNewTool}
                  className="text-xs font-mono text-[#F5D76E] underline cursor-pointer"
                >
                  Create a custom golden chart tool
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
                {customTools.map((tool) => (
                  <div
                    key={tool.id}
                    onClick={() => selectRecord(tool)}
                    className={`p-3 rounded-lg border cursor-pointer space-y-2 ${
                      selectedId === tool.id
                        ? 'bg-[#171209] border-[#D4AF37]'
                        : 'bg-[#050505] border-[#302719] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#F5F5F5]">{tool.name}</div>
                        <div className="text-[10px] font-mono text-[#A6A6A6]">
                          {tool.key} · {tool.category} · {tool.requiredPoints}pt · v{tool.version}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {tool.published && (
                          <span className="px-1.5 py-0.5 rounded bg-[#00D68F]/15 border border-[#00D68F]/40 text-[9px] font-mono text-[#00D68F]">
                            LIVE
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-[#161616] border border-[#302719] text-[9px] font-mono text-[#F5D76E]">
                          {tool.status}
                        </span>
                      </div>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1D1810]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handlePatchToolMeta(tool, { enabled: !tool.enabled })}
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                          tool.enabled
                            ? 'border-[#00D68F]/40 text-[#00D68F] bg-[#00D68F]/10'
                            : 'border-[#FF4D5A]/40 text-[#FF8A93] bg-[#FF4D5A]/10'
                        }`}
                      >
                        {tool.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePatchToolMeta(tool, { published: !tool.published })}
                        className="px-2 py-0.5 rounded border border-[#D4AF37]/40 text-[10px] font-mono text-[#F5D76E] cursor-pointer"
                      >
                        {tool.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handlePatchToolMeta(tool, {
                            accessTier: tool.accessTier === 'LOCK_AH' ? 'FREE' : 'LOCK_AH',
                          })
                        }
                        className="px-2 py-0.5 rounded border border-[#302719] text-[10px] font-mono text-[#D4AF37] cursor-pointer"
                      >
                        {tool.accessTier}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateTool(tool)}
                        className="p-1 rounded border border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E] cursor-pointer ml-auto"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTool(tool)}
                        className="p-1 rounded border border-[#302719] text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="xl:col-span-8 bg-[#0D0D0D] border border-[#302719] rounded-xl p-4 space-y-4">
            {!draft ? (
              <div className="py-16 text-center space-y-3">
                <Wrench className="w-10 h-10 text-[#D4AF37] mx-auto opacity-80" />
                <div className="text-sm font-display font-bold text-[#F5D76E]">
                  Custom Drawing Tools Studio
                </div>
                <p className="text-xs text-[#A6A6A6] max-w-md mx-auto">
                  Author TypeScript geometry renderers (`renderTool(ctx)`) and React controls (`.tsx`) to publish custom institutional drawing tools directly onto user Live Charts.
                </p>
                <button
                  type="button"
                  onClick={handleCreateNewTool}
                  className="h-9 px-4 rounded bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Custom Drawing Tool</span>
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs font-mono">
                  <div className="md:col-span-4">
                    <label className="block text-[10px] text-[#A6A6A6] mb-1">Tool Name</label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-[#F5D76E]"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[10px] text-[#A6A6A6] mb-1">Key</label>
                    <input
                      type="text"
                      value={draft.key}
                      onChange={(e) =>
                        setDraft({ ...draft, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })
                      }
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-[#A6A6A6] mb-1">Category</label>
                    <select
                      value={draft.category}
                      onChange={(e) =>
                        setDraft({ ...draft, category: e.target.value as TradingToolCategoryAdmin })
                      }
                      className="w-full h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]"
                    >
                      {TOOL_CATEGORIES.filter((c) => c !== 'ALL').map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[10px] text-[#A6A6A6] mb-1">Pts</label>
                    <select
                      value={draft.requiredPoints}
                      onChange={(e) =>
                        setDraft({ ...draft, requiredPoints: Number(e.target.value) as 1 | 2 | 3 })
                      }
                      className="w-full h-8 px-1.5 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]"
                    >
                      <option value={1}>1</option>
                      <option value={2}>2</option>
                      <option value={3}>3</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-[#A6A6A6] mb-1">Access</label>
                    <select
                      value={draft.accessTier}
                      onChange={(e) =>
                        setDraft({ ...draft, accessTier: e.target.value === 'LOCK_AH' ? 'LOCK_AH' : 'FREE' })
                      }
                      className="w-full h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5D76E]"
                    >
                      <option value="FREE">FREE</option>
                      <option value="LOCK_AH">LOCK AH</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 border-b border-[#302719] pb-2">
                  {[
                    { id: 'TS', label: 'TypeScript (.ts)', icon: Code2 },
                    { id: 'TSX', label: 'React UI (.tsx)', icon: Code2 },
                    { id: 'STYLE', label: 'Golden Style', icon: Palette },
                    { id: 'VERSIONS', label: `Versions (${currentCustomTool?.versionHistory?.length || 0})`, icon: History },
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
                            : 'bg-[#050505] border-[#302719] text-[#A6A6A6]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                {(editorTab === 'TS' || editorTab === 'TSX') && (
                  <textarea
                    spellCheck={false}
                    rows={15}
                    value={editorTab === 'TS' ? draft.tsSource : draft.reactSource}
                    onChange={(e) =>
                      setDraft(
                        editorTab === 'TS'
                          ? { ...draft, tsSource: e.target.value }
                          : { ...draft, reactSource: e.target.value }
                      )
                    }
                    className="w-full rounded-lg border border-[#302719] bg-[#0A0A0C] text-[#F5E6B8] p-3 font-mono text-xs leading-5 focus:outline-none focus:border-[#D4AF37]"
                  />
                )}

                {editorTab === 'STYLE' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg bg-[#050505] border border-[#302719] text-xs font-mono">
                    <div>
                      <label className="block text-[10px] text-[#A6A6A6] mb-1">Golden Color</label>
                      <input
                        type="color"
                        value={draft.defaultStyle.color}
                        onChange={(e) =>
                          setDraft({ ...draft, defaultStyle: { ...draft.defaultStyle, color: e.target.value } })
                        }
                        className="h-8 w-full rounded bg-transparent border border-[#302719] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#A6A6A6] mb-1">Thickness</label>
                      <select
                        value={draft.defaultStyle.thickness}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            defaultStyle: { ...draft.defaultStyle, thickness: Number(e.target.value) as 1 | 2 | 3 },
                          })
                        }
                        className="w-full h-8 px-2 rounded bg-[#0A0A0C] border border-[#302719] text-[#F5F5F5]"
                      >
                        <option value={1}>1px</option>
                        <option value={2}>2px</option>
                        <option value={3}>3px</option>
                      </select>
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
                              lineStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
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
                  </div>
                )}

                {editorTab === 'VERSIONS' && (
                  <div className="space-y-2">
                    {!currentCustomTool || currentCustomTool.versionHistory.length === 0 ? (
                      <div className="p-4 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#A6A6A6]">
                        Save this tool first to record version snapshots.
                      </div>
                    ) : (
                      currentCustomTool.versionHistory.map((v) => (
                        <div
                          key={v.version}
                          className="p-3 rounded bg-[#050505] border border-[#302719] flex items-center justify-between text-xs font-mono"
                        >
                          <div>
                            <div className="text-[#F5D76E] font-bold">v{v.version}</div>
                            <div className="text-[11px] text-[#A6A6A6]">
                              {v.note || 'Snapshot'} · {new Date(v.savedAt).toLocaleString()}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRollbackTool(currentCustomTool.id, v.version)}
                            className="h-8 px-3 rounded border border-[#D4AF37]/50 text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Rollback
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {(diagnostics.length > 0 || securityIssues.length > 0) && (
                  <div className="p-3 rounded-lg bg-[#050505] border border-[#302719] space-y-1 text-xs font-mono">
                    {securityIssues.map((s, i) => (
                      <div key={`tsec-${i}`} className="text-[#FF8A93] flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-[#FF4D5A]" />
                        <span>{s}</span>
                      </div>
                    ))}
                    {diagnostics.map((d, i) => (
                      <div key={`tdiag-${i}`} className="text-[#FF8A93]">
                        [{d.file || d.source}:{d.line || 0}] {d.message}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#302719]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleSaveTool(false)}
                      className="h-9 px-3 rounded border border-[#302719] bg-[#050505] text-xs font-mono text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Save Source</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleCompileTool}
                      className="h-9 px-3 rounded border border-[#D4AF37]/60 bg-[#171209] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Compile &amp; Security Check</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleTestTool}
                      className="h-9 px-3 rounded border border-[#00D68F]/50 bg-[#00D68F]/10 text-xs font-mono text-[#00D68F] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Test &amp; Preview</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleSaveTool(true)}
                      className="h-9 px-4 rounded bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>Publish Tool</span>
                    </button>
                  </div>
                </div>

                {testResult && (
                  <div className="space-y-3 pt-2 border-t border-[#302719]">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#F5D76E] font-bold">LIVE CANVAS TOOL PREVIEW</span>
                      <span className="text-[#A6A6A6]">{testResult.summary}</span>
                    </div>
                    <ToolSandboxCanvasPreview
                      candles={testResult.candles}
                      commands={testResult.commands}
                      style={draft.defaultStyle}
                    />
                    {draft.compiledUiJs && (
                      <div className={draft.tailwindClasses || 'rounded-lg border border-[#302719] bg-[#050505] p-3'}>
                        <CustomUiSandboxRenderer
                          compiledUiJs={draft.compiledUiJs}
                          fallbackTitle={`${draft.name} UI Preview Error`}
                          componentProps={{
                            toolName: draft.name,
                            style: draft.defaultStyle,
                            commandCount: testResult.commandCount,
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
