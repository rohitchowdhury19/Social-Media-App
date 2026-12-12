import { getImageKitAuth, uploadImage, uploadToImageKit } from '../api/UploadRequest';

export const uploadChatMedia = async (file) => {
  if (!file) {
    throw new Error('No file selected');
  }

  const mediaType = file.type?.startsWith('video/') ? 'video' : 'image';

  // Try ImageKit first only when properly configured, otherwise store via local /upload/
  try {
    const envPublicKey = process.env.REACT_APP_IMAGEKIT_PUBLIC_KEY;
    if (envPublicKey && !envPublicKey.includes('your_')) {
      const result = await uploadToImageKit(file);
      return {
        url: result.url,
        fileId: result.fileId || '',
        mediaType,
      };
    }

    const { data: authParams } = await getImageKitAuth();
    if (authParams?.publicKey && !String(authParams.publicKey).includes('your_')) {
      const result = await uploadToImageKit(file);
      return {
        url: result.url,
        fileId: result.fileId || '',
        mediaType,
      };
    }
  } catch {
    // Fallback cleanly to local Express disk storage
  }

  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `${Date.now()}_${sanitizedName}`;
  const formData = new FormData();
  formData.append('name', fileName);
  formData.append('file', file);

  await uploadImage(formData);

  return {
    url: fileName,
    fileId: '',
    mediaType,
  };
};
