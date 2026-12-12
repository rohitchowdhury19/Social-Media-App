import axios from 'axios';
import { attachApiLogger } from '../utils/logger';
import { attachAuthInterceptor } from './authInterceptor';
import { API_BASE_URL } from './config';

const API = attachAuthInterceptor(
  attachApiLogger(axios.create({ baseURL: API_BASE_URL }), 'api:notification')
);

export const getNotifications = (userId) => API.get(`/notification/${userId}`);
export const markNotificationRead = (id) => API.put(`/notification/${id}/read`);
export const markAllNotificationsRead = (userId) => API.put(`/notification/${userId}/read-all`);
