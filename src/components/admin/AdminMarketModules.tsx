import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CandlestickChart,
  ImagePlus,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, getAdminSessionToken } from '../../lib/api';
import { ALL_TIMEFRAMES, getOrderedAvailableTimeframes } from '../../lib/timezones';
import AssetLogo from '../AssetLogo';
import AdminIndicatorsControlCenter from './AdminIndicatorsControlCenter';
import AdminTradingToolsControlCenter from './AdminTradingToolsControlCenter';
import type {
  DynamicInstrumentConfig,
  MarketProviderAdminConfig,
  TradingToolsAndIndicatorsControl,
} from '../../types/admin';

const ALL_INDICATOR_KEYS = [
  'ema8',
  'ema13',
  'ema20',
  'ema50',
  'ema100',
  'ema200',
  'ema500',
  'rsi',
  'macd',
  'bollinger',
  'atr',
  'supertrend',
  'vwap',
  'volume',
];

const ALL_TOOL_KEYS = [
  'trendline',
  'horizontal_line',
  'fibonacci',
  'long_position',
  'short_position',
  'rectangle',
  'ict_fvg',
  'ict_ob',
  'smc_zones',
  'session_levels',
];

export function InstrumentsManagerModule({
  categoryFilter,
  onPolicyUpdated,
}: {
  categoryFilter: 'CRYPTO' | 'FOREX_ALL';
  onPolicyUpdated: () => void;
}) {
  const [instruments, setInstruments] = useState<DynamicInstrumentConfig[]>([]);
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'CRYPTO' | 'FOREX' | 'GOLD' | 'INDEX'>(
    categoryFilter === 'CRYPTO' ? 'CRYPTO' : 'FOREX'
  );
  const [baseCurrency, setBaseCurrency] = useState('');
  const [quoteCurrency, setQuoteCurrency] = useState('');
  const [exchange, setExchange] = useState('');
  const [decimals, setDecimals] = useState(categoryFilter === 'CRYPTO' ? '4' : '5');
  const [pipSize, setPipSize] = useState(categoryFilter === 'CRYPTO' ? '0.01' : '0.0001');
  const [uploadingSym, setUploadingSym] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ instruments: DynamicInstrumentConfig[] }>('/api/admin-center/instruments');
    setInstruments(res.instruments || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = instruments.filter((i) =>
    categoryFilter === 'CRYPTO' ? i.category === 'CRYPTO' : i.category !== 'CRYPTO'
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/admin-center/instruments', {
        method: 'POST',
        body: JSON.stringify({
          symbol: symbol.trim().toUpperCase(),
          name: name.trim() || symbol.trim().toUpperCase(),
          category,
          ...(baseCurrency.trim() ? { baseCurrency: baseCurrency.trim().toUpperCase() } : {}),
          ...(quoteCurrency.trim() ? { quoteCurrency: quoteCurrency.trim().toUpperCase() } : {}),
          ...(exchange.trim() ? { exchange: exchange.trim() } : {}),
          decimals: Number(decimals) || 4,
          pipSize: Number(pipSize) || 0.0001,
          contractSize: category === 'CRYPTO' ? 1 : 100000,
          providerLabel: category === 'CRYPTO' ? 'Binance Spot/Futures' : 'FX Interbank / Yahoo',
          enabled: true,
          featured: true,
          accessTier: 'FREE',
        }),
      });
      setSymbol('');
      setName('');
      setBaseCurrency('');
      setQuoteCurrency('');
      setExchange('');
      setMsg('Instrument added & activated across Market Watch + Live Charts.');
      await load();
      onPolicyUpdated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to save instrument');
    }
  };

  const handlePatch = async (sym: string, patch: Partial<DynamicInstrumentConfig>) => {
    await apiFetch(`/api/admin-center/instruments/${encodeURIComponent(sym)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await load();
    onPolicyUpdated();
  };

  const handleDelete = async (sym: string) => {
    await apiFetch(`/api/admin-center/instruments/${encodeURIComponent(sym)}`, { method: 'DELETE' });
    await load();
    onPolicyUpdated();
  };

  const handleUploadLogo = async (sym: string, file: File) => {
    setErr('');
    setMsg('');
    setUploadingSym(sym);
    try {
      const token = getAdminSessionToken();
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`/api/admin-center/instruments/${encodeURIComponent(sym)}/logo`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: form,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Logo upload failed');
      setMsg(`Custom logo updated for ${sym}.`);
      await load();
      onPolicyUpdated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to upload symbol logo');
    } finally {
      setUploadingSym(null);
    }
  };

  const handleRemoveLogo = async (sym: string) => {
    setErr('');
    setMsg('');
    setUploadingSym(sym);
    try {
      await apiFetch(`/api/admin-center/instruments/${encodeURIComponent(sym)}/logo`, {
        method: 'DELETE',
      });
      setMsg(`Restored default built-in logo for ${sym}.`);
      await load();
      onPolicyUpdated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to remove symbol logo');
    } finally {
      setUploadingSym(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">
          {categoryFilter === 'CRYPTO'
            ? '15 · Crypto Coins & Logos Management'
            : '16 · Forex Pairs, Gold, Indices & Logos Management'}
        </h2>
        <p className="text-xs text-[#A6A6A6]">
          Add new real-time pairs, upload custom PNG/JPEG/WEBP symbol logos, set base/quote currencies, toggle market visibility, or gate access under LOCK AH.
        </p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}
      {err && <div className="p-2.5 rounded bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]">{err}</div>}

      <form onSubmit={handleAdd} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 flex flex-wrap items-end gap-2.5">
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Symbol *</label>
          <input
            type="text"
            required
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder={categoryFilter === 'CRYPTO' ? 'AVAXUSD' : 'AUDJPY'}
            className="w-28 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Display Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={categoryFilter === 'CRYPTO' ? 'Avalanche / USD' : 'AUD / JPY'}
            className="w-40 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Base</label>
          <input
            type="text"
            value={baseCurrency}
            onChange={(e) => setBaseCurrency(e.target.value)}
            placeholder={categoryFilter === 'CRYPTO' ? 'AVAX' : 'AUD'}
            className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Quote</label>
          <input
            type="text"
            value={quoteCurrency}
            onChange={(e) => setQuoteCurrency(e.target.value)}
            placeholder={categoryFilter === 'CRYPTO' ? 'USD' : 'JPY'}
            className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Exchange</label>
          <input
            type="text"
            value={exchange}
            onChange={(e) => setExchange(e.target.value)}
            placeholder={categoryFilter === 'CRYPTO' ? 'Binance' : 'OANDA'}
            className="w-24 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
        </div>
        {categoryFilter !== 'CRYPTO' && (
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]">
              <option value="FOREX">FOREX</option>
              <option value="GOLD">GOLD</option>
              <option value="INDEX">INDEX</option>
            </select>
          </div>
        )}
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Decimals</label>
          <input type="number" min="0" max="8" value={decimals} onChange={(e) => setDecimals(e.target.value)} className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Pip Size</label>
          <input type="number" step="0.00001" value={pipSize} onChange={(e) => setPipSize(e.target.value)} className="w-24 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
        </div>
        <button type="submit" className="h-8 px-3.5 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
          <Plus className="w-3.5 h-3.5" />
          <span>Add Pair</span>
        </button>
      </form>

      <div className="space-y-2">
        {filtered.map((inst) => (
          <div key={inst.symbol} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <AssetLogo
                symbol={inst.symbol}
                logoUrl={inst.logoUrl}
                category={inst.category}
                baseCurrency={inst.baseCurrency}
                quoteCurrency={inst.quoteCurrency}
                size="md"
              />
              <div className="min-w-0">
                <div className="text-xs font-mono font-bold text-[#F5D76E] truncate">
                  {inst.symbol} <span className="font-sans font-normal text-[#F5F5F5]">· {inst.name}</span>
                </div>
                <div className="text-[10px] font-mono text-[#A6A6A6] truncate">
                  {inst.category} · {inst.decimals} dec · {inst.exchange || inst.providerLabel}
                  {inst.logoUrl ? ' · Custom Logo' : ' · Built-in Vector'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <label className="h-7 px-2.5 rounded border border-[#302719] bg-[#111111] hover:border-[#D4AF37] text-[11px] text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                <ImagePlus className="w-3 h-3" />
                <span>{uploadingSym === inst.symbol ? 'Uploading...' : inst.logoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handleUploadLogo(inst.symbol, file);
                  }}
                />
              </label>
              {inst.logoUrl && (
                <button
                  type="button"
                  onClick={() => void handleRemoveLogo(inst.symbol)}
                  title="Remove custom logo and restore built-in vector/flag icon"
                  className="h-7 px-2 rounded border border-[#302719] bg-[#050505] hover:border-[#FF4D5A] text-[11px] text-[#A6A6A6] hover:text-[#FF4D5A] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inst.enabled}
                  onChange={(e) => handlePatch(inst.symbol, { enabled: e.target.checked })}
                  className="accent-[#D4AF37]"
                />
                <span>Enabled</span>
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inst.featured}
                  onChange={(e) => handlePatch(inst.symbol, { featured: e.target.checked })}
                  className="accent-[#D4AF37]"
                />
                <span>Featured</span>
              </label>
              <select
                value={inst.accessTier}
                onChange={(e) => handlePatch(inst.symbol, { accessTier: e.target.value as 'FREE' | 'LOCK_AH' })}
                className="h-7 px-2 rounded bg-[#050505] border border-[#302719] text-[11px] text-[#F5D76E]"
              >
                <option value="FREE">FREE</option>
                <option value="LOCK_AH">LOCK AH</option>
              </select>
              {inst.isCustom && (
                <button type="button" onClick={() => handleDelete(inst.symbol)} className="text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ProviderCredFormState {
  apiKey: string;
  apiSecret: string;
  accountId: string;
  environment: 'practice' | 'live' | 'mainnet' | 'testnet';
  customBaseUrl: string;
}

export function ProvidersCenterModule() {
  const [providers, setProviders] = useState<MarketProviderAdminConfig[]>([]);
  const [liveHealth, setLiveHealth] = useState<Record<string, unknown>>({});
  const [testing, setTesting] = useState(false);
  const [testingProviderId, setTestingProviderId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [credForms, setCredForms] = useState<Record<string, ProviderCredFormState>>({});
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Custom Provider form
  const [newName, setNewName] = useState('');
  const [newScope, setNewScope] = useState<MarketProviderAdminConfig['assetScope']>('FOREX');
  const [newEnv, setNewEnv] = useState<'practice' | 'live' | 'mainnet' | 'testnet'>('live');
  const [newPriority, setNewPriority] = useState('2');
  const [newUrl, setNewUrl] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [newAccountId, setNewAccountId] = useState('');
  const [newNote, setNewNote] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ providers: MarketProviderAdminConfig[]; liveHealth: Record<string, unknown> }>(
      '/api/admin-center/providers'
    );
    const list = res.providers || [];
    setProviders(list);
    setLiveHealth(res.liveHealth || {});
    setCredForms((prev) => {
      const next: Record<string, ProviderCredFormState> = { ...prev };
      for (const p of list) {
        if (!next[p.id]) {
          next[p.id] = {
            apiKey: '',
            apiSecret: '',
            accountId: '',
            environment: p.environment || (p.id.includes('oanda') ? 'practice' : 'live'),
            customBaseUrl: p.customBaseUrl || '',
          };
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patchProvider = async (
    id: string,
    patch: Partial<MarketProviderAdminConfig> & {
      apiKey?: string;
      apiSecret?: string;
      accountId?: string;
      clearCredentials?: boolean;
    }
  ) => {
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/admin-center/providers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await load();
      setMsg(`Updated provider configuration for ${id}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to update provider');
    }
  };

  const saveCredentials = async (id: string) => {
    const f = credForms[id];
    if (!f) return;
    await patchProvider(id, {
      ...(f.apiKey.trim() ? { apiKey: f.apiKey.trim() } : {}),
      ...(f.apiSecret.trim() ? { apiSecret: f.apiSecret.trim() } : {}),
      ...(f.accountId.trim() ? { accountId: f.accountId.trim() } : {}),
      environment: f.environment,
      customBaseUrl: f.customBaseUrl.trim(),
    });
    setCredForms((prev) => ({
      ...prev,
      [id]: { ...prev[id], apiKey: '', apiSecret: '', accountId: '' },
    }));
  };

  const clearCredentials = async (id: string) => {
    await patchProvider(id, { clearCredentials: true });
  };

  const testSingleProvider = async (id: string) => {
    setTestingProviderId(id);
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ ok: boolean; message: string; liveHealth: Record<string, unknown> }>(
        `/api/admin-center/providers/${encodeURIComponent(id)}/test`,
        { method: 'POST' }
      );
      setLiveHealth(res.liveHealth || {});
      await load();
      if (res.ok) setMsg(res.message);
      else setErr(res.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Connection test failed');
    } finally {
      setTestingProviderId(null);
    }
  };

  const createProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/admin-center/providers', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          assetScope: newScope,
          priority: Number(newPriority) || 2,
          environment: newEnv,
          customBaseUrl: newUrl.trim(),
          apiKey: newKey.trim(),
          apiSecret: newSecret.trim(),
          accountId: newAccountId.trim(),
          adminNote: newNote.trim(),
        }),
      });
      setNewName('');
      setNewUrl('');
      setNewKey('');
      setNewSecret('');
      setNewAccountId('');
      setNewNote('');
      setMsg('Custom Market Data Provider added & credentials stored on server.');
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create custom provider');
    }
  };

  const deleteProvider = async (id: string) => {
    setErr('');
    setMsg('');
    await apiFetch(`/api/admin-center/providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setMsg(`Deleted custom provider ${id}.`);
    await load();
  };

  const testRefresh = async () => {
    setTesting(true);
    try {
      const res = await apiFetch<{ liveHealth: Record<string, unknown> }>('/api/admin-center/providers/test-refresh', {
        method: 'POST',
      });
      setLiveHealth(res.liveHealth || {});
      setMsg('Live market feeds warmed.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">17 · Market Data Provider Center</h2>
          <p className="text-xs text-[#A6A6A6]">Manage provider routing priorities, runtime API keys/secrets, custom endpoints, and live connection tests.</p>
        </div>
        <button
          type="button"
          disabled={testing}
          onClick={testRefresh}
          className="h-8 px-3 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
          <span>{testing ? 'Warming Feeds...' : 'Test & Warm Live Feeds'}</span>
        </button>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}
      {err && <div className="p-2.5 rounded bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]">{err}</div>}

      <div className="space-y-2.5">
        {providers.map((p) => {
          const isOpen = expandedId === p.id;
          const form = credForms[p.id] || {
            apiKey: '',
            apiSecret: '',
            accountId: '',
            environment: p.environment || 'live',
            customBaseUrl: p.customBaseUrl || '',
          };
          return (
            <div key={p.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Activity className="w-4 h-4 text-[#D4AF37]" />
                    <span className="text-sm font-semibold text-[#F5F5F5]">{p.name}</span>
                    <span className="text-[10px] font-mono text-[#A6A6A6]">({p.assetScope})</span>
                    {p.hasApiKey && (
                      <span className="px-1.5 py-0.5 rounded bg-[#00D68F]/15 border border-[#00D68F]/40 text-[10px] font-mono text-[#00D68F] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Key: {p.apiKeyMasked}
                      </span>
                    )}
                    {!p.hasApiKey && p.envConfigured && (
                      <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[10px] font-mono text-[#F5D76E]">
                        Env Key Active
                      </span>
                    )}
                    {p.lastTestStatus && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${p.lastTestStatus === 'OK' ? 'bg-[#00D68F]/10 text-[#00D68F]' : 'bg-[#FF4D5A]/10 text-[#FF4D5A]'}`}>
                        Test: {p.lastTestStatus}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#A6A6A6] mt-0.5">
                    {p.adminNote}
                    {p.lastTestMessage ? ` · Last Test: ${p.lastTestMessage}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : p.id)}
                    className="h-7 px-2.5 rounded border border-[#D4AF37]/50 bg-[#1A1710] text-[11px] text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{isOpen ? 'Hide Keys' : 'API Keys / Endpoint'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={testingProviderId === p.id}
                    onClick={() => testSingleProvider(p.id)}
                    className="h-7 px-2.5 rounded border border-[#302719] bg-[#141414] text-[11px] text-[#F5F5F5] cursor-pointer"
                  >
                    {testingProviderId === p.id ? 'Testing...' : 'Test'}
                  </button>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <span className="text-[#A6A6A6]">Priority</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      defaultValue={p.priority}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v !== p.priority) void patchProvider(p.id, { priority: v });
                      }}
                      className="w-12 h-7 px-1.5 rounded bg-[#050505] border border-[#302719] text-[#F5D76E] text-center"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p.enabled}
                      onChange={(e) => patchProvider(p.id, { enabled: e.target.checked })}
                      className="accent-[#D4AF37]"
                    />
                    <span>Enabled</span>
                  </label>
                  {p.isCustom && (
                    <button
                      type="button"
                      onClick={() => deleteProvider(p.id)}
                      className="p-1 text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer"
                      title="Delete Custom Provider"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {isOpen && (
                <div className="pt-3 border-t border-[#302719] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">
                      API Key / Token {p.hasApiKey ? `(${p.apiKeyMasked})` : ''}
                    </label>
                    <input
                      type="password"
                      value={form.apiKey}
                      onChange={(e) =>
                        setCredForms((prev) => ({
                          ...prev,
                          [p.id]: { ...form, apiKey: e.target.value },
                        }))
                      }
                      placeholder={p.hasApiKey ? 'Enter new key to replace saved key' : 'Enter API key / bearer token'}
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">
                      API Secret (Optional) {p.hasApiSecret ? `(${p.apiSecretMasked})` : ''}
                    </label>
                    <input
                      type="password"
                      value={form.apiSecret}
                      onChange={(e) =>
                        setCredForms((prev) => ({
                          ...prev,
                          [p.id]: { ...form, apiSecret: e.target.value },
                        }))
                      }
                      placeholder={p.hasApiSecret ? 'Enter new secret to replace' : 'Optional API secret'}
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">
                      Account / Client ID {p.hasAccountId ? `(${p.accountIdMasked})` : ''}
                    </label>
                    <input
                      type="text"
                      value={form.accountId}
                      onChange={(e) =>
                        setCredForms((prev) => ({
                          ...prev,
                          [p.id]: { ...form, accountId: e.target.value },
                        }))
                      }
                      placeholder="Optional account ID"
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Environment</label>
                    <select
                      value={form.environment}
                      onChange={(e) =>
                        setCredForms((prev) => ({
                          ...prev,
                          [p.id]: { ...form, environment: e.target.value as ProviderCredFormState['environment'] },
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5D76E]"
                    >
                      <option value="live">Live / Production</option>
                      <option value="practice">Practice (OANDA)</option>
                      <option value="mainnet">Mainnet (Crypto)</option>
                      <option value="testnet">Testnet (Sandbox)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Custom Endpoint / Base URL (Optional)</label>
                    <input
                      type="url"
                      value={form.customBaseUrl}
                      onChange={(e) =>
                        setCredForms((prev) => ({
                          ...prev,
                          [p.id]: { ...form, customBaseUrl: e.target.value },
                        }))
                      }
                      placeholder="https://... or wss://..."
                      className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-end gap-2 pt-1">
                    {(p.hasApiKey || p.hasApiSecret || p.hasAccountId) && (
                      <button
                        type="button"
                        onClick={() => clearCredentials(p.id)}
                        className="h-8 px-3 rounded border border-[#FF4D5A]/40 bg-[#FF4D5A]/10 text-xs font-mono text-[#FF4D5A] cursor-pointer"
                      >
                        Clear Saved Credentials
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => saveCredentials(p.id)}
                      className="h-8 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer"
                    >
                      Save Credentials
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Custom Market Data Provider */}
      <form onSubmit={createProvider} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#F5D76E] font-semibold">
          <Plus className="w-4 h-4 text-[#D4AF37]" />
          <span>Add Custom Market Data Provider / API Key</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Provider Name (e.g. TwelveData)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]" />
          <select value={newScope} onChange={(e) => setNewScope(e.target.value as MarketProviderAdminConfig['assetScope'])} className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5D76E]">
            <option value="FOREX">FOREX</option>
            <option value="CRYPTO">CRYPTO</option>
            <option value="GOLD">GOLD</option>
            <option value="MACRO">MACRO</option>
          </select>
          <select value={newEnv} onChange={(e) => setNewEnv(e.target.value as ProviderCredFormState['environment'])} className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]">
            <option value="live">Live</option>
            <option value="practice">Practice</option>
            <option value="mainnet">Mainnet</option>
            <option value="testnet">Testnet</option>
          </select>
          <input type="number" min={1} max={10} value={newPriority} onChange={(e) => setNewPriority(e.target.value)} placeholder="Priority (1-10)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5D76E]" />
          <input type="url" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="Base Endpoint URL (https://...)" className="sm:col-span-2 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]" />
          <input type="password" value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="API Key (stored on server)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]" />
          <input type="password" value={newSecret} onChange={(e) => setNewSecret(e.target.value)} placeholder="API Secret (optional)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]" />
          <input type="text" value={newAccountId} onChange={(e) => setNewAccountId(e.target.value)} placeholder="Account ID (optional)" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5]" />
          <input type="text" value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Routing / Failover Note" className="sm:col-span-2 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]" />
          <button type="submit" className="h-8 px-3.5 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Provider</span>
          </button>
        </div>
      </form>

      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4">
        <h3 className="text-xs font-mono uppercase text-[#F5D76E] mb-2">Live Provider Telemetry</h3>
        <pre className="text-[11px] font-mono text-[#A6A6A6] overflow-x-auto whitespace-pre-wrap">
          {JSON.stringify(liveHealth, null, 2)}
        </pre>
      </div>
    </div>
  );
}

export function ChartsIndicatorsToolsModule({
  activeView,
  onPolicyUpdated,
}: {
  activeView: '18_timeframes' | '19_indicators' | '20_tools';
  onPolicyUpdated: () => void;
}) {
  const [controls, setControls] = useState<TradingToolsAndIndicatorsControl | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [newTf, setNewTf] = useState('');
  const [newTfLabel, setNewTfLabel] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ controls: TradingToolsAndIndicatorsControl }>('/api/admin-center/tools-controls');
    setControls(res.controls);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const savePatch = async (patch: Partial<TradingToolsAndIndicatorsControl>) => {
    setErr('');
    const res = await apiFetch<{ controls: TradingToolsAndIndicatorsControl }>('/api/admin-center/tools-controls', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setControls(res.controls);
    setMsg('Saved control configuration.');
    onPolicyUpdated();
  };

  const handleAddTimeframe = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ controls: TradingToolsAndIndicatorsControl; addedTf: string }>('/api/admin-center/timeframes', {
        method: 'POST',
        body: JSON.stringify({ tf: newTf.trim(), label: newTfLabel.trim() || undefined }),
      });
      setControls(res.controls);
      setNewTf('');
      setNewTfLabel('');
      setMsg(`Timeframe ${res.addedTf} added & activated across Live Charts & AI Analysis.`);
      onPolicyUpdated();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to add timeframe');
    }
  };

  const handleDeleteTimeframe = async (tf: string) => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ controls: TradingToolsAndIndicatorsControl }>(
        `/api/admin-center/timeframes/${encodeURIComponent(tf)}`,
        { method: 'DELETE' }
      );
      setControls(res.controls);
      setMsg(`Removed custom timeframe ${tf}.`);
      onPolicyUpdated();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to delete timeframe');
    }
  };

  if (!controls) {
    return <div className="text-xs font-mono text-[#A6A6A6]">Loading control configuration...</div>;
  }

  const toggleItem = (list: string[], key: string) =>
    list.includes(key) ? list.filter((x) => x !== key) : [...list, key];

  const orderedTimeframes = getOrderedAvailableTimeframes(
    Array.from(new Set([...ALL_TIMEFRAMES, ...controls.enabledTimeframes])),
    controls.customTimeframes
  );
  const customTfSet = new Set((controls.customTimeframes || []).map((c) => c.tf));

  const title =
    activeView === '18_timeframes'
      ? '18 · Charts & Timeframes Control'
      : activeView === '19_indicators'
      ? '19 · Indicators Control'
      : '20 · Trading Tools Manager';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">{title}</h2>
        <p className="text-xs text-[#A6A6A6]">
          Global runtime rules synced to terminal charts, indicator drawers, drawing limits, and AI quotas.
        </p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}
      {err && <div className="p-2.5 rounded bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]">{err}</div>}

      {activeView === '18_timeframes' && (
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono text-[#F5D76E]">
            <CandlestickChart className="w-4 h-4" />
            <span>Enabled Chart Timeframes</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {orderedTimeframes.map((tf) => {
              const active = controls.enabledTimeframes.includes(tf);
              const isCustom = customTfSet.has(tf);
              return (
                <div key={tf} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => savePatch({ enabledTimeframes: toggleItem(controls.enabledTimeframes, tf) })}
                    className={`h-8 px-3 border text-xs font-mono cursor-pointer ${
                      isCustom ? 'rounded-l' : 'rounded'
                    } ${
                      active ? 'bg-[#D4AF37] text-[#050505] border-[#D4AF37] font-bold' : 'bg-[#050505] border-[#302719] text-[#A6A6A6]'
                    }`}
                  >
                    {tf}
                  </button>
                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTimeframe(tf)}
                      title={`Delete custom timeframe ${tf}`}
                      className="h-8 px-2 rounded-r border border-l-0 border-[#302719] bg-[#141414] hover:text-[#FF4D5A] text-[#A6A6A6] text-xs cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add New Custom Timeframe */}
          <form onSubmit={handleAddTimeframe} className="pt-3 border-t border-[#302719] flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Add New Timeframe *</label>
              <input
                type="text"
                required
                value={newTf}
                onChange={(e) => setNewTf(e.target.value)}
                placeholder="e.g. 10m, 45m, 3H, 6H, 12H, 3D"
                className="w-52 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Display Label (Optional)</label>
              <input
                type="text"
                value={newTfLabel}
                onChange={(e) => setNewTfLabel(e.target.value)}
                placeholder="e.g. 6 Hours"
                className="w-40 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
              />
            </div>
            <button type="submit" className="h-8 px-3.5 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              <span>Add Timeframe</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#302719]">
            <div>
              <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Default Symbol</label>
              <input
                type="text"
                defaultValue={controls.defaultSymbol}
                onBlur={(e) => savePatch({ defaultSymbol: e.target.value.trim().toUpperCase() })}
                className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Default Timeframe</label>
              <select
                value={controls.defaultTimeframe}
                onChange={(e) => savePatch({ defaultTimeframe: e.target.value })}
                className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
              >
                {orderedTimeframes.map((tf) => <option key={tf} value={tf}>{tf}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#F5F5F5] pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={controls.multiChartEnabled}
                onChange={(e) => savePatch({ multiChartEnabled: e.target.checked })}
                className="accent-[#D4AF37]"
              />
              <span>Multi-Chart Split Layouts Enabled</span>
            </label>
          </div>
        </div>
      )}

      {activeView === '19_indicators' && (
        <AdminIndicatorsControlCenter
          controls={controls}
          onSaveControls={savePatch}
          onPolicyUpdated={onPolicyUpdated}
        />
      )}

      {activeView === '20_tools' && (
        <AdminTradingToolsControlCenter
          controls={controls}
          onSaveControls={savePatch}
          onPolicyUpdated={onPolicyUpdated}
        />
      )}
    </div>
  );
}
