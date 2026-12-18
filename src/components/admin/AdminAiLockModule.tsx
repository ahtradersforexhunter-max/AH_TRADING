import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Unlock,
  UserX,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type {
  AdminUserSummary,
  AiAccessAuditEntry,
  AiAccessControlConfig,
  GlobalAiAccessMode,
  UserAiAccessMode,
} from '../../types/admin';

interface AdminAiLockModuleProps {
  onPolicyUpdated: () => void;
}

const GLOBAL_MODES: Array<{
  mode: GlobalAiAccessMode;
  title: string;
  desc: string;
  accent: string;
}> = [
  {
    mode: 'FREE_FOR_EVERYONE',
    title: 'Free AI for Everyone',
    desc: 'All traders can use AI Assistant, AI Setup Scanner, Semantic Search & Vision unless individually locked.',
    accent: 'border-[#00D68F]/60 bg-[#00D68F]/10 text-[#00D68F]',
  },
  {
    mode: 'PAID_SUBSCRIPTION_REQUIRED',
    title: 'Paid Subscription Required',
    desc: 'Only Paid / VIP / Lifetime-Free / Temp-Free users can use AI. Free users see an unlock & payment screen.',
    accent: 'border-[#D4AF37]/70 bg-[#D4AF37]/10 text-[#F5D76E]',
  },
  {
    mode: 'LOCK_AI_FOR_EVERYONE',
    title: 'LOCK AI for Everyone',
    desc: 'Emergency global AI freeze for all non-admin accounts. Manual charts, drawings & indicators remain open.',
    accent: 'border-[#FF4D5A]/70 bg-[#FF4D5A]/10 text-[#FF4D5A]',
  },
];

function statusBadgeCls(status?: string): string {
  switch (status) {
    case 'LIFETIME_FREE':
    case 'FREE_FOR_ALL':
    case 'PAID_ACTIVE':
      return 'bg-[#00D68F]/15 text-[#00D68F] border-[#00D68F]/40';
    case 'TEMPORARY_FREE':
      return 'bg-[#D4AF37]/15 text-[#F5D76E] border-[#D4AF37]/40';
    case 'EXPIRED':
    case 'SUBSCRIPTION_REQUIRED':
      return 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40';
    default:
      return 'bg-[#FF4D5A]/15 text-[#FF4D5A] border-[#FF4D5A]/40';
  }
}

