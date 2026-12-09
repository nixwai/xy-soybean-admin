import { fetchArticleImageUpload } from '@/service/api';
import { ARTICLE_IMAGE_LIMIT } from '../config/article-limits';
import { getArticleRequestError } from '../utils/article-error';
import { isArticleImageUrl } from '../utils/article-image-url';

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const jpegSignature = [0xff, 0xd8, 0xff];

async function getImageFile(file: File) {
  if (!file.size) throw new Error('请选择非空的图片文件');
  if (file.size > ARTICLE_IMAGE_LIMIT) throw new Error('单张图片不能超过 5 MiB');
  const bytes = new Uint8Array(await file.slice(0, pngSignature.length).arrayBuffer());
  const mime = pngSignature.every((byte, i) => bytes[i] === byte)
    ? 'image/png'
    : jpegSignature.every((byte, i) => bytes[i] === byte)
      ? 'image/jpeg'
      : null;
  if (!mime || (file.type && file.type !== mime)) throw new Error('仅支持有效的 JPG 或 PNG 图片');
  return file.type ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified });
}

/** 上传一个实际图片文件，并验证文章上传地址及图片像素尺寸。 */
export async function uploadArticleImage(file: File) {
  const image = await getImageFile(file);
  const { data, error } = await fetchArticleImageUpload(image).catch(() => {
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
