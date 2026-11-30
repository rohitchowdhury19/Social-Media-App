import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { followUser, unFollowUser } from '../../actions/UserAction';
import { useSocket } from '../../context/SocketContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import { buttonClass, secondaryButtonClass } from '../../utils/styles';

const UserFollow = ({ person }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.authReducer.authData);
  const { onlineUsers } = useSocket() || {};
  const [following, setFollowing] = useState((person.followers || []).includes(user._id));
  const isOnline = onlineUsers?.includes(person._id);

  const handleFollow = (e) => {
    e.stopPropagation();
    if (following) {
      dispatch(unFollowUser(person._id, user));
    } else {
      dispatch(followUser(person._id, user));
    }
    setFollowing((prev) => !prev);
  };

  return (
    <div
      onClick={() => navigate(`/profile/${person._id}`)}
      className="flex items-center justify-between gap-2.5 p-1.5 -mx-1.5 rounded-xl hover:bg-fbInput transition cursor-pointer group"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative shrink-0">
          <img
            src={getAvatarUrl(person)}
            alt={`${person.firstname} ${person.lastname}`}
            className="w-10 h-10 rounded-full object-cover border border-black/[0.08]"
          />
          {isOnline && (
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-fbOnline border-2 border-white" />
          )}
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-sm font-semibold text-fbText group-hover:text-fbBlue transition truncate">
            {person.firstname} {person.lastname}
          </span>
          <span className="text-xs text-fbMuted truncate">
            {person.worksAt || person.livesin || `@${person.firstname.toLowerCase()}`}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleFollow}
        className={cn(
          following ? secondaryButtonClass : buttonClass,
          'px-3 py-1.5 text-xs shrink-0'
        )}
      >
        {following ? 'Following' : 'Follow'}
      </button>
    </div>
  );
};

export default UserFollow;
