import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Bot,
  Clock,
  Heart,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  MessageSquare,
  Pin,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type {
  AdminUserInspectionPayload,
  FeatureLockMode,
  FeatureLockTarget,
  UserAiAccessMode,
} from '../../types/admin';

interface AdminUserInspectorModalProps {
  traderId: string;
  onClose: () => void;
  onChanged: () => void;
}

type InspectorTab = 'profile' | 'posts' | 'images' | 'likes' | 'comments' | 'activity';

const FEATURE_META: Array<{ key: FeatureLockTarget; label: string; group: 'PROFILE' | 'TRADERS' }> = [
  { key: 'profileEdit', label: 'Edit Profile Info (Bio & Save)', group: 'PROFILE' },
  { key: 'profileAvatar', label: 'Upload / Change Profile Photo', group: 'PROFILE' },
  { key: 'profileDisplayName', label: 'Edit Display Name', group: 'PROFILE' },
  { key: 'tradersPost', label: 'Create TRADERS Posts', group: 'TRADERS' },
  { key: 'tradersComment', label: 'Comment in TRADERS', group: 'TRADERS' },
  { key: 'tradersLike', label: 'Like Posts in TRADERS', group: 'TRADERS' },
  { key: 'tradersImageUpload', label: 'Upload Images in TRADERS', group: 'TRADERS' },
  { key: 'tradersImageDownload', label: 'Download Images in TRADERS', group: 'TRADERS' },
];

