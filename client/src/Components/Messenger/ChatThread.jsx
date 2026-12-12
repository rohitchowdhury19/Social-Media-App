import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ThumbUpRoundedIcon from '@mui/icons-material/ThumbUpRounded';
import AddPhotoAlternateRoundedIcon from '@mui/icons-material/AddPhotoAlternateRounded';
import SentimentSatisfiedAltRoundedIcon from '@mui/icons-material/SentimentSatisfiedAltRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import {
  createMessage,
  getMessages,
  reactToMessage,
} from '../../api/MessageRequest';
import { useSocket } from '../../context/SocketContext';
import { useMessenger } from '../../context/MessengerContext';
import { uploadChatMedia } from '../../utils/chatMediaUpload';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import { createLogger } from '../../utils/logger';
import MessageBubble from './MessageBubble';
import EmojiPickerPopover from './EmojiPickerPopover';

const logger = createLogger('chat-thread');

const ChatThread = ({
  conversation,
  compact = false,
  onCallAudio,
  onCallVideo,
  onMessagesChange,
  onPreviewMedia,
}) => {
  const { user } = useSelector((state) => state.authReducer.authData);
  const { socket } = useSocket() || {};
  const {
    typingMap,
    markConversationRead,
    emitTypingStart,
    emitTypingStop,
    refreshConversations,
  } = useMessenger() || {};

  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingStopTimerRef = useRef(null);
  const isTypingRef = useRef(false);

  const conversationId = conversation?._id;
  const peerUser = conversation?.user;
  const isPeerTyping = Boolean(typingMap?.[conversationId]);

  useEffect(() => {
    onMessagesChange?.(messages);
  }, [messages, onMessagesChange]);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    let cancelled = false;

    const loadMessages = async () => {
      try {
        const { data } = await getMessages(conversationId);
        if (!cancelled) {
          setMessages(data || []);
          markConversationRead?.(conversationId);
        }
      } catch (err) {
        logger.error('Failed to fetch messages', err);
      }
    };

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [conversationId, markConversationRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isPeerTyping]);

  useEffect(() => {
    if (!socket || !conversationId) return;

    const handleReceiveMessage = (incoming) => {
      if (incoming.conversationId !== conversationId) return;

      setMessages((prev) => {
        if (incoming._id && prev.some((m) => m._id === incoming._id)) {
          return prev;
        }
        return [...prev, incoming];
      });

      if (String(incoming.senderId) !== String(user._id)) {
        markConversationRead?.(conversationId);
      }
    };

    const handleMessagesRead = ({ conversationId: readConvId }) => {
      if (readConvId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) =>
          String(m.senderId) === String(user._id) ? { ...m, isRead: true } : m
        )
      );
    };

    const handleReaction = (updatedMessage) => {
      if (updatedMessage.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) => (m._id === updatedMessage._id ? updatedMessage : m))
      );
    };

    socket.on('receiveMessage', handleReceiveMessage);
    socket.on('messagesRead', handleMessagesRead);
    socket.on('messageReaction', handleReaction);

    return () => {
      socket.off('receiveMessage', handleReceiveMessage);
      socket.off('messagesRead', handleMessagesRead);
      socket.off('messageReaction', handleReaction);
    };
  }, [socket, conversationId, user._id, markConversationRead]);

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
      }
      if (isTypingRef.current && conversationId && peerUser?._id) {
        emitTypingStop?.(conversationId, peerUser._id);
      }
    };
  }, [conversationId, peerUser?._id, emitTypingStop]);

  useEffect(() => {
    return () => {
      if (attachmentPreview) {
        URL.revokeObjectURL(attachmentPreview);
      }
    };
  }, [attachmentPreview]);

  const lastReadOutgoingId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (
        String(m.senderId) === String(user._id) &&
        m.messageType !== 'call' &&
        m.isRead
      ) {
        return m._id;
      }
    }
    return null;
  }, [messages, user._id]);

  const stopTypingNow = () => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (isTypingRef.current && conversationId && peerUser?._id) {
      isTypingRef.current = false;
      emitTypingStop?.(conversationId, peerUser._id);
    }
  };

  const handleTextChange = (e) => {
    const val = e.target.value;
    setNewMessage(val);

    if (!conversationId || !peerUser?._id) return;

    if (val.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        emitTypingStart?.(conversationId, peerUser._id);
      }
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
      }
      typingStopTimerRef.current = setTimeout(() => {
        stopTypingNow();
      }, 1800);
    } else {
      stopTypingNow();
    }
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (attachmentPreview) {
      URL.revokeObjectURL(attachmentPreview);
    }
    setAttachment(file);
    setAttachmentPreview(URL.createObjectURL(file));
    e.target.value = '';
  };

  const clearAttachment = () => {
    if (attachmentPreview) {
      URL.revokeObjectURL(attachmentPreview);
    }
    setAttachment(null);
    setAttachmentPreview('');
  };

  const dispatchMessage = async (overrideText) => {
    if (!conversationId || sending) return;

    const textToSend = (overrideText ?? newMessage).trim();
    if (!textToSend && !attachment) return;

    setSending(true);
    stopTypingNow();
    setShowEmojiPicker(false);

    try {
      let mediaInfo = null;
      if (attachment) {
        mediaInfo = await uploadChatMedia(attachment);
      }

      const payload = {
        conversationId,
        senderId: user._id,
        text: textToSend,
        messageType: mediaInfo ? mediaInfo.mediaType : 'text',
        ...(mediaInfo && {
          mediaUrl: mediaInfo.url,
          mediaFileId: mediaInfo.fileId,
        }),
      };

      const { data } = await createMessage(payload);
      setMessages((prev) => {
        if (data?._id && prev.some((m) => m._id === data._id)) {
          return prev;
        }
        return [...prev, data];
      });

      if (overrideText === undefined) {
        setNewMessage('');
      }
      clearAttachment();
      refreshConversations?.();
    } catch (err) {
      logger.error('Failed to send message', err);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!newMessage.trim() && !attachment) {
      void dispatchMessage('👍');
      return;
    }
    void dispatchMessage();
  };

  const handleReact = async (messageId, emoji) => {
    try {
      const { data } = await reactToMessage(messageId, user._id, emoji);
      setMessages((prev) => prev.map((m) => (m._id === data._id ? data : m)));
    } catch (err) {
      logger.error('Failed to react to message', err);
    }
  };

  const canSendContent = Boolean(newMessage.trim() || attachment);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white relative">
      {/* Messages List */}
      <div
        className={cn(
          'flex-1 overflow-y-auto flex flex-col gap-2 bg-white',
          compact ? 'px-3 py-3' : 'px-4 py-4'
        )}
      >
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-fbMuted px-4 py-6">
            <img
              src={getAvatarUrl(peerUser)}
              alt=""
              className={cn(
                'rounded-full object-cover border border-black/[0.08]',
                compact ? 'w-14 h-14' : 'w-16 h-16'
              )}
            />
            <p className="font-semibold text-fbText mt-2.5 text-sm">
              {peerUser?.firstname} {peerUser?.lastname}
            </p>
            <p className="text-xs mt-1 max-w-[220px]">
              Say hi, share a photo, or start an audio/video call!
            </p>
          </div>
        ) : (
          messages.map((message, idx) => (
            <MessageBubble
              key={message._id || idx}
              message={message}
              isMine={String(message.senderId) === String(user._id)}
              peerUser={peerUser}
              isLastReadOutgoing={message._id === lastReadOutgoingId}
              compact={compact}
              onReact={handleReact}
              onCallAudio={onCallAudio}
              onCallVideo={onCallVideo}
              onPreviewMedia={onPreviewMedia}
            />
          ))
        )}

        {/* Animated Typing Indicator */}
        {isPeerTyping && (
          <div className="flex items-end gap-1.5 self-start">
            {!compact && (
              <img
                src={getAvatarUrl(peerUser)}
                alt=""
                className="w-7 h-7 rounded-full object-cover border border-black/[0.08] shrink-0"
              />
            )}
            <div className="bg-fbHover rounded-2xl rounded-bl-md px-3.5 py-2.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-fbMuted animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-fbMuted animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-fbMuted animate-bounce" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Attachment Preview Bar */}
      {attachment && (
        <div className="px-3 pt-2 border-t border-fbHover bg-fbInput/40 flex items-center gap-2">
          <div className="relative inline-block rounded-xl overflow-hidden border border-black/10 bg-white">
            {attachment.type?.startsWith('video/') ? (
              <video src={attachmentPreview} className="h-14 w-20 object-cover" />
            ) : (
              <img src={attachmentPreview} alt="Attachment" className="h-14 w-14 object-cover" />
            )}
            <button
              type="button"
              onClick={clearAttachment}
              className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
              title="Remove attachment"
            >
              <CloseRoundedIcon className="!text-[13px]" />
            </button>
          </div>
          <span className="text-xs text-fbMuted truncate flex-1">{attachment.name}</span>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className={cn(
          'border-t border-fbHover flex items-center gap-1.5 bg-white relative',
          compact ? 'px-2.5 py-2' : 'px-4 py-3 gap-2'
        )}
      >
        {showEmojiPicker && (
          <div className={cn('absolute bottom-[calc(100%+8px)] z-30', compact ? 'left-2' : 'left-4')}>
            <EmojiPickerPopover
              onSelect={(emoji) => {
                setNewMessage((prev) => prev + emoji);
              }}
            />
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFilePick}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-8 h-8 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer shrink-0"
          title="Attach photo or video"
          aria-label="Attach photo or video"
        >
          <AddPhotoAlternateRoundedIcon className="!text-[20px]" />
        </button>

        <button
          type="button"
          onClick={() => setShowEmojiPicker((prev) => !prev)}
          className={cn(
            'w-8 h-8 rounded-full hover:bg-fbInput text-fbBlue flex items-center justify-center transition cursor-pointer shrink-0',
            showEmojiPicker && 'bg-fbBlueLight'
          )}
          title="Insert emoji"
          aria-label="Insert emoji"
        >
          <SentimentSatisfiedAltRoundedIcon className="!text-[20px]" />
        </button>

        <input
          type="text"
          value={newMessage}
          onChange={handleTextChange}
          placeholder="Aa"
          className={cn(
            'flex-1 min-w-0 bg-fbInput rounded-full text-sm text-fbText placeholder:text-fbMuted border border-transparent focus:bg-white focus:border-fbBlue/30 focus:ring-2 focus:ring-fbBlue/15 outline-none transition',
            compact ? 'px-3 py-1.5 text-[13px]' : 'px-4 py-2.5'
          )}
        />

        <button
          type="submit"
          disabled={sending}
          className={cn(
            'rounded-full flex items-center justify-center transition cursor-pointer shrink-0',
            compact ? 'w-8 h-8' : 'w-10 h-10',
            canSendContent
              ? 'bg-fbBlue hover:bg-fbBlueHover text-white'
              : 'hover:bg-fbBlueLight text-fbBlue'
          )}
          title={canSendContent ? 'Send' : 'Send thumbs up'}
          aria-label={canSendContent ? 'Send message' : 'Send thumbs up'}
        >
          {canSendContent ? (
            <SendRoundedIcon className={compact ? '!text-[17px]' : '!text-[19px]'} />
          ) : (
            <ThumbUpRoundedIcon className={compact ? '!text-[18px]' : '!text-[20px]'} />
          )}
        </button>
      </form>
    </div>
  );
};

export default ChatThread;
