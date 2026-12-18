import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Check,
  CloudUpload,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { auth, signInWithGooglePopup, signOutFirebase } from '../../lib/firebase';
import {
  fetchFirestoreCollectionPreview,
  getFirebasePublicSummary,
  registerAdminUidInFirestore,
  removeAdminUidFromFirestore,
  reviewFirestorePaymentRequest,
  syncAnnouncementsToFirestore,
  syncCustomIndicatorsToFirestore,
  syncCustomToolsToFirestore,
  syncPackagesToFirestore,
  syncSectionPoliciesToFirestore,
  verifyAdminFirestoreConnectivity,
  writeAdminAuditLogToFirestore,
  type InspectableCollection,
} from '../../lib/adminFirestoreSync';
import type {
  AnnouncementRecord,
  CustomIndicatorRecord,
  CustomTradingToolRecord,
  SubscriptionPackageRecord,
  TerminalSectionPolicy,
} from '../../types/admin';

interface FirebaseMetaResponse {
  firestoreRulesText: string;
  blueprintCollections: Array<{ path: string; description: string }>;
  syncReadyCounts: {
    sectionPolicies: number;
    packages: number;
    announcements: number;
    payments: number;
    customIndicators?: number;
    customTools?: number;
  };
}

function formatFirebaseUiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
    if (parsed.error) {
      return `${parsed.operationType || 'write'} on ${parsed.path || 'firestore'}: ${parsed.error}`;
    }
  } catch {
    // Plain error string
  }
  return raw;
}

function formatFirestoreValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = Number((val as { seconds: number }).seconds);
    return Number.isFinite(secs) ? new Date(secs * 1000).toLocaleString() : 'Timestamp';
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val);
}

const ROOT_ADMIN_EMAILS = new Set(['bissnusscreator2@gmail.com', 'ahsanhayatbhadroo@gmail.com']);

const COLLECTION_TABS: Array<{ id: InspectableCollection; label: string }> = [
  { id: 'admins', label: 'Admins' },
  { id: 'adminSectionPolicies', label: 'Section Policies' },
  { id: 'adminPackages', label: 'Packages' },
  { id: 'adminAnnouncements', label: 'Announcements' },
  { id: 'adminPaymentRequests', label: 'Payment Requests' },
  { id: 'customIndicators', label: 'Custom Indicators' },
  { id: 'customTradingTools', label: 'Custom Tools' },
  { id: 'users', label: 'Users' },
];

