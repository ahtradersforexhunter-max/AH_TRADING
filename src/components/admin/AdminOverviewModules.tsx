import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Lock,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type {
  DiagnosticLogEntry,
  MaintenanceConfig,
  PaymentRequestRecord,
  PlatformBrandingSettings,
} from '../../types/admin';
import type { AuditLogEntry } from '../../types/trading';

export interface AdminOverviewPayload {
  kpis: {
    totalUsers: number;
    activeSessions: number;
    wsConnectedClients: number;
    vipActiveUsers: number;
    fullAccessUsers: number;
    suspendedUsers: number;
    pendingPaymentsCount: number;
    approvedPaymentsCount: number;
    rejectedPaymentsCount: number;
    totalRevenueUsd: number;
    todayRevenueUsd: number;
    activeSectionsCount: number;
    lockedSectionsCount: number;
    hiddenSectionsCount: number;
    totalSignals: number;
    activeSignals: number;
    openSupportTickets: number;
  };
  maintenance: MaintenanceConfig;
  branding: PlatformBrandingSettings;
  feedHealth: Record<string, unknown>;
  recentPayments: PaymentRequestRecord[];
  recentAuditLogs: AuditLogEntry[];
  recentDiagnostics: DiagnosticLogEntry[];
  health: {
    uptimeSec: number;
    memoryMb: number;
    diskStoreBytes: number;
    geminiConfigured: boolean;
    exness: { configured: boolean; message: string };
  };
}

interface AnalyticsPayload {
  sectionUsage: Record<string, number>;
  revenueByMethod: Record<string, { count: number; totalUsd: number }>;
  paymentsSummary: { total: number; pending: number; approved: number; rejected: number };
  signalStatusBreakdown: Record<string, number>;
  journalCount: number;
  usersCount: number;
  activeSessions: number;
  wsClients: number;
  instrumentsCount: number;
}

