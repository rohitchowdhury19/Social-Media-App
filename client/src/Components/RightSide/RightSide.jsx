import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import FollowersCard from '../FollowersCard/FollowersCard';
import ShareModal from '../ShareModal/ShareModal';
import { useSocket } from '../../context/SocketContext';
import { useMessenger } from '../../context/MessengerContext';
import { useCall } from '../../context/CallContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import { cardClass } from '../../utils/styles';

const RightSide = () => {
  const [modalOpened, setModalOpened] = useState(false);
  const { onlineUsers } = useSocket() || {};
  const { allUsers: contacts = [], openFloatingChat } = useMessenger() || {};
  const { startCall } = useCall() || {};

  return (
    <div className="flex flex-col gap-4">
      <FollowersCard />

      {/* Facebook-style Contacts Rail with instant Messenger Chat & Calls */}
      <div className={cn(cardClass, 'p-4 flex flex-col gap-3')}>
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-bold text-fbMuted">Contacts</h3>
          <Link
            to="/chat"
            className="text-xs font-semibold text-fbBlue hover:underline inline-flex items-center gap-1"
          >
            <ChatBubbleOutlineRoundedIcon className="!text-[14px]" />
            Open Messenger
          </Link>
        </div>

        {contacts.length === 0 ? (
          <p className="text-xs text-fbMuted">No contacts available yet.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {contacts.slice(0, 8).map((person) => {
              const isOnline = onlineUsers?.includes(person._id);
              return (
                <div
                  key={person._id}
                  onClick={() => openFloatingChat?.(person)}
                  className="group flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-xl hover:bg-fbInput transition cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <img
                      src={getAvatarUrl(person)}
                      alt={`${person.firstname} ${person.lastname}`}
                      className="w-9 h-9 rounded-full object-cover border border-black/[0.08]"
                    />
                    <span
                      className={cn(
                        'absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white',
                        isOnline ? 'bg-fbOnline' : 'bg-fbSubtle/50'
                      )}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-fbText truncate">
                      {person.firstname} {person.lastname}
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => startCall?.(person, 'audio')}
                      className="w-7 h-7 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                      title={`Call ${person.firstname}`}
                      aria-label={`Audio call ${person.firstname}`}
                    >
                      <CallRoundedIcon className="!text-[16px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall?.(person, 'video')}
                      className="w-7 h-7 rounded-full hover:bg-white text-fbBlue flex items-center justify-center transition cursor-pointer"
                      title={`Video call ${person.firstname}`}
                      aria-label={`Video call ${person.firstname}`}
                    >
                      <VideocamRoundedIcon className="!text-[17px]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ShareModal modalOpened={modalOpened} setModalOpened={setModalOpened} />
    </div>
  );
};

export default RightSide;
