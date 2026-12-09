const rawApiBaseUrl = process.env.REACT_APP_API_URL || 'http://localhost:4000';

export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, '');

export const SOCKET_URL =
  process.env.REACT_APP_SOCKET_URL ||
  (API_BASE_URL.startsWith('/') && typeof window !== 'undefined'
    ? window.location.origin
    : API_BASE_URL);
