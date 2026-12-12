import axios from 'axios';
import { attachApiLogger } from '../utils/logger';
import { attachAuthInterceptor } from './authInterceptor';
import { API_BASE_URL } from './config';

const API = attachAuthInterceptor(
  attachApiLogger(axios.create({ baseURL: API_BASE_URL }), 'api:message')
);

export const getConversations = (userId) => API.get(`/conversation/${userId}`);
export const createConversation = (senderId, receiverId) =>
  API.post('/conversation', { senderId, receiverId });
export const getMessages = (conversationId) => API.get(`/message/${conversationId}`);
export const createMessage = (message) => API.post('/message', message);
export const markMessagesRead = (conversationId, userId) =>
  API.put(`/message/${conversationId}/read`, { userId });
export const reactToMessage = (messageId, userId, emoji) =>
  API.put(`/message/${messageId}/react`, { userId, emoji });
