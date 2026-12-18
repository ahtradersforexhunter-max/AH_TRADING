import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Download,
  Heart,
  ImagePlus,
  KeyRound,
  Lock,
  Megaphone,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Pin,
  Play,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { EffectiveUserFeatureState } from '../types/admin';
import type {
  OfficialAdminProfile,
  TradeSignal,
  TradersPost,
  TradersPostCategory,
  UserProfileData,
  VipMember,
} from '../types/trading';
import { apiFetch, getAuthHeaders } from '../lib/api';
import { useMeeting } from '../context/MeetingContext';
import SignalCard from './SignalCard';

interface VipCommunityViewProps {
  tradersPosts: TradersPost[];
  officialProfile: OfficialAdminProfile | null;
  userProfile: UserProfileData | null;
  currentUserId: string;
  featurePermissions?: EffectiveUserFeatureState;
  highlightedAnnouncementId?: string | null;
  initialSubTab?: 'feed' | 'signals' | 'meeting';
  member: VipMember | null;
  onlineCount: number;
  wsConnected: boolean;
  isAdmin: boolean;
  signals: TradeSignal[];
  onPostsUpdated: (posts: TradersPost[]) => void;
  onMemberUpdated: (member: VipMember) => void;
  onViewSignalOnChart: (signal: TradeSignal) => void;
  onEvaluateSignal: (signalId: string) => Promise<void>;
  onOpenProfile?: () => void;
}

