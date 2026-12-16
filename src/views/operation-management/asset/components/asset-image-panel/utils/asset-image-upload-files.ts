import { prepareImageUpload } from '@/utils/image-upload';

/** 素材批次上限按原始文件内容计，不含 multipart 包装。 */
export const ASSET_IMAGE_BATCH_MAX_MIB = 64;
export const ASSET_IMAGE_BATCH_MAX_FILES = 50;

/** 跳过不合规文件，但不拆分或部分提交超过批次上限的有效文件。 */
export async function prepareAssetImageBatch(files: readonly File[]) {
  if (files.length > ASSET_IMAGE_BATCH_MAX_FILES) {
    throw new Error(`每批最多选择 ${ASSET_IMAGE_BATCH_MAX_FILES} 张图片，请分批上传`);
  }
  const results = await Promise.allSettled(files.map(file => prepareImageUpload(file)));
  const images = results.flatMap(result => (result.status === 'fulfilled' ? [result.value] : []));
  const issues = results.flatMap(result =>
    result.status === 'rejected' ? [String((result.reason as Error).message)] : []
  );
  if (images.reduce((total, image) => total + image.size, 0) > ASSET_IMAGE_BATCH_MAX_MIB * 1024 * 1024) {
    throw new Error(`每批图片总大小不能超过 ${ASSET_IMAGE_BATCH_MAX_MIB} MiB，请分批上传`);
  }
  return { images, issues };
}
