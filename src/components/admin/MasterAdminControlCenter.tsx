import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  CandlestickChart,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Cloud,
  Coins,
  CreditCard,
  Crown,
  Database,
  FileCheck2,
  Globe,
  HeartPulse,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  Megaphone,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Terminal,
  TrendingUp,
  Unlock,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AdminPermissionKey, AdminRoleId, DiagnosticLogEntry } from '../../types/admin';
import {
  ActivityMonitorModule,
  AnalyticsModule,
  MasterDashboardModule,
  RevenueAnalyticsModule,
} from './AdminOverviewModules';
import {
  FullAppUnlockModule,
  PackagesModule,
  PaymentMethodsModule,
  PaymentVerificationModule,
  TerminalControlModule,
} from './AdminAccessPaymentModules';
import {
  AccessOverrideRulesModule,
  BulkUserActionsModule,
  UserGroupsModule,
  UserManagementModule,
} from './AdminUserModules';
import {
  ChartsIndicatorsToolsModule,
  InstrumentsManagerModule,
  ProvidersCenterModule,
} from './AdminMarketModules';
import {
  AiAnalysisControlModule,
  AnnouncementsModule,
  BroadcastNotificationsModule,
  SignalsManagementModule,
  SupportCenterModule,
} from './AdminAiCommsModules';
import {
  BackupRecoveryModule,
  BrandingSettingsModule,
  DiagnosticsHealthAuditModule,
  GlobalAdminSearchModule,
  MaintenanceModeModule,
  RolesPermissionsModule,
  SecurityCenterModule,
} from './AdminSystemModules';
import { AdminFirebaseModule } from './AdminFirebaseModule';
import { AdminMeetingModule } from './AdminMeetingModule';
import { AdminAiLockModule } from './AdminAiLockModule';

interface MasterAdminControlCenterProps {
  adminRole?: AdminRoleId;
  permissions?: AdminPermissionKey[];
  onLockConsole: () => void;
  onPolicyUpdated: () => void;
}

