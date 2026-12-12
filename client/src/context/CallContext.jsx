import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createConversation, createMessage } from '../api/MessageRequest';
import { useSocket } from './SocketContext';
import {
  playConnectedTone,
  playEndedTone,
  startIncomingRingtone,
  startOutgoingRingback,
  stopAllTones,
} from '../utils/callAudio';
import { createLogger } from '../utils/logger';

const logger = createLogger('call-context');
const CallContext = createContext(null);

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

const RING_TIMEOUT_MS = 45000;

export const CallProvider = ({ user, children }) => {
  const { socket } = useSocket() || {};
  const userId = user?._id;

  const [callState, setCallState] = useState('idle'); // idle | calling | incoming | connecting | connected
  const [callType, setCallType] = useState('audio'); // audio | video
  const [peerUser, setPeerUser] = useState(null);
  const [callId, setCallId] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [peerMediaState, setPeerMediaState] = useState({
    audioMuted: false,
    videoOff: false,
    screenSharing: false,
  });
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteStreamTick, setRemoteStreamTick] = useState(0);
  const [callNotice, setCallNotice] = useState('');

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const ringTimeoutRef = useRef(null);
  const durationIntervalRef = useRef(null);
  const noticeTimeoutRef = useRef(null);

  const callMetaRef = useRef({
    callId: null,
    state: 'idle',
    callType: 'audio',
    peerUser: null,
    peerSocketId: null,
    conversationId: null,
    role: null,
    connectedAt: null,
    audioMuted: false,
    videoOff: false,
    screenSharing: false,
  });

  const showNotice = useCallback((msg) => {
    setCallNotice(msg);
    if (noticeTimeoutRef.current) clearTimeout(noticeTimeoutRef.current);
    if (msg) {
      noticeTimeoutRef.current = setTimeout(() => setCallNotice(''), 4500);
    }
  }, []);

  const stopMediaStreams = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
  }, []);

  const cleanupCall = useCallback(
    (playEndSound = false) => {
      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }

      if (playEndSound) {
        playEndedTone();
      } else {
        stopAllTones();
      }

      if (pcRef.current) {
        try {
          pcRef.current.ontrack = null;
          pcRef.current.onicecandidate = null;
          pcRef.current.onconnectionstatechange = null;
          pcRef.current.oniceconnectionstatechange = null;
          pcRef.current.close();
        } catch {
          // ignore
        }
        pcRef.current = null;
      }

      pendingIceRef.current = [];
      stopMediaStreams();

      callMetaRef.current = {
        callId: null,
        state: 'idle',
        callType: 'audio',
        peerUser: null,
        peerSocketId: null,
        conversationId: null,
        role: null,
        connectedAt: null,
        audioMuted: false,
        videoOff: false,
        screenSharing: false,
      };

      setCallState('idle');
      setCallType('audio');
      setPeerUser(null);
      setCallId(null);
      setConversationId(null);
      setDurationSeconds(0);
      setIsMuted(false);
      setIsCameraOff(false);
      setIsScreenSharing(false);
      setIsMinimized(false);
      setPeerMediaState({ audioMuted: false, videoOff: false, screenSharing: false });
    },
    [stopMediaStreams]
  );

  const logCallToConversation = useCallback(
    async ({ convId, senderId, type, status, duration = 0 }) => {
      if (!convId || !senderId) return;
      try {
        await createMessage({
          conversationId: convId,
          senderId,
          messageType: 'call',
          callInfo: {
            callType: type === 'video' ? 'video' : 'audio',
            status,
            durationSeconds: Math.max(0, Math.floor(duration)),
          },
        });
      } catch (err) {
        logger.debug('Failed to persist call log message', err);
      }
    },
    []
  );

  const acquireMedia = useCallback(
    async (requestedType) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Audio/Video calling requires a modern browser on HTTPS or localhost.'
        );
      }

      const wantVideo = requestedType === 'video';
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: wantVideo,
        });
        return { stream, audioMuted: false, videoOff: !wantVideo };
      } catch (err) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          throw new Error(
            'Camera/microphone permission was denied. Please allow access and try again.'
          );
        }

        if (
          wantVideo &&
          (err.name === 'NotFoundError' ||
            err.name === 'DevicesNotFoundError' ||
            err.name === 'OverconstrainedError')
        ) {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
            showNotice('No camera found — switched to audio-only mode.');
            return { stream: audioOnly, audioMuted: false, videoOff: true };
          } catch (audioErr) {
            if (
              audioErr.name === 'NotAllowedError' ||
              audioErr.name === 'PermissionDeniedError'
            ) {
              throw new Error('Microphone permission was denied.');
            }
          }
        }

        if (
          err.name === 'NotFoundError' ||
          err.name === 'DevicesNotFoundError' ||
          err.name === 'NotReadableError'
        ) {
          showNotice('No microphone or camera detected — joined in listen-only mode.');
          return { stream: null, audioMuted: true, videoOff: true };
        }

        throw new Error(err.message || 'Unable to access microphone/camera.');
      }
    },
    [showNotice]
  );

  const startDurationTimer = useCallback(() => {
    if (durationIntervalRef.current) return;
    const connectedAt = Date.now();
    callMetaRef.current.connectedAt = connectedAt;
    setDurationSeconds(0);
    durationIntervalRef.current = setInterval(() => {
      setDurationSeconds(Math.floor((Date.now() - connectedAt) / 1000));
    }, 1000);
  }, []);

  const createPeerConnection = useCallback(
    (activeCallId, targetSocketId, activeCallType) => {
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {
          // ignore
        }
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

      const remote = new MediaStream();
      remoteStreamRef.current = remote;
      setRemoteStream(remote);

      const local = localStreamRef.current;
      const hasAudioTrack = Boolean(local && local.getAudioTracks().length > 0);
      const hasVideoTrack = Boolean(local && local.getVideoTracks().length > 0);

      if (local) {
        local.getTracks().forEach((track) => {
          pc.addTrack(track, local);
        });
      }

      if (!hasAudioTrack) {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }
      if (activeCallType === 'video' && !hasVideoTrack) {
        pc.addTransceiver('video', { direction: 'recvonly' });
      }

      pc.ontrack = (event) => {
        const incomingTracks =
          event.streams && event.streams[0]
            ? event.streams[0].getTracks()
            : [event.track];

        incomingTracks.forEach((track) => {
          const alreadyHas = remote
            .getTracks()
            .some((existing) => existing.id === track.id);
          if (!alreadyHas) {
            remote.addTrack(track);
          }
        });
        setRemoteStreamTick((t) => t + 1);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socket && targetSocketId) {
          socket.emit('webrtc:ice-candidate', {
            callId: activeCallId,
            targetSocketId,
            candidate: event.candidate,
          });
        }
      };

      const markConnected = () => {
        if (callMetaRef.current.callId !== activeCallId) return;
        if (callMetaRef.current.state !== 'connected') {
          callMetaRef.current.state = 'connected';
          setCallState('connected');
          playConnectedTone();
          startDurationTimer();
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          markConnected();
        } else if (state === 'failed') {
          showNotice('Call connection lost.');
          const duration = callMetaRef.current.connectedAt
            ? (Date.now() - callMetaRef.current.connectedAt) / 1000
            : 0;
          if (callMetaRef.current.role === 'caller') {
            void logCallToConversation({
              convId: callMetaRef.current.conversationId,
              senderId: userId,
              type: callMetaRef.current.callType,
              status: duration > 0 ? 'completed' : 'missed',
              duration,
            });
          }
          cleanupCall(true);
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
        ) {
          markConnected();
        }
      };

      return pc;
    },
    [socket, userId, startDurationTimer, showNotice, cleanupCall, logCallToConversation]
  );

  const flushPendingIce = useCallback(async (pc) => {
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        logger.debug('Failed adding queued ICE candidate', err);
      }
    }
  }, []);

  const renegotiateIfNeeded = useCallback(async () => {
    const pc = pcRef.current;
    const meta = callMetaRef.current;
    if (!pc || !socket || !meta.peerSocketId || !meta.callId) return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('webrtc:offer', {
        callId: meta.callId,
        targetSocketId: meta.peerSocketId,
        offer,
      });
    } catch (err) {
      logger.warn('Renegotiation failed', err);
    }
  }, [socket]);

  const emitMediaState = useCallback(
    (overrides = {}) => {
      const meta = callMetaRef.current;
      const next = {
        audioMuted: overrides.audioMuted ?? meta.audioMuted,
        videoOff: overrides.videoOff ?? meta.videoOff,
        screenSharing: overrides.screenSharing ?? meta.screenSharing,
      };
      meta.audioMuted = next.audioMuted;
      meta.videoOff = next.videoOff;
      meta.screenSharing = next.screenSharing;

      if (socket && meta.callId && meta.peerSocketId) {
        socket.emit('call:media-state', {
          callId: meta.callId,
          targetSocketId: meta.peerSocketId,
          ...next,
        });
      }
    },
    [socket]
  );

  const startCall = useCallback(
    async (targetUser, type = 'audio', existingConvId = null) => {
      if (!userId || !socket || !targetUser?._id) {
        showNotice('Real-time connection is not ready yet.');
        return;
      }
      if (targetUser._id === userId) return;
      if (callMetaRef.current.state !== 'idle') {
        showNotice('You are already on a call.');
        return;
      }

      const normalizedType = type === 'video' ? 'video' : 'audio';
      const newCallId = `${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      let convId = existingConvId;
      if (!convId) {
        try {
          const { data } = await createConversation(userId, targetUser._id);
          convId = data?._id || null;
        } catch (err) {
          logger.debug('Could not create conversation before call', err);
        }
      }

      let mediaResult;
      try {
        mediaResult = await acquireMedia(normalizedType);
      } catch (err) {
        showNotice(err.message);
        return;
      }

      localStreamRef.current = mediaResult.stream;
      setLocalStream(mediaResult.stream);
      setIsMuted(mediaResult.audioMuted);
      setIsCameraOff(mediaResult.videoOff);
      setIsScreenSharing(false);
      setIsMinimized(false);
      setPeerMediaState({
        audioMuted: false,
        videoOff: normalizedType !== 'video',
        screenSharing: false,
      });

      callMetaRef.current = {
        callId: newCallId,
        state: 'calling',
        callType: normalizedType,
        peerUser: targetUser,
        peerSocketId: null,
        conversationId: convId,
        role: 'caller',
        connectedAt: null,
        audioMuted: mediaResult.audioMuted,
        videoOff: mediaResult.videoOff,
        screenSharing: false,
      };

      setCallId(newCallId);
      setCallType(normalizedType);
      setPeerUser(targetUser);
      setConversationId(convId);
      setCallState('calling');
      startOutgoingRingback();

      socket.emit('call:initiate', {
        callId: newCallId,
        targetUserId: targetUser._id,
        caller: {
          _id: user._id,
          firstname: user.firstname,
          lastname: user.lastname,
          profilePicture: user.profilePicture,
        },
        callType: normalizedType,
        conversationId: convId,
      });

      ringTimeoutRef.current = setTimeout(() => {
        if (
          callMetaRef.current.callId === newCallId &&
          callMetaRef.current.state === 'calling'
        ) {
          socket.emit('call:cancel', {
            callId: newCallId,
            targetUserId: targetUser._id,
            reason: 'timeout',
          });
          void logCallToConversation({
            convId,
            senderId: userId,
            type: normalizedType,
            status: 'missed',
            duration: 0,
          });
          showNotice(`${targetUser.firstname} didn't answer.`);
          cleanupCall(true);
        }
      }, RING_TIMEOUT_MS);
    },
    [
      userId,
      user,
      socket,
      acquireMedia,
      showNotice,
      cleanupCall,
      logCallToConversation,
    ]
  );

  const acceptCall = useCallback(async () => {
    const meta = callMetaRef.current;
    if (!socket || meta.state !== 'incoming' || !meta.callId) return;

    stopAllTones();

    let mediaResult;
    try {
      mediaResult = await acquireMedia(meta.callType);
    } catch (err) {
      showNotice(err.message);
      socket.emit('call:reject', {
        callId: meta.callId,
        callerSocketId: meta.peerSocketId,
        targetUserId: userId,
        reason: 'declined',
      });
      cleanupCall(false);
      return;
    }

    localStreamRef.current = mediaResult.stream;
    setLocalStream(mediaResult.stream);
    setIsMuted(mediaResult.audioMuted);
    setIsCameraOff(mediaResult.videoOff);
    meta.audioMuted = mediaResult.audioMuted;
    meta.videoOff = mediaResult.videoOff;

    meta.state = 'connecting';
    setCallState('connecting');

    createPeerConnection(meta.callId, meta.peerSocketId, meta.callType);

    socket.emit('call:accept', {
      callId: meta.callId,
      callerSocketId: meta.peerSocketId,
      callerId: meta.peerUser?._id,
      targetUserId: userId,
      callType: meta.callType,
      callee: {
        _id: user._id,
        firstname: user.firstname,
        lastname: user.lastname,
        profilePicture: user.profilePicture,
      },
    });
  }, [socket, userId, user, acquireMedia, showNotice, createPeerConnection, cleanupCall]);

  const rejectCall = useCallback(() => {
    const meta = callMetaRef.current;
    if (!socket || meta.state !== 'incoming' || !meta.callId) return;

    socket.emit('call:reject', {
      callId: meta.callId,
      callerSocketId: meta.peerSocketId,
      targetUserId: userId,
      reason: 'declined',
    });
    cleanupCall(false);
  }, [socket, userId, cleanupCall]);

  const endCall = useCallback(() => {
    const meta = callMetaRef.current;
    if (meta.state === 'idle' || !meta.callId) {
      cleanupCall(false);
      return;
    }

    const duration = meta.connectedAt
      ? Math.max(1, Math.floor((Date.now() - meta.connectedAt) / 1000))
      : 0;

    if (meta.state === 'calling') {
      socket?.emit('call:cancel', {
        callId: meta.callId,
        targetUserId: meta.peerUser?._id,
        reason: 'cancelled',
      });
      if (meta.role === 'caller') {
        void logCallToConversation({
          convId: meta.conversationId,
          senderId: userId,
          type: meta.callType,
          status: 'cancelled',
          duration: 0,
        });
      }
    } else {
      socket?.emit('call:end', {
        callId: meta.callId,
        peerSocketId: meta.peerSocketId,
        peerUserId: meta.peerUser?._id,
      });

      const logSenderId = meta.role === 'caller' ? userId : meta.peerUser?._id || userId;
      void logCallToConversation({
        convId: meta.conversationId,
        senderId: logSenderId,
        type: meta.callType,
        status: duration > 0 ? 'completed' : 'cancelled',
        duration,
      });
    }

    cleanupCall(true);
  }, [socket, userId, cleanupCall, logCallToConversation]);

  const toggleMute = useCallback(async () => {
    const meta = callMetaRef.current;
    if (meta.state === 'idle') return;

    const stream = localStreamRef.current;
    const audioTracks = stream ? stream.getAudioTracks() : [];

    if (audioTracks.length > 0) {
      const nextMuted = !meta.audioMuted;
      audioTracks.forEach((track) => {
        track.enabled = !nextMuted;
      });
      setIsMuted(nextMuted);
      emitMediaState({ audioMuted: nextMuted });
      return;
    }

    // Attempt to acquire mic if previously started listen-only
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const micTrack = micStream.getAudioTracks()[0];
      if (micTrack) {
        const nextLocal = localStreamRef.current || new MediaStream();
        nextLocal.addTrack(micTrack);
        localStreamRef.current = nextLocal;
        setLocalStream(nextLocal);

        if (pcRef.current) {
          const audioSender = pcRef.current
            .getSenders()
            .find((s) => s.track?.kind === 'audio' || s.dtmf);
          if (audioSender) {
            await audioSender.replaceTrack(micTrack);
          } else {
            pcRef.current.addTrack(micTrack, nextLocal);
          }
          await renegotiateIfNeeded();
        }
        setIsMuted(false);
        emitMediaState({ audioMuted: false });
      }
    } catch {
      showNotice('Microphone is unavailable.');
    }
  }, [emitMediaState, renegotiateIfNeeded, showNotice]);

  const toggleCamera = useCallback(async () => {
    const meta = callMetaRef.current;
    if (meta.state === 'idle') return;

    const stream = localStreamRef.current;
    const videoTracks = stream ? stream.getVideoTracks() : [];

    if (videoTracks.length > 0) {
      const nextOff = !meta.videoOff;
      videoTracks.forEach((track) => {
        track.enabled = !nextOff;
      });
      setIsCameraOff(nextOff);
      emitMediaState({ videoOff: nextOff });
      return;
    }

    // Upgrade audio call or start video mid-call
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
      const camTrack = camStream.getVideoTracks()[0];
      if (camTrack) {
        const nextLocal = localStreamRef.current || new MediaStream();
        nextLocal.addTrack(camTrack);
        localStreamRef.current = nextLocal;
        setLocalStream(new MediaStream(nextLocal.getTracks()));

        if (pcRef.current) {
          const videoSender = pcRef.current
            .getSenders()
            .find((s) => s.track?.kind === 'video');
          if (videoSender) {
            await videoSender.replaceTrack(camTrack);
          } else {
            pcRef.current.addTrack(camTrack, nextLocal);
          }
          await renegotiateIfNeeded();
        }

        meta.callType = 'video';
        setCallType('video');
        setIsCameraOff(false);
        emitMediaState({ videoOff: false });
      }
    } catch {
      showNotice('Camera is unavailable or permission denied.');
    }
  }, [emitMediaState, renegotiateIfNeeded, showNotice]);

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setIsScreenSharing(false);

    const camTrack = localStreamRef.current?.getVideoTracks()?.[0] || null;
    const videoSender = pcRef.current
      ?.getSenders()
      .find((s) => s.track?.kind === 'video');

    if (videoSender) {
      await videoSender.replaceTrack(camTrack);
    }

    emitMediaState({
      screenSharing: false,
      videoOff: camTrack ? !camTrack.enabled : true,
    });
  }, [emitMediaState]);

  const toggleScreenShare = useCallback(async () => {
    const meta = callMetaRef.current;
    if (meta.state !== 'connected' && meta.state !== 'connecting') return;

    if (meta.screenSharing) {
      await stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      showNotice('Screen sharing is not supported in this browser.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      screenTrack.onended = () => {
        void stopScreenShare();
      };

      if (pcRef.current) {
        const videoSender = pcRef.current
          .getSenders()
          .find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        } else {
          pcRef.current.addTrack(screenTrack, displayStream);
          await renegotiateIfNeeded();
        }
      }

      setIsScreenSharing(true);
      emitMediaState({ screenSharing: true, videoOff: false });
    } catch (err) {
      if (err.name !== 'AbortError' && err.name !== 'NotAllowedError') {
        showNotice('Could not start screen sharing.');
      }
    }
  }, [stopScreenShare, renegotiateIfNeeded, emitMediaState, showNotice]);

  const toggleMinimize = useCallback(() => {
    setIsMinimized((prev) => !prev);
  }, []);

  // Socket signaling listeners
  useEffect(() => {
    if (!socket || !userId) return;

    const onIncoming = (payload) => {
      if (callMetaRef.current.state !== 'idle') {
        socket.emit('call:reject', {
          callId: payload.callId,
          callerSocketId: payload.callerSocketId,
          targetUserId: userId,
          reason: 'busy',
        });
        return;
      }

      callMetaRef.current = {
        callId: payload.callId,
        state: 'incoming',
        callType: payload.callType === 'video' ? 'video' : 'audio',
        peerUser: payload.caller,
        peerSocketId: payload.callerSocketId,
        conversationId: payload.conversationId || null,
        role: 'callee',
        connectedAt: null,
        audioMuted: false,
        videoOff: payload.callType !== 'video',
        screenSharing: false,
      };

      setCallId(payload.callId);
      setCallType(payload.callType === 'video' ? 'video' : 'audio');
      setPeerUser(payload.caller);
      setConversationId(payload.conversationId || null);
      setPeerMediaState({
        audioMuted: false,
        videoOff: payload.callType !== 'video',
        screenSharing: false,
      });
      setIsMinimized(false);
      setCallState('incoming');
      startIncomingRingtone();
    };

    const onAccepted = async ({ callId: acceptedId, calleeSocketId }) => {
      const meta = callMetaRef.current;
      if (meta.callId !== acceptedId || meta.state !== 'calling') return;

      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
      stopAllTones();

      meta.peerSocketId = calleeSocketId;
      meta.state = 'connecting';
      setCallState('connecting');

      const pc = createPeerConnection(acceptedId, calleeSocketId, meta.callType);

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', {
          callId: acceptedId,
          targetSocketId: calleeSocketId,
          offer,
        });
        emitMediaState();
      } catch (err) {
        logger.error('Failed creating WebRTC offer', err);
        showNotice('Could not establish call connection.');
        cleanupCall(true);
      }
    };

    const onRejected = ({ callId: rejectedId, reason }) => {
      const meta = callMetaRef.current;
      if (meta.callId !== rejectedId) return;

      const status = reason === 'busy' ? 'busy' : 'declined';
      void logCallToConversation({
        convId: meta.conversationId,
        senderId: userId,
        type: meta.callType,
        status,
        duration: 0,
      });

      const name = meta.peerUser?.firstname || 'User';
      showNotice(
        reason === 'busy' ? `${name} is on another call.` : `${name} declined the call.`
      );
      cleanupCall(true);
    };

    const onUnavailable = ({ callId: unavailableId }) => {
      const meta = callMetaRef.current;
      if (meta.callId !== unavailableId) return;

      void logCallToConversation({
        convId: meta.conversationId,
        senderId: userId,
        type: meta.callType,
        status: 'missed',
        duration: 0,
      });

      const name = meta.peerUser?.firstname || 'User';
      showNotice(`${name} is currently offline.`);
      cleanupCall(true);
    };

    const onCancelled = ({ callId: cancelledId }) => {
      const meta = callMetaRef.current;
      if (meta.callId !== cancelledId) return;
      showNotice('Call was cancelled.');
      cleanupCall(false);
    };

    const onHandledElsewhere = ({ callId: handledId }) => {
      if (callMetaRef.current.callId === handledId && callMetaRef.current.state === 'incoming') {
        cleanupCall(false);
      }
    };

    const onEnded = ({ callId: endedId, reason }) => {
      const meta = callMetaRef.current;
      if (meta.callId !== endedId) return;

      if (reason === 'disconnect' && meta.connectedAt) {
        const duration = Math.max(1, Math.floor((Date.now() - meta.connectedAt) / 1000));
        void logCallToConversation({
          convId: meta.conversationId,
          senderId: meta.peerUser?._id || userId,
          type: meta.callType,
          status: 'completed',
          duration,
        });
      }

      showNotice('Call ended.');
      cleanupCall(true);
    };

    const onOffer = async ({ callId: offerCallId, senderSocketId, offer }) => {
      const meta = callMetaRef.current;
      if (meta.callId !== offerCallId) return;

      if (senderSocketId) {
        meta.peerSocketId = senderSocketId;
      }

      const pc =
        pcRef.current ||
        createPeerConnection(offerCallId, senderSocketId || meta.peerSocketId, meta.callType);

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingIce(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', {
          callId: offerCallId,
          targetSocketId: senderSocketId || meta.peerSocketId,
          answer,
        });
        emitMediaState();
      } catch (err) {
        logger.error('Failed handling WebRTC offer', err);
      }
    };

    const onAnswer = async ({ callId: answerCallId, answer }) => {
      const meta = callMetaRef.current;
      if (meta.callId !== answerCallId || !pcRef.current) return;

      try {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        await flushPendingIce(pcRef.current);
      } catch (err) {
        logger.error('Failed handling WebRTC answer', err);
      }
    };

    const onIceCandidate = async ({ callId: iceCallId, candidate }) => {
      if (callMetaRef.current.callId !== iceCallId || !candidate) return;
      if (pcRef.current?.remoteDescription) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          logger.debug('Failed adding ICE candidate', err);
        }
      } else {
        pendingIceRef.current.push(candidate);
      }
    };

    const onMediaState = ({ callId: mediaCallId, audioMuted, videoOff, screenSharing }) => {
      if (callMetaRef.current.callId !== mediaCallId) return;
      setPeerMediaState({ audioMuted, videoOff, screenSharing });
      if (screenSharing || !videoOff) {
        setCallType('video');
        callMetaRef.current.callType = 'video';
      }
    };

    socket.on('call:incoming', onIncoming);
    socket.on('call:accepted', onAccepted);
    socket.on('call:rejected', onRejected);
    socket.on('call:unavailable', onUnavailable);
    socket.on('call:cancelled', onCancelled);
    socket.on('call:handled-elsewhere', onHandledElsewhere);
    socket.on('call:ended', onEnded);
    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice-candidate', onIceCandidate);
    socket.on('call:media-state', onMediaState);

    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:accepted', onAccepted);
      socket.off('call:rejected', onRejected);
      socket.off('call:unavailable', onUnavailable);
      socket.off('call:cancelled', onCancelled);
      socket.off('call:handled-elsewhere', onHandledElsewhere);
      socket.off('call:ended', onEnded);
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice-candidate', onIceCandidate);
      socket.off('call:media-state', onMediaState);
    };
  }, [
    socket,
    userId,
    createPeerConnection,
    flushPendingIce,
    emitMediaState,
    cleanupCall,
    logCallToConversation,
    showNotice,
  ]);

  useEffect(() => {
    return () => {
      cleanupCall(false);
      if (noticeTimeoutRef.current) clearTimeout(noticeTimeoutRef.current);
    };
  }, [cleanupCall]);

  const value = useMemo(
    () => ({
      callState,
      callType,
      peerUser,
      callId,
      conversationId,
      durationSeconds,
      isMuted,
      isCameraOff,
      isScreenSharing,
      isMinimized,
      peerMediaState,
      localStream,
      remoteStream,
      remoteStreamTick,
      callNotice,
      clearCallNotice: () => setCallNotice(''),
      startCall,
      acceptCall,
      rejectCall,
      endCall,
      toggleMute,
      toggleCamera,
      toggleScreenShare,
      toggleMinimize,
      setIsMinimized,
    }),
    [
      callState,
      callType,
      peerUser,
      callId,
      conversationId,
      durationSeconds,
      isMuted,
      isCameraOff,
      isScreenSharing,
      isMinimized,
      peerMediaState,
      localStream,
      remoteStream,
      remoteStreamTick,
      callNotice,
      startCall,
      acceptCall,
      rejectCall,
      endCall,
      toggleMute,
      toggleCamera,
      toggleScreenShare,
      toggleMinimize,
    ]
  );

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
};

export const useCall = () => useContext(CallContext);
