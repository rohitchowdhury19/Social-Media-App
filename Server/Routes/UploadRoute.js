import express from 'express';
import multer from 'multer';
import { createLogger } from '../utils/logger.js';

const router = express.Router();
const logger = createLogger('upload');

// use for upload the image, video and more...

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "public/images");
    },
    filename: (req, file, cb) => {
        cb(null, req.body.name);
    },
});
const upload = multer({ storage: storage });


router.post('/', upload.single("file"), (req, res) => {
    try {
        res.status(200).json("File Upload Successfully");
    } catch (error) {
        logger.error('File upload failed', { error });
        res.status(500).json(error);
    }
})


export default router;
