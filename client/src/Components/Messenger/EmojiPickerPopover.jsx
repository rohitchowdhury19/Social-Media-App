import React from 'react';

const EMOJI_LIST = [
  '😊', '😂', '❤️', '😍', '👍', '🔥',
  '🎉', '🙌', '😮', '😢', '🙏', '🥳',
  '😎', '🤝', '💯', '✨', '🤩', '😅',
  '🥺', '🤔', '👏', '🫶', '🤗', '🚀',
];

const EmojiPickerPopover = ({ onSelect }) => {
  return (
    <div
      className="w-60 bg-white rounded-2xl shadow-dropdown border border-black/[0.08] p-2.5 z-30"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="text-[11px] font-semibold text-fbMuted px-1 pb-1.5">
        Quick emojis
      </div>
      <div className="grid grid-cols-6 gap-1">
        {EMOJI_LIST.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSelect(emoji)}
            className="h-8 w-8 rounded-lg hover:bg-fbInput flex items-center justify-center text-lg transition cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
};

export default EmojiPickerPopover;
