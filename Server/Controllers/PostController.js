import postModel from '../Models/postModel.js';
import mongoose from 'mongoose';
import UserModel from '../Models/userModel.js';
import { createNotification } from './NotificationController.js';
import imagekit from '../config/imagekit.js';
import { hasValidMediaSignature } from '../Middleware/security.js';
import { pickAllowedFields } from '../Middleware/validate.js';
import { createLogger } from '../utils/logger.js';
import {
  CACHE_TTL,
  cacheKeys,
  delCache,
  getCache,
  getOrSetCache,
  setCache,
} from '../utils/cache.js';

const logger = createLogger('post');
const ALLOWED_POST_CREATE_FIELDS = ['userId', 'desc', 'image', 'imageFileId', 'mediaType'];
const ALLOWED_POST_UPDATE_FIELDS = ['desc', 'image', 'imageFileId', 'mediaType'];

const invalidateTimelinesForAuthor = async (authorId) => {
  if (!authorId) return;
  const keys = [cacheKeys.timeline(authorId.toString())];

  try {
    const author = await UserModel.findById(authorId).select('followers').lean();
    if (Array.isArray(author?.followers)) {
      for (const followerId of author.followers) {
        if (followerId) {
          keys.push(cacheKeys.timeline(followerId.toString()));
        }
      }
    }
  } catch (err) {
    logger.debug('Failed to load followers for timeline invalidation', { authorId, error: err });
  }

  await delCache(...keys);
};

// ImageKit auth params for client-side upload
export const imagekitAuth = (req, res) => {
  try {
    const authParams = imagekit.getAuthenticationParameters();
    res.status(200).json({
      ...authParams,
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    });
  } catch (error) {
    res.status(500).json(error);
  }
};

// Create new post
export const createPost = async (req, res) => {
  try {
    const postFields = pickAllowedFields(req.body, ALLOWED_POST_CREATE_FIELDS);
    if (String(postFields.userId) !== String(req.userId)) {
      return res.status(403).json({ message: 'You can only create posts for your own account.' });
    }

    let image = postFields.image;
    let imageFileId = postFields.imageFileId;

    if (req.file) {
      if (!hasValidMediaSignature(req.file.buffer, req.file.mimetype)) {
        return res.status(400).json({
          message: 'Uploaded file content does not match a supported image or video format.',
        });
      }

      const result = await imagekit.upload({
        file: req.file.buffer,
        fileName: req.file.originalname,
        folder: '/posts',
      });
      image = result.url;
      imageFileId = result.fileId;
    }

    const newPost = new postModel({
      ...postFields,
      ...(image && { image }),
      ...(imageFileId && { imageFileId }),
    });

    await newPost.save();
    await invalidateTimelinesForAuthor(newPost.userId);
    return res.status(200).json(newPost);
  } catch (error) {
    return res.status(500).json(error);
  }
};

// get a post
export const getPost = async (req, res) => {
  const id = req.params.id;

  try {
    const cachedPost = await getCache(cacheKeys.post(id));
    if (cachedPost) {
      return res.status(200).json(cachedPost);
    }

    const post = await postModel.findById(id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    await setCache(cacheKeys.post(id), post.toObject(), CACHE_TTL.POST);
    return res.status(200).json(post);
  } catch (error) {
    return res.status(500).json(error);
  }
};

// Update a Post
export const updatePost = async (req, res) => {
  const postId = req.params.id;
  const authUserId = req.userId || req.body.userId;

  try {
    const post = await postModel.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    if (post.userId !== authUserId) {
      return res.status(403).json('Action forbidden');
    }

    const updates = pickAllowedFields(req.body, ALLOWED_POST_UPDATE_FIELDS);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid fields provided to update.' });
    }

    if (
      updates.imageFileId &&
      post.imageFileId &&
      updates.imageFileId !== post.imageFileId
    ) {
      try {
        await imagekit.deleteFile(post.imageFileId);
      } catch (err) {
        logger.error('ImageKit delete failed on update', { postId, error: err });
      }
    }

    await post.updateOne({ $set: updates });
    await Promise.all([
      delCache(cacheKeys.post(postId)),
      invalidateTimelinesForAuthor(post.userId),
    ]);
    return res.status(200).json('Post Updated Successfully!');
  } catch (error) {
    return res.status(500).json(error);
  }
};

