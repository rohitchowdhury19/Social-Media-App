import React, { useEffect, useState } from 'react';
import WorkRoundedIcon from '@mui/icons-material/WorkRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import FavoriteRoundedIcon from '@mui/icons-material/FavoriteRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import ProfileModal from '../ProfileModal/ProfileModal.jsx';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router-dom';
import * as UserApi from '../../api/UserRequest.js';
import { cn } from '../../utils/clsx';
import { cardClass, secondaryButtonClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('info-card');

const InfoCard = () => {
  const [modalOpened, setModalOpened] = useState(false);
  const params = useParams();
  const profileUserId = params.id;
  const [profileUser, setProfileUser] = useState({});
  const { user } = useSelector((state) => state.authReducer.authData);

  useEffect(() => {
    const fetchProfileUser = async () => {
      if (!profileUserId || profileUserId === user._id) {
        setProfileUser(user);
      } else {
        try {
          const { data } = await UserApi.getUser(profileUserId);
          setProfileUser(data);
        } catch (err) {
          logger.error('Failed to fetch user info', err);
        }
      }
    };

    fetchProfileUser();
  }, [profileUserId, user]);

  const isOwnProfile = !profileUserId || user._id === profileUserId;

  const infoItems = [
    {
      icon: WorkRoundedIcon,
      label: 'Works at',
      value: profileUser.worksAt,
    },
    {
      icon: HomeRoundedIcon,
      label: 'Lives in',
      value: profileUser.livesin,
    },
    {
      icon: PublicRoundedIcon,
      label: 'From',
      value: profileUser.country,
    },
    {
      icon: FavoriteRoundedIcon,
      label: 'Status',
      value: profileUser.relationship,
    },
  ];

  return (
    <div className={cn(cardClass, 'p-4 flex flex-col gap-3 w-full')}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-fbText">Intro</h3>
      </div>

      <div className="flex flex-col gap-3 text-sm text-fbText">
        {infoItems.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3">
            <Icon className="text-fbMuted !text-[20px] shrink-0" />
            <span className="text-fbText">
              {value ? (
                <>
                  {label} <span className="font-semibold">{value}</span>
                </>
              ) : (
                <span className="text-fbMuted">No {label.toLowerCase()} added</span>
              )}
            </span>
          </div>
        ))}
      </div>

      {isOwnProfile && (
        <>
          <button
            type="button"
            onClick={() => setModalOpened(true)}
            className={cn(secondaryButtonClass, 'w-full py-2 text-sm mt-1')}
          >
            <EditRoundedIcon className="!text-[17px]" />
            Edit details
          </button>

          <ProfileModal
            modalOpened={modalOpened}
            setModalOpened={setModalOpened}
            data={user}
          />
        </>
      )}
    </div>
  );
};

export default InfoCard;
