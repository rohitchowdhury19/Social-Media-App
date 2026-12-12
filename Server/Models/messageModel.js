import mongoose from 'mongoose';

const reactionSchema = mongoose.Schema(
  {
    userId: { type: String, required: true },
    emoji: { type: String, required: true },
  },
  { _id: false }
);

const callInfoSchema = mongoose.Schema(
  {
    callType: {
      type: String,
      enum: ['audio', 'video'],
      default: 'audio',
    },
    status: {
      type: String,
      enum: ['completed', 'missed', 'declined', 'cancelled', 'busy'],
      default: 'completed',
    },
    durationSeconds: { type: Number, default: 0 },
  },
  { _id: false }
);

const messageSchema = mongoose.Schema(
  {
    conversationId: { type: String, required: true, index: true },
    senderId: { type: String, required: true },
    text: { type: String, default: '' },
    messageType: {
      type: String,
      enum: ['text', 'image', 'video', 'call'],
      default: 'text',
    },
    mediaUrl: { type: String, default: '' },
    mediaFileId: { type: String, default: '' },
    callInfo: { type: callInfoSchema, default: undefined },
    reactions: { type: [reactionSchema], default: [] },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

const MessageModel = mongoose.model('Messages', messageSchema);

export default MessageModel;
