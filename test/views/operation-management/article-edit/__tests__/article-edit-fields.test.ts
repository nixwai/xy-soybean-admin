import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useArticleCoverUpload } from '@/views/operation-management/article-edit/hooks/use-article-cover-upload';
import { createArticleImageAdapter } from '@/views/operation-management/article-edit/hooks/use-article-image-adapter';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';

const api = vi.hoisted(() => ({ fetchArticleImageUpload: vi.fn(), fetchArticleImageUploadCover: vi.fn() }));
vi.mock('@/service/api', () => api);

const url = 'https://test.local/images/article/test.jpg';
const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'test.jpg', { type: 'image/jpeg' });

describe('编辑器图片上传', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.resetAllMocks();
  });

  it('中止正文上传后立刻解除 pending，迟到结果不能进入编辑会话', async () => {
    const store = useArticleDraftStore();
    const remember = vi.fn();
    const report = vi.fn();
    const adapter = createArticleImageAdapter(Promise.resolve(file), { begin: store.beginUpload, remember, report });
    expect(store.hasPendingUpload).toBe(true);
    let complete!: (response: { data: { url: string; width: number; height: number }; error: null }) => void;
    api.fetchArticleImageUpload.mockReturnValueOnce(
      new Promise(resolve => {
        complete = resolve;
      })
    );
    const task = adapter.upload();
    await vi.waitFor(() => expect(api.fetchArticleImageUpload).toHaveBeenCalled());
    const rejected = expect(task).rejects.toBeUndefined();
    adapter.abort?.();
    adapter.abort?.();
    expect(store.hasPendingUpload).toBe(false);
    await rejected;
    complete({ data: { url, width: 800, height: 450 }, error: null });
    await Promise.resolve();
    expect(remember).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it('上传成功才登记图片，失败会报告原因且解除保存阻塞', async () => {
    const store = useArticleDraftStore();
    const remember = vi.fn();
    const report = vi.fn();
    const hooks = { begin: store.beginUpload, remember, report };
    api.fetchArticleImageUpload.mockResolvedValueOnce({ data: { url, width: 800, height: 450 }, error: null });
    expect(await createArticleImageAdapter(Promise.resolve(file), hooks).upload()).toEqual({ default: url });
    expect(remember).toHaveBeenCalledExactlyOnceWith(url);
    expect(store.hasPendingUpload).toBe(false);
    api.fetchArticleImageUpload.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    await expect(createArticleImageAdapter(Promise.resolve(file), hooks).upload()).rejects.toBe('图片上传失败，请重试');
    expect(report).toHaveBeenCalledExactlyOnceWith('图片上传失败，请重试');
    expect(store.hasPendingUpload).toBe(false);
  });

  it('封面组件卸载后不应用迟到图片，上传状态立即解除', async () => {
    const store = useArticleDraftStore();
    const setForm = vi.spyOn(store, 'setForm');
    const response = Promise.withResolvers<{ data: { url: string; width: number; height: number }; error: null }>();
    api.fetchArticleImageUploadCover.mockReturnValueOnce(response.promise);
    const scope = effectScope();
    const upload = scope.run(() => useArticleCoverUpload(() => false))!;
    const uploading = upload.uploadFiles([file]);
    await vi.waitFor(() => expect(api.fetchArticleImageUploadCover).toHaveBeenCalled());
    scope.stop();
    expect(store.hasPendingUpload).toBe(false);
    response.resolve({ data: { url, width: 800, height: 450 }, error: null });
    await uploading;
    expect(setForm).not.toHaveBeenCalled();
    expect(upload.errorText.value).toBeNull();
  });
});
