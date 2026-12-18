import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Plus, RefreshCw, Search } from 'lucide-react';
import type {
  AllSystemsConsensusReport,
  UniversalIndicatorCategory,
  UniversalIndicatorMeta,
  UniversalIndicatorsSummary,
} from '../types/trading';
import { apiFetch } from '../lib/api';

interface RegistryResponse {
  totalCount: number;
  filteredCount: number;
  categories: Array<{ category: UniversalIndicatorCategory; count: number }>;
  items: UniversalIndicatorMeta[];
}

interface EvaluateResponse {
  symbol: string;
  timeframe: string;
  universalIndicators?: UniversalIndicatorsSummary;
  institutionalIntelligence?: AllSystemsConsensusReport;
}

const EVAL_SYMBOLS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD', 'ETHUSD', 'SOLUSD', 'US100'];

export default function UniversalIndicatorsStudio({
  defaultSymbol = 'XAUUSD',
  defaultTimeframe = '1H',
}: {
  defaultSymbol?: string;
  defaultTimeframe?: string;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [registry, setRegistry] = useState<RegistryResponse | null>(null);
  const [loadingRegistry, setLoadingRegistry] = useState(false);

  const [evalSymbol, setEvalSymbol] = useState(defaultSymbol);
  const [evalTimeframe, setEvalTimeframe] = useState(defaultTimeframe);
  const [evalResult, setEvalResult] = useState<EvaluateResponse | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newEvalType, setNewEvalType] = useState<'EMA_CROSS_PRICE' | 'SMA_CROSS_PRICE' | 'RSI_THRESHOLD' | 'ROC_MOMENTUM'>('EMA_CROSS_PRICE');
  const [newPeriod, setNewPeriod] = useState(21);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadRegistry = useCallback(async () => {
    setLoadingRegistry(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        category,
        search,
        limit: '60',
        offset: '0',
      });
      const data = await apiFetch<RegistryResponse>(`/api/indicators/registry?${qs.toString()}`);
      setRegistry(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load indicator registry');
    } finally {
      setLoadingRegistry(false);
    }
  }, [category, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRegistry();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadRegistry]);

  const runLiveEvaluation = async () => {
    setEvaluating(true);
    setError('');
    try {
      const res = await apiFetch<EvaluateResponse>('/api/indicators/evaluate', {
        method: 'POST',
        body: JSON.stringify({ symbol: evalSymbol, timeframe: evalTimeframe }),
      });
      setEvalResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate indicators');
    } finally {
      setEvaluating(false);
    }
  };

  const toggleEnabled = async (ind: UniversalIndicatorMeta) => {
    try {
      await apiFetch(`/api/indicators/${encodeURIComponent(ind.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !ind.enabled }),
      });
      setRegistry((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((x) => (x.id === ind.id ? { ...x, enabled: !ind.enabled } : x)),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Toggle failed');
    }
  };

  const handleRegisterCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCode.trim() || !newDesc.trim()) return;
    setAdding(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ indicator: UniversalIndicatorMeta }>('/api/indicators/register', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          code: newCode.trim().toUpperCase(),
          description: newDesc.trim(),
          evaluatorType: newEvalType,
          defaultParams: { period: newPeriod },
        }),
      });
      setNotice(`Registered "${res.indicator.name}" (${res.indicator.code}) into All-Systems Consensus Engine.`);
      setNewName('');
      setNewCode('');
      setNewDesc('');
      setShowAddForm(false);
      await loadRegistry();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setAdding(false);
    }
  };

  const uiSummary = evalResult?.universalIndicators;
  const consensus = evalResult?.institutionalIntelligence;

  return (
    <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[#302719] flex flex-wrap items-center justify-between gap-3 bg-[#111111]">
        <div>
          <div className="text-sm font-semibold text-[#F5D76E] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#D4AF37]" />
            <span>
              Universal Quantitative Indicator Engine ({registry?.totalCount ?? '1,100+'} Registered Models)
            </span>
          </div>
          <div className="text-[11px] text-[#A6A6A6]">
            Correlation-group deduplicated engine with causal no-lookahead math, multi-asset filtering &amp; future indicator plugin registration.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={evalSymbol}
            onChange={(e) => setEvalSymbol(e.target.value)}
            className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
          >
            {EVAL_SYMBOLS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={evalTimeframe}
            onChange={(e) => setEvalTimeframe(e.target.value)}
            className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
          >
            {['15m', '1H', '4H', '1D'].map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void runLiveEvaluation()}
            disabled={evaluating}
            className="h-8 px-3 rounded bg-[#D4AF37] hover:bg-[#F5D76E] disabled:opacity-50 text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} />
            <span>{evaluating ? 'Evaluating...' : 'Evaluate Live Consensus'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-8 px-3 rounded border border-[#D4AF37]/50 bg-[#1A1710] hover:bg-[#D4AF37] hover:text-[#050505] text-[#F5D76E] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Future Indicator</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="mx-4 mt-3 px-3 py-2 rounded border border-[#00D68F]/40 bg-[#0B1C16] text-xs text-[#00D68F]">
          {notice}
        </div>
      )}
      {error && (
        <div className="mx-4 mt-3 px-3 py-2 rounded border border-[#FF4D5A]/40 bg-[#FF4D5A]/10 text-xs text-[#FF4D5A]">
          {error}
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleRegisterCustom} className="m-4 p-4 rounded border border-[#302719] bg-[#050505] space-y-3">
          <div className="text-xs font-semibold text-[#F5D76E]">
            Register Future Indicator Plugin (Auto-Integrated into Consensus)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Indicator Name (e.g. Hull Trend Filter)"
              className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-[#F5F5F5]"
              required
            />
            <input
              type="text"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="Short Code (e.g. HTF_21)"
              className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] font-mono text-[#F5F5F5]"
              required
            />
            <select
              value={newEvalType}
              onChange={(e) => setNewEvalType(e.target.value as typeof newEvalType)}
              className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-[#F5F5F5]"
            >
              <option value="EMA_CROSS_PRICE">EMA Trend Cross</option>
              <option value="SMA_CROSS_PRICE">SMA Trend Cross</option>
              <option value="RSI_THRESHOLD">RSI Momentum Regime</option>
              <option value="ROC_MOMENTUM">ROC Momentum</option>
            </select>
            <input
              type="number"
              min={2}
              max={500}
              value={newPeriod}
              onChange={(e) => setNewPeriod(Number(e.target.value) || 14)}
              className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] font-mono text-[#F5D76E]"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Technical description & institutional use case..."
              className="flex-1 h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]"
              required
            />
            <button
              type="submit"
              disabled={adding}
              className="h-8 px-4 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold cursor-pointer"
            >
              {adding ? 'Registering...' : 'Register Indicator'}
            </button>
          </div>
        </form>
      )}

      {uiSummary && (
        <div className="m-4 p-3.5 rounded border border-[#302719] bg-[#050505] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
            <span className="text-[#F5D76E] font-bold">
              {evalResult?.symbol} ({evalResult?.timeframe}) LIVE EVALUATION
            </span>
            <span className="text-[#A6A6A6] tabular-nums">
              Analyzed: {uiSummary.analyzedCount} · N/A: {uiSummary.notApplicableCount} · Unavail:{' '}
              {uiSummary.unavailableCount}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
            <div className="rounded border border-[#302719] bg-[#0D0D0D] p-2">
              <div className="text-[#A6A6A6]">DEDUPED SCORE</div>
              <div className="text-sm font-bold text-[#F5D76E] tabular-nums">
                {uiSummary.dedupedScore}/100 ({uiSummary.dominantBias})
              </div>
            </div>
            <div className="rounded border border-[#302719] bg-[#0D0D0D] p-2">
              <div className="text-[#A6A6A6]">BULL GROUPS</div>
              <div className="text-sm font-bold text-[#00D68F] tabular-nums">{uiSummary.bullishGroupCount}</div>
            </div>
            <div className="rounded border border-[#302719] bg-[#0D0D0D] p-2">
              <div className="text-[#A6A6A6]">BEAR GROUPS</div>
              <div className="text-sm font-bold text-[#FF4D5A] tabular-nums">{uiSummary.bearishGroupCount}</div>
            </div>
            <div className="rounded border border-[#302719] bg-[#0D0D0D] p-2">
              <div className="text-[#A6A6A6]">REGIME</div>
              <div className="text-[11px] font-bold text-[#F5F5F5] truncate">
                {consensus?.marketRegime.replace(/_/g, ' ') || '—'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#A6A6A6] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 1,100+ indicators (EMA, Supertrend, Ichimoku, Hurst, SMC, Harmonic, CVD...)"
              className="w-full h-8 pl-8 pr-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
          >
            <option value="ALL">ALL CATEGORIES ({registry?.totalCount ?? '1100+'})</option>
            {(registry?.categories || []).map((c) => (
              <option key={c.category} value={c.category}>
                {c.category.replace(/_/g, ' ')} ({c.count})
              </option>
            ))}
          </select>
        </div>

        <div className="border border-[#302719] rounded overflow-hidden">
          <div className="max-h-72 overflow-y-auto divide-y divide-[#302719] bg-[#050505]">
            {loadingRegistry && !registry ? (
              <div className="p-4 text-center text-xs text-[#A6A6A6]">Loading Universal Indicator Registry...</div>
            ) : (registry?.items || []).length === 0 ? (
              <div className="p-4 text-center text-xs text-[#A6A6A6]">No matching indicators found.</div>
            ) : (
              (registry?.items || []).map((ind) => (
                <div key={ind.id} className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-[#111111]">
                  <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={ind.enabled}
                      onChange={() => void toggleEnabled(ind)}
                      className="w-3.5 h-3.5 accent-[#D4AF37] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#F5F5F5] truncate">{ind.name}</span>
                        <span className="px-1.5 py-0.2 rounded bg-[#1A1710] border border-[#302719] text-[10px] font-mono text-[#F5D76E]">
                          {ind.code}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#A6A6A6] truncate">
                        {ind.formulaSummary} · Group: {ind.correlationGroup} · Assets: {ind.applicableAssets.join('/')}
                      </div>
                    </div>
                  </label>
                  <span className="text-[10px] font-mono text-[#A6A6A6] shrink-0">
                    {ind.category.replace(/_/g, ' ')}
                  </span>
                </div>
              ))
            )}
          </div>
          {registry && (
            <div className="px-3 py-1.5 bg-[#0D0D0D] border-t border-[#302719] text-[10px] font-mono text-[#A6A6A6] flex justify-between">
              <span>Showing {registry.items.length} of {registry.filteredCount} matching indicators</span>
              <span>Total Registry: {registry.totalCount}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
