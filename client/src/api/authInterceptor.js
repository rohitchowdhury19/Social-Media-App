export const getStoredAuthToken = () => {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    const raw = window.localStorage.getItem('profile');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return parsed?.token ? String(parsed.token) : '';
  } catch {
    return '';
  }
};

export const attachAuthInterceptor = (apiInstance) => {
  if (!apiInstance?.interceptors?.request) return apiInstance;

  apiInstance.interceptors.request.use((req) => {
    const token = getStoredAuthToken();
    if (token) {
      req.headers.Authorization = `Bearer ${token}`;
    }
    return req;
  });

  return apiInstance;
};
