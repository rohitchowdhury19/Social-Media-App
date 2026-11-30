import React from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import ProfileCard from '../ProfileCard/ProfileCard';
import TrendCard from '../TrendCard/TrendCard';
import { getAvatarUrl } from '../../utils/mediaUrl';

const ProfileSide = () => {
  const { user } = useSelector((state) => state.authReducer.authData);

  const shortcutClass =
    'flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-fbHover/70 transition text-sm font-semibold text-fbText';

  return (
    <div className="flex flex-col gap-3">
      {/* Facebook-style Left Shortcuts */}
      <div className="flex flex-col gap-0.5">
        <Link to={`/profile/${user._id}`} className={shortcutClass}>
          <img
            src={getAvatarUrl(user)}
            alt={`${user.firstname} ${user.lastname}`}
            className="w-9 h-9 rounded-full object-cover border border-black/[0.08]"
          />
          <span className="truncate">
            {user.firstname} {user.lastname}
          </span>
        </Link>

        <Link to="/home" className={shortcutClass}>
          <span className="w-9 h-9 rounded-full bg-fbBlueLight text-fbBlue flex items-center justify-center shrink-0">
            <HomeRoundedIcon className="!text-[20px]" />
          </span>
          <span>News Feed</span>
        </Link>

        <Link to={`/profile/${user._id}`} className={shortcutClass}>
          <span className="w-9 h-9 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
            <PeopleAltRoundedIcon className="!text-[20px]" />
          </span>
          <span>My Connections ({user.following?.length || 0})</span>
        </Link>

        <Link to="/chat" className={shortcutClass}>
          <span className="w-9 h-9 rounded-full bg-[#E6F7EE] text-[#31A24C] flex items-center justify-center shrink-0">
            <ChatBubbleRoundedIcon className="!text-[19px]" />
          </span>
          <span>Messenger</span>
        </Link>

        <Link to="/notifications" className={shortcutClass}>
          <span className="w-9 h-9 rounded-full bg-[#FFF0F3] text-[#F3425F] flex items-center justify-center shrink-0">
            <NotificationsRoundedIcon className="!text-[20px]" />
          </span>
          <span>Notifications</span>
        </Link>
      </div>

      <div className="border-t border-fbDivider/70 mx-2" />

      <ProfileCard location="homepage" />
      <TrendCard />
    </div>
  );
};

export default ProfileSide;

