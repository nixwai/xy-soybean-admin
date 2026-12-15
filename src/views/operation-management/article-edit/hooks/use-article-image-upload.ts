import { COVER_IMAGE_UPLOAD_TYPES } from '@/constants/image-upload';
import { prepareImageUpload } from '@/utils/image-upload';
import { fetchArticleImageUpload, fetchArticleImageUploadCover } from '@/service/api';
import { isArticleImageUrl } from '@/views/operation-management/utils/article-image-url';
import { getArticleRequestError } from '../utils/article-error';

async function uploadImage(image: File, request: typeof fetchArticleImageUpload) {
  const { data, error } = await request(image).catch(() => {
    throw new Error('图片上传失败，请重试');
  });
  if (error) throw new Error(getArticleRequestError(error).message ?? '图片上传失败，请重试');
  if (
    !data ||
    !isArticleImageUrl(data.url) ||
    !Number.isSafeInteger(data.width) ||
    data.width <= 0 ||
    !Number.isSafeInteger(data.height) ||
    data.height <= 0
  ) {
    throw new Error('服务器返回了无效的图片信息，请重试');
  }
  return data;
}

/** 上传正文图片并验证返回的地址和尺寸。 */
export async function uploadArticleImage(file: File) {
  return uploadImage(await prepareImageUpload(file), fetchArticleImageUpload);
}

/** 封面使用单独的上传接口，不接受 GIF。 */
export async function uploadArticleCoverImage(file: File) {
  return uploadImage(await prepareImageUpload(file, COVER_IMAGE_UPLOAD_TYPES), fetchArticleImageUploadCover);
}
