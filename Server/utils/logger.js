const LOG_LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const SENSITIVE_KEY_PATTERN =
  /^(password|newPassword|confirmpass|token|accessToken|refreshToken|idToken|secret|clientSecret|authorization|cookie|credential|otp|otpHash)$/i;

const resolveMinLevel = () => {
  const configured = String(process.env.LOG_LEVEL || '').trim().toLowerCase();
  if (configured && configured in LOG_LEVELS) {
    return LOG_LEVELS[configured];
  }
  return process.env.NODE_ENV === 'production' ? LOG_LEVELS.info : LOG_LEVELS.debug;
};

const useJsonFormat = () => {
  const configured = String(process.env.LOG_FORMAT || '').trim().toLowerCase();
  if (configured === 'json') return true;
  if (configured === 'pretty') return false;
  return process.env.NODE_ENV === 'production';
};

const sanitizeValue = (value, seen = new WeakSet()) => {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(process.env.NODE_ENV !== 'production' && value.stack ? { stack: value.stack } : {}),
    };
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen));
  }

  const sanitized = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = sanitizeValue(val, seen);
    }
  }
  return sanitized;
};

const formatPrettyLine = ({ timestamp, level, scope, message, meta }) => {
  const levelTag = level.toUpperCase().padEnd(5, ' ');
  const scopeTag = scope ? `[${scope}]` : '';
  const base = `${timestamp} ${levelTag} ${scopeTag} ${message}`.replace(/\s+/g, ' ').trim();
  if (!meta || (typeof meta === 'object' && Object.keys(meta).length === 0)) {
    return base;
  }
  return `${base} ${JSON.stringify(meta)}`;
};

const writeLog = (level, scope, message, meta) => {
  if (LOG_LEVELS[level] < resolveMinLevel()) {
    return;
  }

  const timestamp = new Date().toISOString();
  const sanitizedMeta = meta !== undefined ? sanitizeValue(meta) : undefined;
  const entry = {
    timestamp,
    level,
    scope,
    message: String(message),
    ...(sanitizedMeta !== undefined ? { meta: sanitizedMeta } : {}),
  };

  const output = useJsonFormat() ? JSON.stringify(entry) : formatPrettyLine(entry);

  if (level === 'error') {
    console.error(output);
  } else if (level === 'warn') {
    console.warn(output);
  } else if (level === 'debug') {
    console.debug(output);
  } else {
    console.info(output);
  }
};

export const createLogger = (scope = 'app') => ({
  debug: (message, meta) => writeLog('debug', scope, message, meta),
  info: (message, meta) => writeLog('info', scope, message, meta),
  warn: (message, meta) => writeLog('warn', scope, message, meta),
  error: (message, meta) => writeLog('error', scope, message, meta),
  child: (subScope) => createLogger(`${scope}:${subScope}`),
});

const logger = createLogger('server');

export default logger;
