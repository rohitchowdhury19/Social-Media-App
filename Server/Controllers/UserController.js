import UserModel from '../Models/userModel.js';
import bcrypt from 'bcrypt';
import { createNotification } from './NotificationController.js';
import { pickAllowedFields } from '../Middleware/validate.js';
import { signAuthToken } from '../utils/jwt.js';
import {
  CACHE_TTL,
  cacheKeys,
  delCache,
  delCachePattern,
  getCache,
  getOrSetCache,
  setCache,
} from '../utils/cache.js';

const ALLOWED_USER_UPDATE_FIELDS = [
  'firstname',
  'lastname',
  'password',
  'about',
  'livesin',
  'worksAt',
  'country',
  'relationship',
  'profilePicture',
  'coverPicture',
];

const stripSensitive = (userDoc, includePrivate = false) => {
  const { password, googleId, isAdmin, ...otherDetails } = userDoc._doc || userDoc;
  if (includePrivate) {
    return { ...otherDetails, isAdmin };
  }
  const { email: _email, ...publicProfile } = otherDetails;
  return publicProfile;
};

// get All users (authenticated directory; strips sensitive PII)
export const getAllUsers = async (req, res) => {
  try {
    const users = await getOrSetCache(cacheKeys.allUsers(), CACHE_TTL.ALL_USERS, async () => {
      const docs = await UserModel.find();
      return docs.map((user) => stripSensitive(user, false));
    });

    res.status(200).json(users);
  } catch (error) {
    res.status(500).json(error);
  }
};

// get a user
export const getUser = async (req, res) => {
  const id = req.params.id;
  const isOwner = String(req.userId || '') === String(id);

  try {
    const cachedUser = await getCache(cacheKeys.user(id));
    if (cachedUser) {
      return res.status(200).json(stripSensitive(cachedUser, isOwner));
    }

    const user = await UserModel.findById(id);

    if (user) {
      const safeForCache = stripSensitive(user, false);
      await setCache(cacheKeys.user(id), safeForCache, CACHE_TTL.USER);
      return res.status(200).json(stripSensitive(user, isOwner));
    }
    return res.status(404).json({ message: 'User not found.' });
  } catch (error) {
    return res.status(500).json(error);
  }
};

// Update a user
export const updateUser = async (req, res) => {
  const id = req.params.id;
  const authUserId = req.userId || req.body._id;

  if (id !== authUserId) {
    return res.status(403).json('Access Denied! You can only update your own profile');
  }

  const updates = pickAllowedFields(req.body, ALLOWED_USER_UPDATE_FIELDS);
  if (updates.password === '') {
    delete updates.password;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'No valid profile fields provided to update.' });
  }

  if (updates.password) {
    const salt = await bcrypt.genSalt(10);
    const pass = updates.password.toString();
    updates.password = await bcrypt.hash(pass, salt);
  }

  try {
    const user = await UserModel.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    await delCache(cacheKeys.user(id), cacheKeys.allUsers());

    const token = signAuthToken({ email: user.email, id: user._id });

    return res.status(200).json({ user: stripSensitive(user, true), token });
  } catch (error) {
    return res.status(500).json(error);
  }
};

// Delete a User (only account owner or verified DB admin)
export const deleteUser = async (req, res) => {
  const id = req.params.id;
  const authUserId = req.userId || req.body._id;

  try {
    if (authUserId !== id) {
      const requester = await UserModel.findById(authUserId).select('isAdmin').lean();
      if (!requester?.isAdmin) {
        return res.status(403).json('Access Denied! You can only delete your own profile');
      }
    }

    const deleted = await UserModel.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'User not found.' });
    }

    await Promise.all([
      delCache(cacheKeys.user(id), cacheKeys.allUsers()),
      delCachePattern(cacheKeys.timelinePattern()),
    ]);
    return res.status(200).json('User deleted successfully');
  } catch (error) {
    return res.status(500).json(error);
  }
};

// Follow a User
export const followUser = async (req, res) => {
  const id = req.params.id;
  const _id = req.userId || req.body._id;

  if (_id === id) {
    return res.status(403).json('Action forbidden');
  }

  try {
    const [targetUser, currentUser] = await Promise.all([
      UserModel.findById(id),
      UserModel.findById(_id),
    ]);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (!targetUser.followers.includes(_id)) {
      await targetUser.updateOne({ $push: { followers: _id } });
      await currentUser.updateOne({ $push: { following: id } });
      await delCache(
        cacheKeys.user(id),
        cacheKeys.user(_id),
        cacheKeys.allUsers(),
        cacheKeys.timeline(_id)
      );
      await createNotification({
        recipientId: id,
        senderId: _id,
        type: 'follow',
        text: 'started following you',
      });

      return res.status(200).json('User Followed!');
    }

    return res.status(403).json('User is Already followed by you');
  } catch (error) {
    return res.status(500).json(error);
  }
};

// UnFollow a User
export const UnFollowUser = async (req, res) => {
  const id = req.params.id;
  const _id = req.userId || req.body._id;

  if (_id === id) {
    return res.status(403).json('Action forbidden');
  }

  try {
    const [targetUser, currentUser] = await Promise.all([
      UserModel.findById(id),
      UserModel.findById(_id),
    ]);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (targetUser.followers.includes(_id)) {
      await targetUser.updateOne({ $pull: { followers: _id } });
      await currentUser.updateOne({ $pull: { following: id } });
      await delCache(
        cacheKeys.user(id),
        cacheKeys.user(_id),
        cacheKeys.allUsers(),
        cacheKeys.timeline(_id)
      );

      return res.status(200).json('User Unfollowed!');
    }

    return res.status(403).json('User is not followed by you');
  } catch (error) {
    return res.status(500).json(error);
  }
};
