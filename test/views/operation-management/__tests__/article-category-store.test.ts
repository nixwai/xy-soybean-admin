import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const api = vi.hoisted(() => ({ fetchArticleCategoryOptions: vi.fn() }));
vi.mock('@/service/api', () => api);

import { useArticleCategoryStore } from '@/views/operation-management/store/article-category-store';

type OptionsResponse = {
  data: { items: { id: string; name: string }[]; hasNextPage: boolean };
  error: null;
};

function pageOf(items: { id: string; name: string }[], hasNextPage: boolean): OptionsResponse {
  return { data: { items, hasNextPage }, error: null };
}

describe('文章分类选项共享状态', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.resetAllMocks();
  });

  it('循环翻页合并全部分类，加载结束后复位 loading', async () => {
    const store = useArticleCategoryStore();
    api.fetchArticleCategoryOptions
      .mockResolvedValueOnce(pageOf([{ id: 'c1', name: '一' }], true))
      .mockResolvedValueOnce(pageOf([{ id: 'c2', name: '二' }], false));

    await store.loadOptions();

    expect(store.options).toEqual([
      { label: '一', value: 'c1' },
      { label: '二', value: 'c2' }
    ]);
    expect(store.loading).toBe(false);
    expect(store.errorText).toBeNull();
    expect(api.fetchArticleCategoryOptions).toHaveBeenCalledTimes(2);
    expect(api.fetchArticleCategoryOptions).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 100 });
  });

  it('加载中重复调用只发一次请求', async () => {
    const store = useArticleCategoryStore();
    const deferred = Promise.withResolvers<OptionsResponse>();
    api.fetchArticleCategoryOptions.mockReturnValue(deferred.promise);

    const pending = store.loadOptions();
    await store.loadOptions();
    expect(api.fetchArticleCategoryOptions).toHaveBeenCalledTimes(1);

    deferred.resolve(pageOf([{ id: 'c1', name: '一' }], false));
    await pending;
    expect(store.options).toEqual([{ label: '一', value: 'c1' }]);
  });

  it('非法分页立即报错并停止翻页，保留已有选项', async () => {
    const store = useArticleCategoryStore();
    api.fetchArticleCategoryOptions.mockResolvedValueOnce(pageOf([{ id: 'c1', name: '一' }], false));
    await store.loadOptions();

    api.fetchArticleCategoryOptions.mockResolvedValueOnce(pageOf([], true));
    await store.loadOptions();

    expect(store.errorText).toBeTruthy();
    expect(store.options).toEqual([{ label: '一', value: 'c1' }]);
    expect(store.loading).toBe(false);
    expect(api.fetchArticleCategoryOptions).toHaveBeenCalledTimes(2);
  });

  it('首次请求失败后可重新加载全部分类', async () => {
    const store = useArticleCategoryStore();
    api.fetchArticleCategoryOptions.mockRejectedValueOnce(new Error('offline'));

    await store.loadOptions();

    expect(store.errorText).toBeTruthy();
    expect(store.loading).toBe(false);
    expect(store.options).toEqual([]);

    api.fetchArticleCategoryOptions.mockResolvedValueOnce(pageOf([{ id: 'c1', name: '一' }], false));
    await store.loadOptions();

    expect(store.errorText).toBeNull();
    expect(store.options).toEqual([{ label: '一', value: 'c1' }]);
    expect(api.fetchArticleCategoryOptions).toHaveBeenNthCalledWith(2, { page: 1, pageSize: 100 });
  });

  it('后续分页失败时保留已取得的选项，并从失败页重试', async () => {
    const store = useArticleCategoryStore();
    api.fetchArticleCategoryOptions
      .mockResolvedValueOnce(pageOf([{ id: 'c1', name: '一' }], true))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(pageOf([{ id: 'c2', name: '二' }], false));

    await store.loadOptions();

    expect(store.options).toEqual([{ label: '一', value: 'c1' }]);
    expect(store.errorText).toBeTruthy();
    expect(store.loading).toBe(false);

    await store.loadOptions();

    expect(api.fetchArticleCategoryOptions).toHaveBeenNthCalledWith(3, { page: 2, pageSize: 100 });
    expect(store.options).toEqual([
      { label: '一', value: 'c1' },
      { label: '二', value: 'c2' }
    ]);
    expect(store.errorText).toBeNull();
  });

  it('重置后在途请求的结果被丢弃', async () => {
    const store = useArticleCategoryStore();
    const deferred = Promise.withResolvers<OptionsResponse>();
    api.fetchArticleCategoryOptions.mockReturnValue(deferred.promise);

    const pending = store.loadOptions();
    store.reset();
    deferred.resolve(pageOf([{ id: 'c1', name: '旧分类' }], false));
    await pending;

    expect(store.options).toEqual([]);
    expect(store.loading).toBe(false);
    expect(store.errorText).toBeNull();
  });

  it('旧请求在新一轮加载期间失败，不影响新请求的状态', async () => {
    const store = useArticleCategoryStore();
    const oldRequest = Promise.withResolvers<OptionsResponse>();
    const currentRequest = Promise.withResolvers<OptionsResponse>();
    api.fetchArticleCategoryOptions.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(currentRequest.promise);

    const oldLoad = store.loadOptions();
    store.reset();
    const currentLoad = store.loadOptions();
    oldRequest.reject(new Error('offline'));
    await oldLoad;

    expect(store.options).toEqual([]);
    expect(store.errorText).toBeNull();
    expect(store.loading).toBe(true);

    currentRequest.resolve(pageOf([{ id: 'c2', name: '新分类' }], false));
    await currentLoad;

    expect(store.options).toEqual([{ label: '新分类', value: 'c2' }]);
    expect(store.loading).toBe(false);
  });

  it('重置后重新加载取到最新选项', async () => {
    const store = useArticleCategoryStore();
    api.fetchArticleCategoryOptions.mockResolvedValueOnce(pageOf([{ id: 'c1', name: '一' }], false));
    await store.loadOptions();
    store.reset();
    expect(store.options).toEqual([]);

    api.fetchArticleCategoryOptions.mockResolvedValueOnce(pageOf([{ id: 'c2', name: '二' }], false));
    await store.loadOptions();
    expect(store.options).toEqual([{ label: '二', value: 'c2' }]);
  });
});
