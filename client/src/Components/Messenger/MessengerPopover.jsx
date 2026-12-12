import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { useMessenger } from '../../context/MessengerContext';
import { useSocket } from '../../context/SocketContext';
import { useCall } from '../../context/CallContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { formatRelativeTime } from '../../utils/formatTime';
import { cn } from '../../utils/clsx';

const MessengerPopover = ({ onClose, onSelectOnChatPage }) => {
  const location = useLocation();
  const { onlineUsers } = useSocket() || {};
  const { conversations = [], allUsers = [], openFloatingChat, typingMap } =
    useMessenger() || {};
  const { startCall } = useCall() || {};
  const [search, setSearch] = useState('');

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.user?.firstname || ''} ${c.user?.lastname || ''}`.toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const otherPeople = useMemo(() => {
    const existingIds = new Set(conversations.map((c) => c.user?._id));
    const q = search.trim().toLowerCase();
    return allUsers
      .filter((person) => !existingIds.has(person._id))
      .filter((person) =>
        q
          ? `${person.firstname} ${person.lastname}`.toLowerCase().includes(q)
          : true
      )
      .slice(0, 5);
  }, [allUsers, conversations, search]);

  const handleOpenConversation = async (target) => {
    onClose?.();
    if (location.pathname === '/chat' && onSelectOnChatPage) {
      onSelectOnChatPage(target);
      return;
    }
    await openFloatingChat?.(target);
  };

  return (
    <div className="absolute right-0 top-[calc(100%+10px)] w-80 sm:w-96 bg-white rounded-xl shadow-dropdown border border-black/[0.06] overflow-hidden z-50">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2.5 border-b border-fbHover flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-fbText">Chats</h3>
          <Link
            to="/chat"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-xs font-semibold text-fbBlue hover:bg-fbBlueLight px-2.5 py-1 rounded-md transition"
          >
            <span>Open Messenger</span>
            <OpenInNewRoundedIcon className="!text-[14px]" />
          </Link>
        </div>

        <div className="flex items-center gap-2 bg-fbInput rounded-full px-3 py-1.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-fbBlue/20 border border-transparent focus-within:border-fbBlue/30 transition">
          <SearchRoundedIcon className="text-fbMuted !text-[18px]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Messenger"
            className="bg-transparent border-0 outline-none text-sm text-fbText placeholder:text-fbMuted w-full"
          />
        </div>
      </div>

      {/* Conversations & People */}
      <div className="max-h-80 overflow-y-auto p-1.5 flex flex-col gap-0.5">
        {filteredConversations.map((conv) => {
          const peer = conv.user;
          if (!peer) return null;
          const isOnline = onlineUsers?.includes(peer._id);
          const isTyping = Boolean(typingMap?.[conv._id]);
          const hasUnread = (conv.unreadCount || 0) > 0;

          return (
            <div
              key={conv._id}
              onClick={() => handleOpenConversation(conv)}
              className={cn(
                'group w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-fbInput transition cursor-pointer',
                hasUnread && 'bg-fbBlueLight/40 hover:bg-fbBlueLight/60'
              )}
            >
              <div className="relative shrink-0">
                <img
                  src={getAvatarUrl(peer)}
                  alt=""
                  className="w-11 h-11 rounded-full object-cover border border-black/[0.06]"
                />
                {isOnline && (
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-fbOnline border-2 border-white" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'text-sm truncate',
                      hasUnread ? 'font-bold text-fbText' : 'font-semibold text-fbText'
                    )}
                  >
                    {peer.firstname} {peer.lastname}
                  </span>
                  {conv.updatedAt && (
                    <span className="text-[11px] text-fbSubtle shrink-0">
                      {formatRelativeTime(conv.updatedAt)}
                    </span>
                  )}
                </div>
                <p
                  className={cn(
                    'text-xs truncate mt-0.5',
                    isTyping
                      ? 'text-fbBlue font-semibold'
                      : hasUnread
                        ? 'text-fbText font-semibold'
                        : 'text-fbMuted'
                  )}
                >
                  {isTyping ? 'Typing...' : conv.lastMessage || 'Start chatting'}
                </p>
              </div>

              <div
                className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    startCall?.(peer, 'audio', conv._id);
                  }}
                  className="w-7 h-7 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                  title="Audio call"
                >
                  <CallRoundedIcon className="!text-[16px]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    startCall?.(peer, 'video', conv._id);
                  }}
                  className="w-7 h-7 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                  title="Video call"
                >
                  <VideocamRoundedIcon className="!text-[18px]" />
                </button>
              </div>

              {hasUnread && (
                <span className="w-2.5 h-2.5 rounded-full bg-fbBlue shrink-0 group-hover:hidden" />
              )}
            </div>
          );
        })}

        {otherPeople.length > 0 && (
          <>
            <div className="px-2.5 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-fbMuted">
              People
            </div>
            {otherPeople.map((person) => {
              const isOnline = onlineUsers?.includes(person._id);
              return (
                <div
                  key={person._id}
                  onClick={() => handleOpenConversation(person)}
                  className="group w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-fbInput transition cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <img
                      src={getAvatarUrl(person)}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover border border-black/[0.06]"
                    />
                    {isOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-fbOnline border-2 border-white" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-fbText truncate">
                      {person.firstname} {person.lastname}
                    </p>
                    <p className="text-xs text-fbMuted">
                      {isOnline ? 'Active now' : 'Tap to message'}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose?.();
                        startCall?.(person, 'audio');
                      }}
                      className="w-7 h-7 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                      title="Audio call"
                    >
                      <CallRoundedIcon className="!text-[16px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose?.();
                        startCall?.(person, 'video');
                      }}
                      className="w-7 h-7 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                      title="Video call"
                    >
                      <VideocamRoundedIcon className="!text-[18px]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {filteredConversations.length === 0 && otherPeople.length === 0 && (
          <div className="py-8 px-4 text-center text-sm text-fbMuted">
            No chats or people found.
          </div>
        )}
      </div>

      <Link
        to="/chat"
        onClick={onClose}
        className="block text-center py-2.5 text-sm font-semibold text-fbBlue hover:bg-fbInput border-t border-fbHover transition"
      >
        See all in Messenger
      </Link>
    </div>
  );
};

export default MessengerPopover;
