import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import type {
  GlobalMeetingState,
  MeetingUserAccessResult,
  UserProfileData,
} from '../types/trading';

interface MeetingSessionInfo {
  sub: string;
  role: 'TRADER' | 'ADMIN';
  displayName: string;
}

export type MicPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported' | 'unknown';

export type MicErrorCode =
  | 'NONE'
  | 'INSECURE_CONTEXT'
  | 'UNSUPPORTED_API'
  | 'PERMISSION_DENIED'
  | 'IFRAME_POLICY_BLOCKED'
  | 'NO_MICROPHONE_FOUND'
  | 'HARDWARE_IN_USE'
  | 'OVERCONSTRAINED'
  | 'UNKNOWN';

export interface MicDiagnostics {
  secureContext: boolean;
  mediaDevicesSupported: boolean;
  permissionState: MicPermissionState;
  audioInputCount: number;
  selectedDeviceLabel: string;
  errorCode: MicErrorCode;
  errorMessage: string;
  guidance: string;
  checkedAt: string;
}

interface MeetingContextValue {
  meeting: GlobalMeetingState | null;
  access: MeetingUserAccessResult | null;
  inMeeting: boolean;
  joining: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  micPermissionError: string;
  micDiagnostics: MicDiagnostics;
  speakerVolume: number;
  actionError: string;
  peerStates: Record<string, RTCPeerConnectionState>;
  startMeeting: (opts?: { title?: string; password?: string }) => Promise<boolean>;
  joinMeeting: (password?: string) => Promise<boolean>;
  leaveMeeting: () => Promise<void>;
  endMeeting: () => Promise<void>;
  toggleMute: () => Promise<void>;
  setSpeakerVolume: (volume: number) => void;
  retryMicrophonePermission: () => Promise<boolean>;
  refreshMicDiagnostics: () => Promise<MicDiagnostics>;
  refreshStatus: () => Promise<void>;
  clearErrors: () => void;
}

const MeetingContext = createContext<MeetingContextValue | null>(null);

interface MeetingProviderProps {
  session: MeetingSessionInfo | null;
  userProfile: UserProfileData | null;
  wsConnected: boolean;
  sendWsMessage: (msg: { type: string; payload?: unknown }) => boolean;
  children: React.ReactNode;
}

const SPEAKER_VOL_STORAGE_KEY = 'ah_meeting_speaker_volume_v1';

function loadSavedSpeakerVolume(): number {
  try {
    const raw = localStorage.getItem(SPEAKER_VOL_STORAGE_KEY);
    if (raw === null) return 0.9;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.9;
  } catch {
    return 0.9;
  }
}

function isMicrophoneBlockedByFramePolicy(): boolean {
  try {
    const doc = document as Document & {
      permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
      featurePolicy?: { allowsFeature?: (feature: string) => boolean };
    };
    if (doc.permissionsPolicy?.allowsFeature) {
      return doc.permissionsPolicy.allowsFeature('microphone') === false;
    }
    if (doc.featurePolicy?.allowsFeature) {
      return doc.featurePolicy.allowsFeature('microphone') === false;
    }
  } catch {
    // Ignore featurePolicy read errors
  }
  return false;
}

function buildInitialMicDiagnostics(): MicDiagnostics {
  const secureContext = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : true;
  const mediaDevicesSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
  return {
    secureContext,
    mediaDevicesSupported,
    permissionState: mediaDevicesSupported ? 'unknown' : 'unsupported',
    audioInputCount: 0,
    selectedDeviceLabel: '',
    errorCode: !secureContext
      ? 'INSECURE_CONTEXT'
      : !mediaDevicesSupported
      ? 'UNSUPPORTED_API'
      : 'NONE',
    errorMessage: '',
    guidance: '',
    checkedAt: new Date().toISOString(),
  };
}

