import express from 'express';
import {
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../Controllers/NotificationController.js';
import { validateParams } from '../Middleware/validate.js';

const router = express.Router();

const userIdParam = validateParams({ userId: 'objectId' });
const notificationIdParam = validateParams({ id: 'objectId' });

router.get('/:userId', userIdParam, getNotifications);
router.put('/:id/read', notificationIdParam, markNotificationAsRead);
router.put('/:userId/read-all', userIdParam, markAllNotificationsAsRead);

export default router;
