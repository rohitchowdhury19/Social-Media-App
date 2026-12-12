import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import PersonAddRoundedIcon from '@mui/icons-material/PersonAddRounded';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import CameraAltRoundedIcon from '@mui/icons-material/CameraAltRounded';
import InfoCard from '../../Components/InfoCard/InfoCard';
import PostSide from '../../Components/PostSide/PostSide';
import FollowersCard from '../../Components/FollowersCard/FollowersCard';
import UserFollow from '../../Components/UserFollow/UserFollow';
import ProfileModal from '../../Components/ProfileModal/ProfileModal';
import ShareModal from '../../Components/ShareModal/ShareModal';
import { getAllUser, getUser } from '../../api/UserRequest';
import { followUser, unFollowUser } from '../../actions/UserAction';
import { logOut } from '../../actions/AuthAction';
import { useMessenger } from '../../context/MessengerContext';
import { useCall } from '../../context/CallContext';
import { getAvatarUrl, getCoverUrl, getMediaUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import { buttonClass, cardClass, secondaryButtonClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('profile');

const Profile = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { openFloatingChat } = useMessenger() || {};
  const { startCall } = useCall() || {};

  const { user } = useSelector((state) => state.authReducer.authData);
  const posts = useSelector((state) => state.postReducer.posts);

  const profileUserId = id || user._id;
  const isOwnProfile = profileUserId === user._id;

  const [profileUser, setProfileUser] = useState(user);
  const [allUsers, setAllUsers] = useState([]);
  const [activeTab, setActiveTab] = useState('posts');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const isFollowing = (user.following || []).includes(profileUserId);

  useEffect(() => {
    setActiveTab('posts');
    const fetchProfile = async () => {
      if (isOwnProfile) {
        setProfileUser(user);
      } else {
        try {
          const { data } = await getUser(profileUserId);
          setProfileUser(data);
        } catch (err) {
          logger.error('Failed to fetch profile user', err);
        }
      }
    };
    fetchProfile();
  }, [profileUserId, isOwnProfile, user]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const { data } = await getAllUser();
        setAllUsers((data || []).filter((person) => person._id !== user._id));
      } catch (err) {
        logger.error('Failed to load users', err);
      }
    };
    fetchUsers();
  }, [user._id]);

  const userPosts = useMemo(
    () => posts.filter((post) => post.userId === profileUserId),
    [posts, profileUserId]
  );

  const userPhotos = useMemo(
    () =>
      userPosts.filter(
        (post) => post.image && post.mediaType !== 'video'
      ),
    [userPosts]
  );

  const handleFollowToggle = () => {
    if (isFollowing) {
      dispatch(unFollowUser(profileUserId, user));
    } else {
      dispatch(followUser(profileUserId, user));
    }
  };

  const tabs = [
    { key: 'posts', label: 'Posts' },
    { key: 'about', label: 'About' },
    { key: 'friends', label: 'Friends' },
    { key: 'photos', label: `Photos (${userPhotos.length})` },
  ];

  return (
    <div className="min-h-screen bg-fbBg">
      {/* Facebook Profile Header */}
      <div className="bg-white shadow-fb border-b border-black/[0.06]">
        <div className="max-w-[1096px] mx-auto">
          {/* Cover Photo */}
          <div className="relative h-48 sm:h-72 md:h-80 rounded-b-xl overflow-hidden bg-fbHover">
            <img
              src={getCoverUrl(profileUser)}
              alt="Cover"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />
            {isOwnProfile && (
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="absolute right-4 bottom-4 px-3.5 py-2 rounded-lg bg-white/95 hover:bg-white text-fbText text-sm font-semibold shadow-fb flex items-center gap-2 transition cursor-pointer"
              >
                <CameraAltRoundedIcon className="!text-[18px]" />
                <span className="hidden sm:inline">Edit cover photo</span>
              </button>
            )}
          </div>

          {/* Avatar, Name & Actions */}
          <div className="px-4 sm:px-8 pb-4">
            <div className="flex flex-col md:flex-row items-center md:items-end justify-between gap-4">
              <div className="flex flex-col md:flex-row items-center md:items-end gap-4 text-center md:text-left">
                <div className="relative -mt-16 sm:-mt-20 z-10">
                  <img
                    src={getAvatarUrl(profileUser)}
                    alt={`${profileUser.firstname} ${profileUser.lastname}`}
                    className="w-32 h-32 sm:w-40 sm:h-40 rounded-full object-cover border-4 border-white shadow-profile bg-white"
                  />
                </div>

                <div className="pb-1">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-fbText">
                    {profileUser.firstname} {profileUser.lastname}
                  </h1>
                  <p className="text-sm font-semibold text-fbMuted mt-0.5">
                    {profileUser.followers?.length || 0} followers ·{' '}
                    {profileUser.following?.length || 0} following · {userPosts.length} posts
                  </p>
                  {profileUser.worksAt && (
                    <p className="text-sm text-fbMuted mt-0.5">{profileUser.worksAt}</p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2 pb-1">
                {isOwnProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShareModalOpen(true)}
                      className={cn(buttonClass, 'px-4 py-2 text-sm')}
                    >
                      <AddRoundedIcon className="!text-[19px]" />
                      Add post
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditModalOpen(true)}
                      className={cn(secondaryButtonClass, 'px-4 py-2 text-sm')}
                    >
                      <EditRoundedIcon className="!text-[18px]" />
                      Edit profile
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatch(logOut())}
                      className={cn(secondaryButtonClass, 'px-3.5 py-2 text-sm text-[#E41E3F]')}
                      title="Log Out"
                    >
                      <LogoutRoundedIcon className="!text-[18px]" />
                      <span className="hidden sm:inline">Log out</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFollowToggle}
                      className={cn(
                        isFollowing ? secondaryButtonClass : buttonClass,
                        'px-4 py-2 text-sm'
                      )}
                    >
                      {isFollowing ? (
                        <>
                          <HowToRegRoundedIcon className="!text-[18px]" />
                          Following
                        </>
                      ) : (
                        <>
                          <PersonAddRoundedIcon className="!text-[18px]" />
                          Follow
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (openFloatingChat) {
                          openFloatingChat(profileUser);
                        } else {
                          navigate('/chat', { state: { openUserId: profileUserId } });
                        }
                      }}
                      className={cn(secondaryButtonClass, 'px-4 py-2 text-sm')}
                    >
                      <ChatBubbleRoundedIcon className="!text-[17px]" />
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall?.(profileUser, 'audio')}
                      className={cn(secondaryButtonClass, 'px-3.5 py-2 text-sm text-fbBlue')}
                      title="Audio call"
                      aria-label="Audio call"
                    >
                      <CallRoundedIcon className="!text-[18px]" />
                      <span className="hidden sm:inline">Call</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall?.(profileUser, 'video')}
                      className={cn(secondaryButtonClass, 'px-3.5 py-2 text-sm text-fbBlue')}
                      title="Video call"
                      aria-label="Video call"
                    >
                      <VideocamRoundedIcon className="!text-[20px]" />
                      <span className="hidden sm:inline">Video</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Profile Tabs */}
            <div className="border-t border-fbHover mt-4 pt-1 flex items-center gap-1 overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'relative px-4 py-3 text-sm font-semibold rounded-lg transition whitespace-nowrap cursor-pointer',
                    activeTab === tab.key
                      ? 'text-fbBlue'
                      : 'text-fbMuted hover:bg-fbInput'
                  )}
                >
                  {tab.label}
                  {activeTab === tab.key && (
                    <span className="absolute bottom-0 left-2 right-2 h-[3px] bg-fbBlue rounded-t-full" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Profile Content */}
      <div className="max-w-[1096px] mx-auto px-2 sm:px-4 py-4">
        {activeTab === 'posts' && (
          <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
            <div className="flex flex-col gap-4 lg:sticky lg:top-[4.5rem]">
              <InfoCard />

              {/* Photos Preview Card */}
              <div className={cn(cardClass, 'p-4 flex flex-col gap-3')}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-fbText">Photos</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('photos')}
                    className="text-sm font-semibold text-fbBlue hover:bg-fbBlueLight px-2.5 py-1 rounded-md transition cursor-pointer"
                  >
                    See all photos
                  </button>
                </div>

                {userPhotos.length === 0 ? (
                  <p className="text-sm text-fbMuted">No photos posted yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl overflow-hidden">
                    {userPhotos.slice(0, 6).map((photo) => (
                      <img
                        key={photo._id}
                        src={getMediaUrl(photo.image)}
                        alt=""
                        onClick={() => setActiveTab('photos')}
                        className="w-full h-24 object-cover cursor-pointer hover:brightness-95 transition"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="hidden lg:block">
                <FollowersCard />
              </div>
            </div>

            <div className="min-w-0">
              <PostSide />
            </div>
          </div>
        )}

        {activeTab === 'about' && (
          <div className="max-w-[680px] mx-auto">
            <InfoCard />
          </div>
        )}

        {activeTab === 'friends' && (
          <div className={cn(cardClass, 'p-5')}>
            <h3 className="text-lg font-bold text-fbText mb-4">
              People ({allUsers.length})
            </h3>
            {allUsers.length === 0 ? (
              <p className="text-sm text-fbMuted">No other users found.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {allUsers.map((person) => (
                  <div
                    key={person._id}
                    className="border border-fbHover rounded-xl p-3 bg-white"
                  >
                    <UserFollow person={person} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'photos' && (
          <div className={cn(cardClass, 'p-5')}>
            <h3 className="text-lg font-bold text-fbText mb-4">
              Photos ({userPhotos.length})
            </h3>
            {userPhotos.length === 0 ? (
              <p className="text-sm text-fbMuted">No photos shared yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {userPhotos.map((photo) => (
                  <div
                    key={photo._id}
                    className="aspect-square rounded-xl overflow-hidden border border-black/[0.06] bg-fbInput"
                  >
                    <img
                      src={getMediaUrl(photo.image)}
                      alt={photo.desc || 'User photo'}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {isOwnProfile && (
        <>
          <ProfileModal
            modalOpened={editModalOpen}
            setModalOpened={setEditModalOpen}
            data={user}
          />
          <ShareModal
            modalOpened={shareModalOpen}
            setModalOpened={setShareModalOpen}
          />
        </>
      )}
    </div>
  );
};

export default Profile;
