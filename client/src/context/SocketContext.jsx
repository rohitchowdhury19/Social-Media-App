import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { getStoredAuthToken } from '../api/authInterceptor';
import { SOCKET_URL } from '../api/config';
import { createLogger } from '../utils/logger';

const logger = createLogger('socket');
const SocketContext = createContext(null);

export const SocketProvider = ({ user, token, children }) => {
  const socketRef = useRef(null);
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);

  const effectiveToken = token || getStoredAuthToken();

  useEffect(() => {
    if (!user?._id || !effectiveToken) {
      return;
    }

    const socketInstance = io(SOCKET_URL, {
      auth: { token: effectiveToken },
    });
    socketRef.current = socketInstance;
    setSocket(socketInstance);

    socketInstance.on('connect', () => {
      logger.debug('Socket connected', { userId: user._id, socketId: socketInstance.id });
    });
    socketInstance.on('connect_error', (err) => {
      logger.warn('Socket connection error', err.message);
    });

    socketInstance.emit('addUser', user._id);
    socketInstance.on('getUsers', setOnlineUsers);

    return () => {
      socketInstance.disconnect();
      socketRef.current = null;
      setSocket(null);
      logger.debug('Socket disconnected', { userId: user._id });
    };
  }, [user?._id, effectiveToken]);

  return (
    <SocketContext.Provider value={{ socket, onlineUsers }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
