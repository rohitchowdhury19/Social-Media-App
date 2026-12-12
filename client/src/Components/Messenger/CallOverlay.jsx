import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import CallEndRoundedIcon from '@mui/icons-material/CallEndRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import VideocamOffRoundedIcon from '@mui/icons-material/VideocamOffRounded';
import MicRoundedIcon from '@mui/icons-material/MicRounded';
import MicOffRoundedIcon from '@mui/icons-material/MicOffRounded';
import ScreenShareRoundedIcon from '@mui/icons-material/ScreenShareRounded';
import StopScreenShareRoundedIcon from '@mui/icons-material/StopScreenShareRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import OpenInFullRoundedIcon from '@mui/icons-material/OpenInFullRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useCall } from '../../context/CallContext';
import { useMessenger } from '../../context/MessengerContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';

const formatTimer = (totalSeconds = 0) => {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(rem)}`;
  return `${pad(mins)}:${pad(rem)}`;
};

const CallOverlay = () => {
  const {
    callState,
    callType,
    peerUser,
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
    clearCallNotice,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    toggleMinimize,
    setIsMinimized,
  } = useCall() || {};

  const { openFloatingChat } = useMessenger() || {};
  const location = useLocation();
  const navigate = useNavigate();

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const hasRemoteVideoTrack = Boolean(
    remoteStream &&
      remoteStream.getVideoTracks().length > 0 &&
      (!peerMediaState?.videoOff || peerMediaState?.screenSharing)
  );
  const hasLocalVideoTrack = Boolean(
    localStream && localStream.getVideoTracks().length > 0 && !isCameraOff
  );
  const isVideoMode =
    callType === 'video' || hasRemoteVideoTrack || hasLocalVideoTrack || isScreenSharing;

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, hasLocalVideoTrack, isMinimized, callState]);

  useEffect(() => {
    if (hasRemoteVideoTrack && remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play?.().catch(() => {});
    }
  }, [remoteStream, remoteStreamTick, hasRemoteVideoTrack, isMinimized, callState]);

  useEffect(() => {
    if (!hasRemoteVideoTrack && remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play?.().catch(() => {});
    }
  }, [remoteStream, remoteStreamTick, hasRemoteVideoTrack, isMinimized, callState]);

  const handleOpenChatWhileOnCall = () => {
    setIsMinimized?.(true);
    if (peerUser) {
      if (location.pathname === '/chat') {
        navigate('/chat', { state: { openUserId: peerUser._id } });
      } else {
        openFloatingChat?.(conversationId ? { _id: conversationId, user: peerUser, members: [] } : peerUser);
      }
    }
  };

  const statusText =
    callState === 'calling'
      ? 'Calling...'
      : callState === 'connecting'
        ? 'Connecting...'
        : callState === 'connected'
          ? formatTimer(durationSeconds)
          : '';

  const peerName = peerUser
    ? `${peerUser.firstname} ${peerUser.lastname}`
    : 'Funstagram User';

  return (
    <>
      {/* Non-blocking Call Notice Toast */}
      {callNotice && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[90] bg-[#1C1E21]/95 text-white px-4 py-2.5 rounded-full shadow-fb-lg flex items-center gap-2.5 text-sm font-medium backdrop-blur-md">
          <span>{callNotice}</span>
          <button
            type="button"
            onClick={clearCallNotice}
            className="text-white/70 hover:text-white cursor-pointer"
            aria-label="Dismiss notice"
          >
            <CloseRoundedIcon className="!text-[16px]" />
          </button>
        </div>
      )}

      {/* Hidden remote audio element when video element isn't rendering */}
      {callState !== 'idle' && !hasRemoteVideoTrack && (
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      )}

      {/* Incoming Call Modal */}
      {callState === 'incoming' && (
        <div className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#181A20] text-white p-7 shadow-2xl border border-white/10 flex flex-col items-center text-center">
            <div className="relative mb-5">
              <span className="absolute -inset-3 rounded-full bg-fbBlue/30 animate-ping" />
              <span className="absolute -inset-1.5 rounded-full bg-fbBlue/40 animate-pulse" />
              <img
                src={getAvatarUrl(peerUser)}
                alt={peerName}
                className="relative w-24 h-24 rounded-full object-cover border-4 border-white/20 shadow-lg"
              />
            </div>

            <h3 className="text-xl font-bold tracking-tight">{peerName}</h3>
            <p className="text-sm text-white/70 mt-1 flex items-center gap-1.5">
              {callType === 'video' ? (
                <>
                  <VideocamRoundedIcon className="!text-[18px] text-fbBlue" />
                  Incoming video call...
                </>
              ) : (
                <>
                  <CallRoundedIcon className="!text-[17px] text-fbGreen" />
                  Incoming audio call...
                </>
              )}
            </p>

            <div className="flex items-center justify-center gap-8 mt-8">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={rejectCall}
                  className="w-14 h-14 rounded-full bg-[#E41E3F] hover:bg-[#c81835] text-white flex items-center justify-center shadow-lg transition hover:scale-105 cursor-pointer"
                  aria-label="Decline call"
                >
                  <CallEndRoundedIcon className="!text-[26px]" />
                </button>
                <span className="text-xs text-white/75">Decline</span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={acceptCall}
                  className="w-14 h-14 rounded-full bg-[#31A24C] hover:bg-[#2a8f41] text-white flex items-center justify-center shadow-lg transition hover:scale-105 cursor-pointer"
                  aria-label="Accept call"
                >
                  {callType === 'video' ? (
                    <VideocamRoundedIcon className="!text-[26px]" />
                  ) : (
                    <CallRoundedIcon className="!text-[25px]" />
                  )}
                </button>
                <span className="text-xs text-white/75">Accept</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Minimized Floating Call Widget (bottom-left so it never overlaps MessengerDock) */}
      {(callState === 'calling' ||
        callState === 'connecting' ||
        callState === 'connected') &&
        isMinimized && (
          <div className="fixed bottom-16 md:bottom-4 left-3 sm:left-4 z-[75] w-64 rounded-2xl bg-[#181A20] text-white shadow-2xl border border-white/15 overflow-hidden">
            {hasRemoteVideoTrack ? (
              <div className="relative h-36 bg-black">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30" />
                <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between text-xs">
                  <span className="font-semibold truncate">{peerName}</span>
                  <span className="text-white/80 font-mono">{statusText}</span>
                </div>
              </div>
            ) : (
              <div className="p-3 flex items-center gap-3">
                <img
                  src={getAvatarUrl(peerUser)}
                  alt={peerName}
                  className="w-10 h-10 rounded-full object-cover border border-white/20 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{peerName}</p>
                  <p className="text-xs text-fbOnline font-mono">{statusText}</p>
                </div>
              </div>
            )}

            <div className="px-3 py-2 bg-black/30 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleMute}
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer',
                  isMuted ? 'bg-white text-[#181A20]' : 'bg-white/15 hover:bg-white/25 text-white'
                )}
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? (
                  <MicOffRoundedIcon className="!text-[17px]" />
                ) : (
                  <MicRoundedIcon className="!text-[17px]" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleMinimize}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
                title="Expand call"
              >
                <OpenInFullRoundedIcon className="!text-[16px]" />
              </button>

              <button
                type="button"
                onClick={endCall}
                className="w-8 h-8 rounded-full bg-[#E41E3F] hover:bg-[#c81835] text-white flex items-center justify-center transition cursor-pointer"
                title="End call"
              >
                <CallEndRoundedIcon className="!text-[17px]" />
              </button>
            </div>
          </div>
        )}

      {/* Full Call Stage */}
      {(callState === 'calling' ||
        callState === 'connecting' ||
        callState === 'connected') &&
        !isMinimized && (
          <div className="fixed inset-0 z-[85] bg-[#0F1117] text-white flex flex-col overflow-hidden">
            {/* Ambient blurred avatar background */}
            <img
              src={getAvatarUrl(peerUser)}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-110 pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/25 to-black/75 pointer-events-none" />

            {/* Top Header Bar */}
            <div className="relative z-10 px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={getAvatarUrl(peerUser)}
                  alt={peerName}
                  className="w-10 h-10 rounded-full object-cover border border-white/25 shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold truncate">{peerName}</h2>
                  <div className="flex items-center gap-2 text-xs text-white/75">
                    {callState === 'connected' && (
                      <span className="w-2 h-2 rounded-full bg-[#31A24C]" />
                    )}
                    <span className="font-mono">{statusText}</span>
                    {peerMediaState?.audioMuted && (
                      <span className="inline-flex items-center gap-1 bg-white/15 px-2 py-0.5 rounded-full text-[11px]">
                        <MicOffRoundedIcon className="!text-[12px]" />
                        Muted
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleMinimize}
                className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title="Minimize call"
              >
                <KeyboardArrowDownRoundedIcon className="!text-[18px]" />
                <span className="hidden sm:inline">Minimize</span>
              </button>
            </div>

            {/* Center Video / Audio Stage */}
            <div className="relative z-10 flex-1 flex items-center justify-center p-4 min-h-0">
              {hasRemoteVideoTrack ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full max-w-5xl max-h-full rounded-2xl object-contain bg-black/60 shadow-2xl"
                />
              ) : (
                <div className="flex flex-col items-center text-center">
                  <div className="relative mb-5">
                    {callState !== 'connected' && (
                      <span className="absolute -inset-4 rounded-full bg-fbBlue/30 animate-ping" />
                    )}
                    <img
                      src={getAvatarUrl(peerUser)}
                      alt={peerName}
                      className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-full object-cover border-4 border-white/20 shadow-2xl"
                    />
                  </div>
                  <h3 className="text-2xl font-bold">{peerName}</h3>
                  <p className="text-sm text-white/70 mt-1">
                    {callState === 'connected'
                      ? peerMediaState?.videoOff && isVideoMode
                        ? 'Camera is turned off'
                        : 'Audio connected'
                      : statusText}
                  </p>
                </div>
              )}

              {/* Local Video PiP */}
              {hasLocalVideoTrack && (
                <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 w-28 h-40 sm:w-44 sm:h-32 rounded-2xl overflow-hidden border-2 border-white/30 shadow-2xl bg-black">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={cn(
                      'w-full h-full object-cover',
                      !isScreenSharing && 'scale-x-[-1]'
                    )}
                  />
                  {isMuted && (
                    <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center">
                      <MicOffRoundedIcon className="!text-[14px]" />
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Messenger Call Controls */}
            <div className="relative z-10 pb-6 pt-2 px-4 flex items-center justify-center">
              <div className="bg-[#1E2028]/90 backdrop-blur-md border border-white/10 rounded-full px-4 py-2.5 flex items-center gap-3 sm:gap-4 shadow-2xl">
                <button
                  type="button"
                  onClick={toggleMute}
                  className={cn(
                    'w-12 h-12 rounded-full flex items-center justify-center transition cursor-pointer',
                    isMuted
                      ? 'bg-white text-[#181A20]'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  )}
                  title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                  aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                >
                  {isMuted ? (
                    <MicOffRoundedIcon className="!text-[22px]" />
                  ) : (
                    <MicRoundedIcon className="!text-[22px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleCamera}
                  className={cn(
                    'w-12 h-12 rounded-full flex items-center justify-center transition cursor-pointer',
                    isCameraOff
                      ? 'bg-white text-[#181A20]'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  )}
                  title={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                  aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                >
                  {isCameraOff ? (
                    <VideocamOffRoundedIcon className="!text-[22px]" />
                  ) : (
                    <VideocamRoundedIcon className="!text-[22px]" />
                  )}
                </button>

                {typeof navigator !== 'undefined' && navigator.mediaDevices?.getDisplayMedia && (
                  <button
                    type="button"
                    onClick={toggleScreenShare}
                    disabled={callState !== 'connected' && callState !== 'connecting'}
                    className={cn(
                      'hidden sm:flex w-12 h-12 rounded-full items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-default',
                      isScreenSharing
                        ? 'bg-fbBlue text-white'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    )}
                    title={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
                    aria-label={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
                  >
                    {isScreenSharing ? (
                      <StopScreenShareRoundedIcon className="!text-[22px]" />
                    ) : (
                      <ScreenShareRoundedIcon className="!text-[22px]" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleOpenChatWhileOnCall}
                  className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
                  title="Send message while on call"
                  aria-label="Send message while on call"
                >
                  <ChatBubbleRoundedIcon className="!text-[20px]" />
                </button>

                <button
                  type="button"
                  onClick={endCall}
                  className="w-14 h-12 rounded-full bg-[#E41E3F] hover:bg-[#c81835] text-white flex items-center justify-center transition cursor-pointer shadow-lg"
                  title="End call"
                  aria-label="End call"
                >
                  <CallEndRoundedIcon className="!text-[24px]" />
                </button>
              </div>
            </div>
          </div>
        )}
    </>
  );
};

export default CallOverlay;
