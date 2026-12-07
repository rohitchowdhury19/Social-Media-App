import React, { useRef, useState } from 'react';
import PhotoLibraryRoundedIcon from '@mui/icons-material/PhotoLibraryRounded';
import VideoCallRoundedIcon from '@mui/icons-material/VideoCallRounded';
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { uploadPost, uploadToImageKit } from '../../actions/UploadAction';
import { getAvatarUrl } from '../../utils/mediaUrl';
import { cn } from '../../utils/clsx';
import { avatarClass, buttonClass, cardClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('post-share');

const PostShare = ({ compact = false, onPostSuccess }) => {
  const loading = useSelector((state) => state.postReducer.uploading);
  const { user } = useSelector((state) => state.authReducer.authData);
  const dispatch = useDispatch();

  const [caption, setCaption] = useState('');
  const [media, setMedia] = useState(null);
  const [mediaType, setMediaType] = useState('image');
  const [showLocation, setShowLocation] = useState(false);
  const [locationText, setLocationText] = useState('');
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduleText, setScheduleText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fileRef = useRef(null);

  const onMediaChange = (event) => {
    if (event.target.files && event.target.files[0]) {
      setMedia(event.target.files[0]);
      setErrorMsg('');
    }
  };

  const openFilePicker = (type) => {
    setMediaType(type);
    if (fileRef.current) {
      fileRef.current.accept = type === 'video' ? 'video/*' : 'image/*';
      fileRef.current.click();
    }
  };

  const reset = () => {
    setCaption('');
    setMedia(null);
    setMediaType('image');
    setLocationText('');
    setScheduleText('');
    setShowLocation(false);
    setShowSchedule(false);
    setErrorMsg('');
    if (fileRef.current) {
      fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parts = [caption.trim()];
    if (locationText.trim()) parts.push(`📍 ${locationText.trim()}`);
    if (scheduleText.trim()) parts.push(`📅 ${scheduleText.trim()}`);
    const finalDesc = parts.filter(Boolean).join(' · ');

    if (!finalDesc && !media) {
      setErrorMsg('Write something or attach a photo/video to share.');
      return;
    }

    const newPost = {
      userId: user._id,
      desc: finalDesc,
    };

    if (media) {
      try {
        const uploadResult = await dispatch(uploadToImageKit(media));
        newPost.image = uploadResult.url;
        newPost.imageFileId = uploadResult.fileId;
        newPost.mediaType = mediaType;
      } catch (error) {
        logger.error('Failed to upload media', error);
        setErrorMsg('Failed to upload media: ' + (error.message || 'Please try again.'));
        return;
      }
    }

    await dispatch(uploadPost(newPost));
    reset();
    if (onPostSuccess) onPostSuccess();
  };

  const actionBtnClass =
    'flex-1 flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-sm font-semibold text-fbMuted hover:bg-fbInput transition cursor-pointer whitespace-nowrap';

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        !compact && cardClass,
        !compact && 'p-3 sm:p-4',
        'flex flex-col gap-3'
      )}
    >
      {/* Top Row: Avatar + Prompt Input */}
      <div className="flex items-start gap-2.5">
        <Link to={`/profile/${user._id}`} className="shrink-0">
          <img
            src={getAvatarUrl(user)}
            alt={`${user.firstname} ${user.lastname}`}
            className={avatarClass}
          />
        </Link>

        <textarea
          rows={media || caption.includes('\n') || compact ? 3 : 1}
          placeholder={`What's on your mind, ${user.firstname}?`}
          value={caption}
          onChange={(e) => {
            setCaption(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          className="flex-1 min-w-0 resize-none bg-fbInput hover:bg-[#E4E6EB]/70 focus:bg-white rounded-2xl px-4 py-2.5 text-[15px] text-fbText placeholder:text-fbMuted border border-transparent focus:border-fbBlue/30 focus:ring-2 focus:ring-fbBlue/15 outline-none transition"
        />
      </div>

      {/* Inline Location / Schedule Pills */}
      {(showLocation || showSchedule) && (
        <div className="flex flex-wrap gap-2">
          {showLocation && (
            <div className="flex items-center gap-1.5 bg-fbInput rounded-full px-3 py-1.5 flex-1 min-w-[180px]">
              <LocationOnRoundedIcon className="!text-[18px] text-location" />
              <input
                type="text"
                placeholder="Add location..."
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                className="bg-transparent border-0 outline-none text-sm text-fbText flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={() => {
                  setLocationText('');
                  setShowLocation(false);
                }}
                className="text-fbMuted hover:text-fbText"
              >
                <CloseRoundedIcon className="!text-[16px]" />
              </button>
            </div>
          )}

          {showSchedule && (
            <div className="flex items-center gap-1.5 bg-fbInput rounded-full px-3 py-1.5 flex-1 min-w-[180px]">
              <EventRoundedIcon className="!text-[18px] text-schedule" />
              <input
                type="text"
                placeholder="Add date or schedule..."
                value={scheduleText}
                onChange={(e) => setScheduleText(e.target.value)}
                className="bg-transparent border-0 outline-none text-sm text-fbText flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={() => {
                  setScheduleText('');
                  setShowSchedule(false);
                }}
                className="text-fbMuted hover:text-fbText"
              >
                <CloseRoundedIcon className="!text-[16px]" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Media Preview */}
      {media && (
        <div className="relative rounded-xl overflow-hidden border border-fbDivider bg-black/5">
          <button
            type="button"
            onClick={() => {
              setMedia(null);
              if (fileRef.current) fileRef.current.value = '';
            }}
            className="absolute right-2.5 top-2.5 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-fbText shadow-fb flex items-center justify-center transition cursor-pointer"
            title="Remove media"
          >
            <CloseRoundedIcon className="!text-[18px]" />
          </button>
          {mediaType === 'video' ? (
            <video
              src={URL.createObjectURL(media)}
              controls
              className="w-full max-h-80 object-contain bg-black"
            />
          ) : (
            <img
              src={URL.createObjectURL(media)}
              alt="Preview"
              className="w-full max-h-80 object-cover"
            />
          )}
        </div>
      )}

      {errorMsg && (
        <p className="text-xs font-medium text-[#E41E3F] px-1">{errorMsg}</p>
      )}

      <div className="border-t border-fbHover pt-2 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-1 items-center gap-1 min-w-[220px]">
          <button
            type="button"
            onClick={() => openFilePicker('image')}
            className={actionBtnClass}
          >
            <PhotoLibraryRoundedIcon className="!text-[22px] text-photo" />
            <span>Photo</span>
          </button>

          <button
            type="button"
            onClick={() => openFilePicker('video')}
            className={actionBtnClass}
          >
            <VideoCallRoundedIcon className="!text-[24px] text-video" />
            <span>Video</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLocation((prev) => !prev)}
            className={cn(actionBtnClass, showLocation && 'bg-fbBlueLight text-fbBlue')}
          >
            <LocationOnRoundedIcon className="!text-[22px] text-location" />
            <span className="hidden sm:inline">Location</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSchedule((prev) => !prev)}
            className={cn(actionBtnClass, showSchedule && 'bg-fbBlueLight text-fbBlue')}
          >
            <EventRoundedIcon className="!text-[21px] text-schedule" />
            <span className="hidden sm:inline">Event</span>
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className={cn(buttonClass, 'px-5 py-2 text-sm')}
        >
          {loading ? 'Posting...' : 'Post'}
        </button>

        <input
          type="file"
          name="myImage"
          accept="image/*"
          ref={fileRef}
          onChange={onMediaChange}
          className="hidden"
        />
      </div>
    </form>
  );
};

export default PostShare;
