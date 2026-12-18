import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { AdminPermissionKey, AdminRoleId } from '../types/admin';
import { apiFetch, setSessionToken } from '../lib/api';
import MasterAdminControlCenter from './admin/MasterAdminControlCenter';

interface AdminSessionInfo {
  sub: string;
  role: 'TRADER' | 'ADMIN';
  displayName: string;
  adminUserId?: string;
  adminRole?: AdminRoleId;
  permissions?: AdminPermissionKey[];
}

interface AdminDashboardViewProps {
  isAdmin: boolean;
  adminRole?: AdminRoleId;
  permissions?: AdminPermissionKey[];
  onAdminAuthenticated: (session: AdminSessionInfo) => void;
  onPolicyUpdated?: () => void;
}

export default function AdminDashboardView({
  isAdmin,
  adminRole,
  permissions,
  onAdminAuthenticated,
  onPolicyUpdated,
}: AdminDashboardViewProps) {
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await apiFetch<{
        token: string;
        session: AdminSessionInfo;
      }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setSessionToken(res.token);
      setPasscode('');
      onAdminAuthenticated(res.session);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLockConsole = async () => {
    try {
      const res = await apiFetch<{
        token: string;
        session: AdminSessionInfo;
      }>('/api/admin/logout', { method: 'POST' });
      setSessionToken(res.token);
      onAdminAuthenticated(res.session);
    } catch {
      // Ignore logout failure
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto py-12 px-4">
        <div className="border border-[#302719] bg-[#0D0D0D] rounded-lg p-7 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#1A1710] border border-[#D4AF37]/40 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-[#F5D76E]">
                Admin Console Locked
              </h1>
              <p className="text-xs text-[#A6A6A6]">
                Authorized administrator &amp; staff RBAC access. Enter your server-verified Admin Passcode.
              </p>
            </div>
          </div>

          <form onSubmit={handleAdminAuth} className="space-y-4">
            <input
              type="password"
              required
              minLength={5}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter Super Admin or Staff passcode..."
              className="w-full h-11 px-3.5 rounded-md bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
            />
            {authError && (
              <div className="p-2.5 rounded bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]">
                {authError}
              </div>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full h-10 rounded-md bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-sm font-semibold cursor-pointer"
            >
              {authLoading ? 'Verifying...' : 'Unlock Master Admin Control Center'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <MasterAdminControlCenter
      adminRole={adminRole}
      permissions={permissions}
      onLockConsole={handleLockConsole}
      onPolicyUpdated={onPolicyUpdated || (() => undefined)}
    />
  );
}
