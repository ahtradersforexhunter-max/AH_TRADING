import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Bell,
  Bot,
  CheckCircle2,
  ImagePlus,
  LifeBuoy,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, getAuthHeaders } from '../../lib/api';
import type {
  AdminBroadcastNotification,
  AnnouncementRecord,
  SupportTicketRecord,
  TradingToolsAndIndicatorsControl,
} from '../../types/admin';
import type {
  AdminSettings,
  OfficialAdminProfile,
  SignalStatus,
  SyncedAnnouncementCategory,
  SyncedAnnouncementRecord,
  TradeSignal,
} from '../../types/trading';

export function AiAnalysisControlModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [aiModel, setAiModel] = useState('gemini-4-hydrogen');
  const [aiThinkingLevel, setAiThinkingLevel] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('HIGH');
  const [aiNotes, setAiNotes] = useState('');
  const [autoVip, setAutoVip] = useState(true);
  const [aiCooldownSeconds, setAiCooldownSeconds] = useState(15);
  const [aiDailyLimitPerUser, setAiDailyLimitPerUser] = useState(80);
  const [ictAnalystEnabled, setIctAnalystEnabled] = useState(true);
  const [ictDefaultRiskPct, setIctDefaultRiskPct] = useState('0.5% - 1.0%');
  const [ictRequireKillzone, setIctRequireKillzone] = useState(true);
  const [ictSystemAddendum, setIctSystemAddendum] = useState('');
  const [saveMsg, setSaveMsg] = useState('');

  // Custom external AI engines (preserved 100% from original AdminDashboardView)
  const [provName, setProvName] = useState('');
  const [provProtocol, setProvProtocol] = useState<'openai' | 'anthropic' | 'gemini'>('openai');
  const [provBaseUrl, setProvBaseUrl] = useState('');
  const [provModelId, setProvModelId] = useState('');
  const [provApiKey, setProvApiKey] = useState('');
  const [provActivate, setProvActivate] = useState(true);
  const [provMsg, setProvMsg] = useState('');
  const [provErr, setProvErr] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [builtinTestResult, setBuiltinTestResult] = useState<{
    ok: boolean;
    modelId: string;
    category?: string;
    status?: string | number;
    message: string;
    guidance?: string;
    latencyMs?: number;
  } | null>(null);
  const [testingBuiltin, setTestingBuiltin] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [geminiVerified, setGeminiVerified] = useState(false);
  const [conflictingGoogleKey, setConflictingGoogleKey] = useState(false);
  const [aiDiagGuidance, setAiDiagGuidance] = useState('');

  const load = useCallback(async () => {
    const [overviewRes, toolsRes] = await Promise.all([
      apiFetch<{
        settings: AdminSettings;
        geminiConfigured?: boolean;
        aiHealth?: {
          geminiKeyPresent?: boolean;
          verifiedConnected?: boolean;
          conflictingGoogleKey?: boolean;
          guidance?: string;
          diagnosticsMessage?: string;
        };
      }>('/api/admin/overview'),
      apiFetch<{ controls: TradingToolsAndIndicatorsControl }>('/api/admin-center/tools-controls').catch(() => null),
    ]);
    const s = overviewRes.settings;
    setSettings(s);
    setGeminiConfigured(Boolean(overviewRes.aiHealth?.geminiKeyPresent ?? overviewRes.geminiConfigured));
    setGeminiVerified(Boolean(overviewRes.aiHealth?.verifiedConnected));
    setConflictingGoogleKey(Boolean(overviewRes.aiHealth?.conflictingGoogleKey));
    setAiDiagGuidance(overviewRes.aiHealth?.guidance || overviewRes.aiHealth?.diagnosticsMessage || '');
    setAiModel(s.aiModel);
    setAiThinkingLevel(s.aiThinkingLevel);
    setAiNotes(s.aiSystemNotes);
    setAutoVip(s.autoVipOnJoin);
    setIctAnalystEnabled(s.ictAnalystEnabled !== false);
    setIctDefaultRiskPct(s.ictDefaultRiskPct || '0.5% - 1.0%');
    setIctRequireKillzone(s.ictRequireKillzone !== false);
    setIctSystemAddendum(s.ictSystemAddendum || '');
    if (toolsRes?.controls) {
      setAiCooldownSeconds(toolsRes.controls.aiCooldownSeconds ?? 15);
      setAiDailyLimitPerUser(toolsRes.controls.aiDailyLimitPerUser ?? 80);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg('');
    await Promise.all([
      apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          aiModel,
          aiThinkingLevel,
          aiSystemNotes: aiNotes,
          autoVipOnJoin: autoVip,
          ictAnalystEnabled,
          ictDefaultRiskPct: ictDefaultRiskPct.trim() || '0.5% - 1.0%',
          ictRequireKillzone,
          ictSystemAddendum,
        }),
      }),
      apiFetch('/api/admin-center/tools-controls', {
        method: 'PATCH',
        body: JSON.stringify({
          aiCooldownSeconds: Math.max(0, Math.round(Number(aiCooldownSeconds) || 0)),
          aiDailyLimitPerUser: Math.max(1, Math.round(Number(aiDailyLimitPerUser) || 80)),
        }),
      }),
    ]);
    setSaveMsg('AI routing, rate limits, and ICT Institutional Analyst settings saved.');
    await load();
    onPolicyUpdated();
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setProvMsg('');
    setProvErr('');
    try {
      await apiFetch('/api/admin/ai-providers', {
        method: 'POST',
        body: JSON.stringify({
          name: provName.trim(),
          protocol: provProtocol,
          baseUrl: provBaseUrl.trim(),
          modelId: provModelId.trim(),
          apiKey: provApiKey.trim(),
          activate: provActivate,
        }),
      });
      setProvName('');
      setProvBaseUrl('');
      setProvModelId('');
      setProvApiKey('');
      setProvMsg('Custom AI engine stored securely on backend.');
      await load();
    } catch (err) {
      setProvErr(err instanceof Error ? err.message : 'Failed to save custom engine');
    }
  };

  const handleActivate = async (id: string) => {
    setProvMsg('');
    await apiFetch(`/api/admin/ai-providers/${encodeURIComponent(id)}/activate`, { method: 'POST' });
    setProvMsg('Switched active AI engine.');
    await load();
  };

  const handleTest = async (id: string, name: string) => {
    setProvMsg('');
    setProvErr('');
    setTestingId(id);
    try {
      const res = await apiFetch<{ effectiveProtocol: string; modelId: string; reply: string }>(
        `/api/admin/ai-providers/${encodeURIComponent(id)}/test`,
        { method: 'POST' }
      );
      setProvMsg(`OK "${name}" (${res.effectiveProtocol} · ${res.modelId}): "${res.reply}"`);
    } catch (err) {
      setProvErr(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/admin/ai-providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  };

  const handleTestBuiltinGemini = async () => {
    setTestingBuiltin(true);
    setBuiltinTestResult(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        modelId: string;
        category?: string;
        status?: string | number;
        message: string;
        guidance?: string;
        latencyMs?: number;
      }>('/api/admin/ai/test-builtin', {
        method: 'POST',
        body: JSON.stringify({ model: aiModel }),
      });
      setBuiltinTestResult(res);
      setGeminiVerified(Boolean(res.ok));
    } catch (err) {
      setGeminiVerified(false);
      setBuiltinTestResult({
        ok: false,
        modelId: aiModel,
        category: 'INVALID_API_KEY',
        message: err instanceof Error ? err.message : 'Built-in Gemini test failed.',
      });
    } finally {
      setTestingBuiltin(false);
    }
  };

  const activeCustom = settings?.customProviders?.find((p) => p.active);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">21 · AI &amp; ICT Institutional Engine Control</h2>
        <p className="text-xs text-[#A6A6A6]">Configure Gemini model tiers, AI cooldown/daily limits, custom OpenAI/Anthropic/Gemini engines, and ICT Institutional Analyst rules.</p>
      </div>

      <form onSubmit={handleSave} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Built-in Gemini Model Alias</label>
            <select value={aiModel} onChange={(e) => setAiModel(e.target.value)} className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]">
              <option value="gemini-4-hydrogen">gemini-4-hydrogen (Primary)</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast)</option>
              <option value="gemini-4-neon">gemini-4-neon</option>
              <option value="gemini-4-carbon">gemini-4-carbon</option>
              <option value="gemini-4-argon">gemini-4-argon</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Thinking Level</label>
            <select value={aiThinkingLevel} onChange={(e) => setAiThinkingLevel(e.target.value as typeof aiThinkingLevel)} className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]">
              <option value="HIGH">HIGH (Institutional Confluence)</option>
              <option value="MEDIUM">MEDIUM (Balanced)</option>
              <option value="LOW">LOW (Fast)</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">AI Cooldown (Seconds)</label>
            <input
              type="number"
              min={0}
              max={600}
              value={aiCooldownSeconds}
              onChange={(e) => setAiCooldownSeconds(Number(e.target.value))}
              className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Daily AI Calls / User</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={aiDailyLimitPerUser}
              onChange={(e) => setAiDailyLimitPerUser(Number(e.target.value))}
              className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Global AI Desk System Notes</label>
          <textarea rows={2} value={aiNotes} onChange={(e) => setAiNotes(e.target.value)} className="w-full p-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
        </div>

        {/* ICT Institutional Trading Analyst Engine Config */}
        <div className="pt-3 border-t border-[#302719] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase text-[#F5D76E] font-semibold">
              Professional ICT Institutional Trading Analyst Engine
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-[#F5F5F5] cursor-pointer">
              <input
                type="checkbox"
                checked={ictAnalystEnabled}
                onChange={(e) => setIctAnalystEnabled(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              <span>Enable 17-Pillar ICT Analysis &amp; 21-Field Report</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">ICT Default Risk Per Trade</label>
              <input
                type="text"
                value={ictDefaultRiskPct}
                onChange={(e) => setIctDefaultRiskPct(e.target.value)}
                placeholder="0.5% - 1.0%"
                className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#F5F5F5] pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={ictRequireKillzone}
                onChange={(e) => setIctRequireKillzone(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              <span>Enforce London / NY Killzone Filter (Avoid Dead Hours)</span>
            </label>
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">ICT Analyst Custom Directives (Optional)</label>
            <textarea
              rows={2}
              value={ictSystemAddendum}
              onChange={(e) => setIctSystemAddendum(e.target.value)}
              placeholder="Extra ICT model bias rules, Silver Bullet window preferences, SMT pairs, or no-trade filters..."
              className="w-full p-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#302719]">
          <label className="inline-flex items-center gap-2 text-xs text-[#A6A6A6] cursor-pointer">
            <input type="checkbox" checked={autoVip} onChange={(e) => setAutoVip(e.target.checked)} className="accent-[#D4AF37]" />
            <span>Auto-Activate VIP Member Profile on Terminal Join</span>
          </label>
          <button type="submit" className="h-8 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
            Save AI &amp; ICT Settings
          </button>
        </div>
        {saveMsg && <div className="text-xs text-[#00D68F]">{saveMsg}</div>}
      </form>

      {/* Custom External AI Engine Routing */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-xs font-mono uppercase text-[#F5D76E] font-semibold">Custom Server AI Engines</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleTestBuiltinGemini()}
              disabled={testingBuiltin}
              className="h-7 px-3 rounded border border-[#D4AF37]/50 bg-[#1A1710] hover:border-[#D4AF37] text-[11px] font-mono text-[#F5D76E] cursor-pointer"
            >
              {testingBuiltin ? 'Testing Built-in Gemini...' : 'Test Built-in Gemini Auth'}
            </button>
            <button
              type="button"
              onClick={() => handleActivate('builtin-gemini')}
              className={`h-7 px-2.5 rounded text-[11px] font-mono cursor-pointer ${
                !activeCustom ? 'bg-[#00D68F]/20 border border-[#00D68F]/50 text-[#00D68F]' : 'bg-[#050505] border border-[#302719] text-[#A6A6A6]'
              }`}
            >
              {!activeCustom ? 'Built-in Gemini ACTIVE' : 'Switch to Built-in Gemini'}
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded bg-[#050505] border border-[#302719] space-y-1 text-[11px] font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#A6A6A6]">
              Built-in Credentials: Google AI Studio Secret (<code className="text-[#F5D76E]">GEMINI_API_KEY</code>) · Key Masked &amp; Server-Only
            </span>
            <span className={geminiVerified ? 'text-[#00D68F] font-bold' : geminiConfigured ? 'text-[#F5D76E] font-bold' : 'text-[#FF4D5A] font-bold'}>
              {geminiVerified
                ? 'CONNECTED (VERIFIED)'
                : geminiConfigured
                ? 'ENV PRESENT (RUN TEST)'
                : 'GEMINI_API_KEY NOT SET'}
            </span>
          </div>
          {conflictingGoogleKey && (
            <div className="text-[#F5D76E]">
              Warning: Conflicting <code>GOOGLE_API_KEY</code> detected in environment (AH TRADING enforces <code>GEMINI_API_KEY</code>).
            </div>
          )}
          {!geminiConfigured && aiDiagGuidance && (
            <div className="text-[#FF4D5A]">{aiDiagGuidance}</div>
          )}
        </div>

        {builtinTestResult && (
          <div
            className={`p-2.5 rounded border text-xs font-mono ${
              builtinTestResult.ok
                ? 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#00D68F]'
                : 'bg-[#FF4D5A]/10 border-[#FF4D5A]/40 text-[#FF4D5A]'
            }`}
          >
            <div className="font-bold">
              {builtinTestResult.ok ? 'CONNECTED' : builtinTestResult.category || 'AUTH_FAILED'} · {builtinTestResult.modelId}
              {typeof builtinTestResult.latencyMs === 'number' ? ` (${builtinTestResult.latencyMs}ms)` : ''}
            </div>
            <div className="mt-0.5 text-[11px]">{builtinTestResult.message}</div>
            {!builtinTestResult.ok && builtinTestResult.guidance && (
              <div className="mt-1 text-[10px] text-[#F5D76E]">{builtinTestResult.guidance}</div>
            )}
          </div>
        )}

        {provMsg && <div className="p-2 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{provMsg}</div>}
        {provErr && <div className="p-2 rounded bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]">{provErr}</div>}

        {(settings?.customProviders || []).map((p) => (
          <div key={p.id} className="p-3 rounded bg-[#050505] border border-[#302719] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-semibold text-[#F5F5F5]">
                {p.name} <span className="font-mono text-[10px] text-[#D4AF37]">({p.protocol} · {p.modelId})</span>
              </div>
              <div className="text-[10px] font-mono text-[#A6A6A6]">{p.baseUrl} · Key: {p.keyMasked}</div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleTest(p.id, p.name)}
                disabled={testingId === p.id}
                className="h-7 px-2.5 rounded border border-[#302719] bg-[#141414] text-[11px] font-mono text-[#F5F5F5] cursor-pointer"
              >
                {testingId === p.id ? 'Testing...' : 'Test'}
              </button>
              <button
                type="button"
                onClick={() => handleActivate(p.id)}
                className={`h-7 px-2.5 rounded text-[11px] font-mono cursor-pointer ${
                  p.active ? 'bg-[#F5D76E] text-[#050505] font-bold' : 'bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] font-bold'
                }`}
              >
                {p.active ? 'ACTIVE' : 'Activate'}
              </button>
              <button type="button" onClick={() => handleDelete(p.id)} className="p-1 text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}

        <form onSubmit={handleAddProvider} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#302719]">
          <input type="text" required value={provName} onChange={(e) => setProvName(e.target.value)} placeholder="Engine Name (e.g. DeepSeek R1)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <select value={provProtocol} onChange={(e) => setProvProtocol(e.target.value as typeof provProtocol)} className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]">
            <option value="openai">OpenAI Compatible</option>
            <option value="anthropic">Anthropic</option>
            <option value="gemini">Google Gemini</option>
          </select>
          <input type="url" value={provBaseUrl} onChange={(e) => setProvBaseUrl(e.target.value)} placeholder="Base URL (e.g. https://api.openai.com/v1)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <input type="text" required value={provModelId} onChange={(e) => setProvModelId(e.target.value)} placeholder="Model ID (e.g. gpt-4o)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
          <input type="password" required value={provApiKey} onChange={(e) => setProvApiKey(e.target.value)} placeholder="API Key (stored on server)" className="sm:col-span-2 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
          <div className="sm:col-span-2 flex items-center justify-between">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#A6A6A6] cursor-pointer">
              <input type="checkbox" checked={provActivate} onChange={(e) => setProvActivate(e.target.checked)} className="accent-[#D4AF37]" />
              <span>Activate immediately after save</span>
            </label>
            <button type="submit" className="h-8 px-3.5 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
              Add Custom AI Engine
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SignalsManagementModule() {
  const [signals, setSignals] = useState<TradeSignal[]>([]);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ signals: TradeSignal[] }>('/api/admin-center/signals');
    setSignals(res.signals || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patchStatus = async (id: string, status: SignalStatus) => {
    await apiFetch(`/api/admin-center/signals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const deleteSig = async (id: string) => {
    await apiFetch(`/api/admin-center/signals/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  };

  const visible = signals.filter((s) => {
    const t = q.trim().toLowerCase();
    return !t || s.symbol.toLowerCase().includes(t) || s.tradeCode.toLowerCase().includes(t);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">22 · Signals &amp; Alerts Management</h2>
          <p className="text-xs text-[#A6A6A6]">Inspect all AI trade setups, override outcome status, or purge obsolete setups.</p>
        </div>
        <div className="flex items-center gap-2">
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search symbol / code..." className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]" />
          <button type="button" onClick={load} className="h-8 px-2.5 rounded border border-[#302719] bg-[#141414] text-xs text-[#F5D76E] cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {visible.map((s) => (
          <div key={s.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <div className="flex items-center gap-2 font-mono">
                <Activity className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="font-bold text-[#F5D76E]">{s.tradeCode}</span>
                <span className="text-[#F5F5F5]">{s.symbol} {s.timeframe}</span>
                <span className={s.direction === 'LONG' ? 'text-[#00D68F]' : s.direction === 'SHORT' ? 'text-[#FF4D5A]' : 'text-[#A6A6A6]'}>
                  {s.direction} ({s.confidenceScore}%)
                </span>
              </div>
              <div className="text-[11px] font-mono text-[#A6A6A6] mt-0.5">
                Entry {s.entry} · SL {s.stopLoss} · TP1 {s.tp1} · RR 1:{s.riskReward}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={s.status}
                onChange={(e) => patchStatus(s.id, e.target.value as SignalStatus)}
                className="h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
              >
                {(['ACTIVE', 'TP1_HIT', 'TP2_HIT', 'TP3_HIT', 'SL_HIT', 'CLOSED', 'INVALIDATED'] as const).map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <button type="button" onClick={() => deleteSig(s.id)} className="p-1.5 text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface SyncedAnnouncementWithStats extends SyncedAnnouncementRecord {
  stats?: {
    delivered: number;
    read: number;
    clicked: number;
  };
}

export function AnnouncementsModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [syncedItems, setSyncedItems] = useState<SyncedAnnouncementWithStats[]>([]);
  const [officialProfile, setOfficialProfile] = useState<OfficialAdminProfile | null>(null);
  const [offName, setOffName] = useState('');
  const [offBadge, setOffBadge] = useState('');
  const [offDesc, setOffDesc] = useState('');
  const [offMsg, setOffMsg] = useState('');

  // Synchronized global announcement composer
  const [syncTitle, setSyncTitle] = useState('');
  const [syncMessage, setSyncMessage] = useState('');
  const [syncCategory, setSyncCategory] = useState<SyncedAnnouncementCategory>('UPDATE');
  const [syncSeverity, setSyncSeverity] = useState<'INFO' | 'GOLD' | 'WARNING' | 'CRITICAL'>('GOLD');
  const [syncAudience, setSyncAudience] = useState<'ALL' | 'FREE' | 'PAID' | 'VIP'>('ALL');
  const [pinInTraders, setPinInTraders] = useState(true);
  const [showTopBanner, setShowTopBanner] = useState(true);
  const [syncImageUrl, setSyncImageUrl] = useState('');
  const [syncUploadingImg, setSyncUploadingImg] = useState(false);
  const [syncImgErr, setSyncImgErr] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  // Legacy quick banner state
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<'INFO' | 'GOLD' | 'WARNING' | 'CRITICAL'>('GOLD');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaSection, setCtaSection] = useState('charts');

  const load = useCallback(async () => {
    const [banRes, syncRes] = await Promise.all([
      apiFetch<{ announcements: AnnouncementRecord[] }>('/api/admin-center/announcements'),
      apiFetch<{ syncedAnnouncements: SyncedAnnouncementWithStats[]; officialProfile: OfficialAdminProfile }>(
        '/api/admin-center/synced-announcements'
      ),
    ]);
    setItems(banRes.announcements || []);
    setSyncedItems(syncRes.syncedAnnouncements || []);
    if (syncRes.officialProfile) {
      setOfficialProfile(syncRes.officialProfile);
      setOffName(syncRes.officialProfile.displayName || '');
      setOffBadge(syncRes.officialProfile.badgeLabel || '');
      setOffDesc(syncRes.officialProfile.description || '');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveOfficial = async (e: React.FormEvent) => {
    e.preventDefault();
    setOffMsg('');
    const res = await apiFetch<{ officialProfile: OfficialAdminProfile }>('/api/admin-center/official-profile', {
      method: 'PATCH',
      body: JSON.stringify({
        displayName: offName.trim(),
        badgeLabel: offBadge.trim(),
        description: offDesc.trim(),
      }),
    });
    setOfficialProfile(res.officialProfile);
    setOffMsg('Official AH TRADING Admin Profile saved & synced.');
    onPolicyUpdated();
  };

  const handleUploadOfficialAvatar = async (file: File) => {
    setOffMsg('');
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin-center/official-profile/avatar', {
      method: 'POST',
      credentials: 'same-origin',
      headers: getAuthHeaders(),
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || 'Avatar upload failed');
    setOfficialProfile(json.officialProfile);
    setOffMsg('Official Admin avatar updated.');
    onPolicyUpdated();
  };

  const handleUploadAnnouncementImage = async (file: File) => {
    setSyncImgErr('');
    setSyncUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin-center/announcements/image', {
        method: 'POST',
        credentials: 'same-origin',
        headers: getAuthHeaders(),
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Image upload failed');
      setSyncImageUrl(json.url || '');
    } catch (err) {
      setSyncImgErr(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setSyncUploadingImg(false);
    }
  };

  const handlePublishSynced = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!syncTitle.trim() || !syncMessage.trim()) return;
    setSyncBusy(true);
    setSyncNotice('');
    setSyncImgErr('');
    try {
      const res = await apiFetch<{ deliveredCount: number; announcement: SyncedAnnouncementWithStats }>(
        '/api/admin-center/synced-announcements',
        {
          method: 'POST',
          body: JSON.stringify({
            title: syncTitle.trim(),
            message: syncMessage.trim(),
            category: syncCategory,
            severity: syncSeverity,
            targetAudience: syncAudience,
            pinInTraders,
            showTopBanner,
            imageUrl: syncImageUrl || undefined,
          }),
        }
      );
      setSyncTitle('');
      setSyncMessage('');
      setSyncImageUrl('');
      setSyncNotice(
        `Published synchronized announcement ${res.announcement.announcementId} -> Posted in TRADERS + notified ${res.deliveredCount} users.`
      );
      await load();
      onPolicyUpdated();
    } finally {
      setSyncBusy(false);
    }
  };

  const toggleSyncedActive = async (item: SyncedAnnouncementWithStats) => {
    await apiFetch(`/api/admin-center/synced-announcements/${encodeURIComponent(item.announcementId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !item.active }),
    });
    await load();
    onPolicyUpdated();
  };

  const deleteSynced = async (announcementId: string) => {
    await apiFetch(`/api/admin-center/synced-announcements/${encodeURIComponent(announcementId)}`, {
      method: 'DELETE',
    });
    await load();
    onPolicyUpdated();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin-center/announcements', {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim(),
        message: message.trim(),
        severity,
        placement: 'TOP_BANNER',
        targetAudience: 'ALL',
        active: true,
        ctaLabel: ctaLabel.trim() || undefined,
        ctaSection: ctaLabel.trim() ? ctaSection : undefined,
      }),
    });
    setTitle('');
    setMessage('');
    setCtaLabel('');
    await load();
    onPolicyUpdated();
  };

  const toggleActive = async (a: AnnouncementRecord) => {
    await apiFetch('/api/admin-center/announcements', {
      method: 'POST',
      body: JSON.stringify({ ...a, active: !a.active }),
    });
    await load();
    onPolicyUpdated();
  };

  const remove = async (id: string) => {
    await apiFetch(`/api/admin-center/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
    onPolicyUpdated();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">
          23 · Official Admin Profile &amp; Synchronized Announcements
        </h2>
        <p className="text-xs text-[#A6A6A6]">
          One unified publish action pushes announcements atomically to the Top Terminal Banner, Official TRADERS Feed Post, and real-time per-user Notifications with click tracking.
        </p>
      </div>

      {/* Official AH TRADING Admin Profile Editor */}
      <form onSubmit={handleSaveOfficial} className="bg-[#0D0D0D] border border-[#D4AF37]/40 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#F5D76E] font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
            <span>Official AH TRADING Admin Profile (Appears in TRADERS &amp; Official Announcements)</span>
          </div>
          {officialProfile && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D4AF37] text-[#050505] text-[10px] font-bold">
              <BadgeCheck className="w-3 h-3" /> {officialProfile.badgeLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="w-14 h-14 rounded-full border border-[#D4AF37]/60 bg-[#1A1710] overflow-hidden flex items-center justify-center shrink-0">
            {officialProfile?.avatarUrl ? (
              <img src={officialProfile.avatarUrl} alt="Official" className="w-full h-full object-cover" />
            ) : (
              <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />
            )}
          </div>
          <label className="h-8 px-3 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Official Avatar</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleUploadOfficialAvatar(file);
              }}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Official Display Name</label>
            <input
              type="text"
              value={offName}
              onChange={(e) => setOffName(e.target.value)}
              className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5D76E] font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Verification Badge Label</label>
            <input
              type="text"
              value={offBadge}
              onChange={(e) => setOffBadge(e.target.value)}
              className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
            />
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Official Desk Description</label>
          <input
            type="text"
            value={offDesc}
            onChange={(e) => setOffDesc(e.target.value)}
            className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          {offMsg ? <span className="text-xs text-[#00D68F]">{offMsg}</span> : <span />}
          <button type="submit" className="h-8 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
            Save Official Profile
          </button>
        </div>
      </form>

      {/* ONE Synchronized Global Announcement Publisher */}
      <form onSubmit={handlePublishSynced} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#F5D76E] font-semibold">
          <Megaphone className="w-4 h-4 text-[#D4AF37]" />
          <span>Publish Synchronized Global Announcement (TRADERS + Notifications + Top Banner)</span>
        </div>

        {syncNotice && (
          <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">
            {syncNotice}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            required
            value={syncTitle}
            onChange={(e) => setSyncTitle(e.target.value)}
            placeholder="Announcement Title"
            className="sm:col-span-2 h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
          <select
            value={syncCategory}
            onChange={(e) => setSyncCategory(e.target.value as SyncedAnnouncementCategory)}
            className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
          >
            <option value="UPDATE">UPDATE</option>
            <option value="ALERT">ALERT</option>
            <option value="SIGNAL">SIGNAL</option>
            <option value="MAINTENANCE">MAINTENANCE</option>
            <option value="FEATURE">FEATURE</option>
            <option value="GENERAL">GENERAL</option>
          </select>
          <select
            value={syncAudience}
            onChange={(e) => setSyncAudience(e.target.value as typeof syncAudience)}
            className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
          >
            <option value="ALL">ALL USERS</option>
            <option value="VIP">VIP USERS</option>
            <option value="PAID">PAID USERS</option>
            <option value="FREE">FREE USERS</option>
          </select>
        </div>

        <textarea
          rows={3}
          required
          value={syncMessage}
          onChange={(e) => setSyncMessage(e.target.value)}
          placeholder="Official announcement details..."
          className="w-full p-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
        />

        {/* Gallery Image Upload (PNG / JPEG / WEBP, max 5MB) */}
        <div className="rounded border border-[#302719] bg-[#050505] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-[#A6A6A6]">
              Optional Announcement Image (Gallery PNG / JPEG / WEBP · Syncs to Banner, TRADERS &amp; Notifications)
            </span>
            <div className="flex items-center gap-2">
              <label className="h-7 px-3 rounded border border-[#D4AF37]/60 bg-[#1A1710] hover:bg-[#D4AF37] hover:text-[#050505] text-[11px] font-mono font-semibold text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>
                  {syncUploadingImg
                    ? 'Uploading...'
                    : syncImageUrl
                    ? 'Change Image'
                    : 'Upload Image From Gallery'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handleUploadAnnouncementImage(file);
                  }}
                />
              </label>
              {syncImageUrl && (
                <button
                  type="button"
                  onClick={() => setSyncImageUrl('')}
                  className="h-7 px-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[#FF4D5A] text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          {syncImgErr && <div className="text-[11px] text-[#FF4D5A]">{syncImgErr}</div>}

          {syncImageUrl && (
            <div className="pt-1 flex items-center gap-3">
              <img
                src={syncImageUrl}
                alt="Announcement preview"
                className="max-h-36 rounded border border-[#302719] object-contain bg-[#0D0D0D]"
              />
              <span className="text-[11px] font-mono text-[#00D68F]">
                Image uploaded and ready to publish globally.
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#A6A6A6]">
            <select
              value={syncSeverity}
              onChange={(e) => setSyncSeverity(e.target.value as typeof syncSeverity)}
              className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
            >
              <option value="GOLD">Severity: GOLD</option>
              <option value="INFO">Severity: INFO</option>
              <option value="WARNING">Severity: WARNING</option>
              <option value="CRITICAL">Severity: CRITICAL</option>
            </select>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={pinInTraders}
                onChange={(e) => setPinInTraders(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              <span>Pin Official Post in TRADERS</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showTopBanner}
                onChange={(e) => setShowTopBanner(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              <span>Show Top Terminal Banner</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={syncBusy}
            className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{syncBusy ? 'Publishing...' : 'Publish Everywhere'}</span>
          </button>
        </div>
      </form>

      {/* Published Synced Announcements + Delivery / Read / Click Analytics */}
      <div className="space-y-2">
        {syncedItems.map((item) => (
          <div key={item.announcementId} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/40 font-mono text-[10px] text-[#F5D76E]">
                  {item.category}
                </span>
                <span className="font-semibold text-[#F5F5F5]">{item.title}</span>
                <span className="font-mono text-[10px] text-[#A6A6A6]">
                  ID: {item.announcementId} · Audience: {item.targetAudience}
                </span>
              </div>
              <div className="text-[#A6A6A6] line-clamp-2">{item.message}</div>
              {item.imageUrl && (
                <div className="pt-1">
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="max-h-24 rounded border border-[#302719] object-cover"
                  />
                </div>
              )}
              {item.stats && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#00D68F]">
                  <span>Delivered: {item.stats.delivered}</span>
                  <span>Read: {item.stats.read}</span>
                  <span>Clicked Deep-Link: {item.stats.clicked}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => toggleSyncedActive(item)}
                className={`h-7 px-2.5 rounded text-[11px] font-mono cursor-pointer ${
                  item.active ? 'bg-[#00D68F]/15 text-[#00D68F]' : 'bg-[#141414] text-[#A6A6A6]'
                }`}
              >
                {item.active ? 'ACTIVE' : 'PAUSED'}
              </button>
              <button
                type="button"
                onClick={() => deleteSynced(item.announcementId)}
                className="h-7 px-2.5 rounded border border-[#FF4D5A]/40 bg-[#FF4D5A]/10 text-[#FF4D5A] text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
                title="Delete across banner, TRADERS post, and notifications"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete All</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Legacy Top-Bar Quick Banners (preserved) */}
      <div className="pt-4 border-t border-[#302719] space-y-3">
        <div className="text-xs font-mono uppercase text-[#A6A6A6]">Quick Top-Bar Only Banners</div>
        <form onSubmit={handleSave} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Banner Title" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
            <select value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]">
              <option value="GOLD">GOLD VIP</option>
              <option value="INFO">INFO</option>
              <option value="WARNING">WARNING</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
            <input type="text" value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} placeholder="CTA Button Label (optional)" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input type="text" required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Banner message text..." className="flex-1 min-w-[240px] h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
            <select value={ctaSection} onChange={(e) => setCtaSection(e.target.value)} className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]">
              <option value="charts">Target: charts</option>
              <option value="vip">Target: TRADERS</option>
              <option value="profile">Target: YOUR PROFILE</option>
              <option value="analysis">Target: analysis</option>
              <option value="signals">Target: signals</option>
            </select>
            <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              <span>Publish Banner</span>
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {items.map((a) => (
            <div key={a.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#F5D76E]">{a.title} <span className="font-mono text-[10px] text-[#A6A6A6]">({a.severity})</span></div>
                  <div className="text-[#A6A6A6] truncate">{a.message}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleActive(a)}
                  className={`h-7 px-2.5 rounded text-[11px] font-mono cursor-pointer ${
                    a.active ? 'bg-[#00D68F]/15 text-[#00D68F]' : 'bg-[#141414] text-[#A6A6A6]'
                  }`}
                >
                  {a.active ? 'ACTIVE' : 'PAUSED'}
                </button>
                <button type="button" onClick={() => remove(a.id)} className="p-1 text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BroadcastNotificationsModule() {
  const [broadcasts, setBroadcasts] = useState<AdminBroadcastNotification[]>([]);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [level, setLevel] = useState<'info' | 'success' | 'warning'>('info');
  const [target, setTarget] = useState<'ALL' | 'VIP' | 'FREE'>('ALL');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ broadcasts: AdminBroadcastNotification[] }>('/api/admin-center/broadcasts');
    setBroadcasts(res.broadcasts || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin-center/broadcasts', {
      method: 'POST',
      body: JSON.stringify({ title: title.trim(), detail: detail.trim(), level, target }),
    });
    setTitle('');
    setDetail('');
    setMsg('Real-time WebSocket notification pushed to connected terminals.');
    await load();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">24 · In-App Notification Broadcasts</h2>
        <p className="text-xs text-[#A6A6A6]">Push live trade alerts, maintenance reminders, and VIP notices instantly via WebSocket.</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <form onSubmit={send} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notification Title" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]">
            <option value="info">INFO</option>
            <option value="success">SUCCESS</option>
            <option value="warning">WARNING</option>
          </select>
          <select value={target} onChange={(e) => setTarget(e.target.value as typeof target)} className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]">
            <option value="ALL">ALL USERS</option>
            <option value="VIP">VIP USERS</option>
            <option value="FREE">FREE USERS</option>
          </select>
        </div>
        <div className="flex gap-2">
          <input type="text" required value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Notification body message..." className="flex-1 h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Send className="w-3.5 h-3.5" />
            <span>Push Live</span>
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {broadcasts.map((b) => (
          <div key={b.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D4AF37]" />
              <div>
                <div className="font-semibold text-[#F5F5F5]">{b.title}</div>
                <div className="text-[#A6A6A6]">{b.detail}</div>
              </div>
            </div>
            <span className="text-[10px] font-mono text-[#A6A6A6]">{new Date(b.createdAt).toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SupportCenterModule() {
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [replyById, setReplyById] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await apiFetch<{ tickets: SupportTicketRecord[] }>('/api/admin-center/support-tickets');
    setTickets(res.tickets || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateTicket = async (id: string, status: SupportTicketRecord['status']) => {
    await apiFetch(`/api/admin-center/support-tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        ...(replyById[id]?.trim() ? { adminReply: replyById[id].trim() } : {}),
      }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">25 · Support &amp; Inquiries Center</h2>
          <p className="text-xs text-[#A6A6A6]">Review user access &amp; payment help tickets and send direct admin replies.</p>
        </div>
        <button type="button" onClick={load} className="h-8 px-2.5 rounded border border-[#302719] bg-[#141414] text-xs text-[#F5D76E] cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {tickets.length === 0 ? (
        <div className="p-5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#A6A6A6]">
          No support tickets submitted yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {tickets.map((t) => (
            <div key={t.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LifeBuoy className="w-4 h-4 text-[#D4AF37]" />
                  <span className="font-semibold text-[#F5F5F5]">{t.subject}</span>
                  <span className="font-mono text-[10px] text-[#A6A6A6]">from {t.displayName} ({t.traderId})</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#1A1710] border border-[#302719] font-mono text-[10px] text-[#F5D76E]">
                  {t.status}
                </span>
              </div>
              <p className="text-[#E5E5E5] bg-[#050505] p-2.5 rounded border border-[#302719]">{t.message}</p>
              {t.adminReply && (
                <div className="text-[#00D68F] font-mono text-[11px]">Last Reply: {t.adminReply}</div>
              )}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={replyById[t.id] || ''}
                  onChange={(e) => setReplyById((prev) => ({ ...prev, [t.id]: e.target.value }))}
                  placeholder="Write admin reply..."
                  className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
                />
                <button
                  type="button"
                  onClick={() => updateTicket(t.id, 'IN_PROGRESS')}
                  className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs text-[#F5F5F5] cursor-pointer"
                >
                  Reply (In Progress)
                </button>
                <button
                  type="button"
                  onClick={() => updateTicket(t.id, 'RESOLVED')}
                  className="h-8 px-3 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Resolve</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
