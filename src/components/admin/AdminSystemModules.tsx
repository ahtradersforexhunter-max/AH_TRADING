import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HeartPulse,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type {
  AdminPermissionKey,
  AdminRoleId,
  AdminStaffSummary,
  AdminUserSummary,
  BackupSnapshotMeta,
  DiagnosticLogEntry,
  DynamicInstrumentConfig,
  MaintenanceConfig,
  PaymentRequestRecord,
  PlatformBrandingSettings,
  SecurityPolicyConfig,
  SubscriptionPackageRecord,
  TerminalSectionPolicy,
} from '../../types/admin';
import type { AuditLogEntry, TradeSignal } from '../../types/trading';
import { exportCsvRows } from './AdminOverviewModules';

export function BrandingSettingsModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [form, setForm] = useState<PlatformBrandingSettings | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    apiFetch<{ branding: PlatformBrandingSettings }>('/api/admin-center/branding').then((r) => setForm(r.branding));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const res = await apiFetch<{ branding: PlatformBrandingSettings }>('/api/admin-center/branding', {
      method: 'PATCH',
      body: JSON.stringify(form),
    });
    setForm(res.branding);
    setMsg('Branding & support contacts saved.');
    onPolicyUpdated();
  };

  if (!form) return <div className="text-xs font-mono text-[#A6A6A6]">Loading branding settings...</div>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">26 · App Settings &amp; Branding</h2>
        <p className="text-xs text-[#A6A6A6]">Platform identity, support channels shown on Maintenance &amp; LOCK AH screens, and default paywall copy.</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <form onSubmit={save} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Platform Name</label>
            <input type="text" value={form.platformName} onChange={(e) => setForm({ ...form, platformName: e.target.value })} className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-[#F5D76E]" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Tagline</label>
            <input type="text" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Support Email</label>
            <input type="email" value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Default Unlock Price (USD)</label>
            <input type="number" min={1} value={form.defaultUnlockPriceUsd} onChange={(e) => setForm({ ...form, defaultUnlockPriceUsd: Number(e.target.value) || 10 })} className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] font-mono text-[#00D68F]" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Support Telegram</label>
            <input type="text" value={form.supportTelegram || ''} onChange={(e) => setForm({ ...form, supportTelegram: e.target.value })} placeholder="@ahtrading_support" className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]" />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Support WhatsApp</label>
            <input type="text" value={form.supportWhatsApp || ''} onChange={(e) => setForm({ ...form, supportWhatsApp: e.target.value })} placeholder="+92..." className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-[#F5F5F5]" />
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Default LOCK AH Message</label>
          <input type="text" value={form.defaultLockMessage} onChange={(e) => setForm({ ...form, defaultLockMessage: e.target.value })} className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
        </div>
        <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
          Save Platform Branding
        </button>
      </form>
    </div>
  );
}

export function MaintenanceModeModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [maint, setMaint] = useState<MaintenanceConfig | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    apiFetch<{ maintenance: MaintenanceConfig }>('/api/admin-center/maintenance').then((r) => setMaint(r.maintenance));
  }, []);

  const save = async (patch: Partial<MaintenanceConfig>) => {
    const res = await apiFetch<{ maintenance: MaintenanceConfig }>('/api/admin-center/maintenance', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setMaint(res.maintenance);
    setMsg(`Maintenance Mode is now ${res.maintenance.enabled ? 'ENABLED' : 'DISABLED'}.`);
    onPolicyUpdated();
  };

  if (!maint) return <div className="text-xs font-mono text-[#A6A6A6]">Loading maintenance controls...</div>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">27 · Global Maintenance Mode</h2>
        <p className="text-xs text-[#A6A6A6]">Temporarily route non-admin traders to an institutional maintenance screen while keeping admin access available.</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <div className="text-sm font-semibold text-[#F5F5F5]">Maintenance Lock State</div>
              <div className="text-xs text-[#A6A6A6]">Status: {maint.enabled ? 'ACTIVE (Traders Blocked)' : 'NORMAL OPERATIONS'}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => save({ enabled: !maint.enabled })}
            className={`h-9 px-4 rounded font-bold text-xs cursor-pointer ${
              maint.enabled ? 'bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505]' : 'bg-[#FF4D5A] text-white'
            }`}
          >
            {maint.enabled ? 'Disable Maintenance Mode' : 'Enable Maintenance Mode'}
          </button>
        </div>

        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Maintenance Message</label>
          <textarea
            rows={2}
            value={maint.message}
            onChange={(e) => setMaint({ ...maint, message: e.target.value })}
            className="w-full p-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-[#A6A6A6] cursor-pointer">
            <input
              type="checkbox"
              checked={maint.allowAdminBypass}
              onChange={(e) => setMaint({ ...maint, allowAdminBypass: e.target.checked })}
              className="accent-[#D4AF37]"
            />
            <span>Allow Admin Access Bypass Button on Maintenance Screen</span>
          </label>
          <button
            type="button"
            onClick={() => save({ message: maint.message, allowAdminBypass: maint.allowAdminBypass })}
            className="h-8 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

