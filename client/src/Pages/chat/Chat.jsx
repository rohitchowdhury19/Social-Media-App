import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import { getAllUser } from '../../api/UserRequest';
import {
  createConversation,
  createMessage,
  getConversations,
  getMessages,
  markMessagesRead,
} from '../../api/MessageRequest';
import { useSocket } from '../../context/SocketContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { formatRelativeTime } from '../../utils/formatTime';
import { cn } from '../../utils/clsx';
import { cardClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('chat');

const Chat = () => {
  const { user } = useSelector((state) => state.authReducer.authData);
  const { socket, onlineUsers } = useSocket() || {};
  const location = useLocation();
  const targetUserId = location.state?.openUserId;

  const [conversations, setConversations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [currentChat, setCurrentChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const messagesEndRef = useRef(null);
  const handledTargetRef = useRef(null);

  const refreshConversations = useCallback(async () => {
    try {
      const { data } = await getConversations(user._id);
      setConversations(data || []);
    } catch (err) {
      logger.error('Failed to refresh conversations', err);
    }
  }, [user._id]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [conversationRes, usersRes] = await Promise.all([
          getConversations(user._id),
          getAllUser(),
        ]);

        const convList = conversationRes.data || [];
        setConversations(convList);
        setAllUsers((usersRes.data || []).filter((person) => person._id !== user._id));

        if (targetUserId && handledTargetRef.current !== targetUserId) {
          handledTargetRef.current = targetUserId;
          const existing = convList.find((c) => c.user?._id === targetUserId);
          if (existing) {
            setCurrentChat(existing);
          } else {
            const { data: created } = await createConversation(user._id, targetUserId);
            setCurrentChat(created);
            refreshConversations();
          }
        }
      } catch (err) {
        logger.error('Failed to load chat data', err);
      }
    };

    fetchData();
  }, [user._id, targetUserId, refreshConversations]);

  useEffect(() => {
    if (!currentChat?._id) return;

    const fetchMessages = async () => {
      try {
        const { data } = await getMessages(currentChat._id);
        setMessages(data || []);
        markMessagesRead(currentChat._id, user._id);
      } catch (err) {
        logger.error('Failed to fetch messages', err);
      }
    };

    fetchMessages();
  }, [currentChat?._id, user._id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!socket) return;

    const handleMessage = (message) => {
      if (message.conversationId === currentChat?._id) {
        setMessages((prev) => [...prev, message]);
        markMessagesRead(message.conversationId, user._id);
      }
      refreshConversations();
    };

    socket.on('receiveMessage', handleMessage);
    return () => socket.off('receiveMessage', handleMessage);
  }, [socket, currentChat?._id, user._id, refreshConversations]);

  const usersWithoutConversation = useMemo(() => {
    const conversationUserIds = conversations.map((conversation) => conversation.user?._id);
    return allUsers.filter((person) => !conversationUserIds.includes(person._id));
  }, [allUsers, conversations]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.user?.firstname || ''} ${c.user?.lastname || ''}`.toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  const filteredNewUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return usersWithoutConversation;
    return usersWithoutConversation.filter((person) =>
      `${person.firstname} ${person.lastname}`.toLowerCase().includes(q)
    );
  }, [usersWithoutConversation, searchQuery]);

  const handleStartConversation = async (receiverId) => {
    try {
      const { data } = await createConversation(user._id, receiverId);
      setCurrentChat(data);
      await refreshConversations();
    } catch (err) {
      logger.error('Failed to start conversation', err);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !currentChat?._id) return;

    const messageBody = {
      conversationId: currentChat._id,
      senderId: user._id,
      text: newMessage.trim(),
    };

    try {
      const { data } = await createMessage(messageBody);
      setMessages((prev) => [...prev, data]);
      setNewMessage('');
      refreshConversations();
    } catch (err) {
      logger.error('Failed to send message', err);
    }
  };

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

  return (
    <div className="max-w-[1280px] mx-auto px-2 sm:px-4 py-3 sm:py-4 h-[calc(100vh-4rem)] md:h-[calc(100vh-3.75rem)]">
      <div
        className={cn(
          cardClass,
          'h-full overflow-hidden grid grid-cols-1 md:grid-cols-[340px_1fr]'
        )}
      >
        {/* Left Sidebar: Conversations */}
        <aside
          className={cn(
            'border-r border-fbHover flex flex-col h-full min-h-0',
            currentChat ? 'hidden md:flex' : 'flex'
          )}
        >
          <div className="p-4 border-b border-fbHover flex flex-col gap-3">
            <h2 className="text-2xl font-extrabold text-fbText">Chats</h2>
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
          </div>

          <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
            {filteredConversations.map((conversation) => {
              const isSelected = currentChat?._id === conversation._id;
              return (
                <button
                  key={conversation._id}
                  type="button"
                  onClick={() => setCurrentChat(conversation)}
                  className={cn(
                    'w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition cursor-pointer',
                    isSelected ? 'bg-fbBlueLight' : 'hover:bg-fbInput'
                  )}
                >
                  {renderAvatar(conversation.user)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-fbText truncate">
                        {conversation.user?.firstname} {conversation.user?.lastname}
                      </span>
                    </div>
                    <p
                      className={cn(
                        'text-xs truncate mt-0.5',
                        isSelected ? 'text-fbBlue font-medium' : 'text-fbMuted'
                      )}
                    >
                      {conversation.lastMessage || 'Start chatting'}
                    </p>
                  </div>
                </button>
              );
            })}

            {filteredNewUsers.length > 0 && (
              <>
                <div className="px-2.5 pt-3 pb-1 text-xs font-bold uppercase tracking-wider text-fbMuted">
                  People
                </div>
                {filteredNewUsers.map((person) => (
                  <button
                    key={person._id}
                    type="button"
                    onClick={() => handleStartConversation(person._id)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left hover:bg-fbInput transition cursor-pointer"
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
                  </button>
                ))}
              </>
            )}

            {filteredConversations.length === 0 && filteredNewUsers.length === 0 && (
              <p className="text-sm text-fbMuted text-center py-8 px-4">
                No conversations or people match your search.
              </p>
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat */}
        <section
          className={cn(
            'flex flex-col h-full min-h-0 bg-white',
            currentChat ? 'flex' : 'hidden md:flex'
          )}
        >
          {currentChat ? (
            <>
              {/* Chat Header */}
              <div className="px-4 py-3 border-b border-fbHover flex items-center justify-between gap-3 shadow-sm z-10">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setCurrentChat(null)}
                    className="md:hidden w-9 h-9 rounded-full hover:bg-fbInput flex items-center justify-center text-fbText cursor-pointer"
                    aria-label="Back to chats"
                  >
                    <ArrowBackRoundedIcon />
                  </button>

                  <Link
                    to={`/profile/${currentChat.user?._id}`}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    {renderAvatar(currentChat.user, 'w-10 h-10')}
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[15px] text-fbText group-hover:underline truncate">
                        {currentChat.user?.firstname} {currentChat.user?.lastname}
                      </h3>
                      <p className="text-xs text-fbMuted">
                        {onlineUsers?.includes(currentChat.user?._id)
                          ? 'Active now'
                          : 'Offline'}
                      </p>
                    </div>
                  </Link>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2 bg-white">
                {messages.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center text-fbMuted px-4">
                    {renderAvatar(currentChat.user, 'w-16 h-16')}
                    <p className="font-semibold text-fbText mt-3">
                      {currentChat.user?.firstname} {currentChat.user?.lastname}
                    </p>
                    <p className="text-xs mt-1">
                      Say hi to start your conversation!
                    </p>
                  </div>
                ) : (
                  messages.map((message, idx) => {
                    const isMine = message.senderId === user._id;
                    return (
                      <div
                        key={message._id || idx}
                        className={cn(
                          'flex flex-col max-w-[75%] sm:max-w-[65%]',
                          isMine ? 'self-end items-end' : 'self-start items-start'
                        )}
                      >
                        <div
                          className={cn(
                            'px-3.5 py-2 rounded-2xl text-[14px] leading-snug break-words shadow-xs',
                            isMine
                              ? 'bg-fbBlue text-white rounded-br-md'
                              : 'bg-fbHover text-fbText rounded-bl-md'
                          )}
                        >
                          {message.text}
                        </div>
                        {message.createdAt && (
                          <span className="text-[10px] text-fbSubtle mt-0.5 px-1.5">
                            {formatRelativeTime(message.createdAt)}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="px-4 py-3 border-t border-fbHover flex items-center gap-2 bg-white"
              >
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Aa"
                  className="flex-1 bg-fbInput rounded-full px-4 py-2.5 text-sm text-fbText placeholder:text-fbMuted border border-transparent focus:bg-white focus:border-fbBlue/30 focus:ring-2 focus:ring-fbBlue/15 outline-none transition"
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim()}
                  className="w-10 h-10 rounded-full bg-fbBlue hover:bg-fbBlueHover disabled:bg-fbHover disabled:text-fbSubtle text-white flex items-center justify-center transition cursor-pointer disabled:cursor-default shrink-0"
                  title="Send"
                >
                  <SendRoundedIcon className="!text-[19px]" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-fbMuted">
              <div className="w-16 h-16 rounded-full bg-fbBlueLight text-fbBlue flex items-center justify-center mb-3">
                <ChatBubbleOutlineRoundedIcon className="!text-[32px]" />
              </div>
              <h3 className="text-lg font-bold text-fbText">Your Messages</h3>
              <p className="text-sm mt-1 max-w-xs">
                Select an existing conversation on the left or tap a person to start chatting.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Chat;
