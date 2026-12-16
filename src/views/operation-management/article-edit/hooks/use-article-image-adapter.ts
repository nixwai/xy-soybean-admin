import type { UploadAdapter } from 'ckeditor5';
import { uploadArticleImage } from './use-article-image-upload';

interface AdapterCallbacks {
  begin: () => () => void;
  remember: (url: string) => void;
  report: (message: string) => void;
}

/** 将正文图片的上传与中止映射为页面上传状态。 */
export function createArticleImageAdapter(file: Promise<File | null>, { begin, remember, report }: AdapterCallbacks) {
  const finish = begin();
  let aborted = false;
  /** 结束编辑器的等待，不保证网络上传被取消。 */
  let cancel: (() => void) | null = null;

  async function send() {
    const image = await file;
    if (aborted) return Promise.reject();
    if (!image) throw new Error('没有可上传的图片');
    const { url } = await uploadArticleImage(image);
    if (aborted) return Promise.reject();
    remember(url);
    return { default: url };
  }

  return {
    async upload() {
      const abortSignal = new Promise<never>((_resolve, reject) => {
        cancel = () => reject();
      });
      try {
        return await Promise.race([send(), abortSignal]);
      } catch (error) {
        if (aborted) return Promise.reject();
        const message = error instanceof Error ? error.message : '图片上传失败，请重试';
        report(message);
        return Promise.reject(message);
      } finally {
        cancel = null;
        finish();
      }
    },
    abort() {
      aborted = true;
      cancel?.();
      finish();
    }
  } satisfies UploadAdapter;
}
