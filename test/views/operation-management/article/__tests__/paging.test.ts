import { describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useArticleVersionList } from '@/views/operation-management/article/hooks/use-article-version-list';
import { useArticlePage } from '@/views/operation-management/hooks/use-article-page';
import {
  toArticleFilters,
  toCategoryFilters,
  toDraftFilters
} from '@/views/operation-management/utils/article-filters';

vi.mock('@/service/api', () => ({ fetchArticleVersionList: vi.fn() }));

function response(id: string, total: number, totalPages: number) {
  return {
    error: null,
    data: { items: [{ id }], total, page: 1, pageSize: 20, totalPages, hasNextPage: false, hasPreviousPage: false }
  };
}

describe('文章列表分页与筛选', () => {
  it('搜索和修改每页数量时回到第一页，并保留已提交的筛选条件', async () => {
    const request = vi.fn().mockResolvedValue(response('a1', 100, 5));
    const query = useArticlePage(request, { title: '' });

    await query.changePage(3);
    await query.search({ title: '公告' });
    await query.changePage(2);
    await query.changePageSize(50);

    expect(request.mock.calls.map(args => args[0])).toEqual([
      { title: '', page: 3, pageSize: 20 },
      { title: '公告', page: 1, pageSize: 20 },
      { title: '公告', page: 2, pageSize: 20 },
      { title: '公告', page: 1, pageSize: 50 }
    ]);
  });

  it('忽略迟到的列表响应，避免打开另一篇文章的历史时串数据', async () => {
    const stale = Promise.withResolvers<ReturnType<typeof response>>();
    const request = vi
      .fn()
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce(response('v2', 1, 1));
    const query = useArticlePage(request, { articleId: 'a1' });

    const first = query.load();
    query.clear();
    await query.search({ articleId: 'a2' });
    stale.resolve(response('v1', 2, 1));
    await first;

    expect(query.items.value).toEqual([{ id: 'v2' }]);
    expect(query.loading.value).toBe(false);
  });

  it('删除最后一页的记录后回退到可用页', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(response('last', 21, 2))
      .mockResolvedValueOnce(response('first', 20, 1))
      .mockResolvedValueOnce(response('first', 20, 1));
    const query = useArticlePage(request, {});

    await query.changePage(2);
    await query.load();

    expect(request).toHaveBeenLastCalledWith({ page: 1, pageSize: 20 });
    expect(query.pagination.value).toMatchObject({ page: 1, itemCount: 20 });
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

  it('列表作用域销毁后，迟到结果不再填充列表', async () => {
    const pending = Promise.withResolvers<ReturnType<typeof response>>();
    const request = vi.fn().mockReturnValue(pending.promise);
    const scope = effectScope();
    const query = scope.run(() => useArticlePage(request, {}))!;
    const loading = query.load();
    scope.stop();
    pending.resolve(response('old', 1, 1));
    await loading;
    expect(query.items.value).toEqual([]);
    expect(query.loading.value).toBe(false);
  });

  it('异常和非法分页响应保留已有数据并允许重试', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(response('current', 1, 1))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ error: null, data: { items: null } })
      .mockResolvedValueOnce(response('new', 1, 1));
    const query = useArticlePage(request, {});
    await query.load();
    await expect(query.load()).resolves.toBeUndefined();
    expect(query.items.value).toEqual([{ id: 'current' }]);
    expect(query.errorText.value).toBeTruthy();
    await query.load();
    expect(query.items.value).toEqual([{ id: 'current' }]);
    expect(query.errorText.value).toBeTruthy();
    await query.load();
    expect(query.items.value).toEqual([{ id: 'new' }]);
    expect(query.errorText.value).toBeNull();
  });

  it('历史抽屉装配时已有文章目标，也立即加载对应版本', async () => {
    const request = vi.fn().mockResolvedValue(response('v1', 1, 1));
    const scope = effectScope();
    const query = scope.run(() => useArticleVersionList(() => 'a1', request))!;
    await vi.waitFor(() => expect(query.items.value).toEqual([{ id: 'v1' }]));
    expect(request).toHaveBeenCalledExactlyOnceWith({ articleId: 'a1', page: 1, pageSize: 20 });
    scope.stop();
  });
});
