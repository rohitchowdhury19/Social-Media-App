import * as UploadApi from '../api/UploadRequest'
import { createLogger } from '../utils/logger'

const logger = createLogger('upload-action')

export const uploadImage = (data) => async () => {

    try {
        return await UploadApi.uploadImage(data)
    } catch (error) {
        logger.error('Failed to upload image', error)
        throw error
    }
}

export const uploadToImageKit = (file) => async () => {
    try {
        return await UploadApi.uploadToImageKit(file)
    } catch (error) {
        logger.error('Failed to upload media to ImageKit', error)
        throw error
    }
}


export const uploadPost = (data) => async (dispatch) => {
    dispatch({ type: 'UPLOAD_START' })
    try {
        const newPost = await UploadApi.uploadPost(data)
        dispatch({ type: 'UPLOAD_SUCCESS', data: newPost.data })
    } catch (error) {
        logger.error('Failed to create post', error)
        dispatch({ type: 'UPLOAD_FAIL' })
    }
}
