import React, { useState } from 'react';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import CallMissedRoundedIcon from '@mui/icons-material/CallMissedRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import AddReactionOutlinedIcon from '@mui/icons-material/AddReactionOutlined';
import { getAvatarUrl, getMediaUrl } from '../../utils/mediaUrl';
import { formatRelativeTime } from '../../utils/formatTime';
import { cn } from '../../utils/clsx';

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🙏'];

const formatCallDuration = (totalSeconds = 0) => {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
};

const MessageBubble = ({
  message,
  isMine,
  peerUser,
  isLastReadOutgoing = false,
  compact = false,
  onReact,
  onCallAudio,
  onCallVideo,
  onPreviewMedia,
}) => {
  const [showReactionBar, setShowReactionBar] = useState(false);

  if (message.messageType === 'call') {
    const info = message.callInfo || {};
    const isVideo = info.callType === 'video';
    const isMissedOrFailed = ['missed', 'declined', 'cancelled', 'busy'].includes(info.status);

    let title = isVideo ? 'Video call' : 'Audio call';
    if (info.status === 'missed') title = isVideo ? 'Missed video call' : 'Missed audio call';
    else if (info.status === 'declined') title = 'Call declined';
    else if (info.status === 'cancelled') title = 'Cancelled call';
    else if (info.status === 'busy') title = 'User was busy';

    return (
      <div className="flex flex-col items-center my-1.5">
        <div
          className={cn(
            'flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-fbInput/80 px-3.5 py-2.5 shadow-xs max-w-[290px]',
            compact && 'px-3 py-2'
          )}
        >
          <span
            className={cn(
              'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
              isMissedOrFailed
                ? 'bg-[#E41E3F]/12 text-[#E41E3F]'
                : 'bg-fbBlueLight text-fbBlue'
            )}
          >
            {isMissedOrFailed ? (
              <CallMissedRoundedIcon className="!text-[19px]" />
            ) : isVideo ? (
              <VideocamRoundedIcon className="!text-[19px]" />
            ) : (
              <CallRoundedIcon className="!text-[18px]" />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-fbText leading-tight">{title}</p>
            <p className="text-[11px] text-fbMuted mt-0.5">
              {info.status === 'completed'
                ? formatCallDuration(info.durationSeconds)
                : formatRelativeTime(message.createdAt)}
            </p>
          </div>

          {(onCallAudio || onCallVideo) && (
            <button
              type="button"
              onClick={() => (isVideo ? onCallVideo?.() : onCallAudio?.())}
              className="text-xs font-semibold text-fbBlue hover:bg-fbBlueLight px-2.5 py-1 rounded-full transition cursor-pointer shrink-0"
            >
              Call back
            </button>
          )}
        </div>
      </div>
    );
  }

  const mediaSrc = message.mediaUrl ? getMediaUrl(message.mediaUrl) : '';
  const hasReactions = Array.isArray(message.reactions) && message.reactions.length > 0;

  return (
    <div
      className={cn(
        'group flex flex-col max-w-[78%]',
        compact ? 'max-w-[82%]' : 'sm:max-w-[66%]',
        isMine ? 'self-end items-end' : 'self-start items-start'
      )}
      onMouseLeave={() => setShowReactionBar(false)}
    >
      <div
        className={cn(
          'relative flex items-end gap-1.5',
          isMine ? 'flex-row-reverse' : 'flex-row'
        )}
      >
        {!isMine && !compact && (
          <img
            src={getAvatarUrl(peerUser)}
            alt=""
            className="w-7 h-7 rounded-full object-cover border border-black/[0.08] shrink-0 mb-0.5"
          />
        )}

        <div className="relative">
          {/* Media content */}
          {mediaSrc && (
            <div
              className={cn(
                'overflow-hidden rounded-2xl border border-black/[0.06] bg-black/5',
                message.text && 'mb-1'
              )}
            >
              {message.messageType === 'video' ? (
                <video
                  src={mediaSrc}
                  controls
                  className={cn(
                    'rounded-2xl bg-black object-contain',
                    compact ? 'max-h-44 max-w-[220px]' : 'max-h-72 max-w-[320px]'
                  )}
                />
              ) : (
                <img
                  src={mediaSrc}
                  alt="Shared media"
                  onClick={() => onPreviewMedia?.(mediaSrc)}
                  className={cn(
                    'object-cover cursor-pointer hover:brightness-95 transition',
                    compact ? 'max-h-44 max-w-[220px]' : 'max-h-72 max-w-[320px]'
                  )}
                />
              )}
            </div>
          )}

          {/* Text content */}
          {message.text && (
            <div
              className={cn(
                'px-3.5 py-2 rounded-2xl text-[14px] leading-snug break-words whitespace-pre-wrap shadow-xs',
                compact && 'px-3 py-1.5 text-[13.5px]',
                isMine
                  ? 'bg-gradient-to-br from-[#0084FF] to-[#1877F2] text-white rounded-br-md'
                  : 'bg-fbHover text-fbText rounded-bl-md'
              )}
            >
              {message.text}
            </div>
          )}

          {/* Reaction pills */}
          {hasReactions && (
            <div
              className={cn(
                'inline-flex items-center gap-0.5 bg-white border border-black/[0.08] rounded-full px-1.5 py-0.5 shadow-fb text-xs -mt-2 relative z-10',
                isMine ? 'float-right mr-1' : 'float-left ml-1'
              )}
            >
              {message.reactions.map((reaction, idx) => (
                <span key={`${reaction.userId}-${idx}`} className="leading-none">
                  {reaction.emoji}
                </span>
              ))}
              {message.reactions.length > 1 && (
                <span className="text-[10px] font-semibold text-fbMuted ml-0.5">
                  {message.reactions.length}
                </span>
              )}
            </div>
          )}

          {/* Reaction trigger & picker */}
          {onReact && message._id && (
            <div
              className={cn(
                'absolute top-1/2 -translate-y-1/2 z-20',
                isMine ? '-left-8' : '-right-8'
              )}
            >
              <button
                type="button"
                onClick={() => setShowReactionBar((prev) => !prev)}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-full hover:bg-fbInput text-fbMuted flex items-center justify-center transition cursor-pointer"
                title="React"
                aria-label="React to message"
              >
                <AddReactionOutlinedIcon className="!text-[16px]" />
              </button>

              {showReactionBar && (
                <div
                  className={cn(
                    'absolute bottom-8 bg-white rounded-full shadow-dropdown border border-black/[0.08] px-1.5 py-1 flex items-center gap-0.5 z-30',
                    isMine ? 'right-0' : 'left-0'
                  )}
                >
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onReact(message._id, emoji);
                        setShowReactionBar(false);
                      }}
                      className="w-7 h-7 rounded-full hover:bg-fbInput hover:scale-125 transition flex items-center justify-center text-base cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Timestamp + Read Receipt */}
      <div
        className={cn(
          'flex items-center gap-1.5 mt-0.5 px-1',
          !isMine && !compact && 'pl-9'
        )}
      >
        {message.createdAt && (
          <span className="text-[10px] text-fbSubtle">
            {formatRelativeTime(message.createdAt)}
          </span>
        )}
        {isMine && isLastReadOutgoing && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-fbBlue">
            <span>· Seen</span>
            <img
              src={getAvatarUrl(peerUser)}
              alt=""
              className="w-3.5 h-3.5 rounded-full object-cover border border-black/[0.06]"
            />
          </span>
        )}
      </div>
    </div>
  );
};

export default MessageBubble;
