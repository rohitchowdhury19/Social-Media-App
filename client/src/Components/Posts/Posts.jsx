import React, { useEffect, useMemo, useState } from 'react';
import Post from '../Post/Post';
import { useDispatch, useSelector } from 'react-redux';
import { getTimelinePosts } from '../../actions/PostAction';
import { getAllUser } from '../../api/UserRequest';
import { useParams } from 'react-router-dom';
import { cn } from '../../utils/clsx';
import { cardClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('posts');

const Posts = () => {
  const params = useParams();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.authReducer.authData);
  const { posts, loading } = useSelector((state) => state.postReducer);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    dispatch(getTimelinePosts(user._id));
  }, [dispatch, user._id]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const { data } = await getAllUser();
        setUsers(data || []);
      } catch (err) {
        logger.error('Failed to fetch post authors', err);
      }
    };
    fetchUsers();
  }, []);

  const usersById = useMemo(() => {
    const map = {};
    users.forEach((u) => {
      map[u._id] = u;
    });
    if (user?._id) {
      map[user._id] = user;
    }
    return map;
  }, [users, user]);

  const visiblePosts = useMemo(() => {
    if (params.id) {
      return posts.filter((post) => post.userId === params.id);
    }
    return posts;
  }, [posts, params.id]);

  return (
    <div className={cn('flex flex-col gap-4')}>
      {loading ? (
        [0, 1].map((idx) => (
          <div key={idx} className={cn(cardClass, 'p-4 animate-pulse space-y-3')}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-fbHover" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3.5 w-36 bg-fbHover rounded" />
                <div className="h-2.5 w-20 bg-fbInput rounded" />
              </div>
            </div>
            <div className="h-3.5 w-4/5 bg-fbInput rounded" />
            <div className="h-52 w-full bg-fbInput rounded-xl" />
          </div>
        ))
      ) : visiblePosts.length === 0 ? (
        <div className={cn(cardClass, 'p-8 text-center')}>
          <p className="text-base font-semibold text-fbText mb-1">No posts yet</p>
          <p className="text-sm text-fbMuted">
            {params.id && params.id !== user._id
              ? 'This user has not shared any posts yet.'
              : 'Share your first update or follow people to fill your News Feed.'}
          </p>
        </div>
      ) : (
        visiblePosts.map((post, idx) => (
          <Post
            data={post}
            author={usersById[post.userId]}
            usersById={usersById}
            key={post._id || idx}
          />
        ))
      )}
    </div>
  );
};

export default Posts;