// delete a post
export const deletePost = async (req, res) => {
  const id = req.params.id;
  const requestUserId = req.userId || req.body.userId || req.body._id;

  try {
    const post = await postModel.findById(id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    if (post.userId !== requestUserId) {
      return res.status(403).json('Action forbidden');
    }

    if (post.imageFileId) {
      try {
        await imagekit.deleteFile(post.imageFileId);
      } catch (err) {
        logger.error('ImageKit delete failed', { postId: id, error: err });
      }
    }

    await post.deleteOne();
    await Promise.all([
      delCache(cacheKeys.post(id)),
      invalidateTimelinesForAuthor(post.userId),
    ]);
    return res.status(200).json('Post deleted Successfully!');
  } catch (error) {
    return res.status(500).json(error);
  }
};

// Like/Dislike a Post
export const like_dislike_Post = async (req, res) => {
  const id = req.params.id;
  const { userId } = req.body;

  if (String(userId) !== String(req.userId)) {
    return res.status(403).json({ message: 'Cannot like posts on behalf of another user.' });
  }

  try {
    const post = await postModel.findById(id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    if (!post.likes.includes(userId)) {
      await post.updateOne({ $push: { likes: userId } });
      await Promise.all([
        delCache(cacheKeys.post(id)),
        invalidateTimelinesForAuthor(post.userId),
      ]);
      await createNotification({
        recipientId: post.userId,
        senderId: userId,
        type: 'like',
        postId: post._id.toString(),
        text: 'liked your post',
      });
      return res.status(200).json('Post liked.');
    }

    await post.updateOne({ $pull: { likes: userId } });
    await Promise.all([
      delCache(cacheKeys.post(id)),
      invalidateTimelinesForAuthor(post.userId),
    ]);
    return res.status(200).json('Post unliked.');
  } catch (error) {
    return res.status(500).json(error);
  }
};

// Comment on a post
export const commentPost = async (req, res) => {
  const id = req.params.id;
  const { userId, name, text } = req.body;

  if (String(userId) !== String(req.userId)) {
    return res.status(403).json({ message: 'Cannot comment on behalf of another user.' });
  }

  if (!text || !text.trim()) {
    return res.status(400).json('Comment cannot be empty.');
  }

  try {
    const post = await postModel.findById(id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    const comment = {
      userId,
      name: name.trim(),
      text: text.trim(),
      createdAt: new Date(),
    };

    post.comments.push(comment);
    await post.save();
    await Promise.all([
      delCache(cacheKeys.post(id)),
      invalidateTimelinesForAuthor(post.userId),
    ]);

    return res.status(200).json(post.comments[post.comments.length - 1]);
  } catch (error) {
    return res.status(500).json(error);
  }
};

// Get timeline Posts
export const timeline = async (req, res) => {
  const userId = req.params.id;

  if (String(userId) !== String(req.userId)) {
    return res.status(403).json({ message: 'Access denied to another user timeline.' });
  }

  try {
    const posts = await getOrSetCache(cacheKeys.timeline(userId), CACHE_TTL.TIMELINE, async () => {
      const currenUserPosts = await postModel.find({ userId }).lean();
      const followingUserPosts = await UserModel.aggregate([
        {
          $match: {
            _id: new mongoose.Types.ObjectId(userId),
          },
        },
        {
          $lookup: {
            from: 'posts',
            localField: 'following',
            foreignField: 'userId',
            as: 'followingUserPosts',
          },
        },
        {
          $project: {
            followingUserPosts: 1,
            _id: 0,
          },
        },
      ]);

      return currenUserPosts
        .concat(...(followingUserPosts[0]?.followingUserPosts || []))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    });

    res.status(200).json(posts);
  } catch (error) {
    res.status(500).json(error);
  }
};
