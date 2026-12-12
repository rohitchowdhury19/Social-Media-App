import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EmojiPickerPopover from './EmojiPickerPopover';
import MessageBubble from './MessageBubble';
import CallOverlay from './CallOverlay';
import MessengerDock from './MessengerDock';
import MessengerPopover from './MessengerPopover';
import { useSelector } from 'react-redux';
import { useSocket } from '../../context/SocketContext';
import { useMessenger } from '../../context/MessengerContext';
import { useCall } from '../../context/CallContext';
import * as MessageRequest from '../../api/MessageRequest';

jest.mock('react-redux', () => ({
  ...jest.requireActual('react-redux'),
  useSelector: jest.fn(),
}));

jest.mock('../../context/SocketContext', () => ({
  useSocket: jest.fn(),
}));

jest.mock('../../context/MessengerContext', () => ({
  useMessenger: jest.fn(),
}));

jest.mock('../../context/CallContext', () => ({
  useCall: jest.fn(),
}));

jest.mock('../../api/MessageRequest', () => ({
  getMessages: jest.fn(),
  createMessage: jest.fn(),
  reactToMessage: jest.fn(),
}));

jest.mock('../../utils/chatMediaUpload', () => ({
  uploadChatMedia: jest.fn(),
}));

const currentUser = {
  _id: 'user-1',
  firstname: 'Alice',
  lastname: 'Smith',
  profilePicture: '',
};

const peerUser = {
  _id: 'user-2',
  firstname: 'Bob',
  lastname: 'Jones',
  profilePicture: '',
};

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

beforeEach(() => {
  jest.clearAllMocks();
  useSelector.mockImplementation((selector) =>
    selector({ authReducer: { authData: { user: currentUser } } })
  );
  useSocket.mockReturnValue({
    socket: {
      on: jest.fn(),
      off: jest.fn(),
      emit: jest.fn(),
    },
    onlineUsers: ['user-2'],
  });
  useMessenger.mockReturnValue({
    conversations: [
      {
        _id: 'conv-1',
        members: ['user-1', 'user-2'],
        user: peerUser,
        lastMessage: 'Hey there!',
        unreadCount: 2,
        updatedAt: new Date().toISOString(),
      },
    ],
    allUsers: [peerUser],
    openChats: [],
    typingMap: {},
    openFloatingChat: jest.fn(),
    closeFloatingChat: jest.fn(),
    toggleMinimizeChat: jest.fn(),
    markConversationRead: jest.fn(),
    emitTypingStart: jest.fn(),
    emitTypingStop: jest.fn(),
    refreshConversations: jest.fn(),
  });
  useCall.mockReturnValue({
    callState: 'idle',
    callType: 'audio',
    peerUser: null,
    conversationId: null,
    durationSeconds: 0,
    isMuted: false,
    isCameraOff: false,
    isScreenSharing: false,
    isMinimized: false,
    peerMediaState: { audioMuted: false, videoOff: false, screenSharing: false },
    localStream: null,
    remoteStream: null,
    remoteStreamTick: 0,
    callNotice: '',
    clearCallNotice: jest.fn(),
    startCall: jest.fn(),
    acceptCall: jest.fn(),
    rejectCall: jest.fn(),
    endCall: jest.fn(),
    toggleMute: jest.fn(),
    toggleCamera: jest.fn(),
    toggleScreenShare: jest.fn(),
    toggleMinimize: jest.fn(),
    setIsMinimized: jest.fn(),
  });
  MessageRequest.getMessages.mockResolvedValue({ data: [] });
});

