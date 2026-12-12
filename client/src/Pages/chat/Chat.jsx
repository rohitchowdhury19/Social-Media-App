import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import InfoRoundedIcon from '@mui/icons-material/InfoRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import PhotoLibraryRoundedIcon from '@mui/icons-material/PhotoLibraryRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import { createConversation } from '../../api/MessageRequest';
import { useSocket } from '../../context/SocketContext';
import { useMessenger } from '../../context/MessengerContext';
import { useCall } from '../../context/CallContext';
import ChatThread from '../../Components/Messenger/ChatThread';
import { getAvatarUrl, getMediaUrl } from '../../utils/mediaUrl';
import { formatRelativeTime } from '../../utils/formatTime';
import { cn } from '../../utils/clsx';
import { cardClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('chat');

const Chat = () => {
  const { user } = useSelector((state) => state.authReducer.authData);
  const { onlineUsers } = useSocket() || {};
  const {
    conversations = [],
    allUsers = [],
    typingMap = {},
    refreshConversations,
    setActiveChatPageConvId,
  } = useMessenger() || {};
  const { startCall } = useCall() || {};

  const location = useLocation();
  const targetUserId = location.state?.openUserId;

  const [currentChat, setCurrentChat] = useState(null);
  const [activeMessages, setActiveMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // all | unread
  const [showInfoDrawer, setShowInfoDrawer] = useState(true);
  const [previewMediaUrl, setPreviewMediaUrl] = useState('');

  const handledTargetRef = useRef(null);

  useEffect(() => {
    refreshConversations?.();
  }, [refreshConversations]);

  useEffect(() => {
    if (!targetUserId || handledTargetRef.current === targetUserId) return;

    let cancelled = false;
    const openTarget = async () => {
      handledTargetRef.current = targetUserId;
      const existing = conversations.find((c) => c.user?._id === targetUserId);
      if (existing) {
        if (!cancelled) setCurrentChat(existing);
        return;
      }

      try {
        const { data: created } = await createConversation(user._id, targetUserId);
        if (!cancelled && created) {
          setCurrentChat(created);
          refreshConversations?.();
        }
      } catch (err) {
        logger.error('Failed to open target conversation', err);
      }
    };

    openTarget();
    return () => {
      cancelled = true;
    };
  }, [targetUserId, conversations, user._id, refreshConversations]);

  // Keep currentChat peer info synced with updated conversations
  useEffect(() => {
    if (!currentChat?._id) return;
    const updated = conversations.find((c) => c._id === currentChat._id);
    if (updated && updated.user) {
      setCurrentChat((prev) => (prev ? { ...prev, ...updated } : updated));
    }
  }, [conversations, currentChat?._id]);

  useEffect(() => {
    setActiveChatPageConvId?.(currentChat?._id || null);
    return () => setActiveChatPageConvId?.(null);
  }, [currentChat?._id, setActiveChatPageConvId]);

  const handleSelectConversation = useCallback((conversation) => {
    setCurrentChat(conversation);
  }, []);

  const handleStartConversation = async (receiverId) => {
    try {
      const { data } = await createConversation(user._id, receiverId);
      setCurrentChat(data);
      refreshConversations?.();
    } catch (err) {
      logger.error('Failed to start conversation', err);
    }
  };

  const onlinePeople = useMemo(
    () => allUsers.filter((person) => onlineUsers?.includes(person._id)),
    [allUsers, onlineUsers]
  );

  const usersWithoutConversation = useMemo(() => {
    const conversationUserIds = new Set(conversations.map((c) => c.user?._id));
    return allUsers.filter((person) => !conversationUserIds.has(person._id));
  }, [allUsers, conversations]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filterTab === 'unread' && !(c.unreadCount > 0)) return false;
      if (!q) return true;
      return `${c.user?.firstname || ''} ${c.user?.lastname || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [conversations, searchQuery, filterTab]);

  const filteredNewUsers = useMemo(() => {
    if (filterTab === 'unread') return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return usersWithoutConversation;
    return usersWithoutConversation.filter((person) =>
      `${person.firstname} ${person.lastname}`.toLowerCase().includes(q)
    );
  }, [usersWithoutConversation, searchQuery, filterTab]);

  const sharedMedia = useMemo(
    () =>
      activeMessages.filter(
        (m) => (m.messageType === 'image' || m.messageType === 'video') && m.mediaUrl
      ),
    [activeMessages]
  );

  const callHistory = useMemo(
    () => activeMessages.filter((m) => m.messageType === 'call').slice(-6).reverse(),
    [activeMessages]
  );

  const unreadThreadsCount = useMemo(
    () => conversations.filter((c) => (c.unreadCount || 0) > 0).length,
    [conversations]
  );

  const renderAvatar = (person, size = 'w-12 h-12') => {
    const isOnline = onlineUsers?.includes(person?._id);
    return (
      <div className="relative shrink-0">
        <img
          src={getAvatarUrl(person)}
          alt=""
          className={cn(size, 'rounded-full object-cover border border-black/[0.08]')}
        />
        {isOnline && (
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-fbOnline border-2 border-white" />
        )}
      </div>
    );
  };

  const peerUser = currentChat?.user;
  const isPeerOnline = Boolean(peerUser?._id && onlineUsers?.includes(peerUser._id));
  const isPeerTyping = Boolean(currentChat?._id && typingMap?.[currentChat._id]);

  return (
    <div className="max-w-[1400px] mx-auto px-2 sm:px-4 py-3 sm:py-4 h-[calc(100vh-4rem)] md:h-[calc(100vh-3.75rem)]">
      <div
        className={cn(
          cardClass,
          'h-full overflow-hidden grid grid-cols-1',
          currentChat && showInfoDrawer
            ? 'md:grid-cols-[320px_1fr] xl:grid-cols-[340px_1fr_300px]'
            : 'md:grid-cols-[340px_1fr]'
        )}
      >
        {/* Left Sidebar: Messenger Chats & Active People */}
        <aside
          className={cn(
            'border-r border-fbHover flex flex-col h-full min-h-0 bg-white',
            currentChat ? 'hidden md:flex' : 'flex'
          )}
        >
          <div className="p-4 pb-3 border-b border-fbHover flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-extrabold text-fbText">Chats</h2>
              {onlinePeople.length > 0 && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fbOnline bg-fbOnline/10 px-2.5 py-1 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-fbOnline" />
                  {onlinePeople.length} active
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 bg-fbInput rounded-full px-3.5 py-2 focus-within:ring-2 focus-within:ring-fbBlue/20 focus-within:bg-white border border-transparent focus-within:border-fbBlue/30 transition">
              <SearchRoundedIcon className="text-fbMuted !text-[19px]" />
              <input
                type="text"
                placeholder="Search Messenger"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-0 outline-none text-sm text-fbText placeholder:text-fbMuted w-full"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterTab('all')}
                className={cn(
                  'px-3.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer',
                  filterTab === 'all'
                    ? 'bg-fbBlueLight text-fbBlue'
                    : 'text-fbMuted hover:bg-fbInput'
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('unread')}
                className={cn(
                  'px-3.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer',
                  filterTab === 'unread'
                    ? 'bg-fbBlueLight text-fbBlue'
                    : 'text-fbMuted hover:bg-fbInput'
                )}
              >
                Unread{unreadThreadsCount > 0 ? ` (${unreadThreadsCount})` : ''}
              </button>
            </div>
          </div>

          {/* Active Now Horizontal Strip */}
          {onlinePeople.length > 0 && !searchQuery.trim() && filterTab === 'all' && (
            <div className="px-3 py-2.5 border-b border-fbHover flex items-center gap-3 overflow-x-auto shrink-0">
              {onlinePeople.slice(0, 10).map((person) => (
                <button
                  key={person._id}
                  type="button"
                  onClick={() => handleStartConversation(person._id)}
                  className="flex flex-col items-center gap-1 w-14 shrink-0 group cursor-pointer"
                  title={`Chat with ${person.firstname}`}
                >
                  {renderAvatar(person, 'w-11 h-11')}
                  <span className="text-[11px] font-medium text-fbText truncate w-full text-center group-hover:text-fbBlue">
                    {person.firstname}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Conversations + People List */}
          <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
            {filteredConversations.map((conversation) => {
              const isSelected = currentChat?._id === conversation._id;
              const isTyping = Boolean(typingMap?.[conversation._id]);
              const hasUnread = (conversation.unreadCount || 0) > 0 && !isSelected;

              return (
                <div
                  key={conversation._id}
                  onClick={() => handleSelectConversation(conversation)}
                  className={cn(
                    'group w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition cursor-pointer',
                    isSelected
                      ? 'bg-fbBlueLight'
                      : hasUnread
                        ? 'bg-fbBlueLight/40 hover:bg-fbBlueLight/60'
                        : 'hover:bg-fbInput'
                  )}
                >
                  {renderAvatar(conversation.user)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'text-sm truncate',
                          hasUnread ? 'font-bold text-fbText' : 'font-semibold text-fbText'
                        )}
                      >
                        {conversation.user?.firstname} {conversation.user?.lastname}
                      </span>
                      {conversation.updatedAt && (
                        <span className="text-[11px] text-fbSubtle shrink-0">
                          {formatRelativeTime(conversation.updatedAt)}
                        </span>
                      )}
                    </div>
                    <p
                      className={cn(
                        'text-xs truncate mt-0.5',
                        isTyping
                          ? 'text-fbBlue font-semibold'
                          : isSelected
                            ? 'text-fbBlue font-medium'
                            : hasUnread
                              ? 'text-fbText font-semibold'
                              : 'text-fbMuted'
                      )}
                    >
                      {isTyping ? 'Typing...' : conversation.lastMessage || 'Start chatting'}
                    </p>
                  </div>

                  {hasUnread && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-fbBlue text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {conversation.unreadCount}
                    </span>
                  )}
                </div>
              );
            })}

            {filteredNewUsers.length > 0 && (
              <>
                <div className="px-2.5 pt-3 pb-1 text-xs font-bold uppercase tracking-wider text-fbMuted">
                  People
                </div>
                {filteredNewUsers.map((person) => (
                  <div
                    key={person._id}
                    onClick={() => handleStartConversation(person._id)}
                    className="group w-full flex items-center gap-3 p-2.5 rounded-xl text-left hover:bg-fbInput transition cursor-pointer"
                  >
                    {renderAvatar(person)}
                    <div className="flex-1 min-w-0">
                      <span className="block font-semibold text-sm text-fbText truncate">
                        {person.firstname} {person.lastname}
                      </span>
                      <span className="text-xs text-fbMuted">
                        {onlineUsers?.includes(person._id) ? 'Active now' : 'Tap to message'}
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => startCall?.(person, 'audio')}
                        className="w-8 h-8 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                        title="Audio call"
                      >
                        <CallRoundedIcon className="!text-[18px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startCall?.(person, 'video')}
                        className="w-8 h-8 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                        title="Video call"
                      >
                        <VideocamRoundedIcon className="!text-[20px]" />
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}

            {filteredConversations.length === 0 && filteredNewUsers.length === 0 && (
              <p className="text-sm text-fbMuted text-center py-8 px-4">
                {filterTab === 'unread'
                  ? 'No unread conversations.'
                  : 'No conversations or people match your search.'}
              </p>
            )}
          </div>
        </aside>

        {/* Center Pane: Active Messenger Conversation */}
        <section
          className={cn(
            'flex flex-col h-full min-h-0 bg-white',
            currentChat ? 'flex' : 'hidden md:flex'
          )}
        >
          {currentChat ? (
            <>
              {/* Messenger Chat Header */}
              <div className="px-4 py-3 border-b border-fbHover flex items-center justify-between gap-3 shadow-xs z-10 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setCurrentChat(null)}
                    className="md:hidden w-9 h-9 rounded-full hover:bg-fbInput flex items-center justify-center text-fbText cursor-pointer shrink-0"
                    aria-label="Back to chats"
                  >
                    <ArrowBackRoundedIcon />
                  </button>

                  <Link
                    to={`/profile/${peerUser?._id}`}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    {renderAvatar(peerUser, 'w-10 h-10')}
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[15px] text-fbText group-hover:underline truncate">
                        {peerUser?.firstname} {peerUser?.lastname}
                      </h3>
                      <p
                        className={cn(
                          'text-xs',
                          isPeerTyping ? 'text-fbBlue font-semibold' : 'text-fbMuted'
                        )}
                      >
                        {isPeerTyping
                          ? 'Typing...'
                          : isPeerOnline
                            ? 'Active now'
                            : 'Offline'}
                      </p>
                    </div>
                  </Link>
                </div>

                {/* Call, Video Call & Info Actions */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startCall?.(peerUser, 'audio', currentChat._id)}
                    className="w-9 h-9 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer"
                    title="Start audio call"
                    aria-label="Start audio call"
                  >
                    <CallRoundedIcon className="!text-[21px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startCall?.(peerUser, 'video', currentChat._id)}
                    className="w-9 h-9 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer"
                    title="Start video call"
                    aria-label="Start video call"
                  >
                    <VideocamRoundedIcon className="!text-[23px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInfoDrawer((prev) => !prev)}
                    className={cn(
                      'w-9 h-9 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer',
                      showInfoDrawer && 'bg-fbBlueLight'
                    )}
                    title="Conversation information"
                    aria-label="Conversation information"
                  >
                    <InfoRoundedIcon className="!text-[21px]" />
                  </button>
                </div>
              </div>

              {/* Shared ChatThread */}
              <ChatThread
                conversation={currentChat}
                onCallAudio={() => startCall?.(peerUser, 'audio', currentChat._id)}
                onCallVideo={() => startCall?.(peerUser, 'video', currentChat._id)}
                onMessagesChange={setActiveMessages}
                onPreviewMedia={setPreviewMediaUrl}
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-fbMuted">
              <div className="w-16 h-16 rounded-full bg-fbBlueLight text-fbBlue flex items-center justify-center mb-3">
                <ChatBubbleOutlineRoundedIcon className="!text-[32px]" />
              </div>
              <h3 className="text-lg font-bold text-fbText">Funstagram Messenger</h3>
              <p className="text-sm mt-1 max-w-xs">
                Select a conversation on the left or tap an active friend to chat, share photos, or start an audio or video call.
              </p>
            </div>
          )}
        </section>

        {/* Right Info Drawer (Messenger Details, Shared Media, Recent Calls) */}
        {currentChat && showInfoDrawer && (
          <aside className="hidden xl:flex flex-col h-full min-h-0 border-l border-fbHover bg-white overflow-y-auto p-4 gap-5">
            <div className="flex flex-col items-center text-center pt-2">
              {renderAvatar(peerUser, 'w-20 h-20')}
              <h3 className="text-base font-bold text-fbText mt-3">
                {peerUser?.firstname} {peerUser?.lastname}
              </h3>
              <p className="text-xs text-fbMuted mt-0.5">
                {isPeerOnline ? 'Active now' : 'Offline'}
              </p>
              {(peerUser?.worksAt || peerUser?.livesin) && (
                <p className="text-xs text-fbMuted mt-1 line-clamp-2">
                  {peerUser.worksAt || peerUser.livesin}
                </p>
              )}

              {/* Quick Messenger Actions */}
              <div className="flex items-center justify-center gap-5 mt-4">
                <Link
                  to={`/profile/${peerUser?._id}`}
                  className="flex flex-col items-center gap-1 group"
                >
                  <span className="w-9 h-9 rounded-full bg-fbInput group-hover:bg-fbHover text-fbText flex items-center justify-center transition">
                    <PersonRoundedIcon className="!text-[19px]" />
                  </span>
                  <span className="text-[11px] font-medium text-fbMuted">Profile</span>
                </Link>

                <button
                  type="button"
                  onClick={() => startCall?.(peerUser, 'audio', currentChat._id)}
                  className="flex flex-col items-center gap-1 group cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-full bg-fbInput group-hover:bg-fbBlueLight text-fbBlue flex items-center justify-center transition">
                    <CallRoundedIcon className="!text-[19px]" />
                  </span>
                  <span className="text-[11px] font-medium text-fbMuted">Audio</span>
                </button>

                <button
                  type="button"
                  onClick={() => startCall?.(peerUser, 'video', currentChat._id)}
                  className="flex flex-col items-center gap-1 group cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-full bg-fbInput group-hover:bg-fbBlueLight text-fbBlue flex items-center justify-center transition">
                    <VideocamRoundedIcon className="!text-[20px]" />
                  </span>
                  <span className="text-[11px] font-medium text-fbMuted">Video</span>
                </button>
              </div>
            </div>

            <div className="border-t border-fbHover pt-4">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-fbMuted mb-2.5">
                <PhotoLibraryRoundedIcon className="!text-[16px]" />
                <span>Shared media ({sharedMedia.length})</span>
              </div>
              {sharedMedia.length === 0 ? (
                <p className="text-xs text-fbSubtle">No photos or videos shared yet.</p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {sharedMedia.slice(0, 9).map((item) => {
                    const src = getMediaUrl(item.mediaUrl);
                    return item.messageType === 'video' ? (
                      <video
                        key={item._id}
                        src={src}
                        className="w-full h-20 rounded-lg object-cover bg-black"
                      />
                    ) : (
                      <img
                        key={item._id}
                        src={src}
                        alt=""
                        onClick={() => setPreviewMediaUrl(src)}
                        className="w-full h-20 rounded-lg object-cover cursor-pointer hover:brightness-95 transition border border-black/[0.06]"
                      />
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-fbHover pt-4">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-fbMuted mb-2.5">
                <HistoryRoundedIcon className="!text-[16px]" />
                <span>Recent calls ({callHistory.length})</span>
              </div>
              {callHistory.length === 0 ? (
                <p className="text-xs text-fbSubtle">No calls in this chat yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {callHistory.map((callMsg) => (
                    <div
                      key={callMsg._id}
                      className="flex items-center justify-between text-xs bg-fbInput/60 rounded-xl px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {callMsg.callInfo?.callType === 'video' ? (
                          <VideocamRoundedIcon className="!text-[16px] text-fbBlue shrink-0" />
                        ) : (
                          <CallRoundedIcon className="!text-[15px] text-fbBlue shrink-0" />
                        )}
                        <span className="truncate font-medium text-fbText">
                          {callMsg.text}
                        </span>
                      </div>
                      <span className="text-[10px] text-fbSubtle shrink-0 ml-2">
                        {formatRelativeTime(callMsg.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Media Lightbox Preview */}
      {previewMediaUrl && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewMediaUrl('')}
        >
          <button
            type="button"
            onClick={() => setPreviewMediaUrl('')}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
            aria-label="Close preview"
          >
            <CloseRoundedIcon />
          </button>
          <img
            src={previewMediaUrl}
            alt="Media preview"
            className="max-w-full max-h-[88vh] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

export default Chat;
