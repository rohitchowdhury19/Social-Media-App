import fs from 'fs/promises';
import path from 'path';

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
]);

const ALLOWED_VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
]);

const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
const ALLOWED_VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.ogg']);

export const getAllowedOrigins = () => {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const extraOrigins = String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return Array.from(
    new Set([
      clientUrl,
      'http://localhost',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      ...extraOrigins,
    ])
  );
};

/**
 * Set baseline HTTP security response headers (zero-dependency Helmet alternative).
 */
export const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), payment=(), usb=()');

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
};

const sanitizeObjectInPlace = (target) => {
  if (!target || typeof target !== 'object') return;

  if (Array.isArray(target)) {
    for (const item of target) {
      sanitizeObjectInPlace(item);
    }
    return;
  }

  for (const key of Object.keys(target)) {
    if (BLOCKED_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
      delete target[key];
      continue;
    }
    sanitizeObjectInPlace(target[key]);
  }
};

/**
 * Strip MongoDB operator keys (`$...`, keys containing `.`) and prototype-pollution keys
 * from `req.body`, `req.query`, and `req.params`.
 */
export const sanitizeRequest = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  next();
};

export const isAllowedUploadFile = (file) => {
  if (!file) return false;
  const mime = String(file.mimetype || '').toLowerCase();
  const ext = path.extname(String(file.originalname || '')).toLowerCase();

  if (ALLOWED_IMAGE_MIME.has(mime)) {
    return !ext || ALLOWED_IMAGE_EXT.has(ext);
  }
  if (ALLOWED_VIDEO_MIME.has(mime)) {
    return !ext || ALLOWED_VIDEO_EXT.has(ext);
  }
  return false;
};

export const hasValidMediaSignature = (buffer, mimetype) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  const mime = String(mimetype || '').toLowerCase();

  // JPEG: FF D8 FF
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (mime === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  // GIF: GIF8
  if (mime === 'image/gif') {
    return buffer.subarray(0, 4).toString('ascii') === 'GIF8';
  }
  // WebP: RIFF....WEBP
  if (mime === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  // MP4 / QuickTime: ....ftyp
  if (mime === 'video/mp4' || mime === 'video/quicktime') {
    return buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  // WebM: 1A 45 DF A3
  if (mime === 'video/webm') {
    return (
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    );
  }
  // Ogg: OggS
  if (mime === 'video/ogg') {
    return buffer.subarray(0, 4).toString('ascii') === 'OggS';
  }

  return false;
};

export const verifyDiskUploadSignature = async (req, res, next) => {
  if (!req.file?.path) {
    return next();
  }

  try {
    const handle = await fs.open(req.file.path, 'r');
    try {
      const header = Buffer.alloc(16);
      const { bytesRead } = await handle.read(header, 0, 16, 0);
      const slice = header.subarray(0, bytesRead);

      if (!hasValidMediaSignature(slice, req.file.mimetype)) {
        await handle.close();
        await fs.unlink(req.file.path).catch(() => {});
        return res.status(400).json({
          message: 'Uploaded file content does not match a supported image or video format.',
        });
      }
    } finally {
      await handle.close().catch(() => {});
    }
    return next();
  } catch {
    await fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ message: 'Unable to validate uploaded file.' });
  }
};
