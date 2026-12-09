import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useArticleCategoryOptions } from '@/views/operation-management/article-edit/hooks/use-article-category-options';
import { useArticleCoverUpload } from '@/views/operation-management/article-edit/hooks/use-article-cover-upload';
import { createArticleImageAdapter } from '@/views/operation-management/article-edit/hooks/use-article-image-adapter';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';
import { useArticleCategoryOptions as useArticleListCategoryOptions } from '@/views/operation-management/article/hooks/use-article-category-options';

const api = vi.hoisted(() => ({ fetchArticleCategoryOptions: vi.fn(), fetchArticleImageUpload: vi.fn() }));
vi.mock('@/service/api', () => api);

const url = 'https://test.local/images/article/test.jpg';
const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'test.jpg', { type: 'image/jpeg' });

describe('编辑器图片和分类选项', () => {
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

  it('分类跨页增量加载，远程筛选更换时丢弃过期响应', async () => {
    const categories = useArticleCategoryOptions();
    const first = { id: '1', name: '分类一' };
    const second = { id: '2', name: '分类二' };
    api.fetchArticleCategoryOptions.mockResolvedValueOnce({ data: { items: [first], total: 2 }, error: null });
    await categories.search('分');
    expect(categories.hasMore.value).toBe(true);
    api.fetchArticleCategoryOptions.mockResolvedValueOnce({ data: { items: [second], total: 2 }, error: null });
    await categories.loadMore();
    expect(api.fetchArticleCategoryOptions).toHaveBeenLastCalledWith({ page: 2, pageSize: 30, name: '分' });
    expect(categories.items.value).toEqual([first, second]);
    expect(categories.hasMore.value).toBe(false);
    let complete!: (data: unknown) => void;
    api.fetchArticleCategoryOptions.mockReturnValueOnce(
      new Promise(resolve => {
        complete = resolve;
      })
    );
    const old = categories.search('过期');
    api.fetchArticleCategoryOptions.mockResolvedValueOnce({ data: { items: [second], total: 1 }, error: null });
    await categories.search('二');
    complete({ data: { items: [first], total: 1 }, error: null });
    await old;
    expect(categories.items.value).toEqual([second]);
  });

  it('封面组件卸载后不应用迟到图片，上传状态立即解除', async () => {
    const store = useArticleDraftStore();
    const setForm = vi.spyOn(store, 'setForm');
    const response = Promise.withResolvers<{ data: { url: string; width: number; height: number }; error: null }>();
    api.fetchArticleImageUpload.mockReturnValueOnce(response.promise);
    const scope = effectScope();
    const upload = scope.run(() => useArticleCoverUpload(() => false))!;
    const uploading = upload.uploadFiles([file]);
    await vi.waitFor(() => expect(api.fetchArticleImageUpload).toHaveBeenCalled());
    scope.stop();
    expect(store.hasPendingUpload).toBe(false);
    response.resolve({ data: { url, width: 800, height: 450 }, error: null });
    await uploading;
    expect(setForm).not.toHaveBeenCalled();
    expect(upload.errorText.value).toBeNull();
  });

  it('分类选项卸载后忽略晚到数据，非法分页不继续无限加载', async () => {
    const response = Promise.withResolvers<{
      data: { items: { id: string; name: string }[]; hasNextPage: boolean };
      error: null;
    }>();
    api.fetchArticleCategoryOptions.mockReturnValueOnce(response.promise);
    const scope = effectScope();
    const options = scope.run(() => useArticleListCategoryOptions())!;
    const loading = options.loadOptions();
    scope.stop();
    response.resolve({ data: { items: [{ id: 'c1', name: '旧分类' }], hasNextPage: false }, error: null });
    await loading;
    expect(options.options.value).toEqual([]);
    const retry = useArticleListCategoryOptions();
    api.fetchArticleCategoryOptions.mockResolvedValueOnce({ data: { items: [], hasNextPage: true }, error: null });
    await retry.loadOptions();
    expect(retry.errorText.value).toBeTruthy();
    expect(api.fetchArticleCategoryOptions).toHaveBeenCalledTimes(2);
  });

  it('分类选项停止后不重启查询，非法响应保留原选项并显示错误', async () => {
    const categories = useArticleCategoryOptions();
    api.fetchArticleCategoryOptions.mockResolvedValueOnce({
      data: { items: [{ id: 'c1', name: '分类' }], total: 2 },
      error: null
    });
    await categories.search('');
    api.fetchArticleCategoryOptions.mockResolvedValueOnce({
      data: { items: [{ id: null, name: '非法' }], total: 2 },
      error: null
    });
    await categories.loadMore();
    expect(categories.items.value).toEqual([{ id: 'c1', name: '分类' }]);
    expect(categories.errorText.value).toBeTruthy();
    categories.stop();
    await categories.search('停止后');
    expect(api.fetchArticleCategoryOptions).toHaveBeenCalledTimes(2);
  });
});
