import { ref } from 'vue';
import { fetchAssetImageUpload } from '@/service/api';
import { prepareAssetImageBatch } from '../utils/asset-image-upload-files';

/** 管理素材图片批量上传状态和结果反馈。 */
export function useAssetImageUpload() {
  const uploading = ref(false);

  /** 校验文件和批次上限后提交一次请求。 */
  async function upload(folderId: string, files: readonly File[]) {
    if (uploading.value || !files.length) return null;
    uploading.value = true;
    try {
      const { images, issues } = await prepareAssetImageBatch(files);
      if (issues.length) window.$message?.warning(`已跳过 ${issues.length} 张图片：${[...new Set(issues)].join('；')}`);
      if (!images.length) return null;
      const { data } = await fetchAssetImageUpload(folderId, images);
      return data;
    } catch (error) {
      window.$message?.error(error instanceof Error ? error.message : '图片上传失败，请重试');
      return null;
    } finally {
      uploading.value = false;
    }
  }

  return { uploading, upload };
}
