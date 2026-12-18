import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Copy,
  Lock,
  Save,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  EffectiveUserFeatureState,
  FeatureLockRule,
  SectionEvaluationResult,
} from '../types/admin';
import type { UserProfileData } from '../types/trading';
import { apiFetch } from '../lib/api';

interface YourProfileViewProps {
  profile: UserProfileData | null;
  featurePermissions?: EffectiveUserFeatureState;
  activeLocks?: FeatureLockRule[];
  tradersSectionAccess?: SectionEvaluationResult;
  onProfileUpdated: (profile: UserProfileData) => void;
  onOpenTraders?: () => void;
}

const FEATURE_LABELS: Record<string, string> = {
  profileEdit: 'Edit Profile Info',
  profileAvatar: 'Upload / Change Profile Photo',
  profileDisplayName: 'Change Display Name',
  tradersPost: 'Create TRADERS Posts',
  tradersComment: 'Comment in TRADERS',
  tradersLike: 'Like Posts in TRADERS',
  tradersImageUpload: 'Upload Images in TRADERS',
  tradersImageDownload: 'Download Images in TRADERS',
};

function formatCountdown(expiresAt?: string | null): string {
  if (!expiresAt) return 'Permanent';
  const diffMs = Date.parse(expiresAt) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Expired (refreshing)';
  const mins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h left`;
  if (hours > 0) return `${hours}h ${mins % 60}m left`;
  return `${Math.max(1, mins)}m left`;
}

export default function YourProfileView({
  profile,
  featurePermissions,
  activeLocks = [],
  tradersSectionAccess,
  onProfileUpdated,
  onOpenTraders,
}: YourProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  if (!profile) {
    return (
      <div className="max-w-3xl border border-[#302719] bg-[#0D0D0D] rounded-lg p-8 text-center text-sm text-[#A6A6A6]">
        Loading your trader profile...
      </div>
    );
  }

  const editLocked = Boolean(featurePermissions?.profileEdit?.locked);
  const nameLocked = editLocked || Boolean(featurePermissions?.profileDisplayName?.locked);
  const avatarLocked = editLocked || Boolean(featurePermissions?.profileAvatar?.locked);

  const editLockReason =
    featurePermissions?.profileEdit?.reason ||
    featurePermissions?.profileDisplayName?.reason ||
    featurePermissions?.profileAvatar?.reason;

  const handleCopyUid = () => {
    if (!profile.ahUid) return;
    navigator.clipboard?.writeText(profile.ahUid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editLocked) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const payload: Record<string, string> = { bio };
      if (!nameLocked) payload.displayName = displayName;
      const res = await apiFetch<{ profile: UserProfileData }>('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onProfileUpdated(res.profile);
      setStatusMsg({ type: 'ok', text: 'Your profile has been saved and synced.' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save profile' });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || avatarLocked) return;
    setUploadingAvatar(true);
    setStatusMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch<{ profile: UserProfileData }>('/api/profile/avatar', {
        method: 'POST',
        body: form,
      });
      onProfileUpdated(res.profile);
      setStatusMsg({ type: 'ok', text: 'Profile photo updated.' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Avatar upload failed' });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const featureEntries = featurePermissions ? Object.values(featurePermissions) : [];
  const lockedFeatures = featureEntries.filter((f) => f.locked);

  return (
    <div className="max-w-4xl space-y-4">
      {/* Profile Hero Header */}
      <div className="border border-[#302719] bg-[#0D0D0D] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                className="w-16 h-16 rounded-full object-cover border-2 border-[#D4AF37]"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#1A1710] border-2 border-[#D4AF37]/60 flex items-center justify-center">
                <User className="w-7 h-7 text-[#D4AF37]" />
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarSelected}
              className="hidden"
            />
            <button
              type="button"
              disabled={avatarLocked || uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              title={
                avatarLocked
                  ? featurePermissions?.profileAvatar?.reason || 'Avatar upload locked'
                  : 'Upload profile photo (PNG, JPEG, WEBP)'
              }
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] flex items-center justify-center border border-[#050505] disabled:opacity-40 cursor-pointer"
            >
              {avatarLocked ? <Lock className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-bold text-[#F5D76E]">YOUR PROFILE</h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#D4AF37]/60 bg-[#1A1710] text-[11px] font-mono font-bold text-[#F5D76E]">
                <ShieldCheck className="w-3 h-3 text-[#D4AF37]" />
                {profile.vipPlan} · {profile.vipStatus.toUpperCase()}
              </span>
            </div>

            {/* Immutable Sequential AH UID */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[#A6A6A6] uppercase tracking-wider font-mono">AH UID:</span>
              <span className="px-2 py-0.5 rounded bg-[#141414] border border-[#D4AF37]/40 font-mono text-xs font-bold text-[#F5D76E] select-all">
                {profile.ahUid}
              </span>
              <button
                type="button"
                onClick={handleCopyUid}
                className="h-6 px-2 rounded border border-[#302719] bg-[#111111] hover:border-[#D4AF37] text-[11px] font-mono text-[#F5F5F5] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedUid ? <Check className="w-3 h-3 text-[#00D68F]" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUid ? 'Copied' : 'Copy UID'}</span>
              </button>
              <span className="text-[10px] font-mono text-[#A6A6A6]">
                (Permanent · Immutable)
              </span>
            </div>
          </div>
        </div>

        {onOpenTraders && (
          <button
            type="button"
            onClick={onOpenTraders}
            className="h-9 px-4 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open TRADERS Feed</span>
          </button>
        )}
      </div>

      {/* Lock Warnings Banner */}
      {(editLocked || nameLocked || avatarLocked || lockedFeatures.length > 0) && (
        <div className="border border-[#FF4D5A]/50 bg-[#1A0C0E] rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#FF4D5A]">
            <Lock className="w-4 h-4 shrink-0" />
            <span>Administrator Feature Restrictions Active ({lockedFeatures.length})</span>
          </div>
          {editLockReason && (
            <p className="text-xs text-[#F5F5F5]">{editLockReason}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {lockedFeatures.map((f) => (
              <div
                key={f.feature}
                className="px-3 py-2 rounded border border-[#FF4D5A]/30 bg-[#0D0D0D] text-xs flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#F5F5F5] truncate">
                    {FEATURE_LABELS[f.feature] || f.feature}
                  </div>
                  <div className="text-[11px] text-[#A6A6A6] truncate">{f.reason || 'Restricted'}</div>
                </div>
                <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#FF4D5A]/15 text-[#FF4D5A] font-mono text-[10px] font-semibold">
                  {f.mode === 'TEMP_LOCK' ? formatCountdown(f.expiresAt) : f.mode || f.resolvedBy}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={`p-3 rounded-md border text-xs ${
            statusMsg.type === 'ok'
              ? 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#00D68F]'
              : 'bg-[#FF4D5A]/10 border-[#FF4D5A]/40 text-[#FF4D5A]'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Editable Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="border border-[#302719] bg-[#0D0D0D] rounded-lg p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-[#302719] pb-3">
          <div>
            <h2 className="font-display text-sm font-bold text-[#F5D76E]">Public Trader Identity</h2>
            <p className="text-xs text-[#A6A6A6]">
              Visible on your posts and comments in TRADERS. Your AH UID never changes.
            </p>
          </div>
          {editLocked && (
            <span className="px-2 py-1 rounded bg-[#FF4D5A]/15 border border-[#FF4D5A]/40 text-[10px] font-mono font-bold text-[#FF4D5A] inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              EDIT LOCKED
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#A6A6A6] mb-1.5">
              Immutable AH UID (System Assigned)
            </label>
            <input
              type="text"
              readOnly
              disabled
              value={profile.ahUid}
              className="w-full h-10 px-3 rounded bg-[#050505] border border-[#302719] font-mono text-sm font-bold text-[#F5D76E] opacity-80 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-xs text-[#A6A6A6] mb-1.5 flex items-center justify-between">
              <span>Display Name</span>
              {nameLocked && (
                <span className="text-[10px] font-mono text-[#FF4D5A] inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
            </label>
            <input
              type="text"
              required
              disabled={nameLocked}
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter trader display name..."
              className="w-full h-10 px-3 rounded bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37] disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#A6A6A6] mb-1.5">Trader Bio / Strategy Focus</label>
          <textarea
            rows={3}
            disabled={editLocked}
            maxLength={320}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your market style (e.g., ICT London Session EURUSD / XAUUSD Price Action)..."
            className="w-full p-3 rounded bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37] disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <div className="mt-1 text-right text-[10px] font-mono text-[#A6A6A6]">
            {bio.length}/320
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#302719]">
          <div className="text-xs text-[#A6A6A6] font-mono flex flex-wrap items-center gap-3">
            <span>
              TRADERS Access:{' '}
              <strong className={tradersSectionAccess?.allowed !== false ? 'text-[#00D68F]' : 'text-[#FF4D5A]'}>
                {tradersSectionAccess?.allowed !== false ? 'UNLOCKED' : 'RESTRICTED'}
              </strong>
            </span>
            <span>Joined: {new Date(profile.createdAt).toLocaleDateString()}</span>
          </div>

          <button
            type="submit"
            disabled={editLocked || saving}
            className="h-9 px-5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>

      {/* Active Feature Locks Ledger */}
      {activeLocks.length > 0 && (
        <div className="border border-[#302719] bg-[#0D0D0D] rounded-lg p-4 space-y-2">
          <div className="text-xs font-display font-bold text-[#F5D76E] flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Active Lock Schedule</span>
          </div>
          <div className="divide-y divide-[#302719]">
            {activeLocks.map((lock) => (
              <div key={lock.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-[#F5F5F5]">{FEATURE_LABELS[lock.feature] || lock.feature}</span>
                  <span className="ml-2 text-[#A6A6A6]">{lock.reason}</span>
                </div>
                <span className="font-mono text-[11px] text-[#FF4D5A]">
                  {lock.mode === 'TEMP_LOCK' ? formatCountdown(lock.expiresAt) : 'PERMANENT'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