function renderTextWithLinks(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s]+$/.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#F5D76E] underline hover:text-[#FFD700] break-all"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function VipCommunityView({
  tradersPosts,
  officialProfile,
  userProfile,
  currentUserId,
  featurePermissions,
  highlightedAnnouncementId,
  initialSubTab,
  member,
  onlineCount,
  wsConnected,
  isAdmin,
  signals,
  onPostsUpdated,
  onMemberUpdated,
  onViewSignalOnChart,
  onEvaluateSignal,
  onOpenProfile,
}: VipCommunityViewProps) {
  const [tab, setTab] = useState<'feed' | 'signals' | 'meeting'>(initialSubTab || 'feed');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | TradersPostCategory>('ALL');

  const {
    meeting,
    access,
    inMeeting,
    joining,
    isMuted,
    isSpeaking,
    micPermissionError,
    micDiagnostics,
    speakerVolume,
    actionError,
    peerStates,
    startMeeting,
    joinMeeting,
    leaveMeeting,
    endMeeting,
    toggleMute,
    setSpeakerVolume,
    retryMicrophonePermission,
    refreshStatus,
    clearErrors,
  } = useMeeting();
  const [testingMic, setTestingMic] = useState(false);
  const [roomPasswordInput, setRoomPasswordInput] = useState('');
  const [customMeetingTitle, setCustomMeetingTitle] = useState('');
  const [durationLabel, setDurationLabel] = useState('00:00');

  // TRADERS Immediate Post Composer State
  const [postCategory, setPostCategory] = useState<TradersPostCategory>('DISCUSSION');
  const [postTitle, setPostTitle] = useState('');
  const [postText, setPostText] = useState('');
  const [postImage, setPostImage] = useState<{ url: string; mediaId: string } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [publishingPost, setPublishingPost] = useState(false);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [feedError, setFeedError] = useState('');

  // Join VIP State
  const [joinOpen, setJoinOpen] = useState(false);
  const [plan, setPlan] = useState<'MONTHLY_VIP' | 'QUARTERLY_VIP' | 'LIFETIME_VIP'>('MONTHLY_VIP');
  const [displayName, setDisplayName] = useState(member?.displayName || 'AH Trader');
  const [paymentRef, setPaymentRef] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [error, setError] = useState('');

  const postImageInputRef = useRef<HTMLInputElement | null>(null);
  const postRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (initialSubTab) {
      setTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (meeting?.status !== 'LIVE' || !meeting.startedAt) {
      setDurationLabel('00:00');
      return;
    }
    const updateTimer = () => {
      const elapsedSec = Math.max(0, Math.floor((Date.now() - Date.parse(meeting.startedAt!)) / 1000));
      const hrs = Math.floor(elapsedSec / 3600);
      const mins = Math.floor((elapsedSec % 3600) / 60);
      const secs = elapsedSec % 60;
      const pad = (n: number) => String(n).padStart(2, '0');
      setDurationLabel(hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`);
    };
    updateTimer();
    const t = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(t);
  }, [meeting?.startedAt, meeting?.status]);

  useEffect(() => {
    if (highlightedAnnouncementId) {
      setTab('feed');
      setCategoryFilter('ALL');
      const target = tradersPosts.find((p) => p.announcementId === highlightedAnnouncementId);
      if (target) {
        setTimeout(() => {
          postRefs.current[target.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
    }
  }, [highlightedAnnouncementId, tradersPosts]);

  const validSignals = useMemo(
    () => signals.filter((s): s is TradeSignal => Boolean(s && s.id)),
    [signals]
  );

  const filteredPosts = useMemo(() => {
    const base =
      categoryFilter === 'ALL'
        ? tradersPosts
        : tradersPosts.filter((p) => p.category === categoryFilter);
    return [...base].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [tradersPosts, categoryFilter]);

  const postLocked = Boolean(featurePermissions?.tradersPost?.locked);
  const imageUploadLocked = postLocked || Boolean(featurePermissions?.tradersImageUpload?.locked);
  const imageDownloadLocked = Boolean(featurePermissions?.tradersImageDownload?.locked);
  const commentLocked = Boolean(featurePermissions?.tradersComment?.locked);
  const likeLocked = Boolean(featurePermissions?.tradersLike?.locked);

  const handleUploadPostImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (imageUploadLocked) {
      setFeedError(featurePermissions?.tradersImageUpload?.reason || 'Image upload is locked.');
      return;
    }
    setUploadingImage(true);
    setFeedError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch<{ url: string; media: { id: string } }>('/api/traders/images', {
        method: 'POST',
        body: form,
      });
      setPostImage({ url: res.url, mediaId: res.media.id });
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
      if (postImageInputRef.current) postImageInputRef.current.value = '';
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (postLocked) {
      setFeedError(featurePermissions?.tradersPost?.reason || 'Posting in TRADERS is locked.');
      return;
    }
    if (!postText.trim() && !postImage) return;
    setPublishingPost(true);
    setFeedError('');
    try {
      const res = await apiFetch<{ post: TradersPost }>('/api/traders/posts', {
        method: 'POST',
        body: JSON.stringify({
          category: postCategory,
          title: postTitle.trim() || undefined,
          text: postText.trim(),
          imageUrl: postImage?.url,
          mediaId: postImage?.mediaId,
        }),
      });
      const withoutDup = tradersPosts.filter((p) => p.id !== res.post.id);
      onPostsUpdated([res.post, ...withoutDup]);
      setPostTitle('');
      setPostText('');
      setPostImage(null);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Failed to publish post');
    } finally {
      setPublishingPost(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (likeLocked) {
      setFeedError(featurePermissions?.tradersLike?.reason || 'Liking posts is locked by Administrator.');
      return;
    }
    setFeedError('');
    try {
      const res = await apiFetch<{ post: TradersPost }>(`/api/traders/posts/${postId}/like`, {
        method: 'POST',
      });
      onPostsUpdated(tradersPosts.map((p) => (p.id === res.post.id ? res.post : p)));
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Failed to update like');
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const commentText = (commentInputs[postId] || '').trim();
    if (!commentText) return;
    if (commentLocked) {
      setFeedError(featurePermissions?.tradersComment?.reason || 'Commenting is locked by Administrator.');
      return;
    }
    setFeedError('');
    try {
      const res = await apiFetch<{ post: TradersPost }>(`/api/traders/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ text: commentText }),
      });
      onPostsUpdated(tradersPosts.map((p) => (p.id === res.post.id ? res.post : p)));
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setExpandedComments((prev) => ({ ...prev, [postId]: true }));
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Failed to post comment');
    }
  };

  const handleDeletePost = async (postId: string) => {
    setFeedError('');
    try {
      await apiFetch(`/api/traders/posts/${postId}`, { method: 'DELETE' });
      onPostsUpdated(tradersPosts.filter((p) => p.id !== postId));
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Failed to delete post');
    }
  };

  const handleDownloadPostImage = async (post: TradersPost) => {
    if (imageDownloadLocked) {
      setFeedError(featurePermissions?.tradersImageDownload?.reason || 'Image download is locked by Administrator.');
      return;
    }
    if (!post.mediaId && !post.imageUrl) return;
    setDownloadingId(post.id);
    setFeedError('');
    try {
      const endpoint = post.mediaId
        ? `/api/traders/media/${encodeURIComponent(post.mediaId)}/download`
        : post.imageUrl!;
      const res = await fetch(endpoint, {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Download restricted');
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `ah-traders-${post.id.slice(0, 8)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Image download failed');
    } finally {
      setDownloadingId(null);
    }
  };



  const handleJoinVip = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ member: VipMember }>('/api/vip/join', {
        method: 'POST',
        body: JSON.stringify({
          plan,
          displayName: displayName.trim() || 'AH Trader',
          paymentRef: paymentRef.trim() || undefined,
        }),
      });
      onMemberUpdated(res.member);
      setJoinOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join VIP');
    } finally {
      setJoinLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="border border-[#302719] bg-[#0D0D0D] rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl font-bold text-[#F5D76E]">TRADERS</h1>
            <span className="px-2 py-0.5 rounded bg-[#1A1710] border border-[#D4AF37]/40 font-mono text-[10px] font-bold text-[#F5D76E]">
              INSTANT PUBLISH FEED
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#A6A6A6]">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-[#00D68F]' : 'bg-[#FF4D5A]'}`} />
              <span>{wsConnected ? 'Real-Time Connected' : 'Reconnecting...'}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono">
              <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{onlineCount} online</span>
            </span>
            {userProfile?.ahUid && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="font-mono text-[#F5D76E] hover:underline cursor-pointer"
                >
                  UID: {userProfile.ahUid}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#050505] border border-[#302719]">
            <button
              type="button"
              onClick={() => setTab('feed')}
              className={`h-8 px-3 rounded text-xs font-medium cursor-pointer ${
                tab === 'feed' ? 'bg-[#D4AF37] text-[#050505] font-semibold' : 'text-[#A6A6A6] hover:text-[#F5D76E]'
              }`}
            >
              TRADERS Feed ({tradersPosts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('signals')}
              className={`h-8 px-3 rounded text-xs font-medium cursor-pointer ${
                tab === 'signals' ? 'bg-[#D4AF37] text-[#050505] font-semibold' : 'text-[#A6A6A6] hover:text-[#F5D76E]'
              }`}
            >
              Trade Setups ({validSignals.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('meeting');
                void refreshStatus();
              }}
              className={`h-8 px-3 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'meeting' ? 'bg-[#D4AF37] text-[#050505] font-semibold' : 'text-[#A6A6A6] hover:text-[#F5D76E]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  meeting?.status === 'LIVE' ? 'bg-[#00D68F]' : 'bg-[#666666]'
                }`}
              />
              <span>
                MEETING ROOM ({meeting?.status === 'LIVE' ? `LIVE · ${meeting.totalActiveCount}` : 'OFFLINE'})
              </span>
            </button>
          </div>

          {member?.status !== 'active' && !isAdmin && (
            <button
              type="button"
              onClick={() => setJoinOpen(true)}
              className="h-9 px-4 rounded-md bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Join VIP
            </button>
          )}
        </div>
      </div>

      {/* Official AH TRADING Desk Banner */}
      {officialProfile && (
        <div className="border border-[#D4AF37]/40 bg-[#1A1710] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {officialProfile.avatarUrl ? (
              <img
                src={officialProfile.avatarUrl}
                alt={officialProfile.displayName}
                className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#050505] border border-[#D4AF37] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#F5D76E]">{officialProfile.displayName}</span>
                <BadgeCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37] text-[#050505] font-mono text-[9px] font-bold">
                  {officialProfile.badgeLabel || 'OFFICIAL'}
                </span>
              </div>
              <p className="text-[11px] text-[#A6A6A6] truncate">{officialProfile.description}</p>
            </div>
          </div>
          {onOpenProfile && (
            <button
              type="button"
              onClick={onOpenProfile}
              className="h-7 px-2.5 rounded border border-[#302719] bg-[#0D0D0D] hover:border-[#D4AF37] text-[11px] text-[#F5F5F5] cursor-pointer"
            >
              My Profile
            </button>
          )}
        </div>
      )}

      {/* Join VIP Modal */}
      {joinOpen && (
        <div className="border border-[#D4AF37] bg-[#0D0D0D] rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#F5D76E]">Join AH TRADERS VIP</h2>
            <button
              type="button"
              onClick={() => setJoinOpen(false)}
              className="text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleJoinVip} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#A6A6A6] mb-1.5">Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 px-3 rounded bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A6A6A6] mb-1.5">Membership Plan</label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as typeof plan)}
                className="w-full h-10 px-3 rounded bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5]"
              >
                <option value="MONTHLY_VIP">Monthly VIP ($99 / 30d)</option>
                <option value="QUARTERLY_VIP">Quarterly VIP ($249 / 90d)</option>
                <option value="LIFETIME_VIP">Lifetime VIP ($799)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A6A6A6] mb-1.5">Payment Reference (Optional)</label>
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="TX / Invoice ID"
                className="w-full h-10 px-3 rounded bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5]"
              />
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                className="h-9 px-4 rounded border border-[#302719] text-xs text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={joinLoading}
                className="h-9 px-5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-xs font-semibold text-[#050505] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{joinLoading ? 'Processing...' : 'Confirm Join VIP'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {(error || feedError) && (
        <div className="p-3 rounded-md bg-[#FF4D5A]/10 border border-[#FF4D5A]/40 text-xs text-[#FF4D5A] flex items-center justify-between gap-2">
          <span>{feedError || error}</span>
          <button
            type="button"
            onClick={() => {
              setFeedError('');
              setError('');
            }}
            className="text-[#FF4D5A] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tab === 'feed' ? (
        <div className="space-y-4">
          {/* Immediate Publish Composer */}
          <form
            onSubmit={handlePublishPost}
            className="border border-[#302719] bg-[#0D0D0D] rounded-lg p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F5D76E]">
                <span>Publish to TRADERS (Goes Live Immediately)</span>
              </div>
              <div className="flex items-center gap-1.5">
                {(['DISCUSSION', 'ANALYSIS', 'TRADE_IDEA'] as TradersPostCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    disabled={postLocked}
                    onClick={() => setPostCategory(cat)}
                    className={`h-6 px-2 rounded text-[10px] font-mono border cursor-pointer ${
                      postCategory === cat
                        ? 'border-[#D4AF37] bg-[#D4AF37] text-[#050505] font-bold'
                        : 'border-[#302719] bg-[#050505] text-[#A6A6A6] hover:text-[#F5D76E]'
                    }`}
                  >
                    {cat.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {postLocked ? (
              <div className="p-3 rounded border border-[#FF4D5A]/40 bg-[#1A0C0E] text-xs text-[#FF4D5A] flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {featurePermissions?.tradersPost?.reason ||
                    'Posting in TRADERS has been locked by Administrator.'}
                </span>
              </div>
            ) : (
              <>
                <input
                  type="text"
                  maxLength={140}
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Optional headline (e.g., XAUUSD London Sweep Long Setup)"
                  className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
                />
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={postText}
                  onChange={(e) => setPostText(e.target.value)}
                  placeholder="Share market outlook, chart breakdown, trade idea, or setup commentary..."
                  className="w-full p-3 rounded bg-[#050505] border border-[#302719] text-sm text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
                />
                {postImage && (
                  <div className="flex items-center justify-between gap-3 p-2.5 rounded bg-[#050505] border border-[#D4AF37]/60">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={postImage.url}
                        alt="Pending upload"
                        className="w-12 h-12 rounded object-cover border border-[#302719]"
                      />
                      <span className="text-xs text-[#F5D76E] font-mono">Image ready to publish</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPostImage(null)}
                      className="text-[#A6A6A6] hover:text-[#FF4D5A] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={postImageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleUploadPostImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={imageUploadLocked || uploadingImage}
                      onClick={() => postImageInputRef.current?.click()}
                      title={
                        imageUploadLocked
                          ? featurePermissions?.tradersImageUpload?.reason || 'Image upload locked'
                          : 'Attach PNG, JPEG, or WEBP chart image'
                      }
                      className="h-8 px-3 rounded border border-[#302719] bg-[#111111] hover:border-[#D4AF37] text-xs text-[#F5F5F5] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      {imageUploadLocked ? (
                        <Lock className="w-3.5 h-3.5 text-[#FF4D5A]" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5 text-[#D4AF37]" />
                      )}
                      <span>{uploadingImage ? 'Uploading...' : 'Attach Chart Image'}</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={publishingPost || (!postText.trim() && !postImage)}
                    className="h-8 px-4 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{publishingPost ? 'Publishing...' : 'Publish Post'}</span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Feed Category Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'ANNOUNCEMENT', 'ANALYSIS', 'TRADE_IDEA', 'DISCUSSION'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setCategoryFilter(f)}
                className={`h-7 px-3 rounded border text-[11px] font-mono cursor-pointer ${
                  categoryFilter === f
                    ? 'border-[#D4AF37] bg-[#1A1710] text-[#F5D76E] font-bold'
                    : 'border-[#302719] bg-[#0D0D0D] text-[#A6A6A6] hover:text-[#F5F5F5]'
                }`}
              >
                {f.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Posts Feed */}
          {filteredPosts.length === 0 ? (
            <div className="border border-[#302719] bg-[#0D0D0D] rounded-lg p-10 text-center text-sm text-[#A6A6A6]">
              No posts in TRADERS feed yet. Publish the first analysis or setup above!
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPosts.map((post) => {
                const isHighlighted = Boolean(
                  highlightedAnnouncementId && post.announcementId === highlightedAnnouncementId
                );
                const myId = userProfile?.traderId || member?.id || '';
                const likedByMe = myId ? post.likes.includes(myId) : false;
                const canDelete = isAdmin || (myId && post.authorId === myId);
                const showComments = expandedComments[post.id] ?? post.comments.length > 0;

                return (
                  <div
                    key={post.id}
                    ref={(el) => {
                      postRefs.current[post.id] = el;
                    }}
                    className={`rounded-lg border p-4 space-y-3 transition-all ${
                      isHighlighted
                        ? 'border-[#FFD700] bg-[#1A1710] ring-2 ring-[#D4AF37]/60'
                        : post.isOfficialAdmin || post.pinned
                        ? 'border-[#D4AF37]/60 bg-[#14120D]'
                        : 'border-[#302719] bg-[#0D0D0D]'
                    }`}
                  >
                    {/* Author Header */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {post.authorAvatarUrl ? (
                          <img
                            src={post.authorAvatarUrl}
                            alt={post.authorName}
                            className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/60"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#111111] border border-[#302719] flex items-center justify-center">
                            {post.isOfficialAdmin ? (
                              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                            ) : (
                              <User className="w-4 h-4 text-[#A6A6A6]" />
                            )}
                          </div>
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-[#F5F5F5]">{post.authorName}</span>
                            {post.isOfficialAdmin && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#D4AF37] text-[#050505] font-mono text-[9px] font-bold">
                                <BadgeCheck className="w-3 h-3" />
                                {post.officialBadgeLabel || 'OFFICIAL AH TRADING'}
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded bg-[#141414] border border-[#302719] font-mono text-[10px] text-[#F5D76E]">
                              {post.authorUid}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[#050505] border border-[#302719] font-mono text-[10px] text-[#A6A6A6]">
                              {post.announcementCategory
                                ? `${post.category} · ${post.announcementCategory}`
                                : post.category}
                            </span>
                            {post.pinned && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1A1710] border border-[#D4AF37]/50 font-mono text-[10px] text-[#F5D76E]">
                                <Pin className="w-2.5 h-2.5" /> PINNED
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#A6A6A6]">
                            {new Date(post.createdAt).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          title="Delete Post"
                          className="h-7 px-2 rounded border border-[#302719] bg-[#111111] hover:border-[#FF4D5A] text-[#A6A6A6] hover:text-[#FF4D5A] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>

                    {/* Title & Body */}
                    {post.title && (
                      <div className="flex items-center gap-2">
                        {post.isOfficialAdmin && <Megaphone className="w-4 h-4 text-[#D4AF37] shrink-0" />}
                        <h3 className="font-display text-sm font-bold text-[#F5D76E]">{post.title}</h3>
                      </div>
                    )}

                    {post.text && (
                      <div className="text-sm text-[#F5F5F5] whitespace-pre-wrap leading-relaxed">
                        {renderTextWithLinks(post.text)}
                      </div>
                    )}

                    {/* Attached Chart Image + Safe Download */}
                    {post.imageUrl && (
                      <div className="space-y-2">
                        <img
                          src={post.imageUrl}
                          alt="TRADERS shared chart"
                          className="max-h-96 rounded-md border border-[#302719] object-contain bg-[#050505]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={imageDownloadLocked || downloadingId === post.id}
                            onClick={() => handleDownloadPostImage(post)}
                            title={
                              imageDownloadLocked
                                ? featurePermissions?.tradersImageDownload?.reason || 'Download locked'
                                : 'Download full-resolution image'
                            }
                            className="h-7 px-2.5 rounded border border-[#302719] bg-[#111111] hover:border-[#D4AF37] text-[11px] font-mono text-[#F5D76E] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                          >
                            {imageDownloadLocked ? (
                              <Lock className="w-3 h-3 text-[#FF4D5A]" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>
                              {imageDownloadLocked
                                ? 'Download Locked'
                                : downloadingId === post.id
                                ? 'Downloading...'
                                : 'Download Image'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Engagement Bar: Like & Comment */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#302719]/70">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post.id)}
                        disabled={likeLocked}
                        className={`h-7 px-2.5 rounded border text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          likedByMe
                            ? 'border-[#D4AF37] bg-[#1A1710] text-[#F5D76E]'
                            : 'border-[#302719] bg-[#050505] text-[#A6A6A6] hover:text-[#F5F5F5]'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${likedByMe ? 'fill-[#D4AF37] text-[#D4AF37]' : ''}`} />
                        <span>{post.likes.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedComments((prev) => ({ ...prev, [post.id]: !showComments }))
                        }
                        className="h-7 px-2.5 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-xs font-mono text-[#A6A6A6] hover:text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>{post.comments.length} Comments</span>
                      </button>
                    </div>

                    {/* Comments Thread */}
                    {showComments && (
                      <div className="pt-2 space-y-2 border-t border-[#302719]/50">
                        {post.comments.map((c) => (
                          <div
                            key={c.id}
                            className="p-2.5 rounded bg-[#050505] border border-[#302719]/80 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-[#F5F5F5]">{c.authorName}</span>
                                <span className="font-mono text-[10px] text-[#F5D76E]">{c.authorUid}</span>
                                {c.isOfficialAdmin && (
                                  <span className="px-1 py-0.5 rounded bg-[#D4AF37] text-[#050505] font-mono text-[9px] font-bold">
                                    OFFICIAL
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[10px] text-[#A6A6A6]">
                                {new Date(c.createdAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <div className="text-[#E5E5E5]">{c.text}</div>
                          </div>
                        ))}

                        {commentLocked ? (
                          <div className="text-[11px] text-[#FF4D5A] flex items-center gap-1.5">
                            <Lock className="w-3 h-3" />
                            <span>
                              {featurePermissions?.tradersComment?.reason ||
                                'Commenting is locked by Administrator.'}
                            </span>
                          </div>
                        ) : (
                          <form
                            onSubmit={(e) => handleAddComment(post.id, e)}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              maxLength={1200}
                              value={commentInputs[post.id] || ''}
                              onChange={(e) =>
                                setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                              }
                              placeholder="Write a comment..."
                              className="flex-1 h-8 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
                            />
                            <button
                              type="submit"
                              className="h-8 px-3 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-semibold cursor-pointer"
                            >
                              Reply
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'signals' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {validSignals.length === 0 ? (
            <div className="xl:col-span-2 border border-[#302719] bg-[#0D0D0D] rounded-lg p-8 text-center text-sm text-[#A6A6A6]">
              No VIP trade setups published yet. Generate setups in AI Assistant or AI Analysis and click Share Trade.
            </div>
          ) : (
            validSignals.map((sig) => (
              <SignalCard
                key={sig.id}
                signal={sig}
                onViewOnChart={onViewSignalOnChart}
                onEvaluateSignal={onEvaluateSignal}
              />
            ))
          )}
        </div>
      ) : (
        <div className="border border-[#302719] bg-[#0D0D0D] rounded-lg p-5 space-y-5">
          {/* Single Global Voice Meeting Status Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#302719] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded border font-mono text-xs font-bold inline-flex items-center gap-1.5 ${
                    meeting?.status === 'LIVE'
                      ? 'border-[#00D68F]/50 bg-[#00D68F]/15 text-[#00D68F]'
                      : 'border-[#302719] bg-[#050505] text-[#A6A6A6]'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>{meeting?.status === 'LIVE' ? 'MEETING IS LIVE' : 'MEETING ROOM OFFLINE'}</span>
                </span>
                {meeting?.status === 'LIVE' && (
                  <>
                    <span className="px-2 py-0.5 rounded border border-[#D4AF37]/40 bg-[#1A1710] font-mono text-[11px] text-[#F5D76E]">
                      {durationLabel}
                    </span>
                    <span className="font-mono text-xs text-[#A6A6A6] inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
                      {meeting.totalActiveCount} connected
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-lg font-bold text-[#F5F5F5]">
                {meeting?.title || 'AH TRADING Global Voice Meeting Room'}
              </h2>
              <p className="text-xs font-mono text-[#A6A6A6]">
                Access: {access?.accessMode || meeting?.accessMode || 'FREE_ALL'} · Security:{' '}
                {access?.securityMode || meeting?.securityMode || 'ALL_USERS'}
                {meeting?.status === 'LIVE' && meeting.hostName
                  ? ` · Host: ${meeting.hostName} (${meeting.hostUid || 'AH'})`
                  : ''}
              </p>
            </div>

            {access && (
              <div className="text-right font-mono text-xs space-y-1">
                {access.complimentaryFree && (
                  <span className="inline-block px-2 py-0.5 rounded bg-[#00D68F]/15 border border-[#00D68F]/40 text-[#00D68F]">
                    Complimentary Free Access Granted
                  </span>
                )}
                {!access.allowed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF4D5A]/15 border border-[#FF4D5A]/40 text-[#FF4D5A]">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{access.reason || 'Access Locked'}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Microphone Permission Status + Independent Speaker Output Control */}
          <div className="rounded-lg border border-[#302719] bg-[#050505] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded border text-[10px] font-bold inline-flex items-center gap-1 ${
                  micDiagnostics.permissionState === 'granted' && micDiagnostics.errorCode === 'NONE'
                    ? 'border-[#00D68F]/50 bg-[#00D68F]/15 text-[#00D68F]'
                    : micDiagnostics.errorCode === 'PERMISSION_DENIED' ||
                      micDiagnostics.errorCode === 'IFRAME_POLICY_BLOCKED' ||
                      micDiagnostics.errorCode === 'INSECURE_CONTEXT' ||
                      micDiagnostics.errorCode === 'NO_MICROPHONE_FOUND'
                    ? 'border-[#FF4D5A]/50 bg-[#FF4D5A]/15 text-[#FF4D5A]'
                    : 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#F5D76E]'
                }`}
              >
                {micDiagnostics.permissionState === 'granted' && micDiagnostics.errorCode === 'NONE' ? (
                  <Mic className="w-3 h-3" />
                ) : (
                  <AlertTriangle className="w-3 h-3" />
                )}
                <span>
                  MIC:{' '}
                  {micDiagnostics.errorCode !== 'NONE'
                    ? micDiagnostics.errorCode.replace(/_/g, ' ')
                    : micDiagnostics.permissionState === 'granted'
                    ? 'READY'
                    : micDiagnostics.permissionState === 'prompt'
                    ? 'PERMISSION PROMPT READY'
                    : 'CHECK REQUIRED'}
                </span>
              </span>
              {micDiagnostics.selectedDeviceLabel && (
                <span className="text-[11px] text-[#A6A6A6] truncate max-w-[220px]">
                  {micDiagnostics.selectedDeviceLabel}
                </span>
              )}
              <button
                type="button"
                disabled={testingMic}
                onClick={async () => {
                  setTestingMic(true);
                  try {
                    await retryMicrophonePermission();
                  } finally {
                    setTestingMic(false);
                  }
                }}
                className="h-7 px-2.5 rounded border border-[#D4AF37]/60 bg-[#1A1710] hover:bg-[#D4AF37] hover:text-[#050505] text-[11px] text-[#F5D76E] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${testingMic ? 'animate-spin' : ''}`} />
                <span>{testingMic ? 'Checking Mic...' : 'Retry Mic Permission'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSpeakerVolume(speakerVolume > 0 ? 0 : 0.9)}
                title={speakerVolume > 0 ? 'Mute meeting speaker audio' : 'Unmute meeting speaker audio'}
                className="h-7 px-2 rounded border border-[#302719] bg-[#0D0D0D] hover:border-[#D4AF37] text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
              >
                {speakerVolume <= 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#FF4D5A]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#00D68F]" />
                )}
                <span className="text-[10px]">SPEAKER {Math.round(speakerVolume * 100)}%</span>
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={speakerVolume}
                onChange={(e) => setSpeakerVolume(Number(e.target.value))}
                aria-label="Meeting speaker volume"
                className="w-20 accent-[#D4AF37] cursor-pointer"
              />
            </div>
          </div>

          {(actionError || micPermissionError || micDiagnostics.errorMessage) && (
            <div className="p-3.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-xs font-mono text-[#FF4D5A] space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="font-bold">
                    {micPermissionError || micDiagnostics.errorMessage || actionError}
                  </div>
                  {micDiagnostics.guidance && (
                    <div className="text-[11px] text-[#F5D76E] leading-relaxed">
                      {micDiagnostics.guidance}
                    </div>
                  )}
                </div>
                <button type="button" onClick={clearErrors} className="cursor-pointer shrink-0">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {(micPermissionError || micDiagnostics.errorCode !== 'NONE') && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={testingMic}
                    onClick={async () => {
                      setTestingMic(true);
                      try {
                        await retryMicrophonePermission();
                      } finally {
                        setTestingMic(false);
                      }
                    }}
                    className="h-7 px-3 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${testingMic ? 'animate-spin' : ''}`} />
                    <span>RETRY PERMISSION</span>
                  </button>
                  <span className="text-[10px] text-[#A6A6A6]">
                    Voice Settings (Audio Output / TTS) remain active in Settings even without mic access.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Action / Start / Join / In-Meeting Controls */}
          {!inMeeting ? (
            <div className="rounded-lg border border-[#302719] bg-[#050505] p-5 space-y-4">
              {meeting?.status !== 'LIVE' ? (
                <div className="space-y-3">
                  <div className="text-sm text-[#F5F5F5] font-medium">
                    The global AH TRADING two-way voice meeting room is currently offline. Start a session to open live voice conferencing with verified AH traders.
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={customMeetingTitle}
                      onChange={(e) => setCustomMeetingTitle(e.target.value)}
                      placeholder="Optional session topic (e.g. XAUUSD London NY Desk)"
                      className="h-9 px-3 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
                    />
                    {access?.requiresPassword && (
                      <div className="relative">
                        <KeyRound className="w-3.5 h-3.5 text-[#D4AF37] absolute left-3 top-2.5" />
                        <input
                          type="password"
                          value={roomPasswordInput}
                          onChange={(e) => setRoomPasswordInput(e.target.value)}
                          placeholder={
                            access.passwordType === 'STAFF_PASSWORD'
                              ? 'Enter Staff Password...'
                              : 'Enter Room Password...'
                          }
                          className="w-full h-9 pl-8 pr-3 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={joining || (access ? !access.allowed : false)}
                    onClick={() =>
                      void startMeeting({
                        title: customMeetingTitle,
                        password: roomPasswordInput,
                      })
                    }
                    className="h-10 px-5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] disabled:opacity-40 text-[#050505] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>{joining ? 'Connecting Microphone...' : 'START MEETING'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-sm text-[#F5F5F5] font-medium">
                    Global Voice Meeting is live with {meeting.totalActiveCount} connected participant(s). Join to speak and listen in real time using your microphone.
                  </div>
                  {access?.requiresPassword && (
                    <div className="max-w-sm relative">
                      <KeyRound className="w-3.5 h-3.5 text-[#D4AF37] absolute left-3 top-2.5" />
                      <input
                        type="password"
                        value={roomPasswordInput}
                        onChange={(e) => setRoomPasswordInput(e.target.value)}
                        placeholder={
                          access.passwordType === 'STAFF_PASSWORD'
                            ? 'Enter Staff Password to join...'
                            : 'Enter Room Password to join...'
                        }
                        className="w-full h-9 pl-8 pr-3 rounded bg-[#0D0D0D] border border-[#302719] text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={joining || (access ? !access.allowed : false)}
                    onClick={() => void joinMeeting(roomPasswordInput)}
                    className="h-10 px-5 rounded bg-[#00D68F] hover:bg-[#19E8A4] disabled:opacity-40 text-[#050505] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>{joining ? 'Connecting Audio Mesh...' : 'JOIN MEETING'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-[#00D68F]/50 bg-[#07140F] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs font-mono">
                <div className="text-[#00D68F] font-bold flex items-center gap-2">
                  <Mic className="w-4 h-4" />
                  <span>VOICE AUDIO ACTIVE · TWO-WAY WEBRTC CONNECTED</span>
                </div>
                <div className="text-[#A6A6A6]">
                  Status: {isMuted ? 'Microphone Muted' : isSpeaking ? 'Speaking Now' : 'Mic Open · Listening'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleMute()}
                  className={`h-9 px-4 rounded border text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    isMuted
                      ? 'border-[#FF4D5A] bg-[#FF4D5A]/20 text-[#FF4D5A]'
                      : 'border-[#00D68F] bg-[#00D68F]/20 text-[#00D68F]'
                  }`}
                >
                  {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isMuted ? 'UNMUTE' : 'MUTE'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void leaveMeeting()}
                  className="h-9 px-4 rounded border border-[#FF4D5A]/60 bg-[#1B0D10] hover:bg-[#FF4D5A]/20 text-[#FF4D5A] text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>LEAVE MEETING</span>
                </button>

                {(meeting?.hostTraderId === currentUserId || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => void endMeeting()}
                    className="h-9 px-4 rounded bg-[#FF4D5A] hover:bg-[#FF6B76] text-[#050505] text-xs font-mono font-bold cursor-pointer"
                  >
                    END MEETING
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Real Connected Voice Participants */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono text-[#A6A6A6]">
              <span className="text-[#F5D76E] font-semibold">
                LIVE VOICE PARTICIPANTS ({meeting?.participants.length || 0})
              </span>
              {meeting?.meetingId && <span>SESSION: {meeting.meetingId}</span>}
            </div>

            {!meeting || meeting.participants.length === 0 ? (
              <div className="rounded border border-[#302719] bg-[#050505] p-6 text-center text-xs font-mono text-[#A6A6A6]">
                No voice participants are currently inside the Meeting Room.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {meeting.participants.map((p) => {
                  const isMe = p.traderId === currentUserId;
                  const rtcState = isMe ? (inMeeting ? 'connected' : 'disconnected') : peerStates[p.traderId];
                  const activeVoice = p.speaking && p.micState === 'MIC_ON';
                  return (
                    <div
                      key={p.traderId}
                      className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                        activeVoice
                          ? 'border-[#00D68F] bg-[#0B1C16]'
                          : isMe
                          ? 'border-[#D4AF37]/60 bg-[#14110B]'
                          : 'border-[#302719] bg-[#050505]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {p.avatarUrl ? (
                          <img
                            src={p.avatarUrl}
                            alt={p.displayName}
                            className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[#1A1710] border border-[#D4AF37]/60 flex items-center justify-center font-mono text-xs font-bold text-[#F5D76E] shrink-0">
                            {p.displayName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#F5F5F5] truncate">
                              {p.displayName} {isMe ? '(You)' : ''}
                            </span>
                            {p.isHost && (
                              <span className="px-1.5 py-0.2 rounded bg-[#D4AF37] text-[#050505] font-mono text-[9px] font-bold">
                                HOST
                              </span>
                            )}
                            {p.isAdmin && (
                              <span className="px-1.5 py-0.2 rounded border border-[#D4AF37]/50 text-[#F5D76E] font-mono text-[9px]">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-[#A6A6A6] mt-0.5 truncate">
                            {p.ahUid} · {rtcState ? `WebRTC ${rtcState}` : p.connectionStatus}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`shrink-0 px-2 py-1 rounded border text-[10px] font-mono inline-flex items-center gap-1 ${
                          p.micState === 'MIC_ON'
                            ? 'border-[#00D68F]/50 bg-[#00D68F]/15 text-[#00D68F]'
                            : 'border-[#FF4D5A]/50 bg-[#FF4D5A]/15 text-[#FF4D5A]'
                        }`}
                      >
                        {p.micState === 'MIC_ON' ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                        <span>{p.micState === 'MIC_ON' ? (activeVoice ? 'SPEAKING' : 'MIC') : 'MUTED'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
