import { Modal } from '@mantine/core';
import PostShare from '../PostShare/PostShare';

function ShareModal({ modalOpened, setModalOpened }) {
  return (
    <Modal
      opened={modalOpened}
      onClose={() => setModalOpened(false)}
      title={<span className="text-lg font-bold text-fbText">Create post</span>}
      centered
      size="lg"
      radius="lg"
      overlayProps={{
        color: '#F0F2F5',
        opacity: 0.75,
        blur: 3,
      }}
    >
      <PostShare compact onPostSuccess={() => setModalOpened(false)} />
    </Modal>
  );
}

export default ShareModal;