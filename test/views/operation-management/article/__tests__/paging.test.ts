import { describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { createArticleCategorySearch } from '@/views/operation-management/article-category/config/constants';
import { toCategoryFilters } from '@/views/operation-management/article-category/utils/category-filters';
import { createArticleDraftSearch, createArticleSearch } from '@/views/operation-management/article/config/constants';
import { useArticleVersionList } from '@/views/operation-management/article/hooks/use-article-version-list';
import { toArticleFilters, toDraftFilters } from '@/views/operation-management/article/utils/article-filters';

vi.mock('@/service/api', () => ({ fetchArticleVersionList: vi.fn() }));

function response(id: string, total: number, totalPages: number) {
  return {
    error: null,
    data: { items: [{ id }], total, page: 1, pageSize: 20, totalPages, hasNextPage: false, hasPreviousPage: false }
  };
}

describe('文章列表筛选与历史版本', () => {
  it('文章、草稿和分类分别维护原有的默认筛选值', () => {
    expect(createArticleSearch()).toEqual({
      title: '',
      categoryId: null,
      isOnline: null,
      createdByName: '',
      publishedByName: '',
      publishedRange: null
    });
    expect(createArticleDraftSearch()).toEqual({ title: '', categoryId: null });
    expect(createArticleCategorySearch()).toEqual({ name: '', createdByName: '', createdRange: null });
  });

  it('未选择分类时省略查询ID，避免序列化为空字符串导致后端拒绝', () => {
    expect(toDraftFilters({ title: '', categoryId: null })).toEqual({ title: '', categoryId: undefined });
  });

  it('下架筛选为 false，日期区间覆盖当地所选的全天', () => {
    const date = new Date(2026, 11, 4, 10).getTime();
    const filters = toArticleFilters({
      title: '',
      categoryId: null,
      isOnline: 0,
      createdByName: '',
      publishedByName: '',
      publishedRange: [date, date]
    });

    expect(filters).toMatchObject({
      isOnline: false,
      publishedFrom: new Date(2026, 11, 4).toISOString(),
      publishedTo: new Date(2026, 11, 4, 23, 59, 59, 999).toISOString()
    });
    expect(toDraftFilters({ title: '', categoryId: 'c1' })).toEqual({ title: '', categoryId: 'c1' });
    expect(toCategoryFilters({ name: '分类', createdByName: '张三', createdRange: null })).toEqual({
      name: '分类',
      createdByName: '张三',
      createdFrom: undefined,
      createdTo: undefined
    });
  });

  it('分类筛选的日期区间也使用所选日期的本地全天', () => {
    const first = new Date(2026, 11, 4, 10).getTime();
    const last = new Date(2026, 11, 5, 9).getTime();
    expect(toCategoryFilters({ name: '分类', createdByName: '张三', createdRange: [first, last] })).toEqual({
      name: '分类',
      createdByName: '张三',
      createdFrom: new Date(2026, 11, 4).toISOString(),
      createdTo: new Date(2026, 11, 5, 23, 59, 59, 999).toISOString()
    });
  });

  it('历史抽屉装配时已有文章目标，也立即加载对应版本', async () => {
    const request = vi.fn().mockResolvedValue(response('v1', 1, 1));
    const scope = effectScope();
    const query = scope.run(() => useArticleVersionList(() => 'a1', request))!;
    await vi.waitFor(() => expect(query.items.value).toEqual([{ id: 'v1' }]));
    expect(request).toHaveBeenCalledExactlyOnceWith({ articleId: 'a1', page: 1, pageSize: 20 });
    scope.stop();
  });

  it('无目标时不请求，切换和关闭时作废旧目标的版本请求', async () => {
    const oldTarget = Promise.withResolvers<ReturnType<typeof response>>();
    const closedTarget = Promise.withResolvers<ReturnType<typeof response>>();
    const fetchVersions = vi
      .fn()
      .mockReturnValueOnce(oldTarget.promise)
      .mockResolvedValueOnce(response('b-v1', 100, 2))
      .mockReturnValueOnce(closedTarget.promise)
      .mockResolvedValueOnce(response('b-v2', 1, 1));
    const articleId = ref<string>();
    const scope = effectScope();
    const list = scope.run(() => useArticleVersionList(() => articleId.value, fetchVersions))!;

    await list.load();
    await list.changePageSize(50);
    expect(fetchVersions).not.toHaveBeenCalled();

    articleId.value = 'a';
    await nextTick();
    expect(fetchVersions).toHaveBeenLastCalledWith({ articleId: 'a', page: 1, pageSize: 50 });
    articleId.value = 'b';
    await nextTick();
    expect(fetchVersions).toHaveBeenLastCalledWith({ articleId: 'b', page: 1, pageSize: 50 });
    oldTarget.resolve(response('a-v1', 1, 1));
    await oldTarget.promise;
    expect(list.items.value).toEqual([{ id: 'b-v1' }]);

    const pending = list.changePage(2);
    articleId.value = undefined;
    await nextTick();
    closedTarget.resolve(response('b-old', 100, 2));
    await pending;
    await list.load();
    expect(fetchVersions).toHaveBeenCalledTimes(3);
    expect(list.items.value).toEqual([]);
    expect(list.loading.value).toBe(false);

    articleId.value = 'b';
    await nextTick();
    expect(fetchVersions).toHaveBeenCalledTimes(4);
    expect(fetchVersions).toHaveBeenLastCalledWith({ articleId: 'b', page: 1, pageSize: 50 });
    expect(list.items.value).toEqual([{ id: 'b-v2' }]);
    scope.stop();
  });
});