interface AdminModuleDef {
  id: string;
  num: string;
  label: string;
  group: string;
  perm: AdminPermissionKey;
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_MODULES: AdminModuleDef[] = [
  { id: '01_dashboard', num: '01', label: 'Master Dashboard', group: 'Overview', perm: 'overview.view', icon: LayoutDashboard },
  { id: '02_analytics', num: '02', label: 'Live Analytics', group: 'Overview', perm: 'analytics.view', icon: BarChart3 },
  { id: '03_activity', num: '03', label: 'Activity Monitor', group: 'Overview', perm: 'logs.view', icon: Activity },
  { id: '04_revenue', num: '04', label: 'Revenue & Ledger', group: 'Overview', perm: 'payments.view', icon: Wallet },

  { id: '05_terminal_control', num: '05', label: 'Terminal Control', group: 'Access & Payments', perm: 'terminal.control', icon: Terminal },
  { id: '06_lock_ah', num: '06', label: 'Lock AH Control', group: 'Access & Payments', perm: 'lock.manage', icon: Lock },
  { id: '07_payments', num: '07', label: 'Payment Queue', group: 'Access & Payments', perm: 'payments.verify', icon: FileCheck2 },
  { id: '08_payment_methods', num: '08', label: 'Payment Methods', group: 'Access & Payments', perm: 'payment_methods.manage', icon: CreditCard },
  { id: '09_packages', num: '09', label: 'Packages & Plans', group: 'Access & Payments', perm: 'packages.manage', icon: Package },
  { id: '10_full_access', num: '10', label: 'Full App Unlock', group: 'Access & Payments', perm: 'users.full_access', icon: Unlock },

  { id: '11_users', num: '11', label: 'User Management', group: 'Users & VIP', perm: 'users.view', icon: Users },
  { id: '12_vip_members', num: '12', label: 'VIP & Paid Users', group: 'Users & VIP', perm: 'users.manage', icon: Crown },
  { id: '13_bulk_users', num: '13', label: 'Bulk Actions', group: 'Users & VIP', perm: 'users.bulk', icon: CheckSquare },
  { id: '14_overrides', num: '14', label: 'User Overrides', group: 'Users & VIP', perm: 'users.manage', icon: Sliders },
  { id: '14b_groups', num: '14B', label: 'User Groups', group: 'Users & VIP', perm: 'users.manage', icon: Users },

  { id: '15_crypto', num: '15', label: 'Crypto Coins', group: 'Markets & Tools', perm: 'markets.manage', icon: Coins },
  { id: '16_forex', num: '16', label: 'Forex / Gold Pairs', group: 'Markets & Tools', perm: 'markets.manage', icon: Globe },
  { id: '17_providers', num: '17', label: 'Market Providers', group: 'Markets & Tools', perm: 'providers.manage', icon: Server },
  { id: '18_timeframes', num: '18', label: 'Charts & TFs', group: 'Markets & Tools', perm: 'tools.manage', icon: CandlestickChart },
  { id: '19_indicators', num: '19', label: 'Indicators Control', group: 'Markets & Tools', perm: 'tools.manage', icon: SlidersHorizontal },
  { id: '20_tools', num: '20', label: 'Trading Tools', group: 'Markets & Tools', perm: 'tools.manage', icon: Wrench },

  { id: '21_ai_control', num: '21', label: 'AI & ICT Engine', group: 'AI & Comms', perm: 'ai.manage', icon: Bot },
  { id: '22_signals', num: '22', label: 'Signals & Alerts', group: 'AI & Comms', perm: 'signals.manage', icon: TrendingUp },
  { id: '23_announcements', num: '23', label: 'Announcements', group: 'AI & Comms', perm: 'comms.manage', icon: Megaphone },
  { id: '24_broadcasts', num: '24', label: 'Push Broadcasts', group: 'AI & Comms', perm: 'comms.manage', icon: Bell },
  { id: '24b_meeting', num: '24B', label: 'Meeting Room', group: 'AI & Comms', perm: 'comms.manage', icon: Radio },
  { id: '25_support', num: '25', label: 'Support Tickets', group: 'AI & Comms', perm: 'comms.manage', icon: LifeBuoy },

  { id: '26_branding', num: '26', label: 'App Branding', group: 'System & Security', perm: 'settings.manage', icon: Settings },
  { id: '27_maintenance', num: '27', label: 'Maintenance Mode', group: 'System & Security', perm: 'maintenance.manage', icon: Wrench },
  { id: '28_security', num: '28', label: 'Security & PIN', group: 'System & Security', perm: 'security.manage', icon: Shield },
  { id: '29_roles', num: '29', label: 'RBAC Staff Roles', group: 'System & Security', perm: 'roles.manage', icon: ShieldCheck },
  { id: '30_diagnostics', num: '30', label: 'AH Errors', group: 'System & Security', perm: 'logs.view', icon: AlertTriangle },
  { id: '31_health', num: '31', label: 'System Health', group: 'System & Security', perm: 'health.view', icon: HeartPulse },
  { id: '32_audit', num: '32', label: 'Audit Logs', group: 'System & Security', perm: 'logs.view', icon: FileCheck2 },
  { id: '33_backups', num: '33', label: 'Backup & Restore', group: 'System & Security', perm: 'backup.manage', icon: Database },
  { id: '34_search', num: '34', label: 'Global Search', group: 'System & Security', perm: 'overview.view', icon: Search },
  { id: '35_firebase', num: '35', label: 'Firebase & Cloud Sync', group: 'System & Security', perm: 'settings.manage', icon: Cloud },
  { id: '36_lock_ai', num: '36', label: 'LOCK AI', group: 'LOCK AI', perm: 'lock.manage', icon: Bot },
];

export default function MasterAdminControlCenter({
  adminRole = 'SUPER_ADMIN',
  permissions,
  onLockConsole,
  onPolicyUpdated,
}: MasterAdminControlCenterProps) {
  const allowedModules = useMemo(() => {
    if (!permissions || permissions.length === 0 || adminRole === 'SUPER_ADMIN') {
      return ALL_MODULES;
    }
    const set = new Set(permissions);
    return ALL_MODULES.filter((m) => set.has(m.perm));
  }, [adminRole, permissions]);

  const [activeModule, setActiveModule] = useState<string>(
    () => allowedModules[0]?.id || '01_dashboard'
  );
  const [headerQuery, setHeaderQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ah_admin_sidebar_collapsed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [unresolvedErrorsCount, setUnresolvedErrorsCount] = useState(0);

  const canViewDiagnostics =
    adminRole === 'SUPER_ADMIN' || !permissions || permissions.includes('logs.view');

  const refreshErrorCount = useCallback(async () => {
    if (!canViewDiagnostics) return;
    try {
      const res = await apiFetch<{ diagnostics: DiagnosticLogEntry[] }>('/api/admin-center/diagnostics');
      const count = (res.diagnostics || []).filter((d) => !d.resolved && d.severity === 'ERROR').length;
      setUnresolvedErrorsCount(count);
    } catch {
      // ignore polling error
    }
  }, [canViewDiagnostics]);

  useEffect(() => {
    void refreshErrorCount();
    const timer = setInterval(() => {
      void refreshErrorCount();
    }, 30_000);
    return () => clearInterval(timer);
  }, [refreshErrorCount]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ah_admin_sidebar_collapsed_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleGroupCollapsed = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const groups = useMemo(() => {
    const map = new Map<string, AdminModuleDef[]>();
    for (const m of allowedModules) {
      const list = map.get(m.group) || [];
      list.push(m);
      map.set(m.group, list);
    }
    return Array.from(map.entries());
  }, [allowedModules]);

  const renderModule = () => {
    switch (activeModule) {
      case '01_dashboard':
        return <MasterDashboardModule onJumpModule={setActiveModule} onPolicyUpdated={onPolicyUpdated} />;
      case '02_analytics':
        return <AnalyticsModule />;
      case '03_activity':
        return <ActivityMonitorModule />;
      case '04_revenue':
        return <RevenueAnalyticsModule />;
      case '05_terminal_control':
        return <TerminalControlModule onPolicyUpdated={onPolicyUpdated} />;
      case '06_lock_ah':
        return <TerminalControlModule lockAhFocus onPolicyUpdated={onPolicyUpdated} />;
      case '07_payments':
        return <PaymentVerificationModule onPolicyUpdated={onPolicyUpdated} />;
      case '08_payment_methods':
        return <PaymentMethodsModule onPolicyUpdated={onPolicyUpdated} />;
      case '09_packages':
        return <PackagesModule onPolicyUpdated={onPolicyUpdated} />;
      case '10_full_access':
        return <FullAppUnlockModule onPolicyUpdated={onPolicyUpdated} />;
      case '11_users':
        return <UserManagementModule onPolicyUpdated={onPolicyUpdated} />;
      case '12_vip_members':
        return <UserManagementModule vipOnly onPolicyUpdated={onPolicyUpdated} />;
      case '13_bulk_users':
        return <BulkUserActionsModule onPolicyUpdated={onPolicyUpdated} />;
      case '14_overrides':
        return <AccessOverrideRulesModule onPolicyUpdated={onPolicyUpdated} />;
      case '14b_groups':
        return <UserGroupsModule onPolicyUpdated={onPolicyUpdated} />;
      case '15_crypto':
        return <InstrumentsManagerModule categoryFilter="CRYPTO" onPolicyUpdated={onPolicyUpdated} />;
      case '16_forex':
        return <InstrumentsManagerModule categoryFilter="FOREX_ALL" onPolicyUpdated={onPolicyUpdated} />;
      case '17_providers':
        return <ProvidersCenterModule />;
      case '18_timeframes':
        return <ChartsIndicatorsToolsModule activeView="18_timeframes" onPolicyUpdated={onPolicyUpdated} />;
      case '19_indicators':
        return <ChartsIndicatorsToolsModule activeView="19_indicators" onPolicyUpdated={onPolicyUpdated} />;
      case '20_tools':
        return <ChartsIndicatorsToolsModule activeView="20_tools" onPolicyUpdated={onPolicyUpdated} />;
      case '21_ai_control':
        return <AiAnalysisControlModule onPolicyUpdated={onPolicyUpdated} />;
      case '22_signals':
        return <SignalsManagementModule />;
      case '23_announcements':
        return <AnnouncementsModule onPolicyUpdated={onPolicyUpdated} />;
      case '24_broadcasts':
        return <BroadcastNotificationsModule />;
      case '24b_meeting':
        return <AdminMeetingModule onPolicyUpdated={onPolicyUpdated} />;
      case '25_support':
        return <SupportCenterModule />;
      case '26_branding':
        return <BrandingSettingsModule onPolicyUpdated={onPolicyUpdated} />;
      case '27_maintenance':
        return <MaintenanceModeModule onPolicyUpdated={onPolicyUpdated} />;
      case '28_security':
        return <SecurityCenterModule />;
      case '29_roles':
        return <RolesPermissionsModule />;
      case '30_diagnostics':
        return <DiagnosticsHealthAuditModule mode="30_diagnostics" onErrorsUpdated={refreshErrorCount} />;
      case '31_health':
        return <DiagnosticsHealthAuditModule mode="31_health" />;
      case '32_audit':
        return <DiagnosticsHealthAuditModule mode="32_audit" />;
      case '33_backups':
        return <BackupRecoveryModule onPolicyUpdated={onPolicyUpdated} />;
      case '34_search':
        return <GlobalAdminSearchModule initialQuery={headerQuery} onJumpModule={setActiveModule} />;
      case '35_firebase':
        return <AdminFirebaseModule />;
      case '36_lock_ai':
        return <AdminAiLockModule onPolicyUpdated={onPolicyUpdated} />;
      default:
        return <MasterDashboardModule onJumpModule={setActiveModule} onPolicyUpdated={onPolicyUpdated} />;
    }
  };

  const renderSidebarBody = (isCompact: boolean, onSelectDone?: () => void) => (
    <div className="space-y-2.5">
      {groups.map(([groupName, mods]) => {
        const isGroupClosed = !isCompact && Boolean(collapsedGroups[groupName]);
        return (
          <div key={groupName} className="space-y-1">
            {isCompact ? (
              <div className="mx-2 my-1 border-t border-[#302719]/80" title={groupName} />
            ) : (
              <button
                type="button"
                onClick={() => toggleGroupCollapsed(groupName)}
                className="w-full px-2 py-1 rounded flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#A6A6A6] hover:text-[#F5D76E] hover:bg-[#14120D] cursor-pointer"
              >
                <span>{groupName}</span>
                {isGroupClosed ? (
                  <ChevronRight className="w-3 h-3 text-[#D4AF37]" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-[#D4AF37]" />
                )}
              </button>
            )}
            {!isGroupClosed &&
              mods.map((m) => {
                const Icon = m.icon;
                const active = activeModule === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={`${m.num} · ${m.label}`}
                    onClick={() => {
                      setActiveModule(m.id);
                      onSelectDone?.();
                    }}
                    className={`w-full h-8 rounded flex items-center text-xs transition-colors cursor-pointer ${
                      isCompact ? 'justify-center px-0' : 'gap-2 px-2.5'
                    } ${
                      active
                        ? 'bg-[#D4AF37] text-[#050505] font-bold'
                        : 'text-[#A6A6A6] hover:bg-[#1A1710] hover:text-[#F5D76E]'
                    }`}
                  >
                    {!isCompact && (
                      <span
                        className={`font-mono text-[10px] w-4 shrink-0 ${
                          active ? 'text-[#050505]' : 'text-[#D4AF37]'
                        }`}
                      >
                        {m.num}
                      </span>
                    )}
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {!isCompact && <span className="truncate text-left flex-1">{m.label}</span>}
                    {!isCompact && m.id === '30_diagnostics' && unresolvedErrorsCount > 0 && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${active ? 'bg-[#050505] text-[#FF4D5A]' : 'bg-[#FF4D5A]/20 text-[#FF4D5A]'}`}>
                        {unresolvedErrorsCount}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="ah-admin-shell p-3 sm:p-5 space-y-4">
      {/* Top Admin Command Bar */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            title="Open Admin Navigation"
            className="lg:hidden h-9 w-9 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#D4AF37] flex items-center justify-center cursor-pointer shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className="hidden lg:flex h-9 w-9 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#D4AF37] items-center justify-center cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <div className="w-9 h-9 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-bold text-[#F5D76E]">
                AH TRADING · MASTER ADMIN CONTROL CENTER
              </h1>
              <span className="px-2 py-0.5 rounded bg-[#1A1710] border border-[#D4AF37]/50 font-mono text-[10px] text-[#F5D76E]">
                {adminRole}
              </span>
            </div>
            <p className="text-[11px] text-[#A6A6A6]">
              35 Centralized Enterprise Administration Modules · Zero-Damage Live Control
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveModule('34_search');
            }}
            className="relative"
          >
            <Search className="w-3.5 h-3.5 text-[#D4AF37] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={headerQuery}
              onChange={(e) => setHeaderQuery(e.target.value)}
              placeholder="Global Admin Search..."
              className="h-8 w-48 sm:w-56 pl-8 pr-2.5 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] outline-none text-xs text-[#F5F5F5]"
            />
          </form>

          <button
            type="button"
            onClick={onLockConsole}
            className="h-8 px-3 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 hover:bg-[#FF4D5A]/20 text-xs font-mono text-[#FF4D5A] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Admin</span>
          </button>
        </div>
      </div>

      {/* Mobile Collapsible Admin Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 lg:hidden flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full bg-[#0D0D0D] border-r border-[#302719] p-3 overflow-y-auto space-y-3"
          >
            <div className="flex items-center justify-between border-b border-[#302719] pb-2">
              <span className="font-mono text-xs font-semibold text-[#F5D76E]">ADMIN MODULES</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarBody(false, () => setMobileNavOpen(false))}
          </aside>
        </div>
      )}

      {/* Responsive Split: Collapsible Left Admin Navigation + Main Module Canvas */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <aside
          className={`hidden lg:flex flex-col shrink-0 bg-[#0D0D0D] border border-[#302719] rounded-lg p-2.5 lg:max-h-[calc(100vh-170px)] lg:overflow-y-auto transition-all duration-200 ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          <div className={`flex items-center pb-2 mb-2 border-b border-[#302719] ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1'}`}>
            {!sidebarCollapsed && (
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5D76E]">
                Navigation ({allowedModules.length})
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Expand Navigation Sidebar' : 'Collapse Navigation Sidebar'}
              className="p-1 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-[#D4AF37] cursor-pointer"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
            </button>
          </div>
          {renderSidebarBody(sidebarCollapsed)}
        </aside>

        <section className="flex-1 min-w-0 w-full">
          {renderModule()}
        </section>
      </div>
    </div>
  );
}
