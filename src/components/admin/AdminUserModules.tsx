import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckSquare,
  Crown,
  Download,
  Eye,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import AdminUserInspectorModal from './AdminUserInspectorModal';
import type {
  AdminUserSummary,
  SubscriptionPackageRecord,
  TerminalSectionPolicy,
  UserGroupRecord,
} from '../../types/admin';
import type { VipMember } from '../../types/trading';
import { exportCsvRows } from './AdminOverviewModules';

export function UserManagementModule({
  vipOnly = false,
  onPolicyUpdated,
}: {
  vipOnly?: boolean;
  onPolicyUpdated: () => void;
}) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [packages, setPackages] = useState<SubscriptionPackageRecord[]>([]);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [inspectTraderId, setInspectTraderId] = useState<string | null>(null);

  // Add VIP form (Module 12)
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPlan, setNewPlan] = useState<'MONTHLY_VIP' | 'QUARTERLY_VIP' | 'LIFETIME_VIP'>('MONTHLY_VIP');

  const load = useCallback(async () => {
    const [uRes, pRes] = await Promise.all([
      apiFetch<{ users: AdminUserSummary[] }>('/api/admin-center/users'),
      apiFetch<{ packages: SubscriptionPackageRecord[] }>('/api/admin-center/packages'),
    ]);
    setUsers(uRes.users || []);
    setPackages(pRes.packages || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patchAccess = async (traderId: string, body: Record<string, unknown>, label: string) => {
    await apiFetch(`/api/admin-center/users/${encodeURIComponent(traderId)}/access`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    setMsg(`Updated ${traderId}: ${label}`);
    await load();
    onPolicyUpdated();
  };

  const forceLogout = async (traderId: string) => {
    await apiFetch(`/api/admin-center/users/${encodeURIComponent(traderId)}/force-logout`, {
      method: 'POST',
    });
    setMsg(`Forced logout for ${traderId}.`);
    await load();
  };

  const addVipMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await apiFetch('/api/admin/members', {
      method: 'POST',
      body: JSON.stringify({
        displayName: newName.trim(),
        email: newEmail.trim() || undefined,
        plan: newPlan,
      }),
    });
    setNewName('');
    setNewEmail('');
    setMsg('VIP member created and activated.');
    await load();
    onPolicyUpdated();
  };

  const visible = users.filter((u) => {
    if (vipOnly && !(u.vipMember?.status === 'active' || u.override?.fullAppAccess || u.approvedPaymentsTotalUsd > 0)) {
      return false;
    }
    const s = q.trim().toLowerCase();
    return (
      !s ||
      u.displayName.toLowerCase().includes(s) ||
      (u.ahUid || '').toLowerCase().includes(s) ||
      (u.email || '').toLowerCase().includes(s) ||
      u.traderId.toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">
            {vipOnly ? '12 · VIP & Paid Members' : '11 · User Management'}
          </h2>
          <p className="text-xs text-[#A6A6A6]">
            {vipOnly
              ? 'Manage paid traders, VIP tiers, plans, and manually provision VIP access.'
              : 'View all traders, suspend/unsuspend accounts, assign packages, edit VIP tiers, or force logout sessions.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search AH UID, name, email, ID..."
            className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]"
          />
          <button
            type="button"
            onClick={() =>
              exportCsvRows(
                `ah_users_${new Date().toISOString().slice(0, 10)}.csv`,
                ['AH_UID', 'TraderID', 'Name', 'Email', 'VIPStatus', 'VIPPlan', 'FullAccess', 'Suspended', 'TotalPaidUSD', 'LastLogin'],
                visible.map((u) => [
                  u.ahUid || '',
                  u.traderId,
                  u.displayName,
                  u.email || '',
                  u.vipMember?.status || 'none',
                  u.vipMember?.plan || 'FREE',
                  Boolean(u.override?.fullAppAccess),
                  Boolean(u.override?.suspended),
                  u.approvedPaymentsTotalUsd,
                  u.lastLoginAt,
                ])
              )
            }
            className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button type="button" onClick={load} className="h-8 px-2.5 rounded border border-[#302719] bg-[#141414] text-xs text-[#F5D76E] cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      {vipOnly && (
        <form onSubmit={addVipMember} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Display Name *</label>
            <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Trader Name" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Email</label>
            <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="trader@domain.com" className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">VIP Plan</label>
            <select value={newPlan} onChange={(e) => setNewPlan(e.target.value as typeof newPlan)} className="h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]">
              <option value="MONTHLY_VIP">MONTHLY_VIP</option>
              <option value="QUARTERLY_VIP">QUARTERLY_VIP</option>
              <option value="LIFETIME_VIP">LIFETIME_VIP</option>
            </select>
          </div>
          <button type="submit" className="h-8 px-3.5 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add VIP Member</span>
          </button>
        </form>
      )}

      <div className="space-y-2.5">
        {visible.map((u) => {
          const isSuspended = Boolean(u.override?.suspended);
          return (
            <div key={u.traderId} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Users className="w-4 h-4 text-[#D4AF37]" />
                    <span className="font-semibold text-sm text-[#F5F5F5]">{u.displayName}</span>
                    {u.ahUid && (
                      <span className="px-1.5 py-0.5 rounded bg-[#1A1710] border border-[#D4AF37]/40 text-[#F5D76E] text-[10px] font-mono font-bold">
                        {u.ahUid}
                      </span>
                    )}
                    {u.vipMember?.status === 'active' && (
                      <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#F5D76E] text-[10px] font-mono inline-flex items-center gap-1">
                        <Crown className="w-3 h-3" /> {u.vipMember.plan}
                      </span>
                    )}
                    {(u.activeFeatureLocksCount || 0) > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#FF4D5A]/15 border border-[#FF4D5A]/40 text-[#FF4D5A] text-[10px] font-mono inline-flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> {u.activeFeatureLocksCount} lock{(u.activeFeatureLocksCount || 0) > 1 ? 's' : ''}
                      </span>
                    )}
                    {isSuspended && (
                      <span className="px-1.5 py-0.5 rounded bg-[#FF4D5A]/20 text-[#FF4D5A] text-[10px] font-mono">
                        SUSPENDED
                      </span>
                    )}
                    {u.hasActiveSession && (
                      <span className="text-[10px] font-mono text-[#00D68F]">● LIVE SESSION</span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#A6A6A6] mt-0.5">
                    ID: {u.traderId} {u.email ? `· ${u.email}` : ''} · Paid: ${u.approvedPaymentsTotalUsd.toFixed(2)} ({u.pendingPaymentsCount} pending)
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={u.override?.activePackageId || ''}
                    onChange={(e) => {
                      const pkg = packages.find((p) => p.id === e.target.value);
                      void patchAccess(
                        u.traderId,
                        {
                          activePackageId: pkg ? pkg.id : null,
                          activePackageExpiresAt: pkg?.durationDays ? new Date(Date.now() + pkg.durationDays * 86400_000).toISOString() : null,
                          ...(pkg?.grantsFullAccess ? { fullAppAccess: true } : {}),
                        },
                        `Package -> ${pkg?.name || 'None'}`
                      );
                    }}
                    className="h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
                  >
                    <option value="">No Package</option>
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} (${p.priceUsd})</option>
                    ))}
                  </select>

                  <select
                    value={u.vipMember?.status || 'none'}
                    onChange={(e) =>
                      patchAccess(
                        u.traderId,
                        { vipStatus: e.target.value as VipMember['status'], vipPlan: u.vipMember?.plan || 'MONTHLY_VIP' },
                        `VIP -> ${e.target.value}`
                      )
                    }
                    className="h-8 px-2 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
                  >
                    <option value="none">VIP: NONE</option>
                    <option value="pending">VIP: PENDING</option>
                    <option value="active">VIP: ACTIVE</option>
                    <option value="suspended">VIP: SUSPENDED</option>
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      patchAccess(u.traderId, { suspended: !isSuspended }, isSuspended ? 'Unsuspended' : 'Suspended')
                    }
                    className={`h-8 px-2.5 rounded border text-xs font-mono inline-flex items-center gap-1 cursor-pointer ${
                      isSuspended
                        ? 'border-[#00D68F]/50 bg-[#00D68F]/10 text-[#00D68F]'
                        : 'border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[#FF4D5A]'
                    }`}
                  >
                    <Ban className="w-3 h-3" />
                    <span>{isSuspended ? 'Unsuspend' : 'Suspend'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspectTraderId(u.traderId)}
                    className="h-8 px-2.5 rounded border border-[#D4AF37]/50 bg-[#1A1710] hover:bg-[#D4AF37] hover:text-[#050505] text-xs font-mono font-bold text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Inspect (6 Tabs)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => forceLogout(u.traderId)}
                    className="h-8 px-2.5 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-mono text-[#F5F5F5] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3 text-[#D4AF37]" />
                    <span>Kick</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {inspectTraderId && (
        <AdminUserInspectorModal
          traderId={inspectTraderId}
          onClose={() => setInspectTraderId(null)}
          onChanged={() => {
            void load();
            onPolicyUpdated();
          }}
        />
      )}
    </div>
  );
}

export function BulkUserActionsModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [packages, setPackages] = useState<SubscriptionPackageRecord[]>([]);
  const [sections, setSections] = useState<TerminalSectionPolicy[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [action, setAction] = useState('GRANT_FULL_ACCESS');
  const [durationDays, setDurationDays] = useState('30');
  const [packageId, setPackageId] = useState('');
  const [sectionId, setSectionId] = useState('charts');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [uRes, pRes, sRes] = await Promise.all([
      apiFetch<{ users: AdminUserSummary[] }>('/api/admin-center/users'),
      apiFetch<{ packages: SubscriptionPackageRecord[] }>('/api/admin-center/packages'),
      apiFetch<{ sections: TerminalSectionPolicy[] }>('/api/admin-center/sections'),
    ]);
    setUsers(uRes.users || []);
    setPackages(pRes.packages || []);
    setSections(sRes.sections || []);
    if (pRes.packages?.[0]) setPackageId(pRes.packages[0].id);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleAll = () => {
    setSelectedIds((prev) => (prev.length === users.length ? [] : users.map((u) => u.traderId)));
  };

  const runBulk = async () => {
    if (selectedIds.length === 0) return;
    const res = await apiFetch<{ ok: boolean; affected: number }>('/api/admin-center/users/bulk', {
      method: 'POST',
      body: JSON.stringify({
        traderIds: selectedIds,
        action,
        durationDays: Number(durationDays) || undefined,
        packageId,
        sectionId,
      }),
    });
    setMsg(`Applied "${action}" across ${res.affected} traders.`);
    await load();
    onPolicyUpdated();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">13 · Bulk User Actions</h2>
        <p className="text-xs text-[#A6A6A6]">Select multiple traders and apply access grants, package assignments, section overrides, or session termination at once.</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 flex flex-wrap items-center gap-2.5">
        <select value={action} onChange={(e) => setAction(e.target.value)} className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]">
          <option value="GRANT_FULL_ACCESS">GRANT FULL ACCESS</option>
          <option value="REVOKE_FULL_ACCESS">REVOKE FULL ACCESS</option>
          <option value="ASSIGN_PACKAGE">ASSIGN PACKAGE</option>
          <option value="UNLOCK_SECTION">UNLOCK SECTION</option>
          <option value="LOCK_SECTION">LOCK SECTION (LOCK AH)</option>
          <option value="SUSPEND">SUSPEND USERS</option>
          <option value="UNSUSPEND">UNSUSPEND USERS</option>
          <option value="FORCE_LOGOUT">FORCE LOGOUT</option>
        </select>

        {action === 'GRANT_FULL_ACCESS' && (
          <input type="number" min="1" value={durationDays} onChange={(e) => setDurationDays(e.target.value)} placeholder="Days" className="w-24 h-9 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
        )}
        {action === 'ASSIGN_PACKAGE' && (
          <select value={packageId} onChange={(e) => setPackageId(e.target.value)} className="h-9 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]">
            {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {(action === 'UNLOCK_SECTION' || action === 'LOCK_SECTION') && (
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="h-9 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]">
            {sections.map((s) => <option key={s.sectionId} value={s.sectionId}>{s.label}</option>)}
          </select>
        )}

        <button
          type="button"
          onClick={runBulk}
          disabled={selectedIds.length === 0}
          className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer disabled:opacity-40"
        >
          Execute on {selectedIds.length} Selected
        </button>
        <button
          type="button"
          onClick={toggleAll}
          className="h-9 px-3 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5F5F5] inline-flex items-center gap-1 cursor-pointer ml-auto"
        >
          <CheckSquare className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>{selectedIds.length === users.length ? 'Clear All' : 'Select All'}</span>
        </button>
      </div>

      <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
        {users.map((u) => {
          const checked = selectedIds.includes(u.traderId);
          return (
            <label
              key={u.traderId}
              className={`p-3 rounded border flex items-center justify-between gap-2 cursor-pointer ${
                checked ? 'bg-[#1A1710] border-[#D4AF37]' : 'bg-[#0D0D0D] border-[#302719]'
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelectedIds((prev) =>
                      prev.includes(u.traderId) ? prev.filter((x) => x !== u.traderId) : [...prev, u.traderId]
                    )
                  }
                  className="accent-[#D4AF37]"
                />
                <div>
                  <div className="text-xs font-semibold text-[#F5F5F5]">{u.displayName}</div>
                  <div className="text-[11px] font-mono text-[#A6A6A6]">{u.traderId} {u.email ? `· ${u.email}` : ''}</div>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[#D4AF37]">
                {u.override?.fullAppAccess ? 'FULL ACCESS' : u.activePackageName || u.vipMember?.plan || 'STANDARD'}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function AccessOverrideRulesModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [sections, setSections] = useState<TerminalSectionPolicy[]>([]);
  const [selectedTraderId, setSelectedTraderId] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [uRes, sRes] = await Promise.all([
      apiFetch<{ users: AdminUserSummary[] }>('/api/admin-center/users'),
      apiFetch<{ sections: TerminalSectionPolicy[] }>('/api/admin-center/sections'),
    ]);
    setUsers(uRes.users || []);
    setSections(sRes.sections || []);
    if (!selectedTraderId && uRes.users?.[0]) {
      setSelectedTraderId(uRes.users[0].traderId);
    }
  }, [selectedTraderId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeUser = users.find((u) => u.traderId === selectedTraderId);

  const setOverride = async (sectionId: string, action: 'UNLOCK' | 'LOCK_AH' | 'HIDDEN' | 'CLEAR') => {
    if (!selectedTraderId) return;
    await apiFetch(`/api/admin-center/users/${encodeURIComponent(selectedTraderId)}/section-override`, {
      method: 'POST',
      body: JSON.stringify({ sectionId, action }),
    });
    setMsg(`Set ${selectedTraderId} → ${sectionId} = ${action}`);
    await load();
    onPolicyUpdated();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">14 · Per-User Access Override Rules</h2>
        <p className="text-xs text-[#A6A6A6]">Highest priority per-user overrides. Unlock, LOCK AH, or Hide any individual module for a specific user.</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 flex flex-wrap items-center gap-3">
        <Sliders className="w-4 h-4 text-[#D4AF37]" />
        <select
          value={selectedTraderId}
          onChange={(e) => setSelectedTraderId(e.target.value)}
          className="flex-1 min-w-[240px] h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]"
        >
          {users.map((u) => (
            <option key={u.traderId} value={u.traderId}>
              {u.displayName} ({u.traderId}) {u.email ? `· ${u.email}` : ''}
            </option>
          ))}
        </select>
        {activeUser?.override?.fullAppAccess && (
          <span className="text-xs font-mono text-[#00D68F] inline-flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" /> Full App Access Active
          </span>
        )}
      </div>

      {activeUser && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {sections.map((sec) => {
            const currentOv = activeUser.override?.sectionOverrides?.[sec.sectionId] || 'CLEAR';
            return (
              <div key={sec.sectionId} className="p-3 rounded bg-[#0D0D0D] border border-[#302719] flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#F5F5F5]">{sec.label}</div>
                  <div className="text-[10px] font-mono text-[#A6A6A6]">Global: {sec.mode}</div>
                </div>
                <select
                  value={currentOv}
                  onChange={(e) => setOverride(sec.sectionId, e.target.value as 'UNLOCK' | 'LOCK_AH' | 'HIDDEN' | 'CLEAR')}
                  className={`h-8 px-2 rounded border text-xs font-mono ${
                    currentOv === 'UNLOCK'
                      ? 'bg-[#00D68F]/10 border-[#00D68F]/50 text-[#00D68F]'
                      : currentOv === 'LOCK_AH'
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-[#F5D76E]'
                      : currentOv === 'HIDDEN'
                      ? 'bg-[#FF4D5A]/15 border-[#FF4D5A]/50 text-[#FF4D5A]'
                      : 'bg-[#050505] border-[#302719] text-[#A6A6A6]'
                  }`}
                >
                  <option value="CLEAR">INHERIT GLOBAL</option>
                  <option value="UNLOCK">FORCE UNLOCK</option>
                  <option value="LOCK_AH">FORCE LOCK_AH</option>
                  <option value="HIDDEN">FORCE HIDDEN</option>
                </select>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function UserGroupsModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [groups, setGroups] = useState<UserGroupRecord[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [packages, setPackages] = useState<SubscriptionPackageRecord[]>([]);
  const [sections, setSections] = useState<TerminalSectionPolicy[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [grantsFullAccess, setGrantsFullAccess] = useState(false);
  const [assignedPackageId, setAssignedPackageId] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [unlockedSections, setUnlockedSections] = useState<string[]>([]);
  const [lockedSections, setLockedSections] = useState<string[]>([]);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [gRes, uRes, pRes, sRes] = await Promise.all([
      apiFetch<{ groups: UserGroupRecord[] }>('/api/admin-center/groups'),
      apiFetch<{ users: AdminUserSummary[] }>('/api/admin-center/users'),
      apiFetch<{ packages: SubscriptionPackageRecord[] }>('/api/admin-center/packages'),
      apiFetch<{ sections: TerminalSectionPolicy[] }>('/api/admin-center/sections'),
    ]);
    setGroups(gRes.groups || []);
    setUsers(uRes.users || []);
    setPackages(pRes.packages || []);
    setSections(sRes.sections || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setGrantsFullAccess(false);
    setAssignedPackageId('');
    setMemberIds([]);
    setUnlockedSections([]);
    setLockedSections([]);
  };

  const selectForEdit = (g: UserGroupRecord) => {
    setEditingId(g.id);
    setName(g.name);
    setDescription(g.description || '');
    setGrantsFullAccess(Boolean(g.grantsFullAccess));
    setAssignedPackageId(g.assignedPackageId || '');
    setMemberIds(g.memberIds || []);
    setUnlockedSections(g.unlockedSections || []);
    setLockedSections(g.lockedSections || []);
  };

  const toggleArr = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const saveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      description: description.trim(),
      grantsFullAccess,
      assignedPackageId: assignedPackageId || null,
      memberIds,
      unlockedSections,
      lockedSections,
      enabled: true,
    };
    if (editingId) {
      await apiFetch(`/api/admin-center/groups/${encodeURIComponent(editingId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setMsg(`Updated user group "${name.trim()}".`);
    } else {
      await apiFetch('/api/admin-center/groups', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg(`Created user group "${name.trim()}".`);
    }
    resetForm();
    await load();
    onPolicyUpdated();
  };

  const deleteGroup = async (id: string) => {
    await apiFetch(`/api/admin-center/groups/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setMsg('User group removed.');
    if (editingId === id) resetForm();
    await load();
    onPolicyUpdated();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">User Groups & Cohort Permissions</h2>
        <p className="text-xs text-[#A6A6A6]">
          Organize traders into cohorts and enforce group-level package grants, full-app unlocks, or section locks.
        </p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <form onSubmit={saveGroup} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F5D76E]">
            {editingId ? 'Edit User Group' : 'Create User Group'}
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Group name (e.g., VIP Signal Cohort)"
            className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Group description"
            className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
          <select
            value={assignedPackageId}
            onChange={(e) => setAssignedPackageId(e.target.value)}
            className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          >
            <option value="">No Group Package</option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                Package: {p.name}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#F5F5F5] cursor-pointer">
          <input
            type="checkbox"
            checked={grantsFullAccess}
            onChange={(e) => setGrantsFullAccess(e.target.checked)}
          />
          <span>Grant Full AH TRADING Terminal Unlock to all members in this group</span>
        </label>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
          <div className="border border-[#302719] rounded p-3 bg-[#050505] space-y-2">
            <div className="text-[11px] font-medium text-[#A6A6A6]">
              Group Members ({memberIds.length} selected)
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1">
              {users.length === 0 ? (
                <div className="text-xs text-[#A6A6A6]">No trader accounts registered yet.</div>
              ) : (
                users.map((u) => (
                  <label key={u.traderId} className="flex items-center gap-2 text-xs text-[#F5F5F5] cursor-pointer py-0.5">
                    <input
                      type="checkbox"
                      checked={memberIds.includes(u.traderId)}
                      onChange={() => toggleArr(memberIds, u.traderId, setMemberIds)}
                    />
                    <span className="truncate">{u.displayName}</span>
                    <span className="text-[10px] font-mono text-[#A6A6A6] ml-auto">{u.traderId.slice(0, 12)}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="border border-[#302719] rounded p-3 bg-[#050505] space-y-2">
            <div className="text-[11px] font-medium text-[#A6A6A6]">
              Group Section Permissions (Unlock vs LOCK AH)
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1.5">
              {sections.map((s) => {
                const isUnl = unlockedSections.includes(s.sectionId);
                const isLck = lockedSections.includes(s.sectionId);
                return (
                  <div key={s.sectionId} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-[#F5F5F5]">{s.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setLockedSections((prev) => prev.filter((x) => x !== s.sectionId));
                          toggleArr(unlockedSections, s.sectionId, setUnlockedSections);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer border ${
                          isUnl
                            ? 'bg-[#00D68F]/15 border-[#00D68F]/50 text-[#00D68F]'
                            : 'bg-[#0D0D0D] border-[#302719] text-[#A6A6A6]'
                        }`}
                      >
                        Unlock
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUnlockedSections((prev) => prev.filter((x) => x !== s.sectionId));
                          toggleArr(lockedSections, s.sectionId, setLockedSections);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer border ${
                          isLck
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37]/60 text-[#F5D76E]'
                            : 'bg-[#0D0D0D] border-[#302719] text-[#A6A6A6]'
                        }`}
                      >
                        Lock AH
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="h-9 px-4 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{editingId ? 'Save Group Changes' : 'Create User Group'}</span>
        </button>
      </form>

      <div className="space-y-2">
        {groups.length === 0 ? (
          <div className="p-6 text-center rounded-lg border border-[#302719] bg-[#0D0D0D] text-xs text-[#A6A6A6]">
            No user groups created yet. Use the form above to group VIP, institutional, or beta traders.
          </div>
        ) : (
          groups.map((g) => (
            <div
              key={g.id}
              className="p-3.5 rounded-lg border border-[#302719] bg-[#0D0D0D] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F5D76E]">
                  <Users className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{g.name}</span>
                  <span className="font-mono text-[#A6A6A6] font-normal">
                    · {g.memberIds.length} members
                    {g.grantsFullAccess ? ' · Full Access' : ''}
                    {g.unlockedSections.length > 0 ? ` · +${g.unlockedSections.length} unlocked` : ''}
                    {g.lockedSections.length > 0 ? ` · ${g.lockedSections.length} locked` : ''}
                  </span>
                </div>
                {g.description && <div className="text-xs text-[#A6A6A6]">{g.description}</div>}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectForEdit(g)}
                  className="h-8 px-3 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs text-[#F5D76E] cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteGroup(g.id)}
                  className="h-8 px-2.5 rounded border border-[#FF4D5A]/40 bg-[#FF4D5A]/10 text-xs text-[#FF4D5A] cursor-pointer"
                  title="Delete group"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
