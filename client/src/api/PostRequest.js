import axios from 'axios';
import { attachApiLogger } from '../utils/logger';

const API = attachApiLogger(axios.create({ baseURL: 'http://localhost:4000' }), 'api:post');

export const getTimelinePosts = (id) => API.get(`/post/${id}/timeline`);
export const likePost = (id, userId) => API.put(`post/${id}/like_dislike`, { userId: userId })
export const commentPost = (id, comment) => API.put(`post/${id}/comment`, comment)
export const deletePost = (id, userId) => API.delete(`post/${id}`, { data: { userId } })