export function SecurityCenterModule() {
  const [sec, setSec] = useState<SecurityPolicyConfig | null>(null);
  const [newIp, setNewIp] = useState('');
  const [newPin, setNewPin] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ security: SecurityPolicyConfig }>('/api/admin-center/security');
    setSec(res.security);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/pin', { method: 'POST', body: JSON.stringify({ newPin }) });
    setNewPin('');
    setMsg('Platform access PIN updated securely.');
  };

  const patchSec = async (patch: Partial<SecurityPolicyConfig>) => {
    const res = await apiFetch<{ security: SecurityPolicyConfig }>('/api/admin-center/security', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setSec(res.security);
    setMsg('Security policy updated.');
  };

  if (!sec) return <div className="text-xs font-mono text-[#A6A6A6]">Loading security center...</div>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">28 · Security Center</h2>
        <p className="text-xs text-[#A6A6A6]">Rotate global trader unlock PIN, manage blocked IPs, and configure failed-PIN lockout thresholds.</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <form onSubmit={updatePin} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 flex flex-wrap items-end gap-2.5">
        <div>
          <label className="block text-[10px] font-mono text-[#A6A6A6] mb-1">Rotate Platform PIN</label>
          <input type="password" required minLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="New PIN (min 4 chars)" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
        </div>
        <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
          <KeyRound className="w-3.5 h-3.5" />
          <span>Update PIN</span>
        </button>
      </form>

      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
        <div className="text-xs font-mono uppercase text-[#F5D76E]">Blocked IPs &amp; Lockout Limits</div>
        <div className="flex flex-wrap gap-2">
          <input type="text" value={newIp} onChange={(e) => setNewIp(e.target.value)} placeholder="IP address to block (e.g. 203.0.113.5)" className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
          <button
            type="button"
            onClick={() => {
              if (!newIp.trim()) return;
              void patchSec({ blockedIps: Array.from(new Set([...sec.blockedIps, newIp.trim()])) });
              setNewIp('');
            }}
            className="h-8 px-3 rounded bg-[#FF4D5A] text-white text-xs font-bold cursor-pointer"
          >
            Block IP
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {sec.blockedIps.length === 0 ? (
            <span className="text-xs text-[#A6A6A6]">No IPs blocked.</span>
          ) : (
            sec.blockedIps.map((ip) => (
              <div key={ip} className="px-2.5 py-1 rounded bg-[#050505] border border-[#302719] text-xs font-mono flex items-center gap-2">
                <span>{ip}</span>
                <button
                  type="button"
                  onClick={() => patchSec({ blockedIps: sec.blockedIps.filter((x) => x !== ip) })}
                  className="text-[#FF4D5A] cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function RolesPermissionsModule() {
  const [staff, setStaff] = useState<AdminStaffSummary[]>([]);
  const [rolePresets, setRolePresets] = useState<Record<string, AdminPermissionKey[]>>({});
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRoleId>('ADMINISTRATOR');
  const [passcode, setPasscode] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ staff: AdminStaffSummary[]; rolePresets: Record<string, AdminPermissionKey[]> }>(
      '/api/admin-center/staff'
    );
    setStaff(res.staff || []);
    setRolePresets(res.rolePresets || {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin-center/staff', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        email: email.trim(),
        role,
        passcode: passcode.trim() || undefined,
      }),
    });
    setName('');
    setEmail('');
    setPasscode('');
    setMsg('Admin staff account & RBAC permissions saved.');
    await load();
  };

  const toggleStatus = async (s: AdminStaffSummary) => {
    await apiFetch('/api/admin-center/staff', {
      method: 'POST',
      body: JSON.stringify({
        id: s.id,
        name: s.name,
        email: s.email,
        role: s.role,
        status: s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
      }),
    });
    await load();
  };

  const remove = async (id: string) => {
    await apiFetch(`/api/admin-center/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">29 · Roles &amp; Admin Staff Permissions (RBAC)</h2>
        <p className="text-xs text-[#A6A6A6]">Manage 7 enterprise admin roles and issue dedicated staff passcodes (server scrypt-hashed).</p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}

      <div className="space-y-2">
        {staff.map((s) => (
          <div key={s.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                <span className="font-semibold text-[#F5F5F5]">{s.name}</span>
                <span className="px-2 py-0.5 rounded bg-[#1A1710] border border-[#302719] font-mono text-[10px] text-[#F5D76E]">{s.role}</span>
                <span className={s.status === 'ACTIVE' ? 'text-[#00D68F] font-mono text-[10px]' : 'text-[#FF4D5A] font-mono text-[10px]'}>{s.status}</span>
              </div>
              <div className="text-[11px] font-mono text-[#A6A6A6] mt-0.5">
                {s.email} · {s.permissions.length} permissions · Passcode: {s.passcodeConfigured ? 'CONFIGURED' : 'DEFAULT ENV'}
              </div>
            </div>
            {s.id !== 'adm-root-super' && (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => toggleStatus(s)} className="h-7 px-2.5 rounded border border-[#302719] bg-[#141414] text-[11px] font-mono text-[#F5F5F5] cursor-pointer">
                  {s.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                </button>
                <button type="button" onClick={() => remove(s.id)} className="p-1 text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleSave} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5">
        <h3 className="text-xs font-mono uppercase text-[#F5D76E] flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5" />
          <span>Add Admin Staff Member</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Staff Name" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Staff Email" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <select value={role} onChange={(e) => setRole(e.target.value as AdminRoleId)} className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5D76E]">
            {Object.keys(rolePresets).map((r) => (
              <option key={r} value={r}>{r} ({rolePresets[r].length} perms)</option>
            ))}
          </select>
          <input type="password" required minLength={5} value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="Staff Passcode (min 5 chars)" className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]" />
        </div>
        <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
          Create Staff Access
        </button>
      </form>
    </div>
  );
}

export function DiagnosticsHealthAuditModule({
  mode,
  onErrorsUpdated,
}: {
  mode: '30_diagnostics' | '31_health' | '32_audit';
  onErrorsUpdated?: () => void;
}) {
  const [diags, setDiags] = useState<DiagnosticLogEntry[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [q, setQ] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [showStackId, setShowStackId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (mode === '30_diagnostics') {
      const r = await apiFetch<{ diagnostics: DiagnosticLogEntry[] }>('/api/admin-center/diagnostics');
      setDiags(r.diagnostics || []);
    } else if (mode === '31_health') {
      const r = await apiFetch<Record<string, unknown>>('/api/admin-center/health');
      setHealth(r);
    } else {
      const r = await apiFetch<{ logs: AuditLogEntry[] }>('/api/admin-center/audit-logs');
      setLogs(r.logs || []);
    }
  }, [mode]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleResolveDiag = async (entry: DiagnosticLogEntry) => {
    await apiFetch(`/api/admin-center/diagnostics/${encodeURIComponent(entry.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ resolved: !entry.resolved }),
    });
    await load();
    onErrorsUpdated?.();
  };

  const clearDiagnostics = async (scope: 'resolved' | 'all') => {
    await apiFetch(`/api/admin-center/diagnostics?scope=${scope}`, { method: 'DELETE' });
    await load();
    onErrorsUpdated?.();
  };

  const [probingHealth, setProbingHealth] = useState(false);

  const runLiveProbe = async () => {
    setProbingHealth(true);
    try {
      const r = await apiFetch<Record<string, unknown>>('/api/admin-center/health/probe', {
        method: 'POST',
      });
      setHealth(r);
    } finally {
      setProbingHealth(false);
    }
  };

  if (mode === '31_health') {
    const subsystems = (health?.subsystems as Record<
      string,
      { status?: string; detail?: string; provider?: string; model?: string; statusLabel?: string; activeParticipants?: number; totalClients?: number; turnConfigured?: boolean }
    >) || {};
    const probe = health?.probe as { checkedAt?: string; aiAuth?: { ok?: boolean; category?: string; message?: string } } | undefined;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F5D76E]">31 · System Health &amp; Telemetry</h2>
            <p className="text-xs text-[#A6A6A6]">Server runtime, RAM usage, AI auth readiness, live feed heartbeats, WebRTC Meeting Room, and storage diagnostics.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runLiveProbe()}
              disabled={probingHealth}
              className="h-8 px-3 rounded bg-[#D4AF37] hover:bg-[#F5D76E] disabled:opacity-50 text-xs font-mono font-bold text-[#050505] cursor-pointer"
            >
              {probingHealth ? 'Probing Subsystems...' : 'Run Live Verification Probe'}
            </button>
            <button type="button" onClick={load} className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5D76E] cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {health && (
          <div className="space-y-3 font-mono text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719] flex items-center gap-2">
                <Server className="w-4 h-4 text-[#D4AF37]" />
                <div>
                  <div className="text-[#A6A6A6]">Uptime</div>
                  <div className="text-base font-bold text-[#00D68F]">{String(health.uptimeSec)}s</div>
                </div>
              </div>
              <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719] flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-[#D4AF37]" />
                <div>
                  <div className="text-[#A6A6A6]">Memory RSS</div>
                  <div className="text-base font-bold text-[#F5D76E]">{String(health.memoryMb)} MB</div>
                </div>
              </div>
              <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#D4AF37]" />
                <div>
                  <div className="text-[#A6A6A6]">Admin Store Disk</div>
                  <div className="text-base font-bold text-[#F5F5F5]">{((Number(health.diskStoreBytes) || 0) / 1024).toFixed(1)} KB</div>
                </div>
              </div>
              <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719]">
                <div className="text-[#A6A6A6]">WS Clients</div>
                <div className="text-base font-bold text-[#F5D76E]">{String(health.wsClients ?? 0)}</div>
              </div>
            </div>

            {Object.keys(subsystems).length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {Object.entries(subsystems).map(([name, info]) => {
                  const st = String(info?.status || 'UNKNOWN');
                  const badgeCls =
                    st === 'OPERATIONAL' || st === 'CONNECTED' || st === 'ACTIVE' || st === 'HEALTHY'
                      ? 'border-[#00D68F]/40 bg-[#00D68F]/10 text-[#00D68F]'
                      : st === 'DEGRADED' || st === 'STANDBY' || st === 'CONFIGURED'
                      ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F5D76E]'
                      : 'border-[#FF4D5A]/40 bg-[#FF4D5A]/10 text-[#FF4D5A]';
                  return (
                    <div key={name} className="p-3 rounded bg-[#0D0D0D] border border-[#302719] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#F5D76E] font-bold uppercase">{name.replace(/_/g, ' ')}</span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badgeCls}`}>
                          {st}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A6A6A6]">
                        {info?.detail || JSON.stringify(info)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {probe && (
              <div className="p-3 rounded bg-[#0D0D0D] border border-[#D4AF37]/40 space-y-1">
                <div className="text-[#F5D76E] font-bold">
                  LIVE VERIFICATION PROBE ({probe.checkedAt ? new Date(probe.checkedAt).toLocaleString() : 'JUST NOW'})
                </div>
                {probe.aiAuth && (
                  <div className={probe.aiAuth.ok ? 'text-[#00D68F]' : 'text-[#FF4D5A]'}>
                    AI Auth Check [{probe.aiAuth.category}]: {probe.aiAuth.message}
                  </div>
                )}
              </div>
            )}

            <div className="p-4 rounded bg-[#0D0D0D] border border-[#302719]">
              <pre className="text-[11px] text-[#A6A6A6] overflow-x-auto whitespace-pre-wrap">{JSON.stringify(health, null, 2)}</pre>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === '30_diagnostics') {
    const unresolvedCount = diags.filter((d) => !d.resolved && d.severity === 'ERROR').length;
    const aiErrorCount = diags.filter((d) => d.source === 'AI' && d.severity === 'ERROR').length;
    const feedWsCount = diags.filter((d) => (d.source === 'FEED' || d.source === 'WS') && d.severity === 'ERROR').length;
    const clientErrorCount = diags.filter((d) => d.source === 'CLIENT').length;

    const filteredDiags = diags.filter((d) => {
      if (sourceFilter !== 'ALL' && d.source !== sourceFilter) return false;
      if (severityFilter !== 'ALL' && d.severity !== severityFilter) return false;
      const needle = q.trim().toLowerCase();
      if (!needle) return true;
      return (
        d.message.toLowerCase().includes(needle) ||
        (d.context || '').toLowerCase().includes(needle) ||
        d.source.toLowerCase().includes(needle)
      );
    });

    const sourceTabs = ['ALL', 'AI', 'FEED', 'WS', 'CLIENT', 'SERVER', 'PAYMENT', 'SECURITY'];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F5D76E]">30 · AH Errors &amp; Diagnostics Monitor</h2>
            <p className="text-xs text-[#A6A6A6]">Real-time AI, Market Feed, WebSocket, Payment, Security &amp; Client UI error tracking.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => clearDiagnostics('resolved')}
              className="h-8 px-2.5 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
            >
              Clear Resolved
            </button>
            <button
              type="button"
              onClick={() => clearDiagnostics('all')}
              className="h-8 px-2.5 rounded border border-[#FF4D5A]/40 bg-[#FF4D5A]/10 text-xs font-mono text-[#FF4D5A] cursor-pointer"
            >
              Clear All
            </button>
            <button type="button" onClick={load} className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs text-[#F5D76E] cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono text-xs">
          <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
            <div className="text-[10px] text-[#A6A6A6]">TOTAL LOGGED</div>
            <div className="text-lg font-bold text-[#F5F5F5]">{diags.length}</div>
          </div>
          <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
            <div className="text-[10px] text-[#A6A6A6]">UNRESOLVED</div>
            <div className={`text-lg font-bold ${unresolvedCount > 0 ? 'text-[#FF4D5A]' : 'text-[#00D68F]'}`}>{unresolvedCount}</div>
          </div>
          <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
            <div className="text-[10px] text-[#A6A6A6]">AI ERRORS</div>
            <div className="text-lg font-bold text-[#F5D76E]">{aiErrorCount}</div>
          </div>
          <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
            <div className="text-[10px] text-[#A6A6A6]">FEED / WS ERRORS</div>
            <div className="text-lg font-bold text-[#F5D76E]">{feedWsCount}</div>
          </div>
          <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
            <div className="text-[10px] text-[#A6A6A6]">CLIENT UI ERRORS</div>
            <div className="text-lg font-bold text-[#FF4D5A]">{clientErrorCount}</div>
          </div>
        </div>

        {/* Source & Severity Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0D0D0D] border border-[#302719] rounded-lg p-3">
          <div className="flex flex-wrap gap-1.5">
            {sourceTabs.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`h-7 px-2.5 rounded text-[11px] font-mono cursor-pointer ${
                  sourceFilter === src
                    ? 'bg-[#D4AF37] text-[#050505] font-bold'
                    : 'bg-[#050505] border border-[#302719] text-[#A6A6A6]'
                }`}
              >
                {src}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="h-7 px-2 rounded bg-[#050505] border border-[#302719] text-[11px] font-mono text-[#F5D76E]"
            >
              <option value="ALL">All Severities</option>
              <option value="ERROR">ERROR</option>
              <option value="WARN">WARN</option>
              <option value="INFO">INFO</option>
            </select>
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search errors..."
              className="h-7 px-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
          </div>
        </div>

        <div className="space-y-1.5 max-h-[500px] overflow-y-auto font-mono text-[11px]">
          {filteredDiags.length === 0 ? (
            <div className="p-4 rounded bg-[#0D0D0D] border border-[#302719] text-[#A6A6A6]">No matching AH errors or diagnostics logged.</div>
          ) : (
            filteredDiags.map((d) => (
              <div
                key={d.id}
                className={`p-3 rounded border ${
                  d.resolved ? 'bg-[#090909] border-[#262626] opacity-70' : 'bg-[#0D0D0D] border-[#302719]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={d.severity === 'ERROR' ? 'text-[#FF4D5A] font-bold' : d.severity === 'WARN' ? 'text-[#F5D76E] font-bold' : 'text-[#00D68F]'}>
                      [{d.source}] {d.severity}
                    </span>
                    {d.resolved && (
                      <span className="px-1.5 py-0.5 rounded bg-[#00D68F]/15 text-[#00D68F] text-[10px] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> RESOLVED
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[#A6A6A6]">{new Date(d.createdAt).toLocaleString()}</span>
                    {d.stack && (
                      <button
                        type="button"
                        onClick={() => setShowStackId(showStackId === d.id ? null : d.id)}
                        className="px-2 py-0.5 rounded border border-[#302719] bg-[#141414] text-[#F5D76E] text-[10px] cursor-pointer"
                      >
                        {showStackId === d.id ? 'Hide Stack' : 'Stack'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleResolveDiag(d)}
                      className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                        d.resolved
                          ? 'border border-[#302719] bg-[#141414] text-[#A6A6A6]'
                          : 'bg-[#00D68F]/15 border border-[#00D68F]/40 text-[#00D68F]'
                      }`}
                    >
                      {d.resolved ? 'Reopen' : 'Resolve'}
                    </button>
                  </div>
                </div>
                <div className="text-[#F5F5F5] mt-1">{d.message}</div>
                {d.context && <div className="text-[#A6A6A6] mt-0.5">{d.context}</div>}
                {showStackId === d.id && d.stack && (
                  <pre className="mt-2 p-2 rounded bg-[#050505] border border-[#302719] text-[10px] text-[#A6A6A6] overflow-x-auto whitespace-pre-wrap">
                    {d.stack}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  const filteredLogs = logs.filter((l) => {
    const s = q.trim().toLowerCase();
    return (
      !s ||
      l.action.toLowerCase().includes(s) ||
      l.actor.toLowerCase().includes(s) ||
      l.target.toLowerCase().includes(s) ||
      l.details.toLowerCase().includes(s) ||
      (l.targetUserUid || '').toLowerCase().includes(s) ||
      (l.reason || '').toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">32 · Audit Logs</h2>
          <p className="text-xs text-[#A6A6A6]">Immutable administrative, moderation, lock, and payment action history.</p>
        </div>
        <div className="flex items-center gap-2">
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search AH UID, action, reason..." className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]" />
          <button
            type="button"
            onClick={() =>
              exportCsvRows(
                `ah_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'Timestamp', 'Actor', 'Action', 'Target', 'TargetUserUID', 'TargetObject', 'Previous', 'New', 'Reason', 'Details'],
                filteredLogs.map((l) => [
                  l.id,
                  l.createdAt,
                  l.actor,
                  l.action,
                  l.target,
                  l.targetUserUid || '',
                  l.targetObjectId || '',
                  l.previousSetting || '',
                  l.newSetting || '',
                  l.reason || '',
                  l.details,
                ])
              )
            }
            className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="space-y-1.5 max-h-[500px] overflow-y-auto font-mono text-[11px]">
        {filteredLogs.map((l) => (
          <div key={l.id} className="p-2.5 rounded bg-[#0D0D0D] border border-[#302719] space-y-0.5">
            <div className="flex flex-wrap justify-between gap-2 text-[#D4AF37]">
              <span className="font-bold">{l.action}</span>
              <span className="text-[#A6A6A6]">{new Date(l.createdAt).toLocaleString()}</span>
            </div>
            <div className="text-[#F5F5F5]">
              {l.actor} → {l.target}
              {l.targetUserUid ? ` (UID: ${l.targetUserUid})` : ''}
              {l.targetObjectId ? ` · Object: ${l.targetObjectId}` : ''}
            </div>
            {(l.previousSetting || l.newSetting) && (
              <div className="text-[#00D68F]">
                Change: {l.previousSetting || '—'} → {l.newSetting || '—'}
              </div>
            )}
            {l.reason && <div className="text-[#F5D76E]">Reason: {l.reason}</div>}
            <div className="text-[#A6A6A6]">{l.details}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BackupRecoveryModule({ onPolicyUpdated }: { onPolicyUpdated: () => void }) {
  const [backups, setBackups] = useState<BackupSnapshotMeta[]>([]);
  const [label, setLabel] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await apiFetch<{ backups: BackupSnapshotMeta[] }>('/api/admin-center/backups');
    setBackups(res.backups || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createSnapshot = async (backupType: 'FULL' | 'INCREMENTAL') => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<{ backup: BackupSnapshotMeta }>('/api/admin-center/backups', {
        method: 'POST',
        body: JSON.stringify({ label: label.trim() || undefined, backupType }),
      });
      setLabel('');
      setMsg(
        `${res.backup.backupType || backupType} backup saved (${res.backup.mediaFilesCount ?? 0} uploaded media file(s), SHA-256 verified).`
      );
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to create backup snapshot');
    } finally {
      setBusy(false);
    }
  };

  const downloadSnapshot = async (id: string) => {
    const raw = await apiFetch<Record<string, unknown>>(`/api/admin-center/backups/${encodeURIComponent(id)}/download`);
    const blob = new Blob([JSON.stringify(raw, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restoreById = async (snapshotId: string) => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        preRestoreSnapshotId?: string;
        restoredMediaCount?: number;
        verifiedChecksum?: boolean;
      }>('/api/admin-center/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ snapshotId }),
      });
      setMsg(
        `Restored snapshot ${snapshotId} (${res.restoredMediaCount ?? 0} media file(s)). Safety snapshot created: ${res.preRestoreSnapshotId || 'auto'}.`
      );
      onPolicyUpdated();
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Restore failed');
    } finally {
      setBusy(false);
    }
  };

  const uploadRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const txt = await file.text();
      const json = JSON.parse(txt);
      const res = await apiFetch<{
        ok: boolean;
        preRestoreSnapshotId?: string;
        restoredMediaCount?: number;
      }>('/api/admin-center/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ snapshot: json }),
      });
      setMsg(
        `Restored uploaded bundle (${res.restoredMediaCount ?? 0} media file(s)). Auto pre-restore snapshot: ${res.preRestoreSnapshotId || 'saved'}.`
      );
      onPolicyUpdated();
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Invalid backup JSON file');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">33 · Backup &amp; Recovery</h2>
        <p className="text-xs text-[#A6A6A6]">
          Create SHA-256 verified full or incremental backups covering database state, UIDs, workspaces, and uploaded images. Restore is restricted to Owner (SUPER_ADMIN) and always creates an automatic pre-restore snapshot.
        </p>
      </div>

      {msg && <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">{msg}</div>}
      {err && <div className="p-2.5 rounded bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]">{err}</div>}

      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void createSnapshot('FULL');
          }}
          className="flex flex-wrap items-center gap-2 flex-1"
        >
          <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Snapshot Label (e.g. Pre-Release Backup)" className="flex-1 min-w-[200px] h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]" />
          <button type="submit" disabled={busy} className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer disabled:opacity-60">
            Create Full Backup
          </button>
          <button type="button" disabled={busy} onClick={() => void createSnapshot('INCREMENTAL')} className="h-9 px-3 rounded border border-[#D4AF37]/50 bg-[#141414] text-[#F5D76E] text-xs font-semibold cursor-pointer disabled:opacity-60">
            Incremental Backup
          </button>
        </form>
        <label className="h-9 px-3 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-mono text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer">
          <Upload className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Restore From JSON File (Owner)</span>
          <input type="file" accept="application/json" onChange={uploadRestoreFile} className="hidden" />
        </label>
      </div>

      <div className="space-y-2">
        {backups.map((b) => (
          <div key={b.id} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#F5F5F5]">{b.label}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[10px] font-mono text-[#F5D76E]">
                  {b.backupType || 'FULL'}
                </span>
                {b.trigger && b.trigger !== 'MANUAL' && (
                  <span className="px-1.5 py-0.5 rounded bg-[#1A1A1A] border border-[#302719] text-[10px] font-mono text-[#A6A6A6]">
                    {b.trigger}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono text-[#A6A6A6] mt-0.5">
                {b.id} · {(b.sizeBytes / 1024).toFixed(1)} KB · {b.mediaFilesCount ?? 0} media ({((b.mediaBytes ?? 0) / 1024).toFixed(1)} KB) · {b.counts.signals} signals · {b.counts.members} users · {b.bundleSha256 ? `sha256:${b.bundleSha256.slice(0, 10)}` : 'legacy'} · {new Date(b.createdAt).toLocaleString()}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => downloadSnapshot(b.id)} className="h-8 px-2.5 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer">
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
              <button type="button" disabled={busy} onClick={() => void restoreById(b.id)} title="Owner (SUPER_ADMIN) only" className="h-8 px-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-xs font-mono text-[#FF4D5A] cursor-pointer disabled:opacity-60">
                Restore (Owner)
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GlobalAdminSearchModule({
  initialQuery,
  onJumpModule,
}: {
  initialQuery?: string;
  onJumpModule: (mod: string) => void;
}) {
  const [q, setQ] = useState(initialQuery || '');
  const [res, setRes] = useState<{
    users: AdminUserSummary[];
    payments: PaymentRequestRecord[];
    sections: TerminalSectionPolicy[];
    instruments: DynamicInstrumentConfig[];
    packages: SubscriptionPackageRecord[];
    signals: TradeSignal[];
    auditLogs: AuditLogEntry[];
  } | null>(null);

  const search = useCallback(async (queryStr: string) => {
    const trimmed = queryStr.trim();
    if (!trimmed) {
      setRes(null);
      return;
    }
    const data = await apiFetch<typeof res>(`/api/admin-center/search?q=${encodeURIComponent(trimmed)}`);
    setRes(data);
  }, []);

  useEffect(() => {
    if (initialQuery) {
      setQ(initialQuery);
      void search(initialQuery);
    }
  }, [initialQuery, search]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#F5D76E]">34 · Global Admin Search</h2>
        <p className="text-xs text-[#A6A6A6]">Instant search across traders, TxIDs, terminal sections, coins/forex, packages, signals, and audit logs.</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search(q);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#D4AF37] absolute left-3 top-2.5" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Type user name, email, TxID, XAUUSD, BTCUSD, Binance..."
            className="w-full h-9 pl-9 pr-3 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]"
          />
        </div>
        <button type="submit" className="h-9 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer">
          Search All
        </button>
      </form>

      {res && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 space-y-1.5">
            <div className="flex justify-between font-mono text-[#F5D76E]">
              <span>Users ({res.users.length})</span>
              <button type="button" onClick={() => onJumpModule('11_users')} className="hover:underline cursor-pointer">Open</button>
            </div>
            {res.users.map((u) => (
              <div key={u.traderId} className="p-2 rounded bg-[#050505] border border-[#302719]">
                {u.displayName} ({u.traderId}) {u.email ? `· ${u.email}` : ''}
              </div>
            ))}
          </div>

          <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 space-y-1.5">
            <div className="flex justify-between font-mono text-[#F5D76E]">
              <span>Payments ({res.payments.length})</span>
              <button type="button" onClick={() => onJumpModule('07_payments')} className="hover:underline cursor-pointer">Open</button>
            </div>
            {res.payments.map((p) => (
              <div key={p.id} className="p-2 rounded bg-[#050505] border border-[#302719]">
                {p.transactionId} · ${p.amountUsd} · {p.status} ({p.displayName})
              </div>
            ))}
          </div>

          <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 space-y-1.5">
            <div className="flex justify-between font-mono text-[#F5D76E]">
              <span>Sections &amp; Packages ({res.sections.length + res.packages.length})</span>
              <button type="button" onClick={() => onJumpModule('05_terminal_control')} className="hover:underline cursor-pointer">Open</button>
            </div>
            {res.sections.map((s) => (
              <div key={s.sectionId} className="p-2 rounded bg-[#050505] border border-[#302719]">
                Section: {s.label} · {s.mode}
              </div>
            ))}
            {res.packages.map((p) => (
              <div key={p.id} className="p-2 rounded bg-[#050505] border border-[#302719]">
                Package: {p.name} · ${p.priceUsd}
              </div>
            ))}
          </div>

          <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 space-y-1.5">
            <div className="flex justify-between font-mono text-[#F5D76E]">
              <span>Instruments &amp; Signals ({res.instruments.length + res.signals.length})</span>
              <button type="button" onClick={() => onJumpModule('15_crypto')} className="hover:underline cursor-pointer">Open</button>
            </div>
            {res.instruments.map((i) => (
              <div key={i.symbol} className="p-2 rounded bg-[#050505] border border-[#302719]">
                {i.symbol} ({i.category}) · {i.enabled ? 'Enabled' : 'Disabled'}
              </div>
            ))}
            {res.signals.map((s) => (
              <div key={s.id} className="p-2 rounded bg-[#050505] border border-[#302719]">
                {s.tradeCode} · {s.symbol} {s.direction} · {s.status}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
