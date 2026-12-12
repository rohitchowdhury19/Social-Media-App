import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import ThumbUpRoundedIcon from '@mui/icons-material/ThumbUpRounded';
import PersonAddRoundedIcon from '@mui/icons-material/PersonAddRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../api/NotificationRequest';
import { useSocket } from '../../context/SocketContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { formatRelativeTime } from '../../utils/formatTime';
import { cn } from '../../utils/clsx';
import { cardClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('notifications');

const Notifications = () => {
  const { user } = useSelector((state) => state.authReducer.authData);
  const { socket } = useSocket() || {};
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const { data } = await getNotifications(user._id);
        setNotifications(data || []);
      } catch (err) {
        logger.error('Failed to load notifications', err);
      }
    };

    fetchNotifications();
  }, [user._id]);

  useEffect(() => {
    if (!socket) return;

    const handleNotification = (notification) => {
      setNotifications((prev) => [notification, ...prev]);
    };

    const handleNotificationsRead = ({ conversationId }) => {
      if (!conversationId) return;
      setNotifications((prev) =>
        prev.map((n) =>
          n.conversationId === conversationId && (n.type === 'message' || n.type === 'call')
            ? { ...n, isRead: true }
            : n
        )
      );
    };

    socket.on('newNotification', handleNotification);
    socket.on('notificationsRead', handleNotificationsRead);
    return () => {
      socket.off('newNotification', handleNotification);
      socket.off('notificationsRead', handleNotificationsRead);
    };
  }, [socket]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, filter]);

  const handleReadAll = async () => {
    try {
      await markAllNotificationsRead(user._id);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      logger.error('Failed to mark all read', err);
    }
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.isRead) {
      try {
        await markNotificationRead(notification._id);
        setNotifications((prev) =>
          prev.map((n) =>
            n._id === notification._id ? { ...n, isRead: true } : n
          )
        );
      } catch (err) {
        logger.error('Failed to mark read', err);
      }
    }

    if (notification.type === 'message' || notification.type === 'call') {
      navigate('/chat', {
        state: notification.sender?._id
          ? { openUserId: notification.sender._id }
          : undefined,
      });
    } else if (notification.sender?._id) {
      navigate(`/profile/${notification.sender._id}`);
    }
  };

  const renderBadgeIcon = (type) => {
    if (type === 'like') {
      return (
        <span className="w-6 h-6 rounded-full bg-fbBlue text-white flex items-center justify-center border-2 border-white shadow-sm">
          <ThumbUpRoundedIcon className="!text-[12px]" />
        </span>
      );
    }
    if (type === 'follow') {
      return (
        <span className="w-6 h-6 rounded-full bg-fbGreen text-white flex items-center justify-center border-2 border-white shadow-sm">
          <PersonAddRoundedIcon className="!text-[12px]" />
        </span>
      );
    }
    if (type === 'call') {
      return (
        <span className="w-6 h-6 rounded-full bg-[#E41E3F] text-white flex items-center justify-center border-2 border-white shadow-sm">
          <CallRoundedIcon className="!text-[12px]" />
        </span>
      );
    }
    return (
      <span className="w-6 h-6 rounded-full bg-[#31A24C] text-white flex items-center justify-center border-2 border-white shadow-sm">
        <ChatBubbleRoundedIcon className="!text-[12px]" />
      </span>
    );
  };

  return (
    <div className="max-w-[680px] mx-auto px-2 sm:px-4 py-4">
      <div className={cn(cardClass, 'p-4 sm:p-5 flex flex-col gap-4')}>
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold text-fbText">Notifications</h1>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleReadAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold text-fbBlue hover:bg-fbBlueLight transition cursor-pointer"
            >
              <DoneAllRoundedIcon className="!text-[18px]" />
              Mark all as read
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={cn(
              'px-4 py-1.5 rounded-full text-sm font-semibold transition cursor-pointer',
              filter === 'all'
                ? 'bg-fbBlueLight text-fbBlue'
                : 'bg-transparent text-fbText hover:bg-fbInput'
            )}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={cn(
              'px-4 py-1.5 rounded-full text-sm font-semibold transition cursor-pointer',
              filter === 'unread'
                ? 'bg-fbBlueLight text-fbBlue'
                : 'bg-transparent text-fbText hover:bg-fbInput'
            )}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {/* Notification List */}
        {visibleNotifications.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center text-fbMuted">
            <div className="w-14 h-14 rounded-full bg-fbInput flex items-center justify-center mb-3">
              <NotificationsNoneRoundedIcon className="!text-[28px]" />
            </div>
            <p className="font-semibold text-fbText">
              {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            </p>
            <p className="text-xs mt-1">
              When people like your posts, follow you, or send messages, they&apos;ll show up here.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {visibleNotifications.map((notification) => (
              <button
                key={notification._id}
                type="button"
                onClick={() => handleNotificationClick(notification)}
                className={cn(
                  'w-full flex items-center gap-3.5 p-3 rounded-xl text-left transition cursor-pointer',
                  notification.isRead
                    ? 'hover:bg-fbInput'
                    : 'bg-fbBlueLight/45 hover:bg-fbBlueLight/70'
                )}
              >
                <div className="relative shrink-0">
                  <img
                    src={getAvatarUrl(notification.sender)}
                    alt=""
                    className="w-14 h-14 rounded-full object-cover border border-black/[0.08]"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5">
                    {renderBadgeIcon(notification.type)}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm text-fbText leading-snug">
                    <span className="font-semibold">
                      {notification.sender?.firstname} {notification.sender?.lastname}
                    </span>{' '}
                    {notification.text}
                  </p>
                  <span
                    className={cn(
                      'text-xs mt-0.5 block',
                      notification.isRead ? 'text-fbMuted' : 'text-fbBlue font-semibold'
                    )}
                  >
                    {formatRelativeTime(notification.createdAt)}
                  </span>
                </div>

                {!notification.isRead && (
                  <span className="w-3 h-3 rounded-full bg-fbBlue shrink-0" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Notifications;