export function AdminAiLockModule({ onPolicyUpdated }: AdminAiLockModuleProps) {
  const [config, setConfig] = useState<AiAccessControlConfig | null>(null);
  const [auditLogs, setAuditLogs] = useState<AiAccessAuditEntry[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [busyTraderId, setBusyTraderId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Editable global config form fields
  const [globalMode, setGlobalMode] = useState<GlobalAiAccessMode>('PAID_SUBSCRIPTION_REQUIRED');
  const [lockBannerMessage, setLockBannerMessage] = useState('');
  const [subscriptionPromptMessage, setSubscriptionPromptMessage] = useState('');
  const [allowFreeTrial, setAllowFreeTrial] = useState(false);
  const [defaultTrialDays, setDefaultTrialDays] = useState(7);
  const [globalReason, setGlobalReason] = useState('');

  // Per-user quick override parameters
  const [tempDays, setTempDays] = useState('7');
  const [paidDays, setPaidDays] = useState('30');
  const [userReason, setUserReason] = useState('');
  const [selectedTraderIds, setSelectedTraderIds] = useState<string[]>([]);

  const loadData = useCallback(async (query = searchQuery) => {
    setLoading(true);
    setError('');
    try {
      const [cfgRes, usersRes] = await Promise.all([
        apiFetch<{ config: AiAccessControlConfig; auditLogs: AiAccessAuditEntry[] }>(
          '/api/admin-center/ai-access'
        ),
        apiFetch<{ users: AdminUserSummary[] }>(
          `/api/admin-center/ai-access/users?q=${encodeURIComponent(query.trim())}`
        ),
      ]);
      setConfig(cfgRes.config);
      setGlobalMode(cfgRes.config.globalMode);
      setLockBannerMessage(cfgRes.config.lockBannerMessage);
      setSubscriptionPromptMessage(cfgRes.config.subscriptionPromptMessage);
      setAllowFreeTrial(cfgRes.config.allowFreeTrial);
      setDefaultTrialDays(cfgRes.config.defaultTrialDays);
      setAuditLogs(cfgRes.auditLogs || []);
      setUsers(usersRes.users || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load LOCK AI settings');
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    void loadData('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveGlobal = async (overrideMode?: GlobalAiAccessMode) => {
    const targetMode = overrideMode || globalMode;
    setSavingGlobal(true);
    setNotice('');
    setError('');
    try {
      const res = await apiFetch<{
        config: AiAccessControlConfig;
        auditLogs: AiAccessAuditEntry[];
      }>('/api/admin-center/ai-access', {
        method: 'PATCH',
        body: JSON.stringify({
          globalMode: targetMode,
          lockBannerMessage: lockBannerMessage.trim(),
          subscriptionPromptMessage: subscriptionPromptMessage.trim(),
          allowFreeTrial,
          defaultTrialDays: Number(defaultTrialDays) || 7,
          reason: globalReason.trim() || `Global mode switched to ${targetMode}`,
        }),
      });
      setConfig(res.config);
      setGlobalMode(res.config.globalMode);
      setAuditLogs(res.auditLogs || []);
      setGlobalReason('');
      setNotice(`Global AI Policy updated -> ${res.config.globalMode}`);
      onPolicyUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update global AI mode');
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleUpdateUserAi = async (
    user: AdminUserSummary,
    mode: UserAiAccessMode
  ) => {
    setBusyTraderId(user.traderId);
    setNotice('');
    setError('');
    try {
      const res = await apiFetch<{ auditLogs: AiAccessAuditEntry[] }>(
        `/api/admin-center/ai-access/users/${encodeURIComponent(user.traderId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            mode,
            durationDays:
              mode === 'TEMPORARY_FREE'
                ? Math.max(1, Number(tempDays) || 7)
                : mode === 'PAID_SUBSCRIPTION'
                ? Math.max(1, Number(paidDays) || 30)
                : undefined,
            reason:
              userReason.trim() ||
              `${mode} applied for ${user.ahUid} (${user.displayName})`,
          }),
        }
      );
      setAuditLogs(res.auditLogs || []);
      setNotice(`Updated ${user.ahUid} (${user.displayName}) -> ${mode}`);
      await loadData(searchQuery);
      onPolicyUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update user AI access');
    } finally {
      setBusyTraderId(null);
    }
  };

  const handleBulkAction = async (mode: UserAiAccessMode) => {
    if (selectedTraderIds.length === 0) return;
    setNotice('');
    setError('');
    try {
      const res = await apiFetch<{ affected: number; auditLogs: AiAccessAuditEntry[] }>(
        '/api/admin-center/ai-access/bulk',
        {
          method: 'POST',
          body: JSON.stringify({
            traderIds: selectedTraderIds,
            mode,
            durationDays: Math.max(1, Number(tempDays) || 7),
            reason: userReason.trim() || `Bulk LOCK AI update (${mode})`,
          }),
        }
      );
      setAuditLogs(res.auditLogs || []);
      setSelectedTraderIds([]);
      setNotice(`Bulk AI update (${mode}) applied to ${res.affected} trader(s).`);
      await loadData(searchQuery);
      onPolicyUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bulk AI update failed');
    }
  };

  const stats = useMemo(() => {
    const lifetime = users.filter((u) => u.aiAccess?.effectiveStatus === 'LIFETIME_FREE').length;
    const paid = users.filter((u) => u.aiAccess?.effectiveStatus === 'PAID_ACTIVE').length;
    const temp = users.filter((u) => u.aiAccess?.effectiveStatus === 'TEMPORARY_FREE').length;
    const locked = users.filter((u) => u.aiAccess && !u.aiAccess.allowed).length;
    return { total: users.length, lifetime, paid, temp, locked };
  }, [users]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0D0D0D] border border-[#D4AF37]/50 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#D4AF37] text-[#050505] font-mono text-[10px] font-bold">
                LOCK AI
              </span>
              <span className="font-mono text-xs text-[#A6A6A6]">
                Backend AI Access Enforcement &amp; Per-User UID Control
              </span>
            </div>
            <h2 className="font-display text-lg font-bold text-[#F5D76E] mt-1">
              AI Trading Engine Access &amp; Subscription Controls
            </h2>
            <p className="text-xs text-[#A6A6A6] mt-0.5">
              Enforced on every backend AI endpoint (/api/ai/chat, /api/ai/analyze, /api/ai/scan-best, Vision, Semantic Search). Manual charts, drawings &amp; indicators stay unlocked.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData(searchQuery)}
          disabled={loading}
          className="h-9 px-3.5 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh State</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded border border-[#00D68F]/50 bg-[#0B1C16] text-xs text-[#00D68F]">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-xs text-[#FF4D5A]">
          {error}
        </div>
      )}

      {/* Telemetry Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3">
          <div className="text-[10px] text-[#A6A6A6]">GLOBAL MODE</div>
          <div className="font-bold text-[#F5D76E] mt-1 truncate">{config?.globalMode || 'LOADING'}</div>
        </div>
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3">
          <div className="text-[10px] text-[#A6A6A6]">LIFETIME FREE AI</div>
          <div className="font-bold text-[#00D68F] text-base mt-0.5 tabular-nums">{stats.lifetime}</div>
        </div>
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3">
          <div className="text-[10px] text-[#A6A6A6]">PAID / VIP AI ACTIVE</div>
          <div className="font-bold text-[#00D68F] text-base mt-0.5 tabular-nums">{stats.paid}</div>
        </div>
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3">
          <div className="text-[10px] text-[#A6A6A6]">TEMP FREE TRIALS</div>
          <div className="font-bold text-[#F5D76E] text-base mt-0.5 tabular-nums">{stats.temp}</div>
        </div>
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3">
          <div className="text-[10px] text-[#A6A6A6]">LOCKED / PAYMENT REQ</div>
          <div className="font-bold text-[#FF4D5A] text-base mt-0.5 tabular-nums">{stats.locked}</div>
        </div>
      </div>

      {/* 1. Global AI Mode Switcher */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono text-xs uppercase tracking-wider text-[#F5D76E] font-semibold">
            1. Global AI Access Policy
          </h3>
          {config?.updatedAt && (
            <span className="text-[11px] font-mono text-[#A6A6A6]">
              Last updated {new Date(config.updatedAt).toLocaleString()} by {config.updatedBy}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {GLOBAL_MODES.map((item) => {
            const active = globalMode === item.mode;
            return (
              <button
                key={item.mode}
                type="button"
                disabled={savingGlobal}
                onClick={() => {
                  setGlobalMode(item.mode);
                  void handleSaveGlobal(item.mode);
                }}
                className={`p-4 rounded-lg border text-left transition-colors cursor-pointer space-y-1.5 ${
                  active
                    ? item.accent
                    : 'border-[#302719] bg-[#050505] text-[#A6A6A6] hover:border-[#D4AF37]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[#F5F5F5]">{item.title}</span>
                  {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                </div>
                <p className="text-xs leading-relaxed opacity-90">{item.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-[#302719]">
          <div>
            <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">
              Subscription Prompt Message (Shown when AI requires plan)
            </label>
            <input
              type="text"
              value={subscriptionPromptMessage}
              onChange={(e) => setSubscriptionPromptMessage(e.target.value)}
              className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">
              Emergency Global Lock Banner Message
            </label>
            <input
              type="text"
              value={lockBannerMessage}
              onChange={(e) => setLockBannerMessage(e.target.value)}
              className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#F5F5F5]">
              <input
                type="checkbox"
                checked={allowFreeTrial}
                onChange={(e) => setAllowFreeTrial(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              <span>Highlight Free Trial Offer</span>
            </label>
            <div className="inline-flex items-center gap-2">
              <span className="text-[#A6A6A6] font-mono text-[11px]">Default Trial Days:</span>
              <input
                type="number"
                min={1}
                max={365}
                value={defaultTrialDays}
                onChange={(e) => setDefaultTrialDays(Number(e.target.value) || 7)}
                className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] font-mono text-xs text-[#F5D76E]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={globalReason}
              onChange={(e) => setGlobalReason(e.target.value)}
              placeholder="Audit reason (optional)..."
              className="h-8 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
            <button
              type="button"
              disabled={savingGlobal}
              onClick={() => void handleSaveGlobal()}
              className="h-8 px-4 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {savingGlobal ? 'Saving...' : 'Save Banner & Trial Settings'}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Per-User Search by AH UID & Quick Overrides */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-mono text-xs uppercase tracking-wider text-[#F5D76E] font-semibold">
            2. User Search (by AH UID, Name, Email) &amp; Individual AI Grants
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-[#A6A6A6]">Temp Days:</span>
            <input
              type="number"
              min={1}
              max={365}
              value={tempDays}
              onChange={(e) => setTempDays(e.target.value)}
              className="w-14 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#F5D76E]"
            />
            <span className="text-[#A6A6A6]">Paid Days:</span>
            <input
              type="number"
              min={1}
              max={3650}
              value={paidDays}
              onChange={(e) => setPaidDays(e.target.value)}
              className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-[#00D68F]"
            />
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadData(searchQuery);
          }}
          className="grid grid-cols-1 md:grid-cols-12 gap-2.5"
        >
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#A6A6A6] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by AH UID (e.g. AH100-000001), name, email, or trader ID..."
              className="w-full h-9 pl-9 pr-3 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] outline-none text-xs font-mono text-[#F5F5F5]"
            />
          </div>
          <input
            type="text"
            value={userReason}
            onChange={(e) => setUserReason(e.target.value)}
            placeholder="Audit reason for individual / bulk AI change..."
            className="md:col-span-4 h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
          <button
            type="submit"
            className="md:col-span-2 h-9 px-3 rounded bg-[#141414] border border-[#D4AF37]/60 text-xs font-mono font-bold text-[#F5D76E] hover:bg-[#D4AF37] hover:text-[#050505] cursor-pointer"
          >
            Search UID
          </button>
        </form>

        {selectedTraderIds.length > 0 && (
          <div className="p-3 rounded border border-[#D4AF37]/50 bg-[#1A1710] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[#F5D76E] font-bold">
              {selectedTraderIds.length} trader(s) selected
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void handleBulkAction('LIFETIME_FREE')}
                className="h-7 px-2.5 rounded bg-[#00D68F] text-[#050505] font-bold cursor-pointer"
              >
                Bulk Lifetime Free
              </button>
              <button
                type="button"
                onClick={() => void handleBulkAction('TEMPORARY_FREE')}
                className="h-7 px-2.5 rounded bg-[#D4AF37] text-[#050505] font-bold cursor-pointer"
              >
                Bulk Temp ({tempDays}d)
              </button>
              <button
                type="button"
                onClick={() => void handleBulkAction('LOCK_AI')}
                className="h-7 px-2.5 rounded bg-[#FF4D5A] text-white font-bold cursor-pointer"
              >
                Bulk LOCK AI
              </button>
              <button
                type="button"
                onClick={() => void handleBulkAction('DEFAULT')}
                className="h-7 px-2.5 rounded border border-[#302719] bg-[#0D0D0D] text-[#A6A6A6] cursor-pointer"
              >
                Reset Global
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
          {users.length === 0 ? (
            <div className="p-6 rounded bg-[#050505] border border-[#302719] text-center text-xs text-[#A6A6A6]">
              No matching trader accounts found.
            </div>
          ) : (
            users.map((u) => {
              const ai = u.aiAccess;
              const busy = busyTraderId === u.traderId;
              const checked = selectedTraderIds.includes(u.traderId);
              return (
                <div
                  key={u.traderId}
                  className="p-3.5 rounded-lg bg-[#050505] border border-[#302719] flex flex-col xl:flex-row xl:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setSelectedTraderIds((prev) =>
                          e.target.checked
                            ? [...prev, u.traderId]
                            : prev.filter((id) => id !== u.traderId)
                        );
                      }}
                      className="mt-1 accent-[#D4AF37]"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/50 font-mono text-[11px] font-bold text-[#F5D76E]">
                          {u.ahUid}
                        </span>
                        <span className="font-semibold text-sm text-[#F5F5F5] truncate">
                          {u.displayName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${statusBadgeCls(
                            ai?.effectiveStatus
                          )}`}
                        >
                          {ai?.effectiveStatus || 'UNKNOWN'}
                        </span>
                        <span className="text-[10px] font-mono text-[#A6A6A6]">
                          Rule: {ai?.userMode || 'DEFAULT'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#A6A6A6] flex flex-wrap gap-3">
                        <span>ID: {u.traderId}</span>
                        {u.email && <span>{u.email}</span>}
                        {ai?.expiresAt && (
                          <span className="text-[#F5D76E] inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Exp: {new Date(ai.expiresAt).toLocaleString()}
                          </span>
                        )}
                        {ai?.lastAiUsageAt && (
                          <span>Last AI: {new Date(ai.lastAiUsageAt).toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUpdateUserAi(u, 'LIFETIME_FREE')}
                      className="h-7 px-2.5 rounded border border-[#00D68F]/50 bg-[#00D68F]/10 hover:bg-[#00D68F] hover:text-[#050505] text-[11px] font-mono font-bold text-[#00D68F] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Crown className="w-3 h-3" />
                      <span>Lifetime Free</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUpdateUserAi(u, 'TEMPORARY_FREE')}
                      className="h-7 px-2.5 rounded border border-[#D4AF37]/50 bg-[#D4AF37]/10 hover:bg-[#D4AF37] hover:text-[#050505] text-[11px] font-mono font-bold text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Temp {tempDays}d</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUpdateUserAi(u, 'PAID_SUBSCRIPTION')}
                      className="h-7 px-2.5 rounded border border-[#3B82F6]/50 bg-[#3B82F6]/10 hover:bg-[#3B82F6] hover:text-white text-[11px] font-mono font-bold text-[#60A5FA] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Paid {paidDays}d</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUpdateUserAi(u, 'LOCK_AI')}
                      className="h-7 px-2.5 rounded border border-[#FF4D5A]/60 bg-[#FF4D5A]/15 hover:bg-[#FF4D5A] hover:text-white text-[11px] font-mono font-bold text-[#FF4D5A] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Lock className="w-3 h-3" />
                      <span>LOCK AI</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUpdateUserAi(u, 'REVOKED')}
                      className="h-7 px-2 rounded border border-[#FF4D5A]/40 bg-[#1B0D10] text-[11px] font-mono text-[#FF4D5A] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      title="Revoke AI access"
                    >
                      <UserX className="w-3 h-3" />
                      <span>Revoke</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUpdateUserAi(u, 'DEFAULT')}
                      className="h-7 px-2 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-[11px] font-mono text-[#A6A6A6] cursor-pointer disabled:opacity-40"
                    >
                      Default
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 3. AI Access Audit Trail */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />
          <h3 className="font-mono text-xs uppercase tracking-wider text-[#F5D76E] font-semibold">
            3. LOCK AI Audit Log ({auditLogs.length})
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <div className="text-xs text-[#A6A6A6]">No AI access changes logged yet.</div>
        ) : (
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="text-[#A6A6A6] border-b border-[#302719]">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Admin</th>
                  <th className="py-2 pr-3">Target</th>
                  <th className="py-2 pr-3">Scope</th>
                  <th className="py-2 pr-3">Transition</th>
                  <th className="py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302719]/60">
                {auditLogs.slice(0, 50).map((log) => (
                  <tr key={log.id} className="text-[#F5F5F5]">
                    <td className="py-2 pr-3 text-[#A6A6A6] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 text-[#F5D76E]">{log.adminUserId}</td>
                    <td className="py-2 pr-3">{log.targetUid || log.targetTraderId || 'GLOBAL'}</td>
                    <td className="py-2 pr-3">
                      <span className="px-1.5 py-0.5 rounded bg-[#141414] border border-[#302719] text-[10px]">
                        {log.scope}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <span className="text-[#A6A6A6]">{log.previousAccess}</span> →{' '}
                      <span className="text-[#00D68F] font-bold">{log.newAccess}</span>
                    </td>
                    <td className="py-2 text-[#A6A6A6]">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
