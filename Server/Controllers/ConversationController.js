import ConversationModel from '../Models/conversationModel.js';
import MessageModel from '../Models/messageModel.js';
import UserModel from '../Models/userModel.js';

export const createConversation = async (req, res) => {
  const { senderId, receiverId } = req.body;

  if (!senderId || !receiverId) {
    return res.status(400).json({ message: 'senderId and receiverId are required.' });
  }

  if (String(senderId) !== String(req.userId)) {
    return res.status(403).json({ message: 'Cannot create conversations for another user.' });
  }

  if (String(senderId) === String(receiverId)) {
    return res.status(400).json({ message: 'Cannot create a conversation with yourself.' });
  }

  try {
    const [senderExists, receiverExists] = await Promise.all([
      UserModel.exists({ _id: senderId }),
      UserModel.exists({ _id: receiverId }),
    ]);

    if (!senderExists || !receiverExists) {
      return res.status(404).json({ message: 'One or both users were not found.' });
    }

    let conversation = await ConversationModel.findOne({
      members: { $all: [senderId, receiverId] },
    });

    if (!conversation) {
      conversation = await ConversationModel.create({ members: [senderId, receiverId] });
    }

    const unreadCount = await MessageModel.countDocuments({
      conversationId: conversation._id.toString(),
      senderId: { $ne: senderId },
      isRead: false,
    });

    return res.status(200).json(await populateConversation(conversation, senderId, unreadCount));
  } catch (error) {
    return res.status(500).json(error);
  }
};

export const getUserConversations = async (req, res) => {
  try {
    const userId = req.params.userId;
    if (String(userId) !== String(req.userId)) {
      return res.status(403).json({ message: 'Access denied to another user conversations.' });
    }

    const conversations = await ConversationModel.find({
      members: { $in: [userId] },
    }).sort({ updatedAt: -1 });

    const conversationIds = conversations.map((c) => c._id.toString());
    const unreadAggregation =
      conversationIds.length > 0
        ? await MessageModel.aggregate([
            {
              $match: {
                conversationId: { $in: conversationIds },
                senderId: { $ne: userId },
                isRead: false,
              },
            },
            {
              $group: {
                _id: '$conversationId',
                count: { $sum: 1 },
              },
            },
          ])
        : [];

    const unreadMap = new Map(unreadAggregation.map((item) => [item._id, item.count]));

    const populatedConversations = await Promise.all(
      conversations.map((conversation) =>
        populateConversation(
          conversation,
          userId,
          unreadMap.get(conversation._id.toString()) || 0
        )
      )
    );

    res.status(200).json(populatedConversations);
  } catch (error) {
    res.status(500).json(error);
  }
};

const populateConversation = async (conversation, currentUserId, unreadCount = 0) => {
  const otherUserId = conversation.members.find((memberId) => memberId !== currentUserId);
  const user = await UserModel.findById(otherUserId).select(
    'firstname lastname profilePicture worksAt livesin'
  );

  return {
    ...conversation.toObject(),
    user,
    unreadCount,
  };
};
