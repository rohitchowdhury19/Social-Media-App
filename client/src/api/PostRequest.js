import axios from 'axios';
import { attachApiLogger } from '../utils/logger';
import { API_BASE_URL } from './config';

const API = attachApiLogger(axios.create({ baseURL: API_BASE_URL }), 'api:post');

export const getTimelinePosts = (id) => API.get(`/post/${id}/timeline`);
export const likePost = (id, userId) => API.put(`post/${id}/like_dislike`, { userId: userId })
export const commentPost = (id, comment) => API.put(`post/${id}/comment`, comment)
export const deletePost = (id, userId) => API.delete(`post/${id}`, { data: { userId } })
