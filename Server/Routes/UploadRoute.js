import express from 'express';
import multer from 'multer';
import { createLogger } from '../utils/logger.js';

const router = express.Router();
const logger = createLogger('upload');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'public/images');
  },
  filename: (req, file, cb) => {
    const fallbackName = `${Date.now()}_${file.originalname.replace(/\s+/g, '_')}`;
    cb(null, req.body.name || fallbackName);
  },
});
const upload = multer({ storage });

router.post('/', upload.single('file'), (req, res) => {
  try {
    res.status(200).json('File Upload Successfully');
  } catch (error) {
    logger.error('File upload failed', { error });
    res.status(500).json(error);
  }
});

export default router;
