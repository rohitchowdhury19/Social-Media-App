import React from 'react';
import ProfileSide from '../../Components/profileSide/ProfileSide';
import PostSide from '../../Components/PostSide/PostSide';
import RightSide from '../../Components/RightSide/RightSide';
import StoriesStrip from '../../Components/StoriesStrip/StoriesStrip';

const Home = () => {
  return (
    <div className="max-w-[1440px] mx-auto px-2 sm:px-4 py-4 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,660px)_280px] xl:grid-cols-[300px_minmax(0,680px)_320px] justify-between gap-4 items-start">
      <aside className="hidden lg:block sticky top-[4.5rem] max-h-[calc(100vh-5rem)] overflow-y-auto pr-1">
        <ProfileSide />
      </aside>

      <main className="w-full max-w-[680px] mx-auto flex flex-col gap-4">
        <StoriesStrip />
        <PostSide />
      </main>

      <aside className="hidden lg:block sticky top-[4.5rem] max-h-[calc(100vh-5rem)] overflow-y-auto pl-1">
        <RightSide />
      </aside>
    </div>
  );
};

export default Home;
