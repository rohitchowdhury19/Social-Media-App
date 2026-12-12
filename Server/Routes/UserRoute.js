import express from 'express';
import {
  UnFollowUser,
  deleteUser,
  followUser,
  getAllUsers,
  getUser,
  updateUser,
} from '../Controllers/UserController.js';
import authMiddleWare from '../Middleware/authMiddleWare.js';
import { validateBody, validateParams } from '../Middleware/validate.js';

const router = express.Router();

const userIdParam = validateParams({ id: 'objectId' });

const updateUserValidation = validateBody({
  firstname: { type: 'string', minLength: 1, maxLength: 50, label: 'First name' },
  lastname: { type: 'string', minLength: 1, maxLength: 50, label: 'Last name' },
  password: {
    type: 'string',
    trim: false,
    minLength: 6,
    maxLength: 128,
    minLengthMessage: 'Password must be at least 6 characters long.',
    label: 'Password',
  },
  about: { type: 'string', maxLength: 500, label: 'About' },
  livesin: { type: 'string', maxLength: 100, label: 'Lives in' },
  worksAt: { type: 'string', maxLength: 100, label: 'Works at' },
  country: { type: 'string', maxLength: 100, label: 'Country' },
  relationship: { type: 'string', maxLength: 60, label: 'Relationship status' },
  profilePicture: { type: 'mediaPath', label: 'Profile picture' },
  coverPicture: { type: 'mediaPath', label: 'Cover picture' },
});

const followValidation = validateBody({
  _id: { type: 'objectId', required: true, label: 'Follower user ID' },
});

router.get('/', authMiddleWare, getAllUsers);
router.get('/:id', userIdParam, authMiddleWare, getUser);
router.put('/:id', userIdParam, authMiddleWare, updateUserValidation, updateUser);
router.delete('/:id', userIdParam, authMiddleWare, deleteUser);
router.put('/:id/follow', userIdParam, authMiddleWare, followValidation, followUser);
router.put('/:id/unfollow', userIdParam, authMiddleWare, followValidation, UnFollowUser);

export default router;
