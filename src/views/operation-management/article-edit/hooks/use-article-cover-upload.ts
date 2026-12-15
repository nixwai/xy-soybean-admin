import { computed, onScopeDispose, ref } from 'vue';
import { useArticleDraftStore } from '../store/article-draft-store';
import { uploadArticleCoverImage } from './use-article-image-upload';

/** 上传单张封面，切换会话或卸载后不应用迟到结果。 */
export function useArticleCoverUpload(isDisabled: () => boolean) {
  const store = useArticleDraftStore();
  const uploading = ref(false);
  const errorText = ref<string | null>(null);
  const disabled = computed(() => isDisabled() || uploading.value);
  let active = true;
  /** 当前上传的结束回调；卸载时立即解除保存阻塞。 */
  let finishUpload: (() => void) | null = null;

  async function uploadFiles(files: ArrayLike<File> | null) {
    if (!active || disabled.value || !files?.length) return;
    errorText.value = null;
    if (files.length !== 1) {
      errorText.value = '封面只能上传一张图片';
      return;
    }
    const { session } = store;
    const isCurrent = () => active && store.session === session;
    const finish = store.beginUpload();
    finishUpload = finish;
    uploading.value = true;
    try {
      const image = await uploadArticleCoverImage(files[0]!);
      if (isCurrent()) {
        store.rememberImage(image.url, session);
        store.setForm({ coverUrl: image.url });
      }
    } catch (error) {
      if (isCurrent()) errorText.value = error instanceof Error ? error.message : '封面上传失败，请重试';
    } finally {
      if (isCurrent()) uploading.value = false;
      finish();
      if (finishUpload === finish) finishUpload = null;
    }
  }

  onScopeDispose(() => {
    active = false;
    finishUpload?.();
    uploading.value = false;
  });
  return { uploading, errorText, disabled, uploadFiles };
}
