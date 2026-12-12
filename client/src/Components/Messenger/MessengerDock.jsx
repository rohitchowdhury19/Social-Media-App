import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useMessenger } from '../../context/MessengerContext';
import FloatingChatWindow from './FloatingChatWindow';

const MessengerDock = () => {
  const authData = useSelector((state) => state.authReducer.authData);
  const location = useLocation();
  const { openChats } = useMessenger() || {};
  const [previewMediaUrl, setPreviewMediaUrl] = useState('');

  if (!authData?.user?._id) return null;
  if (location.pathname === '/chat' || location.pathname === '/auth') {
    return null;
  }

  const expandedChats = (openChats || []).filter((c) => !c.minimized);
  const minimizedChats = (openChats || []).filter((c) => c.minimized);

  if (expandedChats.length === 0 && minimizedChats.length === 0 && !previewMediaUrl) {
    return null;
  }

  return (
    <>
      {/* Bottom-Right Floating Messenger Dock */}
      <div className="fixed bottom-14 md:bottom-0 right-3 sm:right-5 z-40 flex items-end gap-3 pointer-events-none">
        {/* Expanded Floating Windows */}
        {expandedChats.map((entry, idx) => (
          <div
            key={entry.conversation._id}
            className={idx < expandedChats.length - 1 ? 'hidden lg:block' : 'block'}
          >
            <FloatingChatWindow entry={entry} onPreviewMedia={setPreviewMediaUrl} />
          </div>
        ))}

        {/* Minimized Chat Heads Column */}
        {minimizedChats.length > 0 && (
          <div className="flex flex-col-reverse items-center gap-2.5 pb-3">
            {minimizedChats.map((entry) => (
              <FloatingChatWindow key={entry.conversation._id} entry={entry} />
            ))}
          </div>
        )}
      </div>

      {/* Media Lightbox Preview */}
      {previewMediaUrl && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewMediaUrl('')}
        >
          <button
            type="button"
            onClick={() => setPreviewMediaUrl('')}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
            aria-label="Close preview"
          >
            <CloseRoundedIcon />
          </button>
          <img
            src={previewMediaUrl}
            alt="Chat attachment preview"
            className="max-w-full max-h-[88vh] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};

export default MessengerDock;
