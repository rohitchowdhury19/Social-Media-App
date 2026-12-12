import express from 'express';
import multer from 'multer';
import path from 'path';
import { createLogger } from '../utils/logger.js';

const router = express.Router();
const logger = createLogger('upload');

const sanitizeFilename = (rawName, originalName = 'upload') => {
  const base = path.basename(String(rawName || '').trim() || originalName);
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return `${Date.now()}_file`;
  }
  return cleaned;
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'public/images');
  },
  filename: (req, file, cb) => {
    const safeName = req.body.name
      ? sanitizeFilename(req.body.name, file.originalname)
      : `${Date.now()}_${sanitizeFilename(file.originalname)}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype?.startsWith('image/') ||
      file.mimetype?.startsWith('video/')
    ) {
      cb(null, true);
    } else {
      const err = new Error('Only image and video files are allowed.');
      err.statusCode = 400;
      cb(err, false);
    }
  },
});

router.post('/', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'A valid image or video file is required.' });
  }

  try {
    return res.status(200).json('File Upload Successfully');
  } catch (error) {
    logger.error('File upload failed', { error });
    return res.status(500).json(error);
  }
});

export default router;
