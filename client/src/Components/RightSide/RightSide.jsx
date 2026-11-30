import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import FollowersCard from '../FollowersCard/FollowersCard';
import ShareModal from '../ShareModal/ShareModal';
import { getAllUser } from '../../api/UserRequest';
import { useSocket } from '../../context/SocketContext';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import { buttonClass, cardClass } from '../../utils/styles';

const RightSide = () => {
  const [modalOpened, setModalOpened] = useState(false);
  const [contacts, setContacts] = useState([]);
  const { user } = useSelector((state) => state.authReducer.authData);
  const { onlineUsers } = useSocket() || {};

  useEffect(() => {
    const fetchContacts = async () => {
      try {
        const { data } = await getAllUser();
        setContacts((data || []).filter((person) => person._id !== user._id));
      } catch (err) {
        console.error('Failed to load contacts:', err);
      }
    };
    fetchContacts();
  }, [user._id]);

  return (
    <div className="flex flex-col gap-4">
      <FollowersCard />

      {/* Facebook-style Contacts Rail */}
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
                <Link
                  key={person._id}
                  to="/chat"
                  state={{ openUserId: person._id }}
                  className="flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-xl hover:bg-fbInput transition"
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
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setModalOpened(true)}
        className={cn(buttonClass, 'w-full py-2.5 text-sm shadow-fb')}
      >
        <AddRoundedIcon className="!text-[19px]" />
        Create New Post
      </button>

      <ShareModal modalOpened={modalOpened} setModalOpened={setModalOpened} />
    </div>
  );
};

export default RightSide;
