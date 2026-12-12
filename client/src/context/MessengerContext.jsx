import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getAllUser } from '../api/UserRequest';
import {
  createConversation,
  getConversations,
  markMessagesRead,
} from '../api/MessageRequest';
import { useSocket } from './SocketContext';
import { createLogger } from '../utils/logger';

const logger = createLogger('messenger-context');
const MessengerContext = createContext(null);

const MAX_OPEN_WINDOWS = 3;

export const MessengerProvider = ({ user, children }) => {
  const { socket } = useSocket() || {};
  const userId = user?._id;

  const [conversations, setConversations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [openChats, setOpenChats] = useState([]);
  const [typingMap, setTypingMap] = useState({});
  const [activeChatPageConvId, setActiveChatPageConvId] = useState(null);

  const typingTimersRef = useRef(new Map());
  const activeChatPageConvIdRef = useRef(null);

  useEffect(() => {
    activeChatPageConvIdRef.current = activeChatPageConvId;
  }, [activeChatPageConvId]);

  const refreshConversations = useCallback(async () => {
    if (!userId) return [];
    try {
      const { data } = await getConversations(userId);
      const list = data || [];
      setConversations(list);
      return list;
    } catch (err) {
      logger.error('Failed to refresh conversations', err);
      return [];
    }
  }, [userId]);

  const refreshUsers = useCallback(async () => {
    if (!userId) return [];
    try {
      const { data } = await getAllUser();
      const list = (data || []).filter((person) => person._id !== userId);
      setAllUsers(list);
      return list;
    } catch (err) {
      logger.error('Failed to fetch users for messenger', err);
      return [];
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setConversations([]);
      setAllUsers([]);
      setOpenChats([]);
      setTypingMap({});
      return;
    }

    refreshConversations();
    refreshUsers();
  }, [userId, refreshConversations, refreshUsers]);

  const markConversationRead = useCallback(
    async (conversationId) => {
      if (!userId || !conversationId) return;

      setConversations((prev) =>
        prev.map((c) => (c._id === conversationId ? { ...c, unreadCount: 0 } : c))
      );
      setOpenChats((prev) =>
        prev.map((entry) =>
          entry.conversation?._id === conversationId
            ? {
                ...entry,
                unreadCount: 0,
                conversation: { ...entry.conversation, unreadCount: 0 },
              }
            : entry
        )
      );

      try {
        await markMessagesRead(conversationId, userId);
      } catch (err) {
        logger.debug('Failed to mark conversation read', err);
      }
    },
    [userId]
  );

  const openFloatingChat = useCallback(
    async (target) => {
      if (!userId || !target) return null;

      let conv = null;

      if (target.members && target._id) {
        conv = target;
      } else {
        const targetPersonId = target._id || target;
        const existing = conversations.find((c) => c.user?._id === targetPersonId);
        if (existing) {
          conv = existing;
        } else {
          try {
            const { data } = await createConversation(userId, targetPersonId);
            conv = data;
            await refreshConversations();
          } catch (err) {
            logger.error('Failed to open conversation', err);
            return null;
          }
        }
      }

      if (!conv?._id) return null;

      setOpenChats((prev) => {
        const existingIndex = prev.findIndex((item) => item.conversation._id === conv._id);
        if (existingIndex >= 0) {
          const updated = [...prev];
          updated[existingIndex] = {
            ...updated[existingIndex],
            conversation: { ...updated[existingIndex].conversation, ...conv, unreadCount: 0 },
            minimized: false,
            unreadCount: 0,
          };
          return updated;
        }

        const next = [
          ...prev,
          { conversation: { ...conv, unreadCount: 0 }, minimized: false, unreadCount: 0 },
        ];

        // Keep at most MAX_OPEN_WINDOWS expanded; minimize oldest expanded window if needed
        let expandedCount = next.filter((item) => !item.minimized).length;
        if (expandedCount > MAX_OPEN_WINDOWS) {
          for (let i = 0; i < next.length - 1 && expandedCount > MAX_OPEN_WINDOWS; i += 1) {
            if (!next[i].minimized) {
              next[i] = { ...next[i], minimized: true };
              expandedCount -= 1;
            }
          }
        }
        return next;
      });

      markConversationRead(conv._id);
      return conv;
    },
    [userId, conversations, refreshConversations, markConversationRead]
  );

  const closeFloatingChat = useCallback((conversationId) => {
    setOpenChats((prev) => prev.filter((item) => item.conversation._id !== conversationId));
  }, []);

  const toggleMinimizeChat = useCallback(
    (conversationId) => {
      let willExpand = false;
      setOpenChats((prev) =>
        prev.map((item) => {
          if (item.conversation._id !== conversationId) return item;
          willExpand = item.minimized;
          return {
            ...item,
            minimized: !item.minimized,
            unreadCount: item.minimized ? 0 : item.unreadCount,
          };
        })
      );
      if (willExpand) {
        markConversationRead(conversationId);
      }
    },
    [markConversationRead]
  );

  const emitTypingStart = useCallback(
    (conversationId, receiverId) => {
      if (!socket || !userId || !conversationId || !receiverId) return;
      socket.emit('typing:start', { conversationId, senderId: userId, receiverId });
    },
    [socket, userId]
  );

  const emitTypingStop = useCallback(
    (conversationId, receiverId) => {
      if (!socket || !userId || !conversationId || !receiverId) return;
      socket.emit('typing:stop', { conversationId, senderId: userId, receiverId });
    },
    [socket, userId]
  );

  useEffect(() => {
    if (!socket || !userId) return;

    const handleReceiveMessage = async (message) => {
      const updatedList = await refreshConversations();

      const isFromOther = String(message.senderId) !== String(userId);
      const isOpenOnChatPage = activeChatPageConvIdRef.current === message.conversationId;

      if (isFromOther && !isOpenOnChatPage) {
        const matchedConv = updatedList.find((c) => c._id === message.conversationId);
        setOpenChats((prev) => {
          const idx = prev.findIndex((item) => item.conversation._id === message.conversationId);
          if (idx >= 0) {
            const target = prev[idx];
            if (!target.minimized) {
              markConversationRead(message.conversationId);
              return prev;
            }
            const next = [...prev];
            next[idx] = {
              ...target,
              unreadCount: (target.unreadCount || 0) + 1,
            };
            return next;
          }

          if (matchedConv && message.messageType !== 'call') {
            // Auto-dock a minimized Messenger chat head when receiving a new message while browsing
            return [
              ...prev,
              {
                conversation: matchedConv,
                minimized: true,
                unreadCount: 1,
              },
            ];
          }
          return prev;
        });
      }

      // Clear typing indicator once a message arrives from that user
      setTypingMap((prev) => {
        if (!prev[message.conversationId]) return prev;
        const next = { ...prev };
        delete next[message.conversationId];
        return next;
      });
    };

    const handleTypingStart = ({ conversationId, senderId }) => {
      if (!conversationId || String(senderId) === String(userId)) return;
      setTypingMap((prev) => ({ ...prev, [conversationId]: true }));

      const existingTimer = typingTimersRef.current.get(conversationId);
      if (existingTimer) clearTimeout(existingTimer);

      const timer = setTimeout(() => {
        setTypingMap((prev) => {
          const next = { ...prev };
          delete next[conversationId];
          return next;
        });
        typingTimersRef.current.delete(conversationId);
      }, 4500);

      typingTimersRef.current.set(conversationId, timer);
    };

    const handleTypingStop = ({ conversationId }) => {
      if (!conversationId) return;
      const existingTimer = typingTimersRef.current.get(conversationId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        typingTimersRef.current.delete(conversationId);
      }
      setTypingMap((prev) => {
        if (!prev[conversationId]) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
    };

    const handleMessagesRead = ({ conversationId }) => {
      setConversations((prev) =>
        prev.map((c) => (c._id === conversationId ? { ...c, unreadCount: 0 } : c))
      );
    };

    socket.on('receiveMessage', handleReceiveMessage);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    socket.on('messagesRead', handleMessagesRead);

    const timersMap = typingTimersRef.current;

    return () => {
      socket.off('receiveMessage', handleReceiveMessage);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
      socket.off('messagesRead', handleMessagesRead);
      for (const timer of timersMap.values()) {
        clearTimeout(timer);
      }
      timersMap.clear();
    };
  }, [socket, userId, refreshConversations, markConversationRead]);

  const totalUnreadCount = useMemo(
    () => conversations.reduce((sum, conv) => sum + (conv.unreadCount || 0), 0),
    [conversations]
  );

  const value = useMemo(
    () => ({
      conversations,
      setConversations,
      refreshConversations,
      allUsers,
      openChats,
      openFloatingChat,
      closeFloatingChat,
      toggleMinimizeChat,
      typingMap,
      emitTypingStart,
      emitTypingStop,
      markConversationRead,
      totalUnreadCount,
      activeChatPageConvId,
      setActiveChatPageConvId,
    }),
    [
      conversations,
      refreshConversations,
      allUsers,
      openChats,
      openFloatingChat,
      closeFloatingChat,
      toggleMinimizeChat,
      typingMap,
      emitTypingStart,
      emitTypingStop,
      markConversationRead,
      totalUnreadCount,
      activeChatPageConvId,
    ]
  );

  return <MessengerContext.Provider value={value}>{children}</MessengerContext.Provider>;
};

export const useMessenger = () => useContext(MessengerContext);