export function exportCsvRows(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function MasterDashboardModule({
  onJumpModule,
  onPolicyUpdated,
}: {
  onJumpModule: (moduleId: string) => void;
  onPolicyUpdated: () => void;
}) {
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<AdminOverviewPayload>('/api/admin-center/overview');
      setData(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load dashboard overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleMaintenanceQuick = async () => {
    if (!data) return;
    await apiFetch('/api/admin-center/maintenance', {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !data.maintenance.enabled }),
    });
    await load();
    onPolicyUpdated();
  };

  if (err) {
    return <div className="p-4 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-xs text-[#FF4D5A]">{err}</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">01 · Master Dashboard</h2>
          <p className="text-xs text-[#A6A6A6]">
            Live operational overview across users, LOCK AH revenue, terminal sections, and server telemetry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data && (
            <button
              type="button"
              onClick={toggleMaintenanceQuick}
              className={`h-8 px-3 rounded border text-xs font-mono cursor-pointer ${
                data.maintenance.enabled
                  ? 'border-[#FF4D5A] bg-[#FF4D5A]/20 text-[#FF4D5A]'
                  : 'border-[#302719] bg-[#111111] text-[#A6A6A6] hover:border-[#D4AF37]'
              }`}
            >
              Maintenance: {data.maintenance.enabled ? 'ON' : 'OFF'}
            </button>
          )}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="h-8 px-3 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono">
            {[
              { label: 'Total Traders', val: data.kpis.totalUsers, sub: `${data.kpis.activeSessions} active sessions · ${data.kpis.wsConnectedClients} WS`, icon: Users, mod: '11_users' },
              { label: 'Pending Payments', val: data.kpis.pendingPaymentsCount, sub: `${data.kpis.approvedPaymentsCount} approved · ${data.kpis.rejectedPaymentsCount} rejected`, icon: CreditCard, mod: '07_payments', accent: data.kpis.pendingPaymentsCount > 0 },
              { label: 'Total Revenue', val: `$${data.kpis.totalRevenueUsd.toFixed(2)}`, sub: `Today: $${data.kpis.todayRevenueUsd.toFixed(2)} USD`, icon: Wallet, mod: '04_revenue' },
              { label: 'Full Access / VIP', val: `${data.kpis.fullAccessUsers} / ${data.kpis.vipActiveUsers}`, sub: `${data.kpis.suspendedUsers} suspended`, icon: CheckCircle2, mod: '10_full_access' },
              { label: 'Terminal Sections', val: `${data.kpis.activeSectionsCount} Active`, sub: `${data.kpis.lockedSectionsCount} LOCK AH · ${data.kpis.hiddenSectionsCount} Hidden`, icon: Lock, mod: '05_terminal_control' },
              { label: 'AI Signals', val: data.kpis.activeSignals, sub: `${data.kpis.totalSignals} total stored`, icon: Activity, mod: '22_signals' },
              { label: 'Support Tickets', val: data.kpis.openSupportTickets, sub: 'Open inquiries', icon: ShieldAlert, mod: '25_support' },
              { label: 'Server Runtime', val: `${data.health.uptimeSec}s`, sub: `${data.health.memoryMb} MB RSS · ${(data.health.diskStoreBytes / 1024).toFixed(1)} KB DB`, icon: Clock, mod: '31_health' },
            ].map((c) => {
              const Icon = c.icon;
              return (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => onJumpModule(c.mod)}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    c.accent
                      ? 'bg-[#1A1508] border-[#D4AF37]'
                      : 'bg-[#0D0D0D] border-[#302719] hover:border-[#D4AF37]/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-sans text-[#A6A6A6]">
                    <span>{c.label}</span>
                    <Icon className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </div>
                  <div className="mt-1.5 text-lg font-bold text-[#F5D76E] tabular-nums">{c.val}</div>
                  <div className="text-[10px] text-[#A6A6A6] mt-0.5 truncate">{c.sub}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono uppercase text-[#F5D76E] font-semibold">
                  Recent Payment Submissions
                </h3>
                <button
                  type="button"
                  onClick={() => onJumpModule('07_payments')}
                  className="text-[11px] font-mono text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Open Queue →
                </button>
              </div>
              {data.recentPayments.length === 0 ? (
                <div className="text-xs text-[#A6A6A6]">No payment submissions recorded yet.</div>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {data.recentPayments.map((p) => (
                    <div key={p.id} className="p-2.5 rounded bg-[#050505] border border-[#302719] flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F5F5F5] truncate">
                          {p.displayName} · {p.targetLabel}
                        </div>
                        <div className="text-[11px] font-mono text-[#A6A6A6] truncate">
                          {p.methodName} · ${p.amountUsd} · TxID: {p.transactionId}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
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
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono uppercase text-[#F5D76E] font-semibold">
                  Recent Audit Activity
                </h3>
                <button
                  type="button"
                  onClick={() => onJumpModule('32_audit')}
                  className="text-[11px] font-mono text-[#D4AF37] hover:underline cursor-pointer"
                >
                  All Audit Logs →
                </button>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {data.recentAuditLogs.map((log) => (
                  <div key={log.id} className="p-2 rounded bg-[#050505] border border-[#302719] text-[11px] font-mono">
                    <div className="flex justify-between text-[#F5D76E]">
                      <span>{log.action}</span>
                      <span className="text-[#A6A6A6]">{new Date(log.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <div className="text-[#A6A6A6] truncate">
                      {log.actor} → {log.target}: {log.details}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AnalyticsModule() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<AnalyticsPayload>('/api/admin-center/analytics');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const usageEntries = data
    ? Object.entries(data.sectionUsage).sort((a, b) => b[1] - a[1])
    : [];
  const maxUsage = usageEntries[0]?.[1] || 1;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">02 · Live Platform Analytics</h2>
          <p className="text-xs text-[#A6A6A6]">Real section visits, signal outcomes, journal records, and enabled instruments.</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
            <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
              <div className="text-[#A6A6A6]">Active Traders</div>
              <div className="text-lg font-bold text-[#F5D76E] mt-1">{data.usersCount}</div>
            </div>
            <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
              <div className="text-[#A6A6A6]">Remembered Sessions</div>
              <div className="text-lg font-bold text-[#00D68F] mt-1">{data.activeSessions}</div>
            </div>
            <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
              <div className="text-[#A6A6A6]">Enabled Instruments</div>
              <div className="text-lg font-bold text-[#F5F5F5] mt-1">{data.instrumentsCount}</div>
            </div>
            <div className="p-3 rounded bg-[#0D0D0D] border border-[#302719]">
              <div className="text-[#A6A6A6]">Journal Records</div>
              <div className="text-lg font-bold text-[#F5F5F5] mt-1">{data.journalCount}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
              <h3 className="text-xs font-mono uppercase text-[#F5D76E] flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Section Usage Telemetry</span>
              </h3>
              {usageEntries.length === 0 ? (
                <div className="text-xs text-[#A6A6A6]">No navigation events tracked yet.</div>
              ) : (
                <div className="space-y-2">
                  {usageEntries.map(([sec, count]) => (
                    <div key={sec} className="space-y-1">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-[#F5F5F5]">{sec}</span>
                        <span className="text-[#D4AF37] tabular-nums">{count} opens</span>
                      </div>
                      <div className="h-1.5 rounded bg-[#050505] overflow-hidden">
                        <div
                          className="h-full bg-[#D4AF37]"
                          style={{ width: `${Math.max(4, Math.round((count / maxUsage) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
              <h3 className="text-xs font-mono uppercase text-[#F5D76E] flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Signal Status Breakdown</span>
              </h3>
              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                {Object.entries(data.signalStatusBreakdown).map(([status, count]) => (
                  <div key={status} className="p-2.5 rounded bg-[#050505] border border-[#302719] flex justify-between">
                    <span className="text-[#A6A6A6]">{status}</span>
                    <span className="text-[#F5D76E] font-bold">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function ActivityMonitorModule() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [diags, setDiags] = useState<DiagnosticLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, dRes] = await Promise.all([
        apiFetch<{ logs: AuditLogEntry[] }>('/api/admin-center/audit-logs'),
        apiFetch<{ diagnostics: DiagnosticLogEntry[] }>('/api/admin-center/diagnostics'),
      ]);
      setLogs(aRes.logs || []);
      setDiags(dRes.diagnostics || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">03 · Real-Time Activity Monitor</h2>
          <p className="text-xs text-[#A6A6A6]">Live stream of user logins, payment submissions, admin actions, and server diagnostics.</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Poll Live</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2">
          <h3 className="text-xs font-mono uppercase text-[#F5D76E]">Recent Security & Admin Events</h3>
          <div className="space-y-1.5 max-h-[420px] overflow-y-auto font-mono text-[11px]">
            {logs.slice(0, 40).map((l) => (
              <div key={l.id} className="p-2 rounded bg-[#050505] border border-[#302719]">
                <div className="flex justify-between text-[#D4AF37]">
                  <span>{l.action}</span>
                  <span className="text-[#A6A6A6]">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-[#F5F5F5]">{l.actor} · {l.target}</div>
                <div className="text-[#A6A6A6]">{l.details}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2">
          <h3 className="text-xs font-mono uppercase text-[#F5D76E]">Server & Payment Diagnostics</h3>
          <div className="space-y-1.5 max-h-[420px] overflow-y-auto font-mono text-[11px]">
            {diags.length === 0 ? (
              <div className="text-[#A6A6A6]">No diagnostic events recorded yet.</div>
            ) : (
              diags.slice(0, 40).map((d) => (
                <div key={d.id} className="p-2 rounded bg-[#050505] border border-[#302719]">
                  <div className="flex justify-between">
                    <span className={d.severity === 'ERROR' ? 'text-[#FF4D5A]' : d.severity === 'WARN' ? 'text-[#F5D76E]' : 'text-[#00D68F]'}>
                      [{d.source}] {d.severity}
                    </span>
                    <span className="text-[#A6A6A6]">{new Date(d.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <div className="text-[#F5F5F5] mt-0.5">{d.message}</div>
                  {d.context && <div className="text-[#A6A6A6]">{d.context}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RevenueAnalyticsModule() {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [payments, setPayments] = useState<PaymentRequestRecord[]>([]);

  const load = useCallback(async () => {
    const [aRes, pRes] = await Promise.all([
      apiFetch<AnalyticsPayload>('/api/admin-center/analytics'),
      apiFetch<{ payments: PaymentRequestRecord[] }>('/api/admin-center/payments'),
    ]);
    setAnalytics(aRes);
    setPayments(pRes.payments || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const approved = payments.filter((p) => p.status === 'APPROVED');
  const pending = payments.filter((p) => p.status === 'PENDING');
  const rejected = payments.filter((p) => p.status === 'REJECTED');
  const totalApprovedUsd = approved.reduce((s, p) => s + (Number(p.amountUsd) || 0), 0);
  const totalPendingUsd = pending.reduce((s, p) => s + (Number(p.amountUsd) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F5D76E]">04 · Revenue & Financial Analytics</h2>
          <p className="text-xs text-[#A6A6A6]">Verified manual payments ledger grouped by channel (Binance Pay, Easypaisa, JazzCash).</p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportCsvRows(
              `ah_trading_revenue_${new Date().toISOString().slice(0, 10)}.csv`,
              ['ID', 'Trader', 'Email', 'Target', 'Method', 'AmountUSD', 'TransactionID', 'Status', 'CreatedAt', 'ReviewedBy'],
              payments.map((p) => [
                p.id,
                p.displayName,
                p.userEmail || '',
                p.targetLabel,
                p.methodName,
                p.amountUsd,
                p.transactionId,
                p.status,
                p.createdAt,
                p.reviewedBy || '',
              ])
            )
          }
          className="h-8 px-3 rounded border border-[#D4AF37]/60 bg-[#1A1710] hover:bg-[#D4AF37] hover:text-[#050505] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV Ledger</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
        <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719]">
          <div className="text-[#A6A6A6]">Approved Revenue</div>
          <div className="text-lg font-bold text-[#00D68F] mt-1 tabular-nums">${totalApprovedUsd.toFixed(2)}</div>
          <div className="text-[10px] text-[#A6A6A6]">{approved.length} approved</div>
        </div>
        <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719]">
          <div className="text-[#A6A6A6]">Pending Verification</div>
          <div className="text-lg font-bold text-[#F5D76E] mt-1 tabular-nums">${totalPendingUsd.toFixed(2)}</div>
          <div className="text-[10px] text-[#A6A6A6]">{pending.length} waiting</div>
        </div>
        <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719]">
          <div className="text-[#A6A6A6]">Rejected Requests</div>
          <div className="text-lg font-bold text-[#FF4D5A] mt-1 tabular-nums">{rejected.length}</div>
        </div>
        <div className="p-3.5 rounded bg-[#0D0D0D] border border-[#302719]">
          <div className="text-[#A6A6A6]">Approval Rate</div>
          <div className="text-lg font-bold text-[#F5F5F5] mt-1 tabular-nums">
            {payments.length > 0 ? Math.round((approved.length / payments.length) * 100) : 0}%
          </div>
        </div>
      </div>

      {analytics && (
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2">
          <h3 className="text-xs font-mono uppercase text-[#F5D76E]">Approved Revenue by Payment Method</h3>
          {Object.keys(analytics.revenueByMethod).length === 0 ? (
            <div className="text-xs text-[#A6A6A6]">No approved payments recorded yet.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
              {Object.entries(analytics.revenueByMethod).map(([methodName, info]) => (
                <div key={methodName} className="p-3 rounded bg-[#050505] border border-[#302719]">
                  <div className="text-[#F5F5F5] font-semibold">{methodName}</div>
                  <div className="text-[#00D68F] text-base font-bold mt-1 tabular-nums">${info.totalUsd.toFixed(2)}</div>
                  <div className="text-[10px] text-[#A6A6A6]">{info.count} approved payments</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
