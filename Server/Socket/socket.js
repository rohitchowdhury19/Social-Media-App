import { Server } from 'socket.io';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('socket');
let io;
const onlineUsers = new Map();

export const initSocket = (server) => {
    io = new Server(server, {
        cors: {
            origin: 'http://localhost:3000',
            methods: ['GET', 'POST', 'PUT']
        }
    });

    io.on('connection', (socket) => {
        logger.debug('Socket connected', { socketId: socket.id });

        socket.on('addUser', (userId) => {
            if (userId) {
                onlineUsers.set(userId, socket.id);
                logger.debug('User online', { userId, onlineCount: onlineUsers.size });
                io.emit('getUsers', Array.from(onlineUsers.keys()));
            }
        });

        socket.on('disconnect', () => {
            for (const [userId, socketId] of onlineUsers.entries()) {
                if (socketId === socket.id) {
                    onlineUsers.delete(userId);
                    logger.debug('User offline', { userId, onlineCount: onlineUsers.size });
                    break;
                }
            }
            io.emit('getUsers', Array.from(onlineUsers.keys()));
        });
    });
};

export const emitToUser = (userId, eventName, payload) => {
    const socketId = onlineUsers.get(userId?.toString());
    if (io && socketId) {
        io.to(socketId).emit(eventName, payload);
    }
};
