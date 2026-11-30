import publicFolder from './publicFolder';

export function getMediaUrl(path) {
  if (!path) return '';
  return path.startsWith('http') ? path : `${publicFolder}${path}`;
}

export function getAvatarUrl(user) {
  if (user?.profilePicture) {
    return getMediaUrl(user.profilePicture);
  }
  return `${publicFolder}defaultProfile.png`;
}

export function getCoverUrl(user) {
  if (user?.coverPicture) {
    return getMediaUrl(user.coverPicture);
  }
  return `${publicFolder}defaultCover.jpg`;
}
