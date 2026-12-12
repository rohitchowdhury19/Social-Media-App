import ConversationModel from '../Models/conversationModel.js';
import MessageModel from '../Models/messageModel.js';
import NotificationModel from '../Models/notificationModel.js';
import { createNotification } from './NotificationController.js';
import { emitToUser } from '../Socket/socket.js';

const formatDurationShort = (totalSeconds = 0) => {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
};

const buildLastMessagePreview = ({ text = '', messageType = 'text', callInfo }) => {
  const trimmed = String(text || '').trim();
  if (messageType === 'call') {
    const callLabel = callInfo?.callType === 'video' ? 'Video call' : 'Audio call';
    const callPrefix = callInfo?.callType === 'video' ? '📹' : '📞';
    if (callInfo?.status === 'completed') {
      return `${callPrefix} ${callLabel} · ${formatDurationShort(callInfo.durationSeconds)}`;
    }
    if (callInfo?.status === 'missed' || callInfo?.status === 'cancelled') {
      return `${callPrefix} Missed ${callInfo?.callType === 'video' ? 'video' : 'audio'} call`;
    }
    if (callInfo?.status === 'declined') {
      return `${callPrefix} Declined ${callInfo?.callType === 'video' ? 'video' : 'audio'} call`;
    }
    if (callInfo?.status === 'busy') {
      return `${callPrefix} Busy ${callInfo?.callType === 'video' ? 'video' : 'audio'} call`;
    }
    return `${callPrefix} ${callLabel}`;
  }
  if (messageType === 'image') {
    return trimmed ? `📷 ${trimmed}` : 'Sent a photo';
  }
  if (messageType === 'video') {
    return trimmed ? `🎥 ${trimmed}` : 'Sent a video';
  }
  return trimmed;
};

export const createMessage = async (req, res) => {
  const {
    conversationId,
    senderId,
    text = '',
    messageType = 'text',
    mediaUrl = '',
    mediaFileId = '',
    callInfo,
  } = req.body;

  const trimmedText = String(text || '').trim();

  if (!conversationId || !senderId) {
    return res.status(400).json({ message: 'conversationId and senderId are required.' });
  }

  if (messageType !== 'call' && !trimmedText && !mediaUrl) {
    return res.status(400).json({ message: 'Message text or media attachment is required.' });
  }

  if (messageType !== 'call' && String(senderId) !== String(req.userId)) {
    return res.status(403).json({ message: 'Cannot send messages on behalf of another user.' });
  }

  try {
    const conversation = await ConversationModel.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const isSenderMember = conversation.members.some(
      (memberId) => String(memberId) === String(senderId)
    );
    const isRequesterMember = conversation.members.some(
      (memberId) => String(memberId) === String(req.userId)
    );
    if (!isSenderMember || !isRequesterMember) {
      return res.status(403).json({ message: 'You are not a member of this conversation.' });
    }

    const lastMessagePreview = buildLastMessagePreview({
      text: trimmedText,
      messageType,
      callInfo,
    });

    const message = await MessageModel.create({
      conversationId,
      senderId,
      text: trimmedText || (messageType === 'call' ? lastMessagePreview : ''),
      messageType,
      mediaUrl,
      mediaFileId,
      ...(callInfo ? { callInfo } : {}),
    });

    await ConversationModel.findByIdAndUpdate(
      conversationId,
      { lastMessage: lastMessagePreview },
      { new: true }
    );

    const receiverId = conversation.members.find(
      (memberId) => String(memberId) !== String(senderId)
    );

    emitToUser(receiverId, 'receiveMessage', message);
    emitToUser(senderId, 'receiveMessage', message);

    if (messageType === 'call') {
      if (callInfo?.status === 'missed' || callInfo?.status === 'cancelled') {
        await createNotification({
          recipientId: receiverId,
          senderId,
          type: 'call',
          conversationId,
          callType: callInfo?.callType || 'audio',
          text: `missed your ${callInfo?.callType === 'video' ? 'video' : 'audio'} call`,
        });
      }
    } else {
      const notifText =
        messageType === 'image'
          ? 'sent you a photo'
          : messageType === 'video'
            ? 'sent you a video'
            : 'sent you a message';

      await createNotification({
        recipientId: receiverId,
        senderId,
        type: 'message',
        conversationId,
        text: notifText,
      });
    }

    res.status(200).json(message);
  } catch (error) {
    res.status(500).json(error);
  }
};

export const getMessages = async (req, res) => {
  try {
    const conversation = await ConversationModel.findById(req.params.conversationId);
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const isMember = conversation.members.some(
      (memberId) => String(memberId) === String(req.userId)
    );
    if (!isMember) {
      return res.status(403).json({ message: 'You are not a member of this conversation.' });
    }

    const messages = await MessageModel.find({
      conversationId: req.params.conversationId,
    }).sort({ createdAt: 1 });
    return res.status(200).json(messages);
  } catch (error) {
    return res.status(500).json(error);
  }
};

export const markMessagesAsRead = async (req, res) => {
  const { conversationId } = req.params;
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ message: 'userId is required.' });
  }

  if (String(userId) !== String(req.userId)) {
    return res.status(403).json({ message: 'Cannot mark messages read for another user.' });
  }

  try {
    const conversation = await ConversationModel.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const isMember = conversation.members.some((m) => String(m) === String(userId));
    if (!isMember) {
      return res.status(403).json({ message: 'You are not a member of this conversation.' });
    }

    const updateResult = await MessageModel.updateMany(
      {
        conversationId,
        senderId: { $ne: userId },
        isRead: false,
      },
      { isRead: true }
    );

    await NotificationModel.updateMany(
      {
        recipientId: userId,
        conversationId,
        type: { $in: ['message', 'call'] },
        isRead: false,
      },
      { isRead: true }
    );

    const peerId = conversation.members.find((m) => String(m) !== String(userId));
    if (peerId && updateResult.modifiedCount > 0) {
      emitToUser(peerId, 'messagesRead', { conversationId, readBy: userId });
    }

    emitToUser(userId, 'notificationsRead', { conversationId });

    return res.status(200).json('Messages marked as read.');
  } catch (error) {
    return res.status(500).json(error);
  }
};

export const reactToMessage = async (req, res) => {
  const { messageId } = req.params;
  const { userId, emoji } = req.body;

  if (!userId || !emoji) {
    return res.status(400).json({ message: 'userId and emoji are required.' });
  }

  if (String(userId) !== String(req.userId)) {
    return res.status(403).json({ message: 'Cannot react to messages as another user.' });
  }

  try {
    const message = await MessageModel.findById(messageId);
    if (!message) {
      return res.status(404).json({ message: 'Message not found.' });
    }

    const conversation = await ConversationModel.findById(message.conversationId);
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const isMember = conversation.members.some((m) => String(m) === String(userId));
    if (!isMember) {
      return res.status(403).json({ message: 'You are not a member of this conversation.' });
    }

    const existingIndex = (message.reactions || []).findIndex(
      (r) => String(r.userId) === String(userId)
    );

    if (existingIndex >= 0) {
      if (message.reactions[existingIndex].emoji === emoji) {
        message.reactions.splice(existingIndex, 1);
      } else {
        message.reactions[existingIndex].emoji = emoji;
      }
    } else {
      message.reactions.push({ userId: String(userId), emoji });
    }

    await message.save();

    for (const memberId of conversation.members) {
      emitToUser(memberId, 'messageReaction', message);
    }

    return res.status(200).json(message);
  } catch (error) {
    return res.status(500).json(error);
  }
};
