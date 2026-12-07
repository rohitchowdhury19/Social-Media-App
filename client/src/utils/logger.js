const LOG_LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const SENSITIVE_KEY_PATTERN =
  /^(password|newPassword|confirmpass|token|accessToken|refreshToken|idToken|secret|authorization|credential|otp)$/i;

const getDefaultLevel = () => {
  const configured = String(process.env.REACT_APP_LOG_LEVEL || '')
    .trim()
    .toLowerCase();
  if (configured && configured in LOG_LEVELS) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') return 'warn';
  if (process.env.NODE_ENV === 'test') return 'error';
  return 'debug';
};

let activeLevelName = getDefaultLevel();

export const setLogLevel = (levelName) => {
  const normalized = String(levelName || '').trim().toLowerCase();
  if (normalized in LOG_LEVELS) {
    activeLevelName = normalized;
  }
};

export const getLogLevel = () => activeLevelName;

const sanitizeMeta = (value, seen = new WeakSet()) => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Error) {
    return value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMeta(item, seen));
  }

  const sanitized = {};
  for (const [key, val] of Object.entries(value)) {
    sanitized[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : sanitizeMeta(val, seen);
  }
  return sanitized;
};

const emit = (level, scope, message, ...args) => {
  if (LOG_LEVELS[level] < LOG_LEVELS[activeLevelName]) {
    return;
  }

  const time = new Date().toISOString().slice(11, 23);
  const prefix = `[${time}] [${level.toUpperCase()}] [${scope}]`;
  const sanitizedArgs = args.map((arg) => sanitizeMeta(arg));

  if (level === 'error') {
    console.error(prefix, message, ...sanitizedArgs);
  } else if (level === 'warn') {
    console.warn(prefix, message, ...sanitizedArgs);
  } else if (level === 'debug') {
    console.debug(prefix, message, ...sanitizedArgs);
  } else {
    console.info(prefix, message, ...sanitizedArgs);
  }
};

export const createLogger = (scope = 'app') => ({
  debug: (message, ...args) => emit('debug', scope, message, ...args),
  info: (message, ...args) => emit('info', scope, message, ...args),
  warn: (message, ...args) => emit('warn', scope, message, ...args),
  error: (message, ...args) => emit('error', scope, message, ...args),
  child: (subScope) => createLogger(`${scope}:${subScope}`),
});

export const attachApiLogger = (apiInstance, scope = 'api') => {
  if (!apiInstance?.interceptors?.request || !apiInstance?.interceptors?.response) {
    return apiInstance;
  }

  const apiLogger = createLogger(scope);

  apiInstance.interceptors.request.use(
    (config) => {
      const method = String(config?.method || 'GET').toUpperCase();
      apiLogger.debug(`Request ${method} ${config?.url || ''}`);
      return config;
    },
    (error) => {
      apiLogger.error('Request setup failed', error);
      return Promise.reject(error);
    }
  );

  apiInstance.interceptors.response.use(
    (response) => {
      const method = String(response?.config?.method || 'GET').toUpperCase();
      apiLogger.debug(`Response ${response?.status} ${method} ${response?.config?.url || ''}`);
      return response;
    },
    (error) => {
      const method = String(error?.config?.method || 'GET').toUpperCase();
      const url = error?.config?.url || '';
      const status = error?.response?.status;
      const message = error?.response?.data?.message || error?.message || 'API error';
      apiLogger.warn(`API error ${status || 'NETWORK'} ${method} ${url}: ${message}`);
      return Promise.reject(error);
    }
  );

  return apiInstance;
};

const logger = createLogger('client');

export default logger;
