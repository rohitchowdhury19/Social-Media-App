import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import { getUser } from '../../api/UserRequest';
import { getAvatarUrl, getCoverUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import { cardClass, secondaryButtonClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('profile-card');

const ProfileCard = ({ location }) => {
  const { user } = useSelector((state) => state.authReducer.authData);
  const posts = useSelector((state) => state.postReducer.posts);
  const params = useParams();
  const profileUserId = params.id || user._id;
  const isOwnProfile = profileUserId === user._id;
  const [profileUser, setProfileUser] = useState(user);

  useEffect(() => {
    const fetchProfileUser = async () => {
      if (isOwnProfile) {
        setProfileUser(user);
        return;
      }

      try {
        const { data } = await getUser(profileUserId);
        setProfileUser(data);
      } catch (err) {
        logger.error('Failed to fetch profile user', err);
      }
    };

    fetchProfileUser();
  }, [profileUserId, isOwnProfile, user]);

  return (
    <div className={cn(cardClass, 'overflow-hidden w-full')}>
      <div className="relative">
        <img
          src={getCoverUrl(profileUser)}
          alt="Cover"
          className="w-full h-24 object-cover"
        />
        <img
          src={getAvatarUrl(profileUser)}
          alt={`${profileUser.firstname} ${profileUser.lastname}`}
          className="w-16 h-16 object-cover rounded-full absolute left-1/2 -translate-x-1/2 -bottom-8 border-[3px] border-white shadow-fb-md"
        />
      </div>

      <div className="pt-10 pb-4 px-4 flex flex-col items-center text-center">
        <Link
          to={`/profile/${profileUserId}`}
          className="font-bold text-base text-fbText hover:underline"
        >
          {profileUser.firstname} {profileUser.lastname}
        </Link>
        <p className="text-xs text-fbMuted mt-0.5 line-clamp-2">
          {profileUser.worksAt || profileUser.livesin || 'Add a bio on your profile'}
        </p>

        <div className="w-full grid grid-cols-2 border-y border-fbHover my-3 py-2.5 text-center">
          <div className="flex flex-col border-r border-fbHover">
            <span className="font-bold text-sm text-fbText">
              {profileUser.followers?.length || 0}
            </span>
            <span className="text-xs text-fbMuted">Followers</span>
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-sm text-fbText">
              {profileUser.following?.length || 0}
            </span>
            <span className="text-xs text-fbMuted">Following</span>
          </div>
        </div>

        {location === 'profilePage' && (
          <div className="text-xs text-fbMuted mb-2">
            <span className="font-semibold text-fbText">
              {posts.filter((post) => post.userId === profileUserId).length}
            </span>{' '}
            Posts
          </div>
        )}

        {location !== 'profilePage' && isOwnProfile && (
          <Link
            to={`/profile/${user._id}`}
            className={cn(secondaryButtonClass, 'w-full py-2 text-sm')}
          >
            View Profile
          </Link>
        )}
      </div>
    </div>
  );
};

export default ProfileCard;