export default function AdminUserInspectorModal({
  traderId,
  onClose,
  onChanged,
}: AdminUserInspectorModalProps) {
  const [data, setData] = useState<AdminUserInspectionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<InspectorTab>('profile');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Editable Profile Info state (Admin can edit displayName; AH UID stays strictly immutable)
  const [editName, setEditName] = useState('');
  const [savingName, setSavingName] = useState(false);

  // Granular Lock control state
  const [lockFeature, setLockFeature] = useState<FeatureLockTarget>('tradersPost');
  const [lockMode, setLockMode] = useState<FeatureLockMode>('TEMP_LOCK');
  const [lockHours, setLockHours] = useState('24');
  const [lockReason, setLockReason] = useState('');
  const [lockBusy, setLockBusy] = useState(false);

  // Delete confirmation modal state
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'post' | 'comment' | 'media' | 'avatar';
    id: string;
    extraId?: string;
    label: string;
  } | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<{ inspection: AdminUserInspectionPayload }>(
        `/api/admin-center/users/${encodeURIComponent(traderId)}/inspect`
      );
      setData(res.inspection);
      setEditName(res.inspection.profile.displayName || '');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to inspect user.');
    } finally {
      setLoading(false);
    }
  }, [traderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSavingName(true);
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/api/admin-center/users/${encodeURIComponent(traderId)}/access`, {
        method: 'PATCH',
        body: JSON.stringify({ displayName: editName.trim() }),
      });
      setMsg('Display name updated (AH UID remains permanent).');
      await load();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to update display name');
    } finally {
      setSavingName(false);
    }
  };

  const handleSectionOverride = async (
    sectionId: 'profile' | 'vip',
    action: 'FREE' | 'PAID' | 'LOCKED' | 'CLEAR'
  ) => {
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/api/admin-center/users/${encodeURIComponent(traderId)}/section-override`, {
        method: 'POST',
        body: JSON.stringify({ sectionId, action }),
      });
      setMsg(`Section "${sectionId}" override set to ${action}.`);
      await load();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to update section override');
    }
  };

  const handleUserAiMode = async (mode: UserAiAccessMode) => {
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/api/admin-center/ai-access/users/${encodeURIComponent(traderId)}`, {
        method: 'PUT',
        body: JSON.stringify({
          mode,
          durationDays: mode === 'TEMPORARY_FREE' ? 7 : mode === 'PAID_SUBSCRIPTION' ? 30 : undefined,
          reason: `Updated from User Inspector (${mode})`,
        }),
      });
      setMsg(`User AI access set to ${mode}.`);
      await load();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to update user AI access');
    }
  };

  const handleApplyLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockBusy(true);
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/api/admin-center/users/${encodeURIComponent(traderId)}/feature-locks`, {
        method: 'POST',
        body: JSON.stringify({
          feature: lockFeature,
          mode: lockMode,
          durationHours: lockMode === 'TEMP_LOCK' ? Number(lockHours) || 24 : undefined,
          reason: lockReason.trim() || undefined,
        }),
      });
      setLockReason('');
      setMsg(`Applied ${lockMode} on "${lockFeature}".`);
      await load();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to apply feature lock');
    } finally {
      setLockBusy(false);
    }
  };

  const handleUnlockFeature = async (feature: FeatureLockTarget) => {
    setMsg('');
    setErr('');
    try {
      await apiFetch(
        `/api/admin-center/users/${encodeURIComponent(traderId)}/feature-locks/${encodeURIComponent(feature)}`,
        {
          method: 'DELETE',
          body: JSON.stringify({ reason: 'Unlocked by Super Admin from User Inspector' }),
        }
      );
      setMsg(`Unlocked "${feature}".`);
      await load();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to unlock feature');
    }
  };

  const handleTogglePinPost = async (postId: string) => {
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/api/admin-center/traders/posts/${encodeURIComponent(postId)}/pin`, {
        method: 'POST',
      });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to toggle pin');
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    setDeleteBusy(true);
    setMsg('');
    setErr('');
    try {
      const bodyPayload = JSON.stringify({ reason: deleteReason.trim() || 'Moderated by Super Admin' });
      if (confirmDelete.type === 'post') {
        await apiFetch(`/api/admin-center/traders/posts/${encodeURIComponent(confirmDelete.id)}`, {
          method: 'DELETE',
          body: bodyPayload,
        });
        setMsg(`Deleted post ${confirmDelete.id}.`);
      } else if (confirmDelete.type === 'comment' && confirmDelete.extraId) {
        await apiFetch(
          `/api/admin-center/traders/posts/${encodeURIComponent(confirmDelete.extraId)}/comments/${encodeURIComponent(confirmDelete.id)}`,
          {
            method: 'DELETE',
            body: bodyPayload,
          }
        );
        setMsg('Deleted comment.');
      } else if (confirmDelete.type === 'media') {
        await apiFetch(`/api/admin-center/traders/media/${encodeURIComponent(confirmDelete.id)}`, {
          method: 'DELETE',
          body: bodyPayload,
        });
        setMsg('Deleted uploaded image.');
      } else if (confirmDelete.type === 'avatar') {
        await apiFetch(`/api/admin-center/users/${encodeURIComponent(traderId)}/avatar`, {
          method: 'DELETE',
          body: bodyPayload,
        });
        setMsg('Removed profile avatar.');
      }
      setConfirmDelete(null);
      setDeleteReason('');
      await load();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Moderation action failed');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-black/80 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0D0D0D] border border-[#302719] rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Header */}
        <div className="px-4 py-3 border-b border-[#302719] bg-[#141414] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full border border-[#D4AF37]/60 bg-[#1A1710] overflow-hidden flex items-center justify-center shrink-0">
              {data?.profile.avatarUrl ? (
                <img
                  src={data.profile.avatarUrl}
                  alt={data.profile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-5 h-5 text-[#D4AF37]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm text-[#F5F5F5] truncate">
                  {data?.profile.displayName || traderId}
                </span>
                {data?.profile.ahUid && (
                  <span className="px-2 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/50 font-mono text-[11px] font-bold text-[#F5D76E]">
                    {data.profile.ahUid}
                  </span>
                )}
                {data?.featureLocks && data.featureLocks.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-[#FF4D5A]/15 border border-[#FF4D5A]/40 font-mono text-[10px] text-[#FF4D5A]">
                    {data.featureLocks.length} Feature Lock{data.featureLocks.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono text-[#A6A6A6] truncate">
                Internal ID: {traderId} {data?.profile.email ? `· ${data.profile.email}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              className="h-8 px-2.5 rounded border border-[#302719] bg-[#0D0D0D] hover:border-[#D4AF37] text-xs text-[#F5D76E] cursor-pointer"
              title="Refresh inspector"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-2.5 rounded border border-[#302719] bg-[#0D0D0D] hover:border-[#FF4D5A] text-xs text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 6 Inspector Tabs */}
        <div className="px-4 py-2 border-b border-[#302719] bg-[#090909] flex flex-wrap gap-1.5">
          {[
            { id: 'profile' as const, label: 'Profile Info', icon: User },
            { id: 'posts' as const, label: `Posts (${data?.posts.length ?? 0})`, icon: MessageSquare },
            { id: 'images' as const, label: `Uploaded Images (${data?.uploadedImages.length ?? 0})`, icon: ImageIcon },
            { id: 'likes' as const, label: `Likes (${data?.likes.length ?? 0})`, icon: Heart },
            { id: 'comments' as const, label: `Comments (${data?.comments.length ?? 0})`, icon: MessageCircle },
            { id: 'activity' as const, label: 'Safe Activity & Locks', icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`h-8 px-3 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#D4AF37] text-[#050505] font-bold'
                    : 'bg-[#141414] border border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {msg && (
            <div className="p-2.5 rounded bg-[#00D68F]/10 border border-[#00D68F]/40 text-xs text-[#00D68F]">
              {msg}
            </div>
          )}
          {err && (
            <div className="p-2.5 rounded bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A]">
              {err}
            </div>
          )}

          {loading && !data ? (
            <div className="p-8 text-center text-xs font-mono text-[#A6A6A6]">
              Loading user inspection data...
            </div>
          ) : !data ? null : (
            <>
              {/* TAB A: PROFILE INFO */}
              {tab === 'profile' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#050505] border border-[#302719] rounded-lg p-4 space-y-3">
                      <div className="text-xs font-mono uppercase text-[#F5D76E]">
                        Identity &amp; Immutable AH UID
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[#A6A6A6]">Permanent AH UID</span>
                          <span className="font-mono font-bold text-[#F5D76E]">{data.profile.ahUid} (IMMUTABLE)</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#A6A6A6]">VIP Status</span>
                          <span className="font-mono text-[#00D68F]">
                            {data.profile.vipStatus.toUpperCase()} · {data.profile.vipPlan}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#A6A6A6]">TRADERS Access</span>
                          <span className="font-mono text-[#F5F5F5]">
                            {data.sectionPermissions.vip?.allowed ? 'ALLOWED' : 'LOCKED'} (
                            {data.sectionPermissions.vip?.reason || 'DEFAULT'})
                          </span>
                        </div>
                      </div>

                      <form onSubmit={handleSaveName} className="pt-2 border-t border-[#302719] space-y-2">
                        <label className="block text-[10px] font-mono text-[#A6A6A6]">
                          Admin Edit Display Name
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="flex-1 h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]"
                          />
                          <button
                            type="submit"
                            disabled={savingName}
                            className="h-8 px-3 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer"
                          >
                            {savingName ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </form>

                      <div>
                        <div className="text-[10px] font-mono text-[#A6A6A6] mb-1">Trader Bio</div>
                        <div className="p-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5] min-h-[54px]">
                          {data.profile.bio || 'No bio set.'}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#050505] border border-[#302719] rounded-lg p-4 space-y-3">
                      <div className="text-xs font-mono uppercase text-[#F5D76E]">
                        Profile Photo &amp; Per-User Section Overrides
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded-full border border-[#D4AF37]/60 bg-[#1A1710] overflow-hidden flex items-center justify-center">
                          {data.profile.avatarUrl ? (
                            <img
                              src={data.profile.avatarUrl}
                              alt="Avatar"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-6 h-6 text-[#D4AF37]" />
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-xs text-[#A6A6A6]">
                            {data.profile.avatarUrl ? 'Custom avatar uploaded' : 'Default initials avatar'}
                          </div>
                          {data.profile.avatarUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'avatar',
                                  id: traderId,
                                  label: `Remove profile avatar for ${data.profile.ahUid}?`,
                                })
                              }
                              className="h-7 px-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[11px] font-mono text-[#FF4D5A] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove Avatar</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {(['profile', 'vip'] as const).map((secId) => {
                        const currentOv = data.override?.sectionOverrides?.[secId] || 'CLEAR';
                        const label = secId === 'profile' ? 'YOUR PROFILE' : 'TRADERS';
                        return (
                          <div key={secId} className="pt-2 border-t border-[#302719] space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#F5F5F5]">{label} Access Override</span>
                              <span className="font-mono text-[10px] text-[#A6A6A6]">Current: {currentOv}</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {(['FREE', 'PAID', 'LOCKED', 'CLEAR'] as const).map((act) => (
                                <button
                                  key={act}
                                  type="button"
                                  onClick={() => handleSectionOverride(secId, act)}
                                  className={`h-7 px-2.5 rounded text-[11px] font-mono border cursor-pointer ${
                                    (act === 'FREE' && currentOv === 'UNLOCK') ||
                                    (act === 'LOCKED' && currentOv === 'LOCK_AH') ||
                                    currentOv === act
                                      ? 'bg-[#D4AF37] text-[#050505] border-[#D4AF37] font-bold'
                                      : 'bg-[#0D0D0D] border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E]'
                                  }`}
                                >
                                  {act === 'CLEAR' ? 'INHERIT GLOBAL' : act}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}

                      {data.aiAccess && (
                        <div className="pt-2 border-t border-[#302719] space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#F5D76E] inline-flex items-center gap-1.5">
                              <Bot className="w-3.5 h-3.5 text-[#D4AF37]" />
                              LOCK AI Entitlement
                            </span>
                            <span
                              className={`font-mono text-[10px] font-bold ${
                                data.aiAccess.allowed ? 'text-[#00D68F]' : 'text-[#FF4D5A]'
                              }`}
                            >
                              {data.aiAccess.effectiveStatus} ({data.aiAccess.userMode})
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(
                              [
                                ['LIFETIME_FREE', 'Lifetime Free'],
                                ['TEMPORARY_FREE', 'Temp 7d'],
                                ['PAID_SUBSCRIPTION', 'Paid 30d'],
                                ['LOCK_AI', 'LOCK AI'],
                                ['REVOKED', 'Revoke'],
                                ['DEFAULT', 'Global Default'],
                              ] as const
                            ).map(([modeKey, label]) => (
                              <button
                                key={modeKey}
                                type="button"
                                onClick={() => void handleUserAiMode(modeKey)}
                                className={`h-7 px-2 rounded text-[10px] font-mono border cursor-pointer ${
                                  data.aiAccess?.userMode === modeKey
                                    ? 'bg-[#D4AF37] text-[#050505] border-[#D4AF37] font-bold'
                                    : 'bg-[#0D0D0D] border-[#302719] text-[#A6A6A6] hover:text-[#F5D76E]'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB B: POSTS */}
              {tab === 'posts' && (
                <div className="space-y-2.5">
                  {data.posts.length === 0 ? (
                    <div className="p-6 rounded bg-[#050505] border border-[#302719] text-center text-xs text-[#A6A6A6]">
                      This user has not published any posts in TRADERS.
                    </div>
                  ) : (
                    data.posts.map((post) => (
                      <div key={post.id} className="p-3.5 rounded-lg bg-[#050505] border border-[#302719] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="px-1.5 py-0.5 rounded bg-[#1A1710] border border-[#302719] font-mono text-[10px] text-[#F5D76E]">
                              {post.category}
                            </span>
                            {post.pinned && (
                              <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[10px] font-mono text-[#F5D76E]">
                                PINNED
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-[#A6A6A6]">
                              {new Date(post.createdAt).toLocaleString()} · {post.likes.length} likes · {post.comments.length} comments
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleTogglePinPost(post.id)}
                              className="h-7 px-2.5 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-[11px] font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pin className="w-3 h-3" />
                              <span>{post.pinned ? 'Unpin' : 'Pin'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'post',
                                  id: post.id,
                                  label: `Permanently DELETE POST "${post.text.slice(0, 60)}" by ${post.authorUid}?`,
                                })
                              }
                              className="h-7 px-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[11px] font-mono font-bold text-[#FF4D5A] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>DELETE POST</span>
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-[#F5F5F5] whitespace-pre-wrap">{post.text}</p>
                        {post.imageUrl && (
                          <img
                            src={post.imageUrl}
                            alt="Post attachment"
                            className="max-h-48 rounded border border-[#302719]"
                          />
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB C: UPLOADED IMAGES */}
              {tab === 'images' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {data.uploadedImages.length === 0 ? (
                    <div className="col-span-full p-6 rounded bg-[#050505] border border-[#302719] text-center text-xs text-[#A6A6A6]">
                      No images uploaded by this trader.
                    </div>
                  ) : (
                    data.uploadedImages.map((img) => (
                      <div key={img.id} className="bg-[#050505] border border-[#302719] rounded-lg overflow-hidden flex flex-col">
                        <img src={img.url} alt={img.filename} className="w-full h-40 object-cover bg-[#141414]" />
                        <div className="p-2.5 flex items-center justify-between gap-2 text-[11px]">
                          <div className="min-w-0">
                            <div className="text-[#F5F5F5] truncate">{img.filename}</div>
                            <div className="font-mono text-[#A6A6A6] text-[10px]">
                              {(img.sizeBytes / 1024).toFixed(1)} KB · {img.mimeType}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                type: 'media',
                                id: img.id,
                                label: `Delete uploaded image "${img.filename}"?`,
                              })
                            }
                            className="h-7 px-2 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[#FF4D5A] cursor-pointer shrink-0"
                            title="Delete image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB D: LIKES */}
              {tab === 'likes' && (
                <div className="space-y-2">
                  {data.likes.length === 0 ? (
                    <div className="p-6 rounded bg-[#050505] border border-[#302719] text-center text-xs text-[#A6A6A6]">
                      No liked posts recorded for this user.
                    </div>
                  ) : (
                    data.likes.map((like) => (
                      <div key={like.postId} className="p-3 rounded bg-[#050505] border border-[#302719] text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#F5D76E]">
                            Post by {like.postAuthorName} ({like.postAuthorUid})
                          </span>
                          <span className="font-mono text-[10px] text-[#A6A6A6]">
                            {new Date(like.postCreatedAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-[#A6A6A6]">{like.postSnippet}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB E: COMMENTS */}
              {tab === 'comments' && (
                <div className="space-y-2">
                  {data.comments.length === 0 ? (
                    <div className="p-6 rounded bg-[#050505] border border-[#302719] text-center text-xs text-[#A6A6A6]">
                      No comments posted by this user.
                    </div>
                  ) : (
                    data.comments.map((c) => (
                      <div key={c.id} className="p-3 rounded bg-[#050505] border border-[#302719] text-xs flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-[11px] font-mono text-[#A6A6A6]">
                            On {c.postAuthorName}&apos;s post (&ldquo;{c.postSnippet}&rdquo;) · {new Date(c.createdAt).toLocaleString()}
                          </div>
                          <div className="text-[#F5F5F5]">{c.text}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              type: 'comment',
                              id: c.id,
                              extraId: c.postId,
                              label: `Delete comment "${c.text.slice(0, 60)}"?`,
                            })
                          }
                          className="h-7 px-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-[11px] font-mono text-[#FF4D5A] inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB F: SAFE ACCOUNT ACTIVITY & GRANULAR FEATURE LOCKS */}
              {tab === 'activity' && (
                <div className="space-y-4">
                  {/* Granular Feature Lock Control Panel */}
                  <div className="bg-[#050505] border border-[#D4AF37]/40 rounded-lg p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#F5D76E]">
                      <Lock className="w-4 h-4 text-[#D4AF37]" />
                      <span>Granular Feature Locks (Temporary or Permanent · Overrides User Section Grants)</span>
                    </div>

                    <form onSubmit={handleApplyLock} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <select
                        value={lockFeature}
                        onChange={(e) => setLockFeature(e.target.value as FeatureLockTarget)}
                        className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]"
                      >
                        {FEATURE_META.map((f) => (
                          <option key={f.key} value={f.key}>
                            [{f.group}] {f.label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={lockMode}
                        onChange={(e) => setLockMode(e.target.value as FeatureLockMode)}
                        className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs font-mono text-[#F5D76E]"
                      >
                        <option value="TEMP_LOCK">Temporary Lock</option>
                        <option value="PERM_LOCK">Permanent Lock</option>
                      </select>

                      {lockMode === 'TEMP_LOCK' ? (
                        <input
                          type="number"
                          min="0.1"
                          step="0.5"
                          value={lockHours}
                          onChange={(e) => setLockHours(e.target.value)}
                          placeholder="Hours (e.g. 24)"
                          className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs font-mono text-[#F5F5F5]"
                        />
                      ) : (
                        <div className="h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs font-mono text-[#FF4D5A] flex items-center">
                          No automatic expiry
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={lockBusy}
                        className="h-8 px-3 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold cursor-pointer"
                      >
                        {lockBusy ? 'Applying...' : 'Apply Feature Lock'}
                      </button>

                      <input
                        type="text"
                        value={lockReason}
                        onChange={(e) => setLockReason(e.target.value)}
                        placeholder="Lock reason shown to trader & recorded in audit log..."
                        className="sm:col-span-4 h-8 px-2.5 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5]"
                      />
                    </form>

                    {/* Effective Permissions Matrix */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#302719]">
                      {FEATURE_META.map((f) => {
                        const status = data.effectiveFeatures[f.key];
                        return (
                          <div
                            key={f.key}
                            className={`p-2.5 rounded border flex items-center justify-between gap-2 text-xs ${
                              status.locked
                                ? 'bg-[#1F0B0D]/60 border-[#FF4D5A]/40'
                                : 'bg-[#0D0D0D] border-[#302719]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-[#F5F5F5] truncate">{f.label}</div>
                              <div className="text-[10px] font-mono text-[#A6A6A6] truncate">
                                {status.locked ? (
                                  <span className="text-[#FF4D5A]">
                                    {status.mode || 'LOCKED'} ({status.resolvedBy})
                                    {status.expiresAt ? ` · Ends ${new Date(status.expiresAt).toLocaleString()}` : ''}
                                  </span>
                                ) : (
                                  <span className="text-[#00D68F]">ALLOWED</span>
                                )}
                              </div>
                              {status.locked && status.reason && (
                                <div className="text-[10px] text-[#A6A6A6] truncate">{status.reason}</div>
                              )}
                            </div>
                            {status.resolvedBy === 'OWNER_LOCK' && (
                              <button
                                type="button"
                                onClick={() => handleUnlockFeature(f.key)}
                                className="h-7 px-2 rounded border border-[#00D68F]/50 bg-[#00D68F]/10 text-[10px] font-mono text-[#00D68F] inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>Unlock</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Safe Non-Sensitive Activity Summary */}
                  <div className="bg-[#050505] border border-[#302719] rounded-lg p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#F5D76E]">
                      <ShieldCheck className="w-4 h-4 text-[#00D68F]" />
                      <span>Safe Account Activity (Zero Secrets / Zero Password Hashes Exposed)</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
                      <div className="p-2.5 rounded bg-[#0D0D0D] border border-[#302719]">
                        <div className="text-[10px] text-[#A6A6A6]">AH UID</div>
                        <div className="text-[#F5D76E] font-bold">{data.safeActivity.ahUid}</div>
                      </div>
                      <div className="p-2.5 rounded bg-[#0D0D0D] border border-[#302719]">
                        <div className="text-[10px] text-[#A6A6A6]">MASKED KEY</div>
                        <div className="text-[#F5F5F5]">{data.safeActivity.accountKeyMasked}</div>
                      </div>
                      <div className="p-2.5 rounded bg-[#0D0D0D] border border-[#302719]">
                        <div className="text-[10px] text-[#A6A6A6]">SESSION / FIREBASE</div>
                        <div className="text-[#00D68F]">
                          {data.safeActivity.hasActiveSession ? 'ONLINE' : 'OFFLINE'} ·{' '}
                          {data.safeActivity.firebaseLinked ? 'LINKED' : 'LOCAL'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded bg-[#0D0D0D] border border-[#302719]">
                        <div className="text-[10px] text-[#A6A6A6]">PAYMENTS (PAID / PEND)</div>
                        <div className="text-[#F5F5F5]">
                          ${data.safeActivity.approvedPaymentsTotalUsd.toFixed(2)} ({data.safeActivity.pendingPaymentsCount})
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-[#A6A6A6] flex flex-wrap gap-4">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#D4AF37]" /> Joined: {new Date(data.safeActivity.createdAt).toLocaleString()}
                      </span>
                      <span>Last Login: {new Date(data.safeActivity.lastLoginAt).toLocaleString()}</span>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-[#302719]">
                      <div className="text-[10px] font-mono uppercase text-[#A6A6A6]">Recent Audit Events</div>
                      {data.safeActivity.recentAuditEvents.length === 0 ? (
                        <div className="text-xs text-[#A6A6A6]">No audit events recorded for this user yet.</div>
                      ) : (
                        data.safeActivity.recentAuditEvents.map((ev) => (
                          <div key={ev.id} className="p-2 rounded bg-[#0D0D0D] border border-[#302719] text-[11px] font-mono">
                            <div className="flex justify-between text-[#F5D76E]">
                              <span>{ev.action}</span>
                              <span className="text-[#A6A6A6]">{new Date(ev.createdAt).toLocaleString()}</span>
                            </div>
                            <div className="text-[#A6A6A6]">{ev.details}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Confirmation Dialog for Moderation Deletions */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[80] bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0D0D0D] border border-[#FF4D5A]/60 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#FF4D5A]">
              <Ban className="w-4 h-4" />
              <span>Confirm Super Admin Moderation</span>
            </div>
            <p className="text-xs text-[#F5F5F5]">{confirmDelete.label}</p>
            <input
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Audit reason (optional)..."
              className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(null);
                  setDeleteReason('');
                }}
                className="h-8 px-3 rounded border border-[#302719] bg-[#141414] text-xs text-[#A6A6A6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={executeConfirmedDelete}
                className="h-8 px-3 rounded bg-[#FF4D5A] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {deleteBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
