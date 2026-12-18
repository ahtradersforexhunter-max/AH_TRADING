import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import {
  apiFetch,
  getSessionToken,
  setSessionToken,
  setUnauthorizedHandler,
} from '../lib/api';
import { applyAppThemeMode, loadAppThemeMode, saveAppThemeMode, type AppThemeMode } from '../lib/appTheme';
import type { AdminPermissionKey, AdminRoleId } from '../types/admin';
import MasterAdminControlCenter from '../components/admin/MasterAdminControlCenter';

interface SeparateAdminSession {
  sub: string;
  role: 'ADMIN';
  displayName: string;
  email?: string;
  adminUserId: string;
  adminRole: AdminRoleId;
  permissions: AdminPermissionKey[];
}

export default function AdminPanelApp() {
  const [adminSession, setAdminSession] = useState<SeparateAdminSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<AppThemeMode>(() => loadAppThemeMode());

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    applyAppThemeMode(themeMode);
  }, [themeMode]);

  const toggleThemeMode = () => {
    const next: AppThemeMode = themeMode === 'dark' ? 'light' : 'dark';
    setThemeMode(next);
    saveAppThemeMode(next);
  };

  // Restore isolated HTTP-only admin remember cookie on load (never touches trader sessions)
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSessionToken(null);
      setAdminSession(null);
      setAuthError('Administrator session expired or revoked. Please sign in again.');
    });

    let active = true;
    fetch('/api/admin-panel/restore', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : { authenticated: false }))
      .then((data: { authenticated?: boolean; token?: string; session?: SeparateAdminSession }) => {
        if (!active) return;
        if (data.authenticated && data.token && data.session?.role === 'ADMIN') {
          setSessionToken(data.token);
          setAdminSession(data.session);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setBooting(false);
      });

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  // Admin WebSocket channel for real-time payment & support ticket alerts
  useEffect(() => {
    if (!adminSession) return;
    const token = getSessionToken();
    if (!token) return;

    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      const activeToken = getSessionToken();
      if (!activeToken) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws?token=${encodeURIComponent(activeToken)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!disposed) setWsConnected(true);
      };
      ws.onclose = () => {
        if (!disposed) {
          setWsConnected(false);
          timer = setTimeout(connect, 4000);
        }
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data || '{}')) as { type?: string; payload?: any };
          if (msg.type === 'payment:submitted' && msg.payload) {
            setLiveNotice(
              `New payment request from ${msg.payload.displayName} (${msg.payload.methodName} · $${msg.payload.amountUsd})`
            );
          } else if (msg.type === 'support:created' && msg.payload) {
            setLiveNotice(`New support ticket: ${msg.payload.subject}`);
          }
        } catch {
          // Ignore malformed WS events
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      try {
        wsRef.current?.close();
      } catch {
        // Ignore
      }
    };
  }, [adminSession?.adminUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await apiFetch<{ token: string; session: SeparateAdminSession }>('/api/admin-panel/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim() || undefined,
          passcode,
          rememberMe,
        }),
      });
      if (res.session?.role !== 'ADMIN' || !res.token) {
        throw new Error('Administrator authorization failed.');
      }
      setSessionToken(res.token);
      setPasscode('');
      setAdminSession(res.session);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate administrator.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = useCallback(async () => {
    try {
      await fetch('/api/admin-panel/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
    } catch {
      // Ignore network logout errors
    } finally {
      try {
        wsRef.current?.close();
      } catch {
        // Ignore
      }
      setSessionToken(null);
      setAdminSession(null);
      setLiveNotice(null);
    }
  }, []);

  if (booting) {
    return (
      <div
        className="min-h-screen bg-[#050505] text-[#F5D76E] flex items-center justify-center font-mono text-xs"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        Verifying AH TRADING Administrator Credentials...
      </div>
    );
  }

  if (!adminSession) {
    return (
      <div
        className="ah-admin-shell min-h-screen bg-[#050505] text-[#F5F5F5] flex items-center justify-center p-4"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <div className="w-full max-w-md bg-[#0D0D0D] border border-[#302719] rounded-xl p-7 space-y-6">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-[#1A1710] border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div>
              <div className="text-xs font-medium text-[#D4AF37]">Restricted Administrative Portal</div>
              <h1 className="text-xl font-bold text-[#F5F5F5] tracking-tight">
                AH TRADING Master Admin
              </h1>
            </div>
          </div>

          <p className="text-xs text-[#A6A6A6] leading-relaxed">
            This standalone console is reserved exclusively for verified AH TRADING administrators and RBAC staff. Customer accounts cannot access this portal.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-xs font-medium text-[#D0D0D0]">
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@ahtrading.com"
                className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-passcode" className="block text-xs font-medium text-[#D0D0D0]">
                Administrator Passcode
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#A6A6A6] absolute left-3 top-3" />
                <input
                  id="admin-passcode"
                  type="password"
                  required
                  minLength={4}
                  autoComplete="current-password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter verified admin or staff passcode"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#A6A6A6] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Keep administrator session active on this device</span>
            </label>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full h-10 rounded-lg bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {authLoading ? 'Authenticating...' : 'Sign In to Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className="ah-admin-shell min-h-screen bg-[#050505] text-[#F5F5F5] flex flex-col"
      style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Dedicated Top Bar adhering to 3-zone SaaS Admin layout */}
      <header className="h-14 border-b border-[#302719] bg-[#0D0D0D] px-4 sm:px-6 flex items-center justify-between gap-8 sticky top-0 z-40">
        <a
          href="/admin"
          className="text-base font-bold tracking-tight text-[#F5D76E] whitespace-nowrap shrink-0"
        >
          AH TRADING Admin
        </a>

        <div className="hidden md:flex items-center gap-3 text-xs text-[#A6A6A6] truncate">
          <span>{adminSession.displayName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[#D4AF37]">{adminSession.adminRole}</span>
          {adminSession.email && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{adminSession.email}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{wsConnected ? 'Live Sync' : 'HTTP Sync'}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleThemeMode}
            title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="h-9 px-3 rounded-lg border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-xs font-medium text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{themeMode === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <a
            href="/"
            className="h-9 px-3.5 rounded-lg border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-xs font-medium text-[#A6A6A6] hover:text-[#F5D76E] inline-flex items-center whitespace-nowrap shrink-0"
          >
            Terminal
          </a>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-9 px-4 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#FF4D5A] text-xs font-medium text-[#F5F5F5] hover:text-[#FF4D5A] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {liveNotice && (
        <div className="bg-[#1A1710] border-b border-[#D4AF37]/40 px-4 sm:px-6 py-2 flex items-center justify-between gap-4 text-xs text-[#F5D76E]">
          <span>{liveNotice}</span>
          <button
            type="button"
            onClick={() => setLiveNotice(null)}
            className="text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="flex-1 max-w-[1600px] w-full mx-auto">
        <MasterAdminControlCenter
          adminRole={adminSession.adminRole}
          permissions={adminSession.permissions}
          onLockConsole={handleSignOut}
          onPolicyUpdated={() => undefined}
        />
      </main>
    </div>
  );
}
