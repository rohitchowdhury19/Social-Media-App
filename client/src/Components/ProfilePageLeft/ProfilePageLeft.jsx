import React from 'react';
import InfoCard from '../InfoCard/InfoCard';
import FollowersCard from '../FollowersCard/FollowersCard';

const ProfilePageLeft = () => {
  return (
    <div className="flex flex-col gap-4 w-full">
      <InfoCard />
      <FollowersCard />
    </div>
  );
};

export default ProfilePageLeft;
