import NotificationModel from "../Models/notificationModel.js";
import UserModel from "../Models/userModel.js";
import { emitToUser } from "../Socket/socket.js";

export const createNotification = async ({ recipientId, senderId, type, postId, conversationId, text }) => {
    if (!recipientId || !senderId || recipientId.toString() === senderId.toString()) {
        return null;
    }

    const notification = await NotificationModel.create({
        recipientId,
        senderId,
        type,
        postId,
        conversationId,
        text
    });

    const populatedNotification = await populateNotification(notification);
    emitToUser(recipientId, 'newNotification', populatedNotification);

    return populatedNotification;
};

export const getNotifications = async (req, res) => {
    if (String(req.params.userId) !== String(req.userId)) {
        return res.status(403).json({ message: 'Access denied to another user notifications.' });
    }
    try {
        const notifications = await NotificationModel.find({ recipientId: req.params.userId }).sort({ createdAt: -1 });
        const populatedNotifications = await Promise.all(notifications.map(populateNotification));
        return res.status(200).json(populatedNotifications);
    } catch (error) {
        return res.status(500).json(error);
    }
};

export const markNotificationAsRead = async (req, res) => {
    try {
        const existing = await NotificationModel.findById(req.params.id);
        if (!existing) {
            return res.status(404).json({ message: 'Notification not found.' });
        }
        if (String(existing.recipientId) !== String(req.userId)) {
            return res.status(403).json({ message: 'Cannot modify another user notification.' });
        }
        existing.isRead = true;
        await existing.save();
        return res.status(200).json(existing);
    } catch (error) {
        return res.status(500).json(error);
    }
};

export const markAllNotificationsAsRead = async (req, res) => {
    if (String(req.params.userId) !== String(req.userId)) {
        return res.status(403).json({ message: 'Cannot modify another user notifications.' });
    }
    try {
        await NotificationModel.updateMany({ recipientId: req.params.userId }, { isRead: true });
        return res.status(200).json("Notifications marked as read.");
    } catch (error) {
        return res.status(500).json(error);
    }
};

const populateNotification = async (notification) => {
    const sender = await UserModel.findById(notification.senderId).select('firstname lastname profilePicture');
    return {
        ...notification.toObject(),
        sender
    };
};
