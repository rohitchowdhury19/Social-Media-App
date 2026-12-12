import mongoose from 'mongoose';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6}$/;

export const isValidObjectId = (value) =>
  typeof value === 'string' &&
  OBJECT_ID_REGEX.test(value) &&
  mongoose.Types.ObjectId.isValid(value);

export const isPlainString = (value) => typeof value === 'string';

export const isValidEmail = (value) => {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 && normalized.length <= 254 && EMAIL_REGEX.test(normalized);
};

export const isValidOtp = (value) =>
  typeof value === 'string' && OTP_REGEX.test(value.trim());

export const isSafeMediaPath = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return false;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return false;
  }

  // Allow http(s) URLs, root-relative paths, or plain stored filenames
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  return !trimmed.includes('..');
};

export const pickAllowedFields = (source, allowedKeys) => {
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return {};
  }
  const result = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
};

const sendValidationError = (res, errors) => {
  const firstMessage = errors[0]?.message || 'Invalid request data.';
  return res.status(400).json({
    message: firstMessage,
    errors,
  });
};

/**
 * Validate route parameters (e.g. MongoDB ObjectIds).
 * @param {Record<string, 'objectId' | ((val: any) => string | null)>} rules
 */
export const validateParams = (rules) => (req, res, next) => {
  const errors = [];

  for (const [paramName, rule] of Object.entries(rules)) {
    const value = req.params?.[paramName];
    if (rule === 'objectId') {
      if (!isValidObjectId(value)) {
        errors.push({
          field: paramName,
          message: `Invalid ${paramName} parameter.`,
        });
      }
    } else if (typeof rule === 'function') {
      const msg = rule(value);
      if (msg) {
        errors.push({ field: paramName, message: msg });
      }
    }
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors);
  }
  return next();
};

const validateSingleField = (field, value, rule) => {
  const label = rule.label || field;
  const normalizedValue =
    typeof value === 'string' && rule.trim !== false ? value.trim() : value;
  const isMissing =
    normalizedValue === undefined ||
    normalizedValue === null ||
    (typeof normalizedValue === 'string' && rule.trim !== false && normalizedValue === '');

  if (isMissing) {
    if (rule.required) {
      return {
        error: `${label} is required.`,
      };
    }
    return { value: normalizedValue };
  }

  const type = rule.type || 'string';

  if (type === 'string') {
    if (typeof normalizedValue !== 'string') {
      return { error: `${label} must be a string.` };
    }
    const processed = normalizedValue;
    if (rule.minLength !== undefined && processed.length < rule.minLength) {
      return {
        error:
          rule.minLengthMessage ||
          `${label} must be at least ${rule.minLength} characters long.`,
      };
    }
    if (rule.maxLength !== undefined && processed.length > rule.maxLength) {
      return {
        error: `${label} must not exceed ${rule.maxLength} characters.`,
      };
    }
    if (rule.pattern && !rule.pattern.test(processed)) {
      return { error: rule.patternMessage || `${label} format is invalid.` };
    }
    if (rule.enum && !rule.enum.includes(processed)) {
      return { error: `${label} must be one of: ${rule.enum.join(', ')}.` };
    }
    return { value: rule.lowercase ? processed.toLowerCase() : processed };
  }

  if (type === 'email') {
    if (!isValidEmail(value)) {
      return { error: rule.message || 'Please enter a valid email address.' };
    }
    return { value: value.trim().toLowerCase() };
  }

  if (type === 'otp') {
    if (!isValidOtp(value)) {
      return { error: 'Please enter a valid 6-digit OTP.' };
    }
    return { value: value.trim() };
  }

  if (type === 'objectId') {
    if (!isValidObjectId(value)) {
      return { error: `${label} must be a valid ID.` };
    }
    return { value };
  }

  if (type === 'mediaPath') {
    if (typeof value !== 'string') {
      return { error: `${label} must be a string.` };
    }
    const trimmed = value.trim();
    if (trimmed && !isSafeMediaPath(trimmed)) {
      return { error: `${label} contains an invalid URL or path.` };
    }
    return { value: trimmed };
  }

  if (type === 'number') {
    const num = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(num)) {
      return { error: `${label} must be a valid number.` };
    }
    if (rule.min !== undefined && num < rule.min) {
      return { error: `${label} must be at least ${rule.min}.` };
    }
    if (rule.max !== undefined && num > rule.max) {
      return { error: `${label} must not exceed ${rule.max}.` };
    }
    return { value: num };
  }

  if (type === 'boolean') {
    if (typeof value !== 'boolean') {
      return { error: `${label} must be a boolean.` };
    }
    return { value };
  }

  if (type === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return { error: `${label} must be an object.` };
    }
    return { value };
  }

  return { value };
};

/**
 * Validate `req.body` against a field schema and optional cross-field validator.
 * @param {Record<string, object>} schema
 * @param {{ custom?: (body: object, req: import('express').Request) => string | null }} [options]
 */
export const validateBody = (schema, options = {}) => (req, res, next) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return sendValidationError(res, [{ field: 'body', message: 'Request body must be a JSON object.' }]);
  }

  const errors = [];

  for (const [field, rule] of Object.entries(schema)) {
    const { error, value } = validateSingleField(field, req.body[field], rule);
    if (error) {
      errors.push({ field, message: error });
    } else if (value !== undefined && Object.prototype.hasOwnProperty.call(req.body, field)) {
      req.body[field] = value;
    }
  }

  if (errors.length === 0 && typeof options.custom === 'function') {
    const customError = options.custom(req.body, req);
    if (customError) {
      errors.push({ field: 'body', message: customError });
    }
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors);
  }

  return next();
};