export function MeetingProvider({
  session,
  userProfile,
  wsConnected,
  sendWsMessage,
  children,
}: MeetingProviderProps) {
  const [meeting, setMeeting] = useState<GlobalMeetingState | null>(null);
  const [access, setAccess] = useState<MeetingUserAccessResult | null>(null);
  const [iceServers, setIceServers] = useState<RTCIceServer[]>([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]);
  const [inMeeting, setInMeeting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micPermissionError, setMicPermissionError] = useState('');
  const [micDiagnostics, setMicDiagnostics] = useState<MicDiagnostics>(() => buildInitialMicDiagnostics());
  const [speakerVolume, setSpeakerVolumeState] = useState<number>(() => loadSavedSpeakerVolume());
  const [actionError, setActionError] = useState('');
  const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioContainerRef = useRef<HTMLDivElement | null>(null);
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const audioContextRef = useRef<AudioContext | null>(null);
  const speakingTimerRef = useRef<number | null>(null);
  const lastSpeakingSentRef = useRef<boolean>(false);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const inMeetingRef = useRef(inMeeting);
  inMeetingRef.current = inMeeting;
  const meetingRef = useRef(meeting);
  meetingRef.current = meeting;
  const iceServersRef = useRef(iceServers);
  iceServersRef.current = iceServers;
  const speakerVolumeRef = useRef(speakerVolume);
  speakerVolumeRef.current = speakerVolume;

  const stopSpeakingMonitor = useCallback(() => {
    if (speakingTimerRef.current !== null) {
      window.clearInterval(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    setIsSpeaking(false);
  }, []);

  const cleanupPeer = useCallback((remoteTraderId: string) => {
    const pc = peersRef.current.get(remoteTraderId);
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        // Ignore close errors
      }
      peersRef.current.delete(remoteTraderId);
    }
    const audioEl = audioElementsRef.current.get(remoteTraderId);
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.srcObject = null;
        audioEl.remove();
      } catch {
        // Ignore DOM cleanup errors
      }
      audioElementsRef.current.delete(remoteTraderId);
    }
    setPeerStates((prev) => {
      if (!(remoteTraderId in prev)) return prev;
      const next = { ...prev };
      delete next[remoteTraderId];
      return next;
    });
  }, []);

  const cleanupAllMediaAndPeers = useCallback(() => {
    for (const remoteId of Array.from(peersRef.current.keys())) {
      cleanupPeer(remoteId);
    }
    stopSpeakingMonitor();
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      localStreamRef.current = null;
    }
    setInMeeting(false);
    setIsMuted(false);
  }, [cleanupPeer, stopSpeakingMonitor]);

  const attachRemoteAudio = useCallback((remoteTraderId: string, stream: MediaStream) => {
    let audio = audioElementsRef.current.get(remoteTraderId);
    if (!audio) {
      audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', 'true');
      audio.dataset.remoteTraderId = remoteTraderId;
      audioElementsRef.current.set(remoteTraderId, audio);
      audioContainerRef.current?.appendChild(audio);
    }
    audio.volume = speakerVolumeRef.current;
    audio.muted = speakerVolumeRef.current <= 0;
    audio.srcObject = stream;
    audio.play().catch(() => undefined);
  }, []);

  const setSpeakerVolume = useCallback((volume: number) => {
    const clean = Math.min(1, Math.max(0, Number(volume) || 0));
    setSpeakerVolumeState(clean);
    speakerVolumeRef.current = clean;
    try {
      localStorage.setItem(SPEAKER_VOL_STORAGE_KEY, String(clean));
    } catch {
      // Ignore storage error
    }
    for (const audio of audioElementsRef.current.values()) {
      audio.volume = clean;
      audio.muted = clean <= 0;
    }
  }, []);

  const startSpeakingMonitor = useCallback(
    (stream: MediaStream) => {
      stopSpeakingMonitor();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioContextRef.current = ctx;
        const data = new Uint8Array(analyser.frequencyBinCount);
        speakingTimerRef.current = window.setInterval(() => {
          if (!inMeetingRef.current || isMutedRef.current) {
            if (lastSpeakingSentRef.current) {
              lastSpeakingSentRef.current = false;
              setIsSpeaking(false);
              sendWsMessage({ type: 'meeting:mic', payload: { micState: 'MIC_MUTED', speaking: false } });
            }
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = data.length > 0 ? sum / data.length : 0;
          const active = avg > 14;
          setIsSpeaking(active);
          if (active !== lastSpeakingSentRef.current) {
            lastSpeakingSentRef.current = active;
            sendWsMessage({
              type: 'meeting:mic',
              payload: { micState: 'MIC_ON', speaking: active },
            });
          }
        }, 320);
      } catch {
        // AudioContext optional for speaking highlight
      }
    },
    [sendWsMessage, stopSpeakingMonitor]
  );

  const ensurePeerConnection = useCallback(
    (remoteTraderId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(remoteTraderId);
      if (existing && existing.signalingState !== 'closed') {
        return existing;
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      peersRef.current.set(remoteTraderId, pc);

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getAudioTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          sendWsMessage({
            type: 'meeting:rtc_ice',
            payload: {
              targetTraderId: remoteTraderId,
              candidate: evt.candidate.toJSON ? evt.candidate.toJSON() : evt.candidate,
            },
          });
        }
      };

      pc.ontrack = (evt) => {
        const stream = evt.streams?.[0];
        if (stream) attachRemoteAudio(remoteTraderId, stream);
      };

      pc.onconnectionstatechange = () => {
        setPeerStates((prev) => ({ ...prev, [remoteTraderId]: pc.connectionState }));
        if (pc.connectionState === 'connected') {
          sendWsMessage({ type: 'meeting:connection', payload: { connectionStatus: 'CONNECTED' } });
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          sendWsMessage({ type: 'meeting:connection', payload: { connectionStatus: 'RECONNECTING' } });
        }
      };

      return pc;
    },
    [attachRemoteAudio, sendWsMessage]
  );

  const syncPeersWithParticipants = useCallback(
    async (state: GlobalMeetingState) => {
      if (!session || !inMeetingRef.current || state.status !== 'LIVE') return;
      const myId = session.sub;
      const remoteIds = new Set(
        state.participants.map((p) => p.traderId).filter((id) => id && id !== myId)
      );

      for (const existingId of Array.from(peersRef.current.keys())) {
        if (!remoteIds.has(existingId)) {
          cleanupPeer(existingId);
        }
      }

      for (const remoteId of remoteIds) {
        const existingPc = peersRef.current.get(remoteId);
        if (!existingPc) {
          const pc = ensurePeerConnection(remoteId);
          // Deterministic tie-breaker avoids offer glare: lexicographically smaller ID initiates offer
          if (myId < remoteId) {
            try {
              const offer = await pc.createOffer({ offerToReceiveAudio: true });
              await pc.setLocalDescription(offer);
              sendWsMessage({
                type: 'meeting:rtc_offer',
                payload: {
                  targetTraderId: remoteId,
                  sdp: offer,
                },
              });
            } catch {
              // Ignore negotiation error; remote peer may retry
            }
          }
        }
      }
    },
    [cleanupPeer, ensurePeerConnection, sendWsMessage, session]
  );

  const refreshStatus = useCallback(async () => {
    if (!session) return;
    try {
      const [statusRes, iceRes] = await Promise.all([
        apiFetch<{ meeting: GlobalMeetingState; access: MeetingUserAccessResult }>('/api/meeting/status'),
        apiFetch<{ iceServers: RTCIceServer[] }>('/api/meeting/ice-config').catch(() => null),
      ]);
      if (statusRes.meeting) {
        setMeeting(statusRes.meeting);
        const meJoined = statusRes.meeting.participants.some((p) => p.traderId === session.sub);
        if (inMeetingRef.current && (!meJoined || statusRes.meeting.status !== 'LIVE')) {
          cleanupAllMediaAndPeers();
        }
      }
      if (statusRes.access) setAccess(statusRes.access);
      if (iceRes?.iceServers?.length) setIceServers(iceRes.iceServers);
    } catch {
      // Ignore transient status fetch failure
    }
  }, [cleanupAllMediaAndPeers, session]);

  useEffect(() => {
    if (!session) {
      cleanupAllMediaAndPeers();
      setMeeting(null);
      setAccess(null);
      return;
    }
    void refreshStatus();
  }, [cleanupAllMediaAndPeers, refreshStatus, session]);

  // Listen to Meeting WebSocket messages bridged from App.tsx
  useEffect(() => {
    const onWsPacket = async (evt: Event) => {
      const detail = (evt as CustomEvent<{ type: string; payload: any }>).detail;
      if (!detail) return;
      const { type, payload } = detail;

      if (type === 'vip:init' && payload?.meeting) {
        setMeeting(payload.meeting as GlobalMeetingState);
        return;
      }

      if (type === 'meeting:state' && payload) {
        const next = payload as GlobalMeetingState;
        setMeeting(next);
        if (inMeetingRef.current) {
          if (next.status !== 'LIVE') {
            cleanupAllMediaAndPeers();
          } else {
            void syncPeersWithParticipants(next);
          }
        }
        return;
      }

      if (type === 'meeting:ended') {
        cleanupAllMediaAndPeers();
        setActionError(payload?.reason ? `Meeting ended: ${payload.reason}` : 'Meeting ended.');
        void refreshStatus();
        return;
      }

      if (type === 'meeting:kicked') {
        cleanupAllMediaAndPeers();
        setActionError(payload?.reason || 'Removed from the Meeting Room by administrator.');
        void refreshStatus();
        return;
      }

      if (type === 'meeting:error' && payload?.error) {
        setActionError(String(payload.error));
        return;
      }

      if (type === 'meeting:rtc_offer' && payload?.fromTraderId && payload?.sdp && inMeetingRef.current) {
        const fromId = String(payload.fromTraderId);
        const pc = ensurePeerConnection(fromId);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWsMessage({
            type: 'meeting:rtc_answer',
            payload: { targetTraderId: fromId, sdp: answer },
          });
        } catch {
          // Ignore SDP timing error
        }
        return;
      }

      if (type === 'meeting:rtc_answer' && payload?.fromTraderId && payload?.sdp && inMeetingRef.current) {
        const fromId = String(payload.fromTraderId);
        const pc = peersRef.current.get(fromId);
        if (pc && pc.signalingState !== 'stable') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          } catch {
            // Ignore remote answer error
          }
        }
        return;
      }

      if (type === 'meeting:rtc_ice' && payload?.fromTraderId && payload?.candidate && inMeetingRef.current) {
        const fromId = String(payload.fromTraderId);
        const pc = peersRef.current.get(fromId);
        if (pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } catch {
            // Ignore late ICE candidate
          }
        }
      }
    };

    window.addEventListener('ah-meeting-ws', onWsPacket);
    return () => window.removeEventListener('ah-meeting-ws', onWsPacket);
  }, [cleanupAllMediaAndPeers, ensurePeerConnection, refreshStatus, sendWsMessage, syncPeersWithParticipants]);

  // Re-sync WS meeting membership if WebSocket reconnects while user is inMeeting
  useEffect(() => {
    if (wsConnected && inMeetingRef.current && meetingRef.current?.status === 'LIVE') {
      sendWsMessage({
        type: 'meeting:join',
        payload: {
          micState: isMutedRef.current ? 'MIC_MUTED' : 'MIC_ON',
          connectionStatus: 'CONNECTED',
        },
      });
    }
  }, [sendWsMessage, wsConnected]);

  const refreshMicDiagnostics = useCallback(async (): Promise<MicDiagnostics> => {
    const secureContext = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : true;
    const mediaDevicesSupported =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

    let permissionState: MicPermissionState = mediaDevicesSupported ? 'unknown' : 'unsupported';
    let audioInputCount = 0;
    let selectedDeviceLabel = '';
    const framePolicyBlocked = isMicrophoneBlockedByFramePolicy();

    if (mediaDevicesSupported && navigator.permissions?.query) {
      try {
        const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
          permissionState = status.state;
        }
      } catch {
        // Firefox/Safari may throw on permissions.query('microphone')
      }
    }

    if (mediaDevicesSupported && navigator.mediaDevices.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices.filter((d) => d.kind === 'audioinput');
        audioInputCount = inputs.length;
        const labeled = inputs.find((d) => Boolean(d.label));
        if (labeled) selectedDeviceLabel = labeled.label;
      } catch {
        // Ignore device enumeration failure
      }
    }

    let errorCode: MicErrorCode = 'NONE';
    let errorMessage = '';
    let guidance = '';

    if (!secureContext) {
      errorCode = 'INSECURE_CONTEXT';
      errorMessage = 'Microphone access requires a secure HTTPS or localhost origin.';
      guidance = 'Open AH TRADING over HTTPS (or localhost) to allow browser microphone capture.';
    } else if (!mediaDevicesSupported) {
      errorCode = 'UNSUPPORTED_API';
      errorMessage = 'Your browser does not support WebRTC microphone capture (MediaDevices API).';
      guidance = 'Use a modern Chrome, Edge, Firefox, or Safari browser. Voice Settings (TTS audio output) remain fully functional.';
    } else if (framePolicyBlocked) {
      errorCode = 'IFRAME_POLICY_BLOCKED';
      errorMessage = 'Microphone access is restricted by the embedding frame Permissions-Policy.';
      guidance = 'Open the app directly in a top-level browser tab or enable microphone permissions for this frame. Voice Settings & speaker playback still work independently.';
    } else if (permissionState === 'denied') {
      errorCode = 'PERMISSION_DENIED';
      errorMessage = 'Browser microphone permission is currently blocked.';
      guidance = 'Click the lock/site-settings icon in your browser address bar, set Microphone to Allow, then click Retry Permission.';
    } else if (audioInputCount === 0 && permissionState === 'granted') {
      errorCode = 'NO_MICROPHONE_FOUND';
      errorMessage = 'No microphone input hardware was detected on this device.';
      guidance = 'Connect or enable a microphone in system audio settings and click Retry Permission.';
    }

    const next: MicDiagnostics = {
      secureContext,
      mediaDevicesSupported,
      permissionState,
      audioInputCount,
      selectedDeviceLabel,
      errorCode,
      errorMessage,
      guidance,
      checkedAt: new Date().toISOString(),
    };
    setMicDiagnostics(next);
    return next;
  }, []);

  useEffect(() => {
    void refreshMicDiagnostics();

    const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    const onDeviceChange = () => {
      void refreshMicDiagnostics();
    };
    devices?.addEventListener?.('devicechange', onDeviceChange);

    let permStatus: PermissionStatus | null = null;
    let onPermChange: (() => void) | null = null;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          permStatus = status;
          onPermChange = () => {
            void refreshMicDiagnostics();
          };
          status.addEventListener?.('change', onPermChange);
        })
        .catch(() => undefined);
    }

    return () => {
      devices?.removeEventListener?.('devicechange', onDeviceChange);
      if (permStatus && onPermChange) {
        permStatus.removeEventListener?.('change', onPermChange);
      }
    };
  }, [refreshMicDiagnostics]);

  const stopLocalMediaOnly = useCallback(() => {
    stopSpeakingMonitor();
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      localStreamRef.current = null;
    }
  }, [stopSpeakingMonitor]);

  const classifyMicAcquisitionError = useCallback(
    (err: unknown): { code: MicErrorCode; message: string; guidance: string } => {
      const domErr = err as { name?: string; message?: string } | undefined;
      const errName = domErr?.name || '';
      const rawMsg = domErr?.message || (err instanceof Error ? err.message : '');
      const frameBlocked = isMicrophoneBlockedByFramePolicy();

      if (!window.isSecureContext || errName === 'SecurityError') {
        return {
          code: 'INSECURE_CONTEXT',
          message: 'Microphone blocked: this page is not running in a secure HTTPS/localhost context.',
          guidance: 'Open AH TRADING using HTTPS or localhost, then retry.',
        };
      }
      if (frameBlocked || /permissions policy|feature policy|disallowed by feature/i.test(rawMsg)) {
        return {
          code: 'IFRAME_POLICY_BLOCKED',
          message: 'Microphone access is blocked by the parent frame Permissions-Policy.',
          guidance: 'Open AH TRADING in a dedicated browser tab or allow microphone access in the host frame, then click Retry Permission. Voice Settings (TTS) work independently.',
        };
      }
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || /permission denied|denied/i.test(rawMsg)) {
        return {
          code: 'PERMISSION_DENIED',
          message: 'Microphone permission was denied by the browser or system.',
          guidance: 'Click the lock/site-settings icon beside the URL bar -> set Microphone to Allow -> click Retry Permission. Voice Settings (speaker playback) remain unlocked.',
        };
      }
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        return {
          code: 'NO_MICROPHONE_FOUND',
          message: 'No microphone hardware found on this device.',
          guidance: 'Plug in or enable an audio input device, then click Retry Permission. You can still use Voice Settings and speaker output.',
        };
      }
      if (errName === 'NotReadableError' || errName === 'AbortError' || errName === 'TrackStartError') {
        return {
          code: 'HARDWARE_IN_USE',
          message: 'Microphone hardware is currently busy or locked by another application or OS privacy rule.',
          guidance: 'Close other apps using the microphone (Zoom/Discord/OBS) and check OS microphone privacy settings, then click Retry Permission.',
        };
      }
      if (errName === 'OverconstrainedError') {
        return {
          code: 'OVERCONSTRAINED',
          message: 'Microphone could not satisfy advanced audio constraints.',
          guidance: 'Retry with standard browser audio settings.',
        };
      }
      return {
        code: 'UNKNOWN',
        message: rawMsg || 'Unable to access microphone.',
        guidance: 'Verify browser microphone permissions and click Retry Permission.',
      };
    },
    []
  );

  const acquireLocalMicrophone = useCallback(async (): Promise<MediaStream | null> => {
    setMicPermissionError('');
    stopLocalMediaOnly();

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      const msg = 'Microphone access requires HTTPS or localhost.';
      setMicPermissionError(msg);
      setMicDiagnostics((prev) => ({
        ...prev,
        secureContext: false,
        errorCode: 'INSECURE_CONTEXT',
        errorMessage: msg,
        guidance: 'Open AH TRADING over HTTPS or localhost.',
        checkedAt: new Date().toISOString(),
      }));
      return null;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      const msg = 'Microphone capture is not supported in this browser or context.';
      setMicPermissionError(msg);
      setMicDiagnostics((prev) => ({
        ...prev,
        mediaDevicesSupported: false,
        permissionState: 'unsupported',
        errorCode: 'UNSUPPORTED_API',
        errorMessage: msg,
        guidance: 'Use Chrome, Edge, Firefox, or Safari over HTTPS.',
        checkedAt: new Date().toISOString(),
      }));
      return null;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch (constraintErr) {
        const name = (constraintErr as { name?: string })?.name;
        if (name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } else {
          throw constraintErr;
        }
      }

      const audioTracks = stream.getAudioTracks();
      const deviceLabel = audioTracks[0]?.label || 'Default Microphone';
      localStreamRef.current = stream;
      startSpeakingMonitor(stream);
      const updatedDiag = await refreshMicDiagnostics();
      setMicDiagnostics({
        ...updatedDiag,
        permissionState: 'granted',
        selectedDeviceLabel: deviceLabel,
        errorCode: 'NONE',
        errorMessage: '',
        guidance: '',
        checkedAt: new Date().toISOString(),
      });
      return stream;
    } catch (err) {
      const classified = classifyMicAcquisitionError(err);
      setMicPermissionError(classified.message);
      const updatedDiag = await refreshMicDiagnostics();
      setMicDiagnostics({
        ...updatedDiag,
        permissionState:
          classified.code === 'PERMISSION_DENIED' || classified.code === 'IFRAME_POLICY_BLOCKED'
            ? 'denied'
            : updatedDiag.permissionState,
        errorCode: classified.code,
        errorMessage: classified.message,
        guidance: classified.guidance,
        checkedAt: new Date().toISOString(),
      });
      return null;
    }
  }, [classifyMicAcquisitionError, refreshMicDiagnostics, startSpeakingMonitor, stopLocalMediaOnly]);

  const retryMicrophonePermission = useCallback(async (): Promise<boolean> => {
    const stream = await acquireLocalMicrophone();
    if (!stream) return false;
    // If testing/retrying outside an active meeting, release the hardware handle cleanly after verifying access
    if (!inMeetingRef.current) {
      stopLocalMediaOnly();
    }
    return true;
  }, [acquireLocalMicrophone, stopLocalMediaOnly]);

  const startMeeting = useCallback(
    async (opts?: { title?: string; password?: string }): Promise<boolean> => {
      if (!session) return false;
      setJoining(true);
      setActionError('');
      try {
        const stream = await acquireLocalMicrophone();
        if (!stream) return false;

        const res = await apiFetch<{ meeting: GlobalMeetingState }>('/api/meeting/start', {
          method: 'POST',
          body: JSON.stringify({
            title: opts?.title?.trim() || undefined,
            password: opts?.password?.trim() || undefined,
            displayName: userProfile?.displayName || session.displayName,
            avatarUrl: userProfile?.avatarUrl || undefined,
          }),
        });
        setMeeting(res.meeting);
        setInMeeting(true);
        setIsMuted(false);
        sendWsMessage({
          type: 'meeting:join',
          payload: { micState: 'MIC_ON', connectionStatus: 'CONNECTED' },
        });
        await syncPeersWithParticipants(res.meeting);
        return true;
      } catch (err) {
        cleanupAllMediaAndPeers();
        setActionError(err instanceof Error ? err.message : 'Unable to start meeting');
        void refreshStatus();
        return false;
      } finally {
        setJoining(false);
      }
    },
    [acquireLocalMicrophone, cleanupAllMediaAndPeers, refreshStatus, sendWsMessage, session, syncPeersWithParticipants, userProfile]
  );

  const joinMeeting = useCallback(
    async (password?: string): Promise<boolean> => {
      if (!session) return false;
      setJoining(true);
      setActionError('');
      try {
        const stream = await acquireLocalMicrophone();
        if (!stream) return false;

        const res = await apiFetch<{ meeting: GlobalMeetingState }>('/api/meeting/join', {
          method: 'POST',
          body: JSON.stringify({
            password: password?.trim() || undefined,
            displayName: userProfile?.displayName || session.displayName,
            avatarUrl: userProfile?.avatarUrl || undefined,
          }),
        });
        setMeeting(res.meeting);
        setInMeeting(true);
        setIsMuted(false);
        sendWsMessage({
          type: 'meeting:join',
          payload: { micState: 'MIC_ON', connectionStatus: 'CONNECTED' },
        });
        await syncPeersWithParticipants(res.meeting);
        return true;
      } catch (err) {
        cleanupAllMediaAndPeers();
        setActionError(err instanceof Error ? err.message : 'Unable to join meeting');
        void refreshStatus();
        return false;
      } finally {
        setJoining(false);
      }
    },
    [acquireLocalMicrophone, cleanupAllMediaAndPeers, refreshStatus, sendWsMessage, session, syncPeersWithParticipants, userProfile]
  );

  const leaveMeeting = useCallback(async () => {
    cleanupAllMediaAndPeers();
    sendWsMessage({ type: 'meeting:leave' });
    try {
      const res = await apiFetch<{ meeting: GlobalMeetingState }>('/api/meeting/leave', {
        method: 'POST',
      });
      if (res.meeting) setMeeting(res.meeting);
    } catch {
      void refreshStatus();
    }
  }, [cleanupAllMediaAndPeers, refreshStatus, sendWsMessage]);

  const endMeeting = useCallback(async () => {
    setActionError('');
    try {
      const res = await apiFetch<{ meeting: GlobalMeetingState }>('/api/meeting/end', {
        method: 'POST',
        body: JSON.stringify({ reason: 'Ended by host or administrator' }),
      });
      cleanupAllMediaAndPeers();
      if (res.meeting) setMeeting(res.meeting);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to end meeting');
    }
  }, [cleanupAllMediaAndPeers]);

  const toggleMute = useCallback(async () => {
    const nextMuted = !isMutedRef.current;
    setIsMuted(nextMuted);
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
    if (nextMuted) setIsSpeaking(false);
    const micState = nextMuted ? 'MIC_MUTED' : 'MIC_ON';
    sendWsMessage({ type: 'meeting:mic', payload: { micState, speaking: false } });
    try {
      const res = await apiFetch<{ meeting: GlobalMeetingState }>('/api/meeting/mic', {
        method: 'POST',
        body: JSON.stringify({ micState }),
      });
      if (res.meeting) setMeeting(res.meeting);
    } catch {
      // Non-fatal
    }
  }, [sendWsMessage]);

  const clearErrors = useCallback(() => {
    setActionError('');
    setMicPermissionError('');
  }, []);

  useEffect(() => {
    return () => {
      cleanupAllMediaAndPeers();
    };
  }, [cleanupAllMediaAndPeers]);

  return (
    <MeetingContext.Provider
      value={{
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
        refreshMicDiagnostics,
        refreshStatus,
        clearErrors,
      }}
    >
      {children}
      <div ref={audioContainerRef} className="hidden" aria-hidden="true" />
    </MeetingContext.Provider>
  );
}

export function useMeeting(): MeetingContextValue {
  const ctx = useContext(MeetingContext);
  if (!ctx) {
    throw new Error('useMeeting must be used inside MeetingProvider');
  }
  return ctx;
}
