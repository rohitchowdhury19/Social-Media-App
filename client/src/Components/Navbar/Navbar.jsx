import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import { getAllUser } from '../../api/UserRequest';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../api/NotificationRequest';
import { logOut } from '../../actions/AuthAction';
import { useSocket } from '../../context/SocketContext';
import { useMessenger } from '../../context/MessengerContext';
import MessengerPopover from '../Messenger/MessengerPopover';
import ShareModal from '../ShareModal/ShareModal';
import FunstagramLogo from '../../Img/logo.png';
import { createLogger } from '../../utils/logger';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { formatRelativeTime } from '../../utils/formatTime';
import { cn } from '../../utils/clsx';
import { iconCircleClass } from '../../utils/styles';

const logger = createLogger('navbar');

const Navbar = () => {
  const { user } = useSelector((state) => state.authReducer.authData);
  const { socket } = useSocket() || {};
  const { totalUnreadCount = 0 } = useMessenger() || {};
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showMessengerMenu, setShowMessengerMenu] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [shareModalOpened, setShareModalOpened] = useState(false);

  const searchRef = useRef(null);
  const messengerRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [usersRes, notifRes] = await Promise.all([
          getAllUser(),
          getNotifications(user._id),
        ]);
        setUsers(usersRes.data || []);
        setNotifications(notifRes.data || []);
      } catch (err) {
        logger.error('Failed to load navbar data', err);
      }
    };

    if (user?._id) {
      fetchInitialData();
    }
  }, [user?._id]);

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

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setShowSearchResults(false);
      }
      if (messengerRef.current && !messengerRef.current.contains(event.target)) {
        setShowMessengerMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifMenu(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const searchMatches = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];
    return users
      .filter((person) =>
        `${person.firstname} ${person.lastname}`.toLowerCase().includes(trimmed)
      )
      .slice(0, 6);
  }, [query, users]);

  const openProfile = (userId) => {
    setQuery('');
    setShowSearchResults(false);
    setShowProfileMenu(false);
    navigate(`/profile/${userId}`);
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead(user._id);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      logger.error('Failed to mark all notifications read', err);
    }
  };

  const handleNotificationClick = async (notif) => {
    if (!notif.isRead) {
      try {
        await markNotificationRead(notif._id);
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
      } catch (err) {
        logger.error('Failed to mark notification read', err);
      }
    }
    setShowNotifMenu(false);
    if (notif.type === 'message' || notif.type === 'call') {
      navigate('/chat', {
        state: notif.sender?._id ? { openUserId: notif.sender._id } : undefined,
      });
    } else if (notif.sender?._id) {
      navigate(`/profile/${notif.sender._id}`);
    } else {
      navigate('/notifications');
    }
  };

  const handleLogOut = () => {
    setShowProfileMenu(false);
    dispatch(logOut());
  };

  const navTabs = [
    {
      key: 'home',
      label: 'Home',
      to: '/home',
      active: location.pathname === '/home',
      ActiveIcon: HomeRoundedIcon,
      IdleIcon: HomeOutlinedIcon,
    },
    {
      key: 'profile',
      label: 'Profile',
      to: `/profile/${user._id}`,
      active: location.pathname.startsWith('/profile'),
      ActiveIcon: PersonRoundedIcon,
      IdleIcon: PersonOutlineRoundedIcon,
    },
    {
      key: 'chat',
      label: 'Messenger',
      to: '/chat',
      active: location.pathname === '/chat',
      ActiveIcon: ChatBubbleRoundedIcon,
      IdleIcon: ChatBubbleOutlineRoundedIcon,
      badge: totalUnreadCount,
    },
    {
      key: 'notifications',
      label: 'Notifications',
      to: '/notifications',
      active: location.pathname === '/notifications',
      ActiveIcon: NotificationsRoundedIcon,
      IdleIcon: NotificationsNoneRoundedIcon,
      badge: unreadCount,
    },
  ];

  const badgeClass =
    'absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E41E3F] text-white text-[11px] font-bold flex items-center justify-center shadow-sm';

  return (
    <>
      <header className="sticky top-0 z-50 h-14 bg-white shadow-fb border-b border-black/[0.06] px-3 sm:px-4">
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-2">
          {/* Left: Brand Logo + Search */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/home"
              className="w-10 h-10 rounded-full overflow-hidden shrink-0 shadow-sm hover:brightness-105 transition"
              title="Funstagram Home"
            >
              <img
                src={FunstagramLogo}
                alt="Funstagram"
                className="w-full h-full object-cover"
              />
            </Link>

            <div ref={searchRef} className="relative">
              <div className="flex items-center gap-2 bg-fbInput rounded-full px-3 h-10 w-44 sm:w-64 focus-within:bg-white focus-within:ring-2 focus-within:ring-fbBlue/25 focus-within:shadow-fb transition-all">
                <SearchRoundedIcon className="text-fbMuted !text-[20px] shrink-0" />
                <input
                  type="text"
                  placeholder="Search Funstagram"
                  className="bg-transparent border-0 outline-none text-sm text-fbText placeholder:text-fbMuted w-full min-w-0"
                  value={query}
                  onFocus={() => setShowSearchResults(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShowSearchResults(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchMatches.length > 0) {
                      openProfile(searchMatches[0]._id);
                    }
                  }}
                />
              </div>

              {showSearchResults && query.trim() && (
                <div className="absolute left-0 top-[calc(100%+8px)] w-72 bg-white rounded-xl shadow-dropdown border border-black/[0.06] py-2 z-50">
                  {searchMatches.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-fbMuted text-center">
                      No people found matching &ldquo;{query}&rdquo;
                    </div>
                  ) : (
                    searchMatches.map((person) => (
                      <button
                        key={person._id}
                        type="button"
                        onClick={() => openProfile(person._id)}
                        className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-fbInput transition-colors"
                      >
                        <img
                          src={getAvatarUrl(person)}
                          alt={`${person.firstname} ${person.lastname}`}
                          className="w-9 h-9 rounded-full object-cover border border-black/[0.06]"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-semibold text-fbText truncate">
                            {person.firstname} {person.lastname}
                          </span>
                          <span className="text-xs text-fbMuted truncate">
                            {person.worksAt || person.livesin || `@${person.firstname.toLowerCase()}`}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Center: Facebook-style Primary Tabs */}
          <nav className="hidden md:flex items-center h-full gap-1 lg:gap-2">
            {navTabs.map((tab) => {
              const Icon = tab.active ? tab.ActiveIcon : tab.IdleIcon;
              return (
                <Link
                  key={tab.key}
                  to={tab.to}
                  title={tab.label}
                  className={cn(
                    'relative h-full w-20 lg:w-28 flex items-center justify-center transition-colors group',
                    tab.active ? 'text-fbBlue' : 'text-fbMuted hover:bg-fbInput rounded-lg my-1 h-[calc(100%-8px)]'
                  )}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <Icon className="!text-[26px]" />
                    {tab.badge > 0 && (
                      <span className={badgeClass}>{tab.badge > 9 ? '9+' : tab.badge}</span>
                    )}
                  </span>
                  {tab.active && (
                    <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-fbBlue rounded-t-full" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Create, Messenger Popover, Notifications Popover, Account Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShareModalOpened(true)}
              className={iconCircleClass}
              title="Create Post"
              aria-label="Create Post"
            >
              <AddRoundedIcon className="!text-[22px]" />
            </button>

            {/* Messenger Dropdown Popover */}
            <div ref={messengerRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowMessengerMenu((prev) => !prev);
                  setShowNotifMenu(false);
                  setShowProfileMenu(false);
                }}
                className={cn(
                  iconCircleClass,
                  (showMessengerMenu || location.pathname === '/chat') &&
                    'bg-fbBlueLight text-fbBlue'
                )}
                title="Messenger"
                aria-label="Messenger"
              >
                <ChatBubbleRoundedIcon className="!text-[20px]" />
                {totalUnreadCount > 0 && (
                  <span className={badgeClass}>
                    {totalUnreadCount > 9 ? '9+' : totalUnreadCount}
                  </span>
                )}
              </button>

              {showMessengerMenu && (
                <MessengerPopover
                  onClose={() => setShowMessengerMenu(false)}
                  onSelectOnChatPage={(target) => {
                    const targetId = target?.user?._id || target?._id;
                    if (targetId) {
                      navigate('/chat', { state: { openUserId: targetId } });
                    }
                  }}
                />
              )}
            </div>

            {/* Notifications Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifMenu((prev) => !prev);
                  setShowMessengerMenu(false);
                  setShowProfileMenu(false);
                }}
                className={cn(
                  iconCircleClass,
                  (showNotifMenu || location.pathname === '/notifications') &&
                    'bg-fbBlueLight text-fbBlue'
                )}
                title="Notifications"
                aria-label="Notifications"
              >
                <NotificationsRoundedIcon className="!text-[21px]" />
                {unreadCount > 0 && (
                  <span className={badgeClass}>{unreadCount > 9 ? '9+' : unreadCount}</span>
                )}
              </button>

              {showNotifMenu && (
                <div className="absolute right-0 top-[calc(100%+10px)] w-80 sm:w-96 bg-white rounded-xl shadow-dropdown border border-black/[0.06] overflow-hidden z-50">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-fbHover">
                    <h3 className="text-lg font-bold text-fbText">Notifications</h3>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-fbBlue hover:bg-fbBlueLight px-2 py-1 rounded-md transition"
                      >
                        <DoneAllRoundedIcon className="!text-[15px]" />
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-fbInput">
                    {notifications.length === 0 ? (
                      <div className="py-8 px-4 text-center text-sm text-fbMuted">
                        You&apos;re all caught up! No notifications yet.
                      </div>
                    ) : (
                      notifications.slice(0, 6).map((notif) => (
                        <button
                          key={notif._id}
                          type="button"
                          onClick={() => handleNotificationClick(notif)}
                          className={cn(
                            'w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-fbInput transition',
                            !notif.isRead && 'bg-fbBlueLight/40'
                          )}
                        >
                          <img
                            src={getAvatarUrl(notif.sender)}
                            alt=""
                            className="w-11 h-11 rounded-full object-cover shrink-0 border border-black/[0.06]"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-fbText leading-snug line-clamp-2">
                              <span className="font-semibold">
                                {notif.sender?.firstname} {notif.sender?.lastname}
                              </span>{' '}
                              {notif.text}
                            </p>
                            <span
                              className={cn(
                                'text-xs',
                                !notif.isRead ? 'text-fbBlue font-semibold' : 'text-fbMuted'
                              )}
                            >
                              {formatRelativeTime(notif.createdAt)}
                            </span>
                          </div>
                          {!notif.isRead && (
                            <span className="w-2.5 h-2.5 rounded-full bg-fbBlue shrink-0" />
                          )}
                        </button>
                      ))
                    )}
                  </div>

                  <Link
                    to="/notifications"
                    onClick={() => setShowNotifMenu(false)}
                    className="block text-center py-2.5 text-sm font-semibold text-fbBlue hover:bg-fbInput border-t border-fbHover transition"
                  >
                    See all notifications
                  </Link>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu((prev) => !prev);
                  setShowMessengerMenu(false);
                  setShowNotifMenu(false);
                }}
                className="relative flex items-center justify-center rounded-full focus:outline-none group"
                title="Account"
              >
                <img
                  src={getAvatarUrl(user)}
                  alt={`${user.firstname} ${user.lastname}`}
                  className="w-10 h-10 rounded-full object-cover border border-black/10 group-hover:brightness-95 transition"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-fbHover border-2 border-white flex items-center justify-center text-fbText">
                  <KeyboardArrowDownRoundedIcon className="!text-[13px]" />
                </span>
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 top-[calc(100%+10px)] w-72 bg-white rounded-xl shadow-dropdown border border-black/[0.06] p-2 z-50">
                  <button
                    type="button"
                    onClick={() => openProfile(user._id)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-fbInput transition text-left shadow-fb mb-1.5"
                  >
                    <img
                      src={getAvatarUrl(user)}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover border border-black/[0.08]"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-fbText text-sm truncate">
                        {user.firstname} {user.lastname}
                      </div>
                      <div className="text-xs text-fbMuted">See your profile</div>
                    </div>
                  </button>

                  <div className="border-t border-fbHover my-1.5" />

                  <Link
                    to="/home"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-fbInput text-sm font-medium text-fbText transition"
                  >
                    <span className="w-8 h-8 rounded-full bg-fbHover flex items-center justify-center">
                      <HomeRoundedIcon className="!text-[18px] text-fbText" />
                    </span>
                    News Feed
                  </Link>

                  <Link
                    to="/chat"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-fbInput text-sm font-medium text-fbText transition"
                  >
                    <span className="w-8 h-8 rounded-full bg-fbHover flex items-center justify-center">
                      <ChatBubbleRoundedIcon className="!text-[17px] text-fbText" />
                    </span>
                    Messenger
                  </Link>

                  <button
                    type="button"
                    onClick={handleLogOut}
                    className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-fbInput text-sm font-medium text-fbText transition text-left"
                  >
                    <span className="w-8 h-8 rounded-full bg-fbHover flex items-center justify-center">
                      <LogoutRoundedIcon className="!text-[18px] text-fbText" />
                    </span>
                    Log Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white border-t border-fbDivider flex items-center justify-around px-2 shadow-fb-md">
        {navTabs.map((tab) => {
          const Icon = tab.active ? tab.ActiveIcon : tab.IdleIcon;
          return (
            <Link
              key={tab.key}
              to={tab.to}
              className={cn(
                'relative flex flex-col items-center justify-center flex-1 h-full',
                tab.active ? 'text-fbBlue' : 'text-fbMuted'
              )}
            >
              <span className="relative">
                <Icon className="!text-[24px]" />
                {tab.badge > 0 && (
                  <span className={badgeClass}>{tab.badge > 9 ? '9+' : tab.badge}</span>
                )}
              </span>
              {tab.active && (
                <span className="absolute top-0 left-3 right-3 h-[3px] bg-fbBlue rounded-b-full" />
              )}
            </Link>
          );
        })}
      </nav>

      <ShareModal modalOpened={shareModalOpened} setModalOpened={setShareModalOpened} />
    </>
  );
};

export default Navbar;
