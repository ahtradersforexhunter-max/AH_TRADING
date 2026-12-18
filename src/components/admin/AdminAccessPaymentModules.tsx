import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Eye,
  Lock,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type {
  AdminUserSummary,
  PaymentMethodRecord,
  PaymentRequestRecord,
  SectionAccessDefaultMode,
  SectionAccessTier,
  SectionMode,
  SubscriptionPackageRecord,
  TerminalSectionPolicy,
} from '../../types/admin';

export function TerminalControlModule({
  lockAhFocus = false,
  onPolicyUpdated,
}: {
  lockAhFocus?: boolean;
  onPolicyUpdated: () => void;
}) {
  const [sections, setSections] = useState<TerminalSectionPolicy[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ sections: TerminalSectionPolicy[]; usage: Record<string, number> }>(
      '/api/admin-center/sections'
    );
    setSections(res.sections || []);
    setUsage(res.usage || {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patchSection = async (sectionId: string, patch: Partial<TerminalSectionPolicy>) => {
    setSavingId(sectionId);
    setMsg('');
    try {
      await apiFetch(`/api/admin-center/sections/${encodeURIComponent(sectionId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await load();
      onPolicyUpdated();
      setMsg(`Updated "${sectionId}" access rule.`);
    } finally {
      setSavingId(null);
    }
  };

  const setDefaultMode = async (sectionId: string, defaultMode: SectionAccessDefaultMode) => {
    setSavingId(sectionId);
    setMsg('');
    try {
      await apiFetch(`/api/admin-center/sections/${encodeURIComponent(sectionId)}/default-mode`, {
        method: 'POST',
        body: JSON.stringify({ defaultMode }),
      });
      await load();
      onPolicyUpdated();
      setMsg(`Set global default for "${sectionId}" to ${defaultMode}.`);
    } finally {
      setSavingId(null);
    }
  };

  const bulkModeAllNonAdmin = async (mode: SectionMode) => {
    for (const s of sections) {
      if (s.sectionId === 'settings' && mode !== 'ACTIVE') continue;
      await apiFetch(`/api/admin-center/sections/${encodeURIComponent(s.sectionId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ mode }),
      });
    }
    await load();
    onPolicyUpdated();
    setMsg(`Set terminal sections mode to ${mode}.`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">
            {lockAhFocus ? '06 · Lock AH Management' : '05 · Terminal Control Center'}
          </h2>
          <p className="text-xs text-[#A6A6A6]">
            {lockAhFocus
              ? 'Configure LOCK AH gates, custom unlock pricing (USD), and paywall messages per terminal module.'
              : 'Real-time visibility & access control for all 21 terminal tabs and chart submodules.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => bulkModeAllNonAdmin('ACTIVE')}
            className="h-8 px-3 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-xs font-bold text-[#050505] cursor-pointer"
          >
            Activate All
          </button>
          <button
            type="button"
            onClick={() => bulkModeAllNonAdmin('LOCK_AH')}
            className="h-8 px-3 rounded border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-xs font-mono text-[#F5D76E] cursor-pointer"
          >
            LOCK AH All
          </button>
          <button
            type="button"
            onClick={load}
            className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {msg && <div className="p-2.5 rounded border border-[#00D68F]/40 bg-[#00D68F]/10 text-xs text-[#00D68F]">{msg}</div>}

      <div className="space-y-2.5">
        {sections.map((sec) => (
          <div key={sec.sectionId} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {sec.mode === 'LOCK_AH' ? (
                  <Lock className="w-4 h-4 text-[#D4AF37]" />
                ) : (
                  <Unlock className="w-4 h-4 text-[#00D68F]" />
                )}
                <span className="text-sm font-semibold text-[#F5F5F5]">{sec.label}</span>
                <span className="text-[10px] font-mono text-[#A6A6A6]">
                  ({sec.sectionId} · {sec.category} · {usage[sec.sectionId] || 0} opens)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded border border-[#302719] bg-[#050505] p-0.5 gap-0.5">
                  {(['FREE_ALL', 'PAID_ONLY', 'DISABLED'] as const).map((dm) => {
                    const activeDm =
                      (dm === 'DISABLED' && sec.mode === 'HIDDEN') ||
                      (dm === 'FREE_ALL' && sec.mode === 'ACTIVE' && sec.requiredTier === 'FREE') ||
                      (dm === 'PAID_ONLY' && (sec.mode === 'LOCK_AH' || sec.requiredTier !== 'FREE'));
                    return (
                      <button
                        key={dm}
                        type="button"
                        disabled={savingId === sec.sectionId}
                        onClick={() => setDefaultMode(sec.sectionId, dm)}
                        className={`h-7 px-2 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                          activeDm
                            ? 'bg-[#D4AF37] text-[#050505] font-bold'
                            : 'text-[#A6A6A6] hover:text-[#F5D76E]'
                        }`}
                      >
                        {dm === 'FREE_ALL' ? 'FREE' : dm === 'PAID_ONLY' ? 'PAID' : 'LOCK/OFF'}
                      </button>
                    );
                  })}
                </div>

                <select
                  value={sec.mode}
                  disabled={savingId === sec.sectionId}
                  onChange={(e) => patchSection(sec.sectionId, { mode: e.target.value as SectionMode })}
                  className="h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="LOCK_AH">LOCK_AH</option>
                  <option value="HIDDEN">HIDDEN</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                </select>

                <select
                  value={sec.requiredTier}
                  disabled={savingId === sec.sectionId}
                  onChange={(e) => patchSection(sec.sectionId, { requiredTier: e.target.value as SectionAccessTier })}
                  className="h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
                >
                  <option value="FREE">FREE</option>
                  <option value="PAID">PAID</option>
                  <option value="VIP">VIP</option>
                  <option value="FULL_ACCESS">FULL_ACCESS</option>
                </select>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-mono text-[#A6A6A6]">$</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    defaultValue={sec.priceUsd}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val !== sec.priceUsd) {
                        void patchSection(sec.sectionId, { priceUsd: val });
                      }
                    }}
                    className="w-16 h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#00D68F]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                defaultValue={sec.lockMessage}
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (val && val !== sec.lockMessage) {
                    void patchSection(sec.sectionId, { lockMessage: val });
                  }
                }}
                placeholder="Lock reason / paywall message..."
                className="flex-1 h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#A6A6A6] focus:text-[#F5F5F5]"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#A6A6A6] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={sec.paymentRequired}
                  onChange={(e) => patchSection(sec.sectionId, { paymentRequired: e.target.checked })}
                  className="accent-[#D4AF37]"
                />
                <span>Payment Required</span>
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PaymentVerificationModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [payments, setPayments] = useState<PaymentRequestRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<{ payments: PaymentRequestRecord[] }>('/api/admin-center/payments');
    setPayments(res.payments || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReview = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusyId(id);
    try {
      await apiFetch(`/api/admin-center/payments/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reviewReason: reasonById[id]?.trim() || undefined,
        }),
      });
      await load();
      onPolicyUpdated();
    } finally {
      setBusyId(null);
    }
  };

  const filtered = payments.filter((p) => filterStatus === 'ALL' || p.status === filterStatus);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">07 · Payment Verification Queue</h2>
          <p className="text-xs text-[#A6A6A6]">Verify Transaction IDs & proofs. Approving automatically unlocks the user's package/section & VIP tier.</p>
        </div>
        <div className="flex items-center gap-1.5">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`h-8 px-2.5 rounded text-xs font-mono cursor-pointer ${
                filterStatus === st
                  ? 'bg-[#D4AF37] text-[#050505] font-bold'
                  : 'bg-[#0D0D0D] border border-[#302719] text-[#A6A6A6]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-6 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#A6A6A6]">
          No {filterStatus === 'ALL' ? '' : filterStatus.toLowerCase()} payment requests found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => (
            <div key={p.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#F5F5F5]">{p.displayName}</span>
                    <span className="text-xs font-mono text-[#F5D76E] font-bold">${p.amountUsd} USD</span>
                    <span className="text-[11px] font-mono text-[#A6A6A6]">({p.methodName})</span>
                  </div>
                  <div className="text-xs font-mono text-[#D4AF37]">
                    Target: {p.targetLabel} · TxID: {p.transactionId}
                  </div>
                  <div className="text-[11px] text-[#A6A6A6]">
                    Trader ID: {p.traderId} {p.senderAccount ? `· Sender: ${p.senderAccount}` : ''} {p.userEmail ? `· ${p.userEmail}` : ''}
                  </div>
                  {p.notes && <div className="text-xs text-[#E5E5E5] bg-[#050505] p-2 rounded border border-[#302719] mt-1">{p.notes}</div>}
                </div>

                <div className="flex items-center gap-2">
                  {p.proofImageUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewUrl(p.proofImageUrl!)}
                      className="h-8 px-2.5 rounded border border-[#302719] bg-[#111111] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Proof</span>
                    </button>
                  )}
                  <span
                    className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold ${
                      p.status === 'APPROVED'
                        ? 'bg-[#00D68F]/15 text-[#00D68F]'
                        : p.status === 'REJECTED'
                        ? 'bg-[#FF4D5A]/15 text-[#FF4D5A]'
                        : 'bg-[#D4AF37]/15 text-[#F5D76E]'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              </div>

              {p.status === 'PENDING' && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#302719]">
                  <input
                    type="text"
                    value={reasonById[p.id] || ''}
                    onChange={(e) => setReasonById((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder="Optional approval note or rejection reason..."
                    className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
                  />
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => handleReview(p.id, 'APPROVED')}
                    className="h-8 px-3 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve & Unlock</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => handleReview(p.id, 'REJECTED')}
                    className="h-8 px-3 rounded bg-[#FF4D5A]/15 border border-[#FF4D5A]/50 text-[#FF4D5A] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {previewUrl && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
        >
          <img
            src={previewUrl}
            alt="Payment Proof"
            className="max-w-full max-h-[85vh] rounded border border-[#D4AF37]"
          />
        </div>
      )}
    </div>
  );
}

export function PaymentMethodsModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [methods, setMethods] = useState<PaymentMethodRecord[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState<'CRYPTO' | 'MOBILE_WALLET' | 'BANK' | 'CUSTOM'>('MOBILE_WALLET');
  const [accountTitle, setAccountTitle] = useState('AH TRADING');
  const [accountNumberOrId, setAccountNumberOrId] = useState('');
  const [networkOrBank, setNetworkOrBank] = useState('');
  const [defaultAmountUsd, setDefaultAmountUsd] = useState('10');
  const [instructions, setInstructions] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ methods: PaymentMethodRecord[] }>('/api/admin-center/payment-methods');
    setMethods(res.methods || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin-center/payment-methods', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        type,
        accountTitle: accountTitle.trim(),
        accountNumberOrId: accountNumberOrId.trim(),
        networkOrBank: networkOrBank.trim() || type,
        defaultAmountUsd: Number(defaultAmountUsd) || 10,
        instructions: instructions.trim() || 'Send payment and submit TxID.',
        enabled: true,
      }),
    });
    setName('');
    setAccountNumberOrId('');
    setNetworkOrBank('');
    setInstructions('');
    setMsg('Payment method added.');
    await load();
    onPolicyUpdated();
  };

  const handlePatch = async (id: string, patch: Partial<PaymentMethodRecord>) => {
    await apiFetch(`/api/admin-center/payment-methods/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setMsg('Payment method updated.');
    await load();
    onPolicyUpdated();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/admin-center/payment-methods/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
    onPolicyUpdated();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">08 · Payment Methods &amp; Bank Settings</h2>
        <p className="text-xs text-[#A6A6A6]">Manage Binance Pay ID (1133232396), Easypaisa (03443285679), JazzCash (03017687264), or add new bank/crypto accounts.</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <div className="space-y-3">
        {methods.map((m) => (
          <div key={m.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#D4AF37]" />
                <span className="font-semibold text-sm text-[#F5F5F5]">{m.name}</span>
                <span className="text-[11px] font-mono text-[#A6A6A6]">({m.networkOrBank})</span>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-mono text-[#A6A6A6] inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) => handlePatch(m.id, { enabled: e.target.checked })}
                    className="accent-[#D4AF37]"
                  />
                  <span>Enabled</span>
                </label>
                <button
                  type="button"
                  onClick={() => handleDelete(m.id)}
                  className="p-1.5 text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
              <input
                type="text"
                defaultValue={m.accountNumberOrId}
                onBlur={(e) => e.target.value !== m.accountNumberOrId && handlePatch(m.id, { accountNumberOrId: e.target.value })}
                placeholder="Account Number / Binance ID"
                className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-[#F5D76E]"
              />
              <input
                type="text"
                defaultValue={m.accountTitle}
                onBlur={(e) => e.target.value !== m.accountTitle && handlePatch(m.id, { accountTitle: e.target.value })}
                placeholder="Account Title"
                className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]"
              />
              <input
                type="number"
                defaultValue={m.defaultAmountUsd}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v !== m.defaultAmountUsd) handlePatch(m.id, { defaultAmountUsd: v });
                }}
                placeholder="Default USD"
                className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-[#00D68F]"
              />
            </div>
            <input
              type="text"
              defaultValue={m.instructions}
              onBlur={(e) => e.target.value !== m.instructions && handlePatch(m.id, { instructions: e.target.value })}
              className="w-full h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#A6A6A6]"
            />
          </div>
        ))}
      </div>

      <form onSubmit={handleAdd} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <h3 className="text-xs font-mono uppercase text-[#F5D76E] flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Payment Channel</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Channel Name (e.g. SadaPay / USDT TRC20)" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]">
            <option value="CRYPTO">CRYPTO</option>
            <option value="MOBILE_WALLET">MOBILE_WALLET</option>
            <option value="BANK">BANK</option>
            <option value="CUSTOM">CUSTOM</option>
          </select>
          <input type="text" required value={accountNumberOrId} onChange={(e) => setAccountNumberOrId(e.target.value)} placeholder="Account / Wallet / BID" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]" />
          <input type="text" value={accountTitle} onChange={(e) => setAccountTitle(e.target.value)} placeholder="Account Holder Name" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <input type="text" value={networkOrBank} onChange={(e) => setNetworkOrBank(e.target.value)} placeholder="Network / Bank Name" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <input type="number" min="1" value={defaultAmountUsd} onChange={(e) => setDefaultAmountUsd(e.target.value)} placeholder="Default Amount USD" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#00D68F]" />
        </div>
        <input type="text" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Instructions shown to traders..." className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
        <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
          Save Payment Method
        </button>
      </form>
    </div>
  );
}

export function PackagesModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [packages, setPackages] = useState<SubscriptionPackageRecord[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceUsd, setPriceUsd] = useState('29');
  const [durationDays, setDurationDays] = useState('30');
  const [grantsFullAccess, setGrantsFullAccess] = useState(true);

  const load = useCallback(async () => {
    const res = await apiFetch<{ packages: SubscriptionPackageRecord[] }>('/api/admin-center/packages');
    setPackages(res.packages || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin-center/packages', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        description: description.trim(),
        priceUsd: Number(priceUsd) || 10,
        durationDays: durationDays.trim() === '' ? null : Number(durationDays),
        grantsFullAccess,
        enabled: true,
      }),
    });
    setName('');
    setDescription('');
    await load();
    onPolicyUpdated();
  };

  const handleToggle = async (pkg: SubscriptionPackageRecord, field: 'enabled' | 'grantsFullAccess') => {
    await apiFetch(`/api/admin-center/packages/${encodeURIComponent(pkg.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: !pkg[field] }),
    });
    await load();
    onPolicyUpdated();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/admin-center/packages/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
    onPolicyUpdated();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">09 · Subscription Packages &amp; Access Plans</h2>
        <p className="text-xs text-[#A6A6A6]">Create and price plans shown inside LOCK AH paywalls and assignable directly to users.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {packages.map((pkg) => (
          <div key={pkg.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#D4AF37]" />
                <span className="font-semibold text-sm text-[#F5F5F5]">{pkg.name}</span>
              </div>
              <span className="font-mono text-xs font-bold text-[#F5D76E]">
                ${pkg.priceUsd} / {pkg.durationDays ? `${pkg.durationDays}d` : 'LIFETIME'}
              </span>
            </div>
            <p className="text-xs text-[#A6A6A6]">{pkg.description}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#302719] text-xs font-mono">
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={pkg.enabled} onChange={() => handleToggle(pkg, 'enabled')} className="accent-[#D4AF37]" />
                  <span>Enabled</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={pkg.grantsFullAccess} onChange={() => handleToggle(pkg, 'grantsFullAccess')} className="accent-[#D4AF37]" />
                  <span>Full App Access</span>
                </label>
              </div>
              <button type="button" onClick={() => handleDelete(pkg.id)} className="text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleCreate} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <h3 className="text-xs font-mono uppercase text-[#F5D76E]">Create New Package</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Package Name" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <input type="number" min="0" required value={priceUsd} onChange={(e) => setPriceUsd(e.target.value)} placeholder="Price USD" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#00D68F]" />
          <input type="number" min="1" value={durationDays} onChange={(e) => setDurationDays(e.target.value)} placeholder="Days (blank=Lifetime)" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
        </div>
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Package feature description..." className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-[#A6A6A6] cursor-pointer">
            <input type="checkbox" checked={grantsFullAccess} onChange={(e) => setGrantsFullAccess(e.target.checked)} className="accent-[#D4AF37]" />
            <span>Unlocks Full AH TRADING App (All Sections)</span>
          </label>
          <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
            Create Package
          </button>
        </div>
      </form>
    </div>
  );
}

export function FullAppUnlockModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [days, setDays] = useState('30');
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ users: AdminUserSummary[] }>('/api/admin-center/users');
    setUsers(res.users || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setFullAccess = async (traderId: string, grant: boolean, lifetime = false) => {
    const d = Number(days);
    const expiresAt = grant && !lifetime && Number.isFinite(d) && d > 0
      ? new Date(Date.now() + d * 86400_000).toISOString()
      : null;
    await apiFetch(`/api/admin-center/users/${encodeURIComponent(traderId)}/access`, {
      method: 'PATCH',
      body: JSON.stringify({
        fullAppAccess: grant,
        fullAppExpiresAt: expiresAt,
      }),
    });
    await load();
    onPolicyUpdated();
  };

  const filtered = users.filter((u) => {
    const s = q.trim().toLowerCase();
    return !s || u.displayName.toLowerCase().includes(s) || (u.email || '').toLowerCase().includes(s) || u.traderId.toLowerCase().includes(s);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">10 · Full App Unlock Manager</h2>
          <p className="text-xs text-[#A6A6A6]">1-click grant or revoke Full AH TRADING Terminal access (temporary or lifetime).</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter user..."
            className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]"
          />
          <input
            type="number"
            min="1"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            title="Temporary access days"
            className="w-16 h-8 px-2 rounded bg-[#0D0D0D] border border-[#302719] text-xs font-mono text-[#F5D76E]"
          />
          <span className="text-[11px] font-mono text-[#A6A6A6]">days</span>
        </div>
      </div>

      <div className="space-y-2">
        {filtered.map((u) => {
          const hasFull = Boolean(u.override?.fullAppAccess);
          return (
            <div key={u.traderId} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className={`w-4 h-4 ${hasFull ? 'text-[#00D68F]' : 'text-[#A6A6A6]'}`} />
                  <span className="font-semibold text-xs text-[#F5F5F5]">{u.displayName}</span>
                  <span className="text-[10px] font-mono text-[#A6A6A6]">{u.traderId}</span>
                </div>
                <div className="text-[11px] font-mono text-[#A6A6A6] mt-0.5">
                  {u.email || 'No email'} · Full Access: {hasFull ? (u.override?.fullAppExpiresAt ? `Until ${new Date(u.override.fullAppExpiresAt).toLocaleDateString()}` : 'LIFETIME') : 'NO'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFullAccess(u.traderId, true, false)}
                  className="h-8 px-2.5 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer"
                >
                  Grant {days}d Full
                </button>
                <button
                  type="button"
                  onClick={() => setFullAccess(u.traderId, true, true)}
                  className="h-8 px-2.5 rounded border border-[#D4AF37]/60 bg-[#D4AF37]/20 hover:bg-[#D4AF37] hover:text-[#050505] text-[#F5D76E] text-xs font-bold cursor-pointer"
                >
                  Lifetime Full
                </button>
                {hasFull && (
                  <button
                    type="button"
                    onClick={() => setFullAccess(u.traderId, false)}
                    className="h-8 px-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[#FF4D5A] text-xs font-mono cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
