import React, { useState } from 'react';
import ThumbUpRoundedIcon from '@mui/icons-material/ThumbUpRounded';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { commentPost, likePost } from '../../api/PostRequest';
import { deletePost } from '../../actions/PostAction';
import { useSocket } from '../../context/SocketContext';
import { getAvatarUrl, getMediaUrl } from '../../utils/mediaUrl';
import { formatRelativeTime } from '../../utils/formatTime';
import { cn } from '../../utils/clsx';
import { avatarClass, cardClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('post');

const Post = ({ data, author, usersById = {} }) => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.authReducer.authData);
  const { onlineUsers } = useSocket() || {};

  const [liked, setLiked] = useState((data.likes || []).includes(user._id));
  const [likes, setLikes] = useState((data.likes || []).length);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState(data.comments || []);
  const [commentText, setCommentText] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const authorName = author
    ? `${author.firstname} ${author.lastname}`
    : data.name || 'SocialBook User';
  const isAuthorOnline = onlineUsers?.includes(data.userId);

  const handleLike = () => {
    setLiked((prev) => !prev);
    likePost(data._id, user._id);
    setLikes((prev) => (liked ? prev - 1 : prev + 1));
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    const comment = {
      userId: user._id,
      name: `${user.firstname} ${user.lastname}`,
      text: commentText.trim(),
    };

    try {
      const { data: savedComment } = await commentPost(data._id, comment);
      setComments((prev) => [...prev, savedComment]);
      setCommentText('');
    } catch (err) {
      logger.error('Failed to comment on post', err);
    }
  };

  const handleShare = async () => {
    const postLink = `${window.location.origin}/profile/${data.userId}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(postLink);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDelete = () => {
    dispatch(deletePost(data._id, user._id));
    setConfirmDelete(false);
  };

  const mediaUrl = data.image ? getMediaUrl(data.image) : '';

  return (
    <article className={cn(cardClass, 'overflow-hidden')}>
      {/* Post Header */}
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link to={`/profile/${data.userId}`} className="relative shrink-0">
            <img
              src={getAvatarUrl(author)}
              alt={authorName}
              className={avatarClass}
            />
            {isAuthorOnline && (
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-fbOnline border-2 border-white" />
            )}
          </Link>

          <div className="flex flex-col min-w-0">
            <Link
              to={`/profile/${data.userId}`}
              className="text-[15px] font-semibold text-fbText hover:underline truncate"
            >
              {authorName}
            </Link>
            <div className="flex items-center gap-1 text-xs text-fbMuted">
              <span>{formatRelativeTime(data.createdAt)}</span>
              <span>·</span>
              <PublicRoundedIcon className="!text-[13px]" />
            </div>
          </div>
        </div>

        {data.userId === user._id && (
          <div className="flex items-center gap-1.5 shrink-0">
            {confirmDelete ? (
              <div className="flex items-center gap-1.5 bg-fbInput rounded-full px-2.5 py-1">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="text-xs font-semibold text-[#E41E3F] hover:underline cursor-pointer"
                >
                  Delete
                </button>
                <span className="text-fbMuted text-xs">|</span>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs font-semibold text-fbMuted hover:text-fbText cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                title="Delete post"
                className="w-8 h-8 rounded-full flex items-center justify-center text-fbMuted hover:bg-fbInput hover:text-[#E41E3F] transition cursor-pointer"
              >
                <DeleteOutlineRoundedIcon className="!text-[20px]" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Caption */}
      {data.desc && (
        <p className="px-4 pb-3 text-[15px] leading-relaxed text-fbText whitespace-pre-line">
          {data.desc}
        </p>
      )}

      {/* Media */}
      {mediaUrl && (
        <div className="bg-black/5 border-y border-black/[0.04]">
          {data.mediaType === 'video' ? (
            <video
              src={mediaUrl}
              controls
              className="w-full max-h-[480px] object-contain bg-black"
            />
          ) : (
            <img
              src={mediaUrl}
              alt="Post media"
              className="w-full max-h-[500px] object-cover"
            />
          )}
        </div>
      )}

      {/* Stats Summary */}
      {(likes > 0 || comments.length > 0) && (
        <div className="flex items-center justify-between px-4 py-2 text-[13px] text-fbMuted">
          <div className="flex items-center gap-1.5">
            {likes > 0 && (
              <>
                <span className="w-[18px] h-[18px] rounded-full bg-fbBlue flex items-center justify-center text-white">
                  <ThumbUpRoundedIcon className="!text-[11px]" />
                </span>
                <span>{likes}</span>
              </>
            )}
          </div>
          {comments.length > 0 && (
            <button
              type="button"
              onClick={() => setShowComments((prev) => !prev)}
              className="hover:underline cursor-pointer"
            >
              {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
            </button>
          )}
        </div>
      )}

      {/* Action Buttons Bar */}
      <div className="mx-4 border-t border-fbHover py-1 flex items-center gap-1">
        <button
          type="button"
          onClick={handleLike}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold hover:bg-fbInput transition cursor-pointer',
            liked ? 'text-fbBlue' : 'text-fbMuted'
          )}
        >
          {liked ? (
            <ThumbUpRoundedIcon className="!text-[20px]" />
          ) : (
            <ThumbUpOutlinedIcon className="!text-[20px]" />
          )}
          <span>{liked ? 'Liked' : 'Like'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowComments((prev) => !prev)}
          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold text-fbMuted hover:bg-fbInput transition cursor-pointer"
        >
          <ChatBubbleOutlineRoundedIcon className="!text-[19px]" />
          <span>Comment</span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold hover:bg-fbInput transition cursor-pointer',
            copied ? 'text-fbGreen' : 'text-fbMuted'
          )}
        >
          {copied ? (
            <>
              <CheckRoundedIcon className="!text-[19px]" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <ShareOutlinedIcon className="!text-[19px]" />
              <span>Share</span>
            </>
          )}
        </button>
      </div>

      {/* Comments Section */}
      {showComments && (
        <div className="px-4 pb-3.5 pt-2 border-t border-fbHover flex flex-col gap-3">
          {comments.map((comment, idx) => {
            const commenter = usersById[comment.userId];
            return (
              <div
                className="flex items-start gap-2"
                key={comment._id || `${comment.createdAt}-${idx}`}
              >
                <Link to={`/profile/${comment.userId}`} className="shrink-0 mt-0.5">
                  <img
                    src={getAvatarUrl(commenter)}
                    alt={comment.name}
                    className="w-8 h-8 rounded-full object-cover border border-black/[0.08]"
                  />
                </Link>
                <div className="flex flex-col max-w-[85%]">
                  <div className="bg-fbInput rounded-2xl px-3.5 py-2">
                    <Link
                      to={`/profile/${comment.userId}`}
                      className="block text-[13px] font-semibold text-fbText hover:underline"
                    >
                      {comment.name}
                    </Link>
                    <p className="text-sm text-fbText leading-snug break-words">
                      {comment.text}
                    </p>
                  </div>
                  {comment.createdAt && (
                    <span className="text-[11px] text-fbMuted px-3 mt-0.5">
                      {formatRelativeTime(comment.createdAt)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {/* New Comment Input */}
          <form onSubmit={handleComment} className="flex items-center gap-2 pt-1">
            <img
              src={getAvatarUrl(user)}
              alt={`${user.firstname} ${user.lastname}`}
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-black/[0.08]"
            />
            <div className="flex-1 flex items-center bg-fbInput rounded-full px-3.5 py-1.5 focus-within:ring-2 focus-within:ring-fbBlue/20 focus-within:bg-white border border-transparent focus-within:border-fbBlue/30 transition">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 bg-transparent border-0 outline-none text-sm text-fbText placeholder:text-fbMuted"
              />
              <button
                type="submit"
                disabled={!commentText.trim()}
                className="text-fbBlue disabled:text-fbSubtle hover:bg-fbBlueLight p-1 rounded-full transition cursor-pointer disabled:cursor-default"
                title="Post comment"
              >
                <SendRoundedIcon className="!text-[18px]" />
              </button>
            </div>
          </form>
        </div>
      )}
    </article>
  );
};

export default Post;
