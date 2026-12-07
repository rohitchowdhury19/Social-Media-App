import React, { useEffect, useState } from 'react';
import UserFollow from '../UserFollow/UserFollow';
import { useSelector } from 'react-redux';
import { getAllUser } from '../../api/UserRequest';
import { cn } from '../../utils/clsx';
import { cardClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('followers-card');

const FollowersCard = () => {
  const [persons, setPersons] = useState([]);
  const { user } = useSelector((state) => state.authReducer.authData);

  useEffect(() => {
    const fetchPersons = async () => {
      try {
        const { data } = await getAllUser();
        setPersons(data || []);
      } catch (err) {
        logger.error('Failed to fetch users', err);
      }
    };
    fetchPersons();
  }, []);

  const otherUsers = persons.filter((person) => person._id !== user._id);

  return (
    <div className={cn(cardClass, 'p-4 flex flex-col gap-3 w-full')}>
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-bold text-fbMuted">People you may know</h3>
        <span className="text-xs font-semibold text-fbBlue">
          {otherUsers.length}
        </span>
      </div>

      {otherUsers.length === 0 ? (
        <p className="text-xs text-fbMuted py-2">No other users found yet.</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {otherUsers.slice(0, 6).map((person) => (
            <UserFollow person={person} key={person._id} />
          ))}
        </div>
      )}
    </div>
  );
};

export default FollowersCard;
