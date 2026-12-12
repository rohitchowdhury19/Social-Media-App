import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import OpenInFullRoundedIcon from '@mui/icons-material/OpenInFullRounded';
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useSocket } from '../../context/SocketContext';
import { useMessenger } from '../../context/MessengerContext';
import { useCall } from '../../context/CallContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import ChatThread from './ChatThread';

const FloatingChatWindow = ({ entry, onPreviewMedia }) => {
  const { conversation, minimized, unreadCount = 0 } = entry;
  const peerUser = conversation?.user;
  const { onlineUsers } = useSocket() || {};
  const { typingMap, toggleMinimizeChat, closeFloatingChat } = useMessenger() || {};
  const { startCall } = useCall() || {};
  const navigate = useNavigate();

  if (!conversation?._id || !peerUser) return null;

  const isOnline = onlineUsers?.includes(peerUser._id);
  const isTyping = Boolean(typingMap?.[conversation._id]);

  if (minimized) {
    return (
      <div className="relative group pointer-events-auto">
        <button
          type="button"
          onClick={() => toggleMinimizeChat?.(conversation._id)}
          className="relative w-12 h-12 rounded-full shadow-fb-lg border-2 border-white bg-white hover:scale-105 transition cursor-pointer overflow-visible"
          title={`Open chat with ${peerUser.firstname} ${peerUser.lastname}`}
        >
          <img
            src={getAvatarUrl(peerUser)}
            alt={`${peerUser.firstname} ${peerUser.lastname}`}
            className="w-full h-full rounded-full object-cover"
          />
          {isOnline && (
            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-fbOnline border-2 border-white" />
          )}
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E41E3F] text-white text-[10px] font-bold flex items-center justify-center shadow">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            closeFloatingChat?.(conversation._id);
          }}
          className="opacity-0 group-hover:opacity-100 absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-white text-fbText shadow border border-black/10 flex items-center justify-center transition cursor-pointer"
          title="Close chat"
          aria-label="Close chat"
        >
          <CloseRoundedIcon className="!text-[12px]" />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto w-[320px] sm:w-[336px] h-[440px] bg-white rounded-t-2xl shadow-fb-lg border border-black/[0.08] flex flex-col overflow-hidden">
      {/* Messenger Popup Header */}
      <div className="px-3 py-2 bg-white border-b border-fbHover flex items-center justify-between gap-2 shadow-xs z-10">
        <Link
          to={`/profile/${peerUser._id}`}
          className="flex items-center gap-2.5 min-w-0 group"
        >
          <div className="relative shrink-0">
            <img
              src={getAvatarUrl(peerUser)}
              alt=""
              className="w-9 h-9 rounded-full object-cover border border-black/[0.08]"
            />
            {isOnline && (
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-fbOnline border-2 border-white" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-fbText group-hover:underline truncate leading-tight">
              {peerUser.firstname} {peerUser.lastname}
            </p>
            <p className={cn('text-[11px] leading-tight', isTyping ? 'text-fbBlue font-medium' : 'text-fbMuted')}>
              {isTyping ? 'Typing...' : isOnline ? 'Active now' : 'Offline'}
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => startCall?.(peerUser, 'audio', conversation._id)}
            className="w-7 h-7 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer"
            title="Start audio call"
            aria-label="Start audio call"
          >
            <CallRoundedIcon className="!text-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => startCall?.(peerUser, 'video', conversation._id)}
            className="w-7 h-7 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer"
            title="Start video call"
            aria-label="Start video call"
          >
            <VideocamRoundedIcon className="!text-[20px]" />
          </button>
          <button
            type="button"
            onClick={() => {
              closeFloatingChat?.(conversation._id);
              navigate('/chat', { state: { openUserId: peerUser._id } });
            }}
            className="w-7 h-7 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer"
            title="Open in Messenger"
            aria-label="Open in Messenger"
          >
            <OpenInFullRoundedIcon className="!text-[16px]" />
          </button>
          <button
            type="button"
            onClick={() => toggleMinimizeChat?.(conversation._id)}
            className="w-7 h-7 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer"
            title="Minimize chat"
            aria-label="Minimize chat"
          >
            <RemoveRoundedIcon className="!text-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => closeFloatingChat?.(conversation._id)}
            className="w-7 h-7 rounded-full hover:bg-fbInput text-fbMuted hover:text-fbText flex items-center justify-center transition cursor-pointer"
            title="Close chat"
            aria-label="Close chat"
          >
            <CloseRoundedIcon className="!text-[18px]" />
          </button>
        </div>
      </div>

      {/* Chat Thread */}
      <ChatThread
        conversation={conversation}
        compact
        onCallAudio={() => startCall?.(peerUser, 'audio', conversation._id)}
        onCallVideo={() => startCall?.(peerUser, 'video', conversation._id)}
        onPreviewMedia={onPreviewMedia}
      />
    </div>
  );
};

export default FloatingChatWindow;
