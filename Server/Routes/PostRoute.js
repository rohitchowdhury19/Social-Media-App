import express from 'express';
import multer from 'multer';
import {
  commentPost,
  createPost,
  deletePost,
  getPost,
  imagekitAuth,
  like_dislike_Post,
  timeline,
  updatePost,
} from '../Controllers/PostController.js';
import { isValidObjectId, validateBody, validateParams } from '../Middleware/validate.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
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

const postIdParam = validateParams({ id: 'objectId' });

const createPostValidation = validateBody(
  {
    userId: { type: 'objectId', required: true, label: 'User ID' },
    desc: { type: 'string', maxLength: 2000, label: 'Caption' },
    image: { type: 'mediaPath', label: 'Media URL' },
    imageFileId: { type: 'string', maxLength: 200, label: 'Image file ID' },
    mediaType: { type: 'string', enum: ['image', 'video'], label: 'Media type' },
  },
  {
    custom: (body, req) => {
      if (!body.desc && !body.image && !req.file) {
        return 'Post must include text or an image/video.';
      }
      return null;
    },
  }
);

const updatePostValidation = validateBody({
  userId: { type: 'objectId', required: true, label: 'User ID' },
  desc: { type: 'string', maxLength: 2000, label: 'Caption' },
  image: { type: 'mediaPath', label: 'Media URL' },
  imageFileId: { type: 'string', maxLength: 200, label: 'Image file ID' },
  mediaType: { type: 'string', enum: ['image', 'video'], label: 'Media type' },
});

const deletePostValidation = validateBody(
  {
    userId: { type: 'objectId', label: 'User ID' },
    _id: { type: 'objectId', label: 'Authenticated user ID' },
  },
  {
    custom: (body) => {
      if (!isValidObjectId(body.userId) && !isValidObjectId(body._id)) {
        return 'A valid user ID is required to delete this post.';
      }
      return null;
    },
  }
);

const likePostValidation = validateBody({
  userId: { type: 'objectId', required: true, label: 'User ID' },
});

const commentPostValidation = validateBody({
  userId: { type: 'objectId', required: true, label: 'User ID' },
  name: { type: 'string', required: true, minLength: 1, maxLength: 100, label: 'Name' },
  text: { type: 'string', required: true, minLength: 1, maxLength: 1000, label: 'Comment' },
});

router.get('/imagekit/auth', imagekitAuth);
router.post('/', upload.single('image'), createPostValidation, createPost);
router.get('/:id', postIdParam, getPost);
router.put('/:id', postIdParam, updatePostValidation, updatePost);
router.delete('/:id', postIdParam, deletePostValidation, deletePost);
router.put('/:id/like_dislike', postIdParam, likePostValidation, like_dislike_Post);
router.put('/:id/comment', postIdParam, commentPostValidation, commentPost);
router.get('/:id/timeline', postIdParam, timeline);

export default router;