describe('Messenger UI & Call components', () => {
  test('EmojiPickerPopover calls onSelect when an emoji is clicked', () => {
    const onSelect = jest.fn();
    render(<EmojiPickerPopover onSelect={onSelect} />);
    fireEvent.click(screen.getByText('🔥'));
    expect(onSelect).toHaveBeenCalledWith('🔥');
  });

  test('MessageBubble renders text, seen receipt, reactions, and call event cards', () => {
    const onReact = jest.fn();
    const onCallVideo = jest.fn();

    const { rerender } = render(
      <MessageBubble
        message={{
          _id: 'm1',
          senderId: 'user-1',
          text: 'Hello Bob!',
          messageType: 'text',
          isRead: true,
          reactions: [{ userId: 'user-2', emoji: '❤️' }],
          createdAt: new Date().toISOString(),
        }}
        isMine
        peerUser={peerUser}
        isLastReadOutgoing
        onReact={onReact}
      />
    );

    expect(screen.getByText('Hello Bob!')).toBeInTheDocument();
    expect(screen.getByText(/Seen/i)).toBeInTheDocument();
    expect(screen.getByText('❤️')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('React to message'));
    fireEvent.click(screen.getByText('😂'));
    expect(onReact).toHaveBeenCalledWith('m1', '😂');

    rerender(
      <MessageBubble
        message={{
          _id: 'm2',
          senderId: 'user-1',
          messageType: 'call',
          callInfo: {
            callType: 'video',
            status: 'completed',
            durationSeconds: 75,
          },
          createdAt: new Date().toISOString(),
        }}
        isMine
        peerUser={peerUser}
        onCallVideo={onCallVideo}
      />
    );

    expect(screen.getByText('Video call')).toBeInTheDocument();
    expect(screen.getByText('1m 15s')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Call back'));
    expect(onCallVideo).toHaveBeenCalled();
  });

  test('CallOverlay renders incoming call modal and active call controls', () => {
    const acceptCall = jest.fn();
    const rejectCall = jest.fn();
    const endCall = jest.fn();
    const toggleMute = jest.fn();

    useCall.mockReturnValue({
      ...useCall(),
      callState: 'incoming',
      callType: 'video',
      peerUser,
      acceptCall,
      rejectCall,
    });

    const { rerender } = render(
      <MemoryRouter>
        <CallOverlay />
      </MemoryRouter>
    );

    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
    expect(screen.getByText(/Incoming video call/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Accept call'));
    expect(acceptCall).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Decline call'));
    expect(rejectCall).toHaveBeenCalled();

    useCall.mockReturnValue({
      ...useCall(),
      callState: 'connected',
      callType: 'audio',
      peerUser,
      durationSeconds: 65,
      endCall,
      toggleMute,
    });

    rerender(
      <MemoryRouter>
        <CallOverlay />
      </MemoryRouter>
    );

    expect(screen.getByText('01:05')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Mute microphone'));
    expect(toggleMute).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('End call'));
    expect(endCall).toHaveBeenCalled();
  });

  test('MessengerDock renders floating chat window with audio/video call buttons and hides on /chat', async () => {
    const startCall = jest.fn();
    useCall.mockReturnValue({
      ...useCall(),
      startCall,
    });

    useMessenger.mockReturnValue({
      ...useMessenger(),
      openChats: [
        {
          conversation: {
            _id: 'conv-1',
            members: ['user-1', 'user-2'],
            user: peerUser,
          },
          minimized: false,
          unreadCount: 0,
        },
      ],
    });

    MessageRequest.getMessages.mockResolvedValue({
      data: [
        {
          _id: 'msg-1',
          conversationId: 'conv-1',
          senderId: 'user-2',
          text: 'Want to hop on a video call?',
          messageType: 'text',
          createdAt: new Date().toISOString(),
        },
      ],
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/home']}>
        <MessengerDock />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Want to hop on a video call?')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Start audio call'));
    expect(startCall).toHaveBeenCalledWith(peerUser, 'audio', 'conv-1');

    fireEvent.click(screen.getByLabelText('Start video call'));
    expect(startCall).toHaveBeenCalledWith(peerUser, 'video', 'conv-1');

    unmount();

    render(
      <MemoryRouter initialEntries={['/chat']}>
        <MessengerDock />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText('Start video call')).not.toBeInTheDocument();
  });

  test('MessengerPopover opens floating chat when conversation is clicked', () => {
    const openFloatingChat = jest.fn();
    const onClose = jest.fn();
    useMessenger.mockReturnValue({
      ...useMessenger(),
      openFloatingChat,
    });

    render(
      <MemoryRouter initialEntries={['/home']}>
        <MessengerPopover onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
    expect(screen.getByText('Hey there!')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Bob Jones'));
    expect(onClose).toHaveBeenCalled();
    expect(openFloatingChat).toHaveBeenCalled();
  });
});
