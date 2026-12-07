import React, { useEffect, useState } from 'react';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { getAllUser } from '../../api/UserRequest';
import { useSocket } from '../../context/SocketContext';
import ShareModal from '../ShareModal/ShareModal';
import { getAvatarUrl, getCoverUrl } from '../../utils/mediaUrl';
import { createLogger } from '../../utils/logger';

const logger = createLogger('stories-strip');

const StoriesStrip = () => {
  const { user } = useSelector((state) => state.authReducer.authData);
  const { onlineUsers } = useSocket() || {};
  const [people, setPeople] = useState([]);
  const [shareOpen, setShareOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchPeople = async () => {
      try {
        const { data } = await getAllUser();
        setPeople((data || []).filter((person) => person._id !== user._id).slice(0, 8));
      } catch (err) {
        logger.error('Failed to load stories strip', err);
      }
    };
    fetchPeople();
  }, [user._id]);

  return (
    <>
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {/* Create Post / Story Card */}
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="relative w-28 h-44 rounded-xl overflow-hidden bg-white shadow-fb border border-black/[0.05] shrink-0 group cursor-pointer flex flex-col text-left"
        >
          <div className="h-[72%] w-full overflow-hidden">
            <img
              src={getAvatarUrl(user)}
              alt={`${user.firstname} ${user.lastname}`}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </div>
          <div className="relative flex-1 bg-white flex items-end justify-center pb-2.5 px-2">
            <span className="absolute -top-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-fbBlue border-[3px] border-white text-white flex items-center justify-center shadow-sm">
              <AddRoundedIcon className="!text-[20px]" />
            </span>
            <span className="text-xs font-semibold text-fbText text-center leading-tight">
              Create post
            </span>
          </div>
        </button>

        {/* Friends / People Highlight Cards */}
        {people.map((person) => {
          const isOnline = onlineUsers?.includes(person._id);
          return (
            <button
              key={person._id}
              type="button"
              onClick={() => navigate(`/profile/${person._id}`)}
              className="relative w-28 h-44 rounded-xl overflow-hidden shadow-fb border border-black/[0.06] shrink-0 group cursor-pointer text-left"
            >
              <img
                src={person.coverPicture ? getCoverUrl(person) : getAvatarUrl(person)}
                alt={`${person.firstname} ${person.lastname}`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/20" />

              <div className="absolute top-2.5 left-2.5">
                <div className="relative">
                  <img
                    src={getAvatarUrl(person)}
                    alt=""
                    className="w-9 h-9 rounded-full object-cover border-[3px] border-fbBlue"
                  />
                  {isOnline && (
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-fbOnline border-2 border-white" />
                  )}
                </div>
              </div>

              <span className="absolute bottom-2.5 left-2.5 right-2.5 text-xs font-semibold text-white leading-tight line-clamp-2 drop-shadow">
                {person.firstname} {person.lastname}
              </span>
            </button>
          );
        })}
      </div>

      <ShareModal modalOpened={shareOpen} setModalOpened={setShareOpen} />
    </>
  );
};

export default StoriesStrip;