export function AdminFirebaseModule() {
  const configSummary = useMemo(() => getFirebasePublicSummary(), []);

  const [fbUser, setFbUser] = useState<User | null>(() => auth.currentUser);
  const [meta, setMeta] = useState<FirebaseMetaResponse | null>(null);
  const [revealKey, setRevealKey] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [connectionState, setConnectionState] = useState<{
    status: 'idle' | 'testing' | 'connected' | 'offline';
    checkedAt?: string;
  }>({ status: 'idle' });

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [targetUidInput, setTargetUidInput] = useState('');
  const [targetEmailInput, setTargetEmailInput] = useState('');
  const [targetRoleInput, setTargetRoleInput] = useState('ADMINISTRATOR');

  const [activeCollection, setActiveCollection] = useState<InspectableCollection>('admins');
  const [collectionDocs, setCollectionDocs] = useState<Array<Record<string, unknown> & { id: string }>>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [showRulesDrawer, setShowRulesDrawer] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
    });
    return () => unsubscribe();
  }, []);

  const loadMeta = useCallback(async () => {
    try {
      const res = await apiFetch<FirebaseMetaResponse>('/api/admin-center/firebase-meta');
      setMeta(res);
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const copyText = useCallback(async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      setErrorMsg('Clipboard permission denied in this browser context.');
    }
  }, []);

  const handleTestConnection = async () => {
    setConnectionState({ status: 'testing' });
    setErrorMsg('');
    try {
      const res = await verifyAdminFirestoreConnectivity();
      setConnectionState({
        status: res.connected ? 'connected' : 'offline',
        checkedAt: res.checkedAt,
      });
    } catch (err) {
      setConnectionState({ status: 'offline' });
      setErrorMsg(formatFirebaseUiError(err));
    }
  };

  const handleGoogleLogin = async () => {
    setBusyAction('auth');
    setErrorMsg('');
    setNotice('');
    try {
      const cred = await signInWithGooglePopup();
      setNotice(`Signed in to Firebase as ${cred.user.email || cred.user.uid}.`);
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleGoogleLogout = async () => {
    setBusyAction('auth');
    setErrorMsg('');
    try {
      await signOutFirebase();
      setCollectionDocs([]);
      setNotice('Signed out of Firebase Admin Auth.');
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const inspectCollection = useCallback(async (col: InspectableCollection) => {
    setActiveCollection(col);
    setLoadingDocs(true);
    setErrorMsg('');
    try {
      const rows = await fetchFirestoreCollectionPreview(col);
      setCollectionDocs(rows);
    } catch (err) {
      setCollectionDocs([]);
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  const handleRegisterCurrentAdmin = async () => {
    setBusyAction('registerSelf');
    setErrorMsg('');
    setNotice('');
    try {
      const res = await registerAdminUidInFirestore(undefined, {
        email: fbUser?.email || undefined,
        displayName: fbUser?.displayName || 'AH Super Admin',
        role: 'SUPER_ADMIN',
      });
      await writeAdminAuditLogToFirestore(
        'FIREBASE_ADMIN_REGISTERED',
        `admins/${res.uid}`,
        `Registered verified Firebase admin UID (${fbUser?.email || res.uid})`
      );
      setNotice(`Registered UID ${res.uid} in Firestore /admins.`);
      if (activeCollection === 'admins') {
        await inspectCollection('admins');
      }
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddAdminUid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUidInput.trim()) return;
    setBusyAction('addUid');
    setErrorMsg('');
    setNotice('');
    try {
      const res = await registerAdminUidInFirestore(targetUidInput.trim(), {
        email: targetEmailInput.trim() || undefined,
        displayName: targetEmailInput.trim() || targetUidInput.trim(),
        role: targetRoleInput,
      });
      await writeAdminAuditLogToFirestore(
        'FIREBASE_ADMIN_ADDED',
        `admins/${res.uid}`,
        `Added Firestore admin UID with role ${targetRoleInput}`
      );
      setTargetUidInput('');
      setTargetEmailInput('');
      setNotice(`Saved /admins/${res.uid} in Firestore.`);
      await inspectCollection('admins');
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncPolicies = async (scope: 'all' | 'sections' | 'packages' | 'announcements' | 'indicators_tools') => {
    setBusyAction(`sync_${scope}`);
    setErrorMsg('');
    setNotice('');
    try {
      const parts: string[] = [];
      if (scope === 'all' || scope === 'sections') {
        const res = await apiFetch<{ sections: TerminalSectionPolicy[] }>('/api/admin-center/sections');
        const out = await syncSectionPoliciesToFirestore(res.sections || []);
        parts.push(`${out.syncedCount} section policies`);
      }
      if (scope === 'all' || scope === 'packages') {
        const res = await apiFetch<{ packages: SubscriptionPackageRecord[] }>('/api/admin-center/packages');
        const out = await syncPackagesToFirestore(res.packages || []);
        parts.push(`${out.syncedCount} packages`);
      }
      if (scope === 'all' || scope === 'announcements') {
        const res = await apiFetch<{ announcements: AnnouncementRecord[] }>('/api/admin-center/announcements');
        const out = await syncAnnouncementsToFirestore(res.announcements || []);
        parts.push(`${out.syncedCount} announcements`);
      }
      if (scope === 'all' || scope === 'indicators_tools') {
        const indRes = await apiFetch<{ indicators: CustomIndicatorRecord[] }>('/api/admin-center/custom-indicators');
        const outInd = await syncCustomIndicatorsToFirestore(indRes.indicators || []);
        parts.push(`${outInd.syncedCount} custom indicators`);
        const toolRes = await apiFetch<{ customTools: CustomTradingToolRecord[] }>('/api/admin-center/trading-tools');
        const outTool = await syncCustomToolsToFirestore(toolRes.customTools || []);
        parts.push(`${outTool.syncedCount} custom tools`);
      }
      await writeAdminAuditLogToFirestore(
        'FIREBASE_ADMIN_SYNC',
        scope,
        `Synced ${parts.join(', ')} from AH Trading Admin to Firestore`
      );
      setNotice(`Synced ${parts.join(', ')} to Firestore.`);
      if (
        (scope === 'sections' || scope === 'all') &&
        activeCollection === 'adminSectionPolicies'
      ) {
        await inspectCollection('adminSectionPolicies');
      } else if (
        (scope === 'packages' || scope === 'all') &&
        activeCollection === 'adminPackages'
      ) {
        await inspectCollection('adminPackages');
      } else if (
        (scope === 'announcements' || scope === 'all') &&
        activeCollection === 'adminAnnouncements'
      ) {
        await inspectCollection('adminAnnouncements');
      }
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveAdminDoc = async (uid: string) => {
    setBusyAction(`del_${uid}`);
    setErrorMsg('');
    try {
      await removeAdminUidFromFirestore(uid);
      setNotice(`Removed /admins/${uid} from Firestore.`);
      await inspectCollection('admins');
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleReviewFirestorePayment = async (reqId: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusyAction(`pay_${reqId}`);
    setErrorMsg('');
    try {
      await reviewFirestorePaymentRequest(reqId, decision);
      await writeAdminAuditLogToFirestore(
        'FIREBASE_PAYMENT_REVIEWED',
        `adminPaymentRequests/${reqId}`,
        `Set status to ${decision}`
      );
      setNotice(`Payment request ${reqId} marked ${decision} in Firestore.`);
      await inspectCollection('adminPaymentRequests');
    } catch (err) {
      setErrorMsg(formatFirebaseUiError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const downloadRulesFile = () => {
    if (!meta?.firestoreRulesText) return;
    const blob = new Blob([meta.firestoreRulesText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'firestore.rules';
    a.click();
    URL.revokeObjectURL(url);
  };

  const configJsonSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          apiKey: configSummary.apiKey,
          authDomain: configSummary.authDomain,
          projectId: configSummary.projectId,
          storageBucket: configSummary.storageBucket,
          messagingSenderId: configSummary.messagingSenderId,
          appId: configSummary.appId,
          firestoreDatabaseId: configSummary.firestoreDatabaseId,
        },
        null,
        2
      ),
    [configSummary]
  );

  const isRootAdminEmail = Boolean(
    fbUser?.email && ROOT_ADMIN_EMAILS.has(fbUser.email.toLowerCase())
  );

  const configFields: Array<{ id: string; label: string; value: string; secret?: boolean }> = [
    { id: 'projectId', label: 'Project ID', value: configSummary.projectId },
    { id: 'databaseId', label: 'Firestore Database ID', value: configSummary.firestoreDatabaseId },
    { id: 'authDomain', label: 'Auth Domain', value: configSummary.authDomain },
    { id: 'appId', label: 'Firebase App ID', value: configSummary.appId },
    { id: 'storageBucket', label: 'Storage Bucket', value: configSummary.storageBucket },
    { id: 'messagingSenderId', label: 'Messaging Sender ID', value: configSummary.messagingSenderId },
    { id: 'apiKey', label: 'Public Web API Key', value: configSummary.apiKey, secret: true },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#F5D76E]">35. Firebase &amp; Cloud Sync Control</h2>
          <p className="text-xs text-[#A6A6A6]">
            Active Firebase project configuration, Google Admin authentication, Firestore rule verification, and cloud collection sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={connectionState.status === 'testing'}
            className="h-9 px-4 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5F5F5] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#D4AF37] ${connectionState.status === 'testing' ? 'animate-spin' : ''}`} />
            <span>
              {connectionState.status === 'testing'
                ? 'Testing Firestore...'
                : connectionState.status === 'connected'
                ? 'Firestore Connected'
                : connectionState.status === 'offline'
                ? 'Firestore Offline'
                : 'Test Firestore'}
            </span>
          </button>

          <a
            href={configSummary.consoleFirestoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Open Firebase Console</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">
          {notice}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3 rounded-lg bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A] break-words">
          {errorMsg}
        </div>
      )}

      {/* 1. Active Firebase Project Credentials */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">Active Firebase Configuration</h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A6A6A6] mt-0.5">
              <span>Enterprise Named Database</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#F5D76E]">{configSummary.projectId}</span>
              {connectionState.checkedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Checked {new Date(connectionState.checkedAt).toLocaleTimeString()}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => copyText('full_json', configJsonSnippet)}
            className="h-8 px-3.5 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5D76E] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedId === 'full_json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedId === 'full_json' ? 'Copied JSON' : 'Copy Config JSON'}</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-[#302719] rounded-lg">
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-[#302719]">
              {configFields.map((field) => {
                const shownValue =
                  field.secret && !revealKey && field.value
                    ? `${field.value.slice(0, 8)}••••••••••••••••${field.value.slice(-4)}`
                    : field.value || '—';
                return (
                  <tr key={field.id} className="hover:bg-[#141414]/60">
                    <td className="px-3.5 py-2.5 text-[#A6A6A6] w-48 whitespace-nowrap">{field.label}</td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-[#F5F5F5] break-all">{shownValue}</td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {field.secret && (
                          <button
                            type="button"
                            onClick={() => setRevealKey((v) => !v)}
                            className="h-7 px-2 rounded border border-[#302719] bg-[#141414] text-[#A6A6A6] hover:text-[#F5F5F5] inline-flex items-center cursor-pointer"
                            aria-label={revealKey ? 'Hide Web API Key' : 'Show Web API Key'}
                          >
                            {revealKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => copyText(field.id, field.value)}
                          className="h-7 px-2.5 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-[11px] font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === field.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === field.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Firebase Google Admin Auth & UID Allowlist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F5F5F5]">Firebase Admin Authentication</h3>
              <span className={`text-xs font-mono ${fbUser ? 'text-[#00D68F]' : 'text-[#A6A6A6]'}`}>
                {fbUser ? 'Authenticated' : 'Not Signed In'}
              </span>
            </div>

            {fbUser ? (
              <div className="space-y-1.5 text-xs text-[#A6A6A6]">
                <div className="text-[#F5F5F5] font-medium">
                  {fbUser.displayName || 'Firebase Admin'} · {fbUser.email || 'No Email'}
                </div>
                <div className="font-mono tabular-nums break-all">
                  UID: <span className="text-[#F5D76E]">{fbUser.uid}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span>Email Verified: {fbUser.emailVerified ? 'Yes' : 'No'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Rules Role: {isRootAdminEmail ? 'Bootstrapped Super Admin' : 'Requires /admins/{uid} entry'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#A6A6A6] leading-relaxed">
                Sign in with your verified Google Admin account (`bissnusscreator2@gmail.com`) to authorize direct Firestore writes, register admin UIDs, and inspect live cloud collections.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fbUser ? (
              <>
                <button
                  type="button"
                  onClick={handleRegisterCurrentAdmin}
                  disabled={busyAction === 'registerSelf'}
                  className="h-9 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{busyAction === 'registerSelf' ? 'Registering...' : 'Verify My UID in /admins'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleGoogleLogout}
                  disabled={busyAction === 'auth'}
                  className="h-9 px-3.5 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#FF4D5A] text-xs font-medium text-[#F5F5F5] hover:text-[#FF4D5A] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Disconnect Google</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={busyAction === 'auth'}
                className="h-9 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{busyAction === 'auth' ? 'Signing In...' : 'Sign In with Google (Admin)'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Add Firebase Admin UID Form */}
        <form onSubmit={handleAddAdminUid} className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#F5F5F5] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#D4AF37]" />
              <span>Authorize Additional Admin UID in Firestore</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input
                type="text"
                required
                value={targetUidInput}
                onChange={(e) => setTargetUidInput(e.target.value)}
                placeholder="Firebase User UID"
                className="h-9 px-3 rounded-lg bg-[#050505] border border-[#302719] font-mono text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
              />
              <input
                type="email"
                value={targetEmailInput}
                onChange={(e) => setTargetEmailInput(e.target.value)}
                placeholder="Admin Email (optional)"
                className="h-9 px-3 rounded-lg bg-[#050505] border border-[#302719] text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="fb-admin-role" className="text-[#A6A6A6] shrink-0">
                Role Label
              </label>
              <select
                id="fb-admin-role"
                value={targetRoleInput}
                onChange={(e) => setTargetRoleInput(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg bg-[#050505] border border-[#302719] font-mono text-[#F5D76E]"
              >
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="ADMINISTRATOR">ADMINISTRATOR</option>
                <option value="PAYMENT_MANAGER">PAYMENT_MANAGER</option>
                <option value="USER_MANAGER">USER_MANAGER</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={!fbUser || busyAction === 'addUid'}
            className="h-9 px-4 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/15 hover:bg-[#D4AF37] text-[#F5D76E] hover:text-[#050505] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {busyAction === 'addUid' ? 'Saving to Firestore...' : 'Save Admin UID to /admins'}
          </button>
        </form>
      </div>

      {/* 3. Sync Server Control Data to Firestore */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">Cloud Sync (Admin Store → Firestore)</h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A6A6A6] mt-0.5 tabular-nums">
              <span>{meta?.syncReadyCounts.sectionPolicies ?? 0} Section Policies</span>
              <span aria-hidden="true">·</span>
              <span>{meta?.syncReadyCounts.packages ?? 0} Packages</span>
              <span aria-hidden="true">·</span>
              <span>{meta?.syncReadyCounts.announcements ?? 0} Announcements</span>
              <span aria-hidden="true">·</span>
              <span>{meta?.syncReadyCounts.payments ?? 0} Payment Records</span>
              <span aria-hidden="true">·</span>
              <span>{meta?.syncReadyCounts.customIndicators ?? 0} Custom Indicators</span>
              <span aria-hidden="true">·</span>
              <span>{meta?.syncReadyCounts.customTools ?? 0} Custom Tools</span>
            </div>
          </div>

          <button
            type="button"
            disabled={!fbUser || busyAction === 'sync_all'}
            onClick={() => handleSyncPolicies('all')}
            className="h-9 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>{busyAction === 'sync_all' ? 'Syncing All...' : 'Sync All to Firestore'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!fbUser || Boolean(busyAction)}
            onClick={() => handleSyncPolicies('sections')}
            className="h-8 px-3.5 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5F5F5] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {busyAction === 'sync_sections' ? 'Syncing...' : 'Sync Section Policies'}
          </button>
          <button
            type="button"
            disabled={!fbUser || Boolean(busyAction)}
            onClick={() => handleSyncPolicies('packages')}
            className="h-8 px-3.5 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5F5F5] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {busyAction === 'sync_packages' ? 'Syncing...' : 'Sync Subscription Packages'}
          </button>
          <button
            type="button"
            disabled={!fbUser || Boolean(busyAction)}
            onClick={() => handleSyncPolicies('announcements')}
            className="h-8 px-3.5 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5F5F5] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {busyAction === 'sync_announcements' ? 'Syncing...' : 'Sync Announcements'}
          </button>
          <button
            type="button"
            disabled={!fbUser || Boolean(busyAction)}
            onClick={() => handleSyncPolicies('indicators_tools')}
            className="h-8 px-3.5 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5D76E] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {busyAction === 'sync_indicators_tools' ? 'Syncing...' : 'Sync Indicators & Tools'}
          </button>
        </div>
      </div>

      {/* 4. Live Firestore Collection Inspector */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-semibold text-[#F5F5F5]">Live Firestore Inspector (Max 50 Docs)</h3>
          </div>

          <button
            type="button"
            disabled={!fbUser || loadingDocs}
            onClick={() => inspectCollection(activeCollection)}
            className="h-8 px-3.5 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5D76E] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDocs ? 'animate-spin' : ''}`} />
            <span>{loadingDocs ? 'Loading...' : 'Load Collection'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#050505] border border-[#302719]">
          {COLLECTION_TABS.map((tab) => {
            const active = activeCollection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={!fbUser}
                onClick={() => inspectCollection(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-[#D4AF37] text-[#050505] font-semibold'
                    : 'text-[#A6A6A6] hover:text-[#F5F5F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {!fbUser ? (
          <div className="py-6 text-center text-xs text-[#A6A6A6]">
            Sign in with your Google Admin account above to inspect Firestore documents.
          </div>
        ) : loadingDocs ? (
          <div className="py-6 text-center text-xs font-mono text-[#A6A6A6]">
            Querying /{activeCollection} on {configSummary.firestoreDatabaseId}...
          </div>
        ) : collectionDocs.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#A6A6A6]">
            No documents loaded for /{activeCollection}. Click Load Collection or sync records from Admin Store.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#302719] rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#141414] text-[#A6A6A6] border-b border-[#302719]">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Document ID</th>
                  <th className="px-3.5 py-2.5 font-medium">Fields Summary</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302719]">
                {collectionDocs.map((docItem) => {
                  const entries = Object.entries(docItem).filter(([k]) => k !== 'id');
                  const statusVal = String(docItem.status || '');
                  return (
                    <tr key={docItem.id} className="hover:bg-[#141414]/60 align-top">
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-[#F5D76E] whitespace-nowrap">
                        {docItem.id}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#D0D0D0] font-mono text-[11px] space-y-0.5">
                        {entries.map(([k, v]) => (
                          <div key={k}>
                            <span className="text-[#A6A6A6]">{k}:</span> {formatFirestoreValue(v)}
                          </div>
                        ))}
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        {activeCollection === 'admins' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAdminDoc(docItem.id)}
                            disabled={busyAction === `del_${docItem.id}`}
                            className="h-7 px-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[11px] font-medium text-[#FF4D5A] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                        {activeCollection === 'adminPaymentRequests' && statusVal === 'PENDING' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleReviewFirestorePayment(docItem.id, 'APPROVED')}
                              disabled={busyAction === `pay_${docItem.id}`}
                              className="h-7 px-2.5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-[11px] font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewFirestorePayment(docItem.id, 'REJECTED')}
                              disabled={busyAction === `pay_${docItem.id}`}
                              className="h-7 px-2.5 rounded bg-[#FF4D5A] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. Firestore Rules & Blueprint */}
      <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">Firestore Security Rules &amp; Schema</h3>
            <p className="text-xs text-[#A6A6A6]">
              {meta?.blueprintCollections.length ?? 0} hardened Firestore collections · Deploy via Firebase CLI or Console Rules editor.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText('cli_deploy', 'firebase deploy --only firestore:rules')}
              className="h-8 px-3 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedId === 'cli_deploy' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'cli_deploy' ? 'Copied CLI' : 'Copy Deploy Command'}</span>
            </button>
            <button
              type="button"
              onClick={downloadRulesFile}
              disabled={!meta?.firestoreRulesText}
              className="h-8 px-3 rounded-lg border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-medium text-[#F5F5F5] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Download firestore.rules</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRulesDrawer((v) => !v)}
              className="h-8 px-3 rounded-lg border border-[#302719] bg-[#141414] text-xs font-medium text-[#A6A6A6] hover:text-[#F5F5F5] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showRulesDrawer ? 'Hide Rules' : 'Inspect Rules'}
            </button>
          </div>
        </div>

        {showRulesDrawer && meta?.firestoreRulesText && (
          <div className="space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => copyText('rules_text', meta.firestoreRulesText)}
                className="h-7 px-2.5 rounded border border-[#302719] bg-[#141414] text-[11px] font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedId === 'rules_text' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedId === 'rules_text' ? 'Copied Rules' : 'Copy All Rules'}</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-lg bg-[#050505] border border-[#302719] text-[11px] font-mono text-[#D0D0D0] max-h-80 overflow-y-auto whitespace-pre-wrap">
              {meta.firestoreRulesText}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
