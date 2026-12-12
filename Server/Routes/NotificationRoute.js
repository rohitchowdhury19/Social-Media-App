import express from 'express';
import {
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../Controllers/NotificationController.js';
import authMiddleWare from '../Middleware/authMiddleWare.js';
import { validateParams } from '../Middleware/validate.js';

const router = express.Router();

const userIdParam = validateParams({ userId: 'objectId' });
const notificationIdParam = validateParams({ id: 'objectId' });

router.get('/:userId', userIdParam, authMiddleWare, getNotifications);
router.put('/:id/read', notificationIdParam, authMiddleWare, markNotificationAsRead);
router.put('/:userId/read-all', userIdParam, authMiddleWare, markAllNotificationsAsRead);

export default router;
