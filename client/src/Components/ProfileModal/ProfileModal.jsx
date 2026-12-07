import { Modal } from '@mantine/core';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useParams } from 'react-router-dom';
import { uploadImage } from '../../actions/UploadAction';
import { updateUser } from '../../actions/UserAction';
import { cn } from '../../utils/clsx';
import { buttonClass, secondaryButtonClass } from '../../utils/styles';
import { createLogger } from '../../utils/logger';

const logger = createLogger('profile-modal');

function ProfileModal({ modalOpened, setModalOpened, data }) {
  const { password, ...other } = data;
  const [formData, setFormData] = useState(other);
  const [profileImage, setProfileImage] = useState(null);
  const [coverImage, setCoverImage] = useState(null);
  const [saving, setSaving] = useState(false);
  const dispatch = useDispatch();
  const param = useParams();

  useEffect(() => {
    const { password: _pwd, ...rest } = data || {};
    setFormData(rest);
  }, [data, modalOpened]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const onImageChange = (event) => {
    if (event.target.files && event.target.files[0]) {
      const img = event.target.files[0];
      if (event.target.name === 'profileImage') {
        setProfileImage(img);
      } else {
        setCoverImage(img);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    const UserData = { ...formData };

    if (profileImage) {
      const imgData = new FormData();
      const fileName = Date.now() + profileImage.name;
      imgData.append('name', fileName);
      imgData.append('file', profileImage);
      UserData.profilePicture = fileName;

      try {
        await dispatch(uploadImage(imgData));
      } catch (error) {
        logger.error('Failed to upload profile image', error);
      }
    }

    if (coverImage) {
      const imgData = new FormData();
      const fileName = Date.now() + coverImage.name;
      imgData.append('name', fileName);
      imgData.append('file', coverImage);
      UserData.coverPicture = fileName;

      try {
        await dispatch(uploadImage(imgData));
      } catch (error) {
        logger.error('Failed to upload cover image', error);
      }
    }

    await dispatch(updateUser(param.id || data._id, UserData));
    setProfileImage(null);
    setCoverImage(null);
    setSaving(false);
    setModalOpened(false);
  };

  const modalInputClass =
    'w-full rounded-lg border border-fbBorder bg-fbInput px-3.5 py-2.5 text-sm text-fbText placeholder:text-fbMuted outline-none focus:bg-white focus:border-fbBlue focus:ring-2 focus:ring-fbBlue/15 transition';

  return (
    <Modal
      opened={modalOpened}
      onClose={() => setModalOpened(false)}
      title={<span className="text-lg font-bold text-fbText">Edit profile</span>}
      centered
      size="lg"
      radius="lg"
      overlayProps={{
        color: '#F0F2F5',
        opacity: 0.75,
        blur: 3,
      }}
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-fbMuted mb-1">First name</label>
            <input
              type="text"
              placeholder="First Name"
              className={modalInputClass}
              name="firstname"
              onChange={handleChange}
              value={formData.firstname || ''}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-fbMuted mb-1">Last name</label>
            <input
              type="text"
              placeholder="Last Name"
              className={modalInputClass}
              name="lastname"
              onChange={handleChange}
              value={formData.lastname || ''}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-fbMuted mb-1">Work / Bio</label>
          <input
            type="text"
            placeholder="Works at..."
            className={modalInputClass}
            name="worksAt"
            onChange={handleChange}
            value={formData.worksAt || ''}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-fbMuted mb-1">Lives in</label>
            <input
              type="text"
              placeholder="City"
              className={modalInputClass}
              name="livesin"
              onChange={handleChange}
              value={formData.livesin || ''}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-fbMuted mb-1">Country</label>
            <input
              type="text"
              placeholder="Country"
              className={modalInputClass}
              name="country"
              onChange={handleChange}
              value={formData.country || ''}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-fbMuted mb-1">Relationship status</label>
          <input
            type="text"
            placeholder="e.g. Single, Married, In a relationship"
            className={modalInputClass}
            name="relationship"
            onChange={handleChange}
            value={formData.relationship || ''}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="border border-fbDivider rounded-xl p-3 bg-fbInput/60">
            <label className="block text-xs font-semibold text-fbText mb-1.5">
              Profile picture
            </label>
            <input
              type="file"
              name="profileImage"
              accept="image/*"
              onChange={onImageChange}
              className="text-xs text-fbMuted w-full file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-fbBlueLight file:text-fbBlue hover:file:bg-fbBlue/20 cursor-pointer"
            />
          </div>
          <div className="border border-fbDivider rounded-xl p-3 bg-fbInput/60">
            <label className="block text-xs font-semibold text-fbText mb-1.5">
              Cover photo
            </label>
            <input
              type="file"
              name="coverImage"
              accept="image/*"
              onChange={onImageChange}
              className="text-xs text-fbMuted w-full file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-fbBlueLight file:text-fbBlue hover:file:bg-fbBlue/20 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-fbHover">
          <button
            type="button"
            onClick={() => setModalOpened(false)}
            className={cn(secondaryButtonClass, 'px-4 py-2 text-sm')}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className={cn(buttonClass, 'px-5 py-2 text-sm')}
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default ProfileModal;
