import { describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { usePaginatedList } from '@/hooks/common/paginated-list';

function response(id: string, total: number, totalPages: number) {
  return {
    error: null,
    data: { items: [{ id }], total, page: 1, pageSize: 20, totalPages, hasNextPage: false, hasPreviousPage: false }
  };
}

describe('远程列表分页查询', () => {
  it('各列表使用相同的默认分页设置，首次加载由调用方触发', () => {
    const request = vi.fn();
    const query = usePaginatedList(request, { createQuery: () => ({}) });

    expect(query.pagination.value).toMatchObject({ page: 1, pageSize: 20, pageSizes: [10, 20, 50, 100] });
    expect(request).not.toHaveBeenCalled();
  });

  it('搜索和修改每页数量时回到第一页，并保留已提交的筛选条件', async () => {
    const request = vi.fn().mockResolvedValue(response('a1', 100, 5));
    const query = usePaginatedList(request, { createQuery: () => ({ title: '' }) });

    await query.changePage(3);
    query.query.value.title = '公告';
    await query.search();
    query.query.value.title = '尚未提交';
    await query.changePage(2);
    await query.changePageSize(50);

    expect(request.mock.calls.map(args => args[0])).toEqual([
      { title: '', page: 3, pageSize: 20 },
      { title: '公告', page: 1, pageSize: 20 },
      { title: '公告', page: 2, pageSize: 20 },
      { title: '公告', page: 1, pageSize: 50 }
    ]);
  });

  it('重置从工厂取新模型、应用默认筛选并回到第一页，不影响其他列表实例', async () => {
    const request = vi.fn().mockResolvedValue(response('a1', 100, 5));
    const createQuery = vi.fn(() => ({ title: '默认' }));
    const list = usePaginatedList(request, { createQuery });
    const another = usePaginatedList(vi.fn(), { createQuery });
    const original = list.query.value;
    original.title = '编辑';
    expect(another.query.value.title).toBe('默认');

    await list.search();
    await list.changePage(2);
    expect(createQuery).toHaveBeenCalledTimes(2);
    await list.reset();

    expect(createQuery).toHaveBeenCalledTimes(3);
    expect(list.query.value).not.toBe(original);
    expect(list.query.value).toEqual({ title: '默认' });
    expect(request).toHaveBeenLastCalledWith({ title: '默认', page: 1, pageSize: 20 });
    await list.changePage(2);
    expect(request).toHaveBeenLastCalledWith({ title: '默认', page: 2, pageSize: 20 });
  });

  it('仅接受最新请求的结果，较早请求结束不影响加载状态', async () => {
    const earlier = Promise.withResolvers<ReturnType<typeof response>>();
    const latest = Promise.withResolvers<ReturnType<typeof response>>();
    const request = vi.fn().mockReturnValueOnce(earlier.promise).mockReturnValueOnce(latest.promise);
    const query = usePaginatedList(request, { createQuery: () => ({ keyword: '' }) });

    const first = query.load();
    query.query.value.keyword = '最新';
    const second = query.search();
    earlier.resolve(response('old', 1, 1));
    await first;

    expect(query.items.value).toEqual([]);
    expect(query.loading.value).toBe(true);

    latest.resolve(response('current', 1, 1));
    await second;

    expect(query.items.value).toEqual([{ id: 'current' }]);
    expect(query.loading.value).toBe(false);
  });

  it('清空列表后忽略此前请求的迟到结果', async () => {
    const stale = Promise.withResolvers<ReturnType<typeof response>>();
    const request = vi
      .fn()
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce(response('v2', 1, 1));
    const query = usePaginatedList(request, { createQuery: () => ({ articleId: 'a1' }) });

    const first = query.load();
    query.clear();
    query.query.value.articleId = 'a2';
    await query.search();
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
    const query = usePaginatedList(request, { createQuery: () => ({}) });

    await query.changePage(2);
    await query.load();

    expect(request).toHaveBeenLastCalledWith({ page: 1, pageSize: 20 });
    expect(query.pagination.value).toMatchObject({ page: 1, itemCount: 20 });
  });

  it('回退页加载失败后不显示已确认不存在的记录', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(response('deleted', 21, 2))
      .mockResolvedValueOnce({ error: null, data: { ...response('unused', 20, 1).data, items: [] } })
      .mockRejectedValueOnce(new Error('offline'));
    const query = usePaginatedList(request, { createQuery: () => ({}) });

    await query.changePage(2);
    await query.load();

    expect(query.items.value).toEqual([]);
    expect(query.pagination.value).toMatchObject({ page: 1, itemCount: 20 });
    expect(query.errorText.value).toBeTruthy();
  });

  it('回退页和刷新沿用已提交的筛选条件，直到再次查询', async () => {
    const first = Promise.withResolvers<ReturnType<typeof response>>();
    const request = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(response('result', 1, 1));
    const query = usePaginatedList(request, { createQuery: () => ({ keyword: '原筛选' }) });

    const pending = query.changePage(2);
    query.query.value.keyword = '新筛选';
    first.resolve(response('fallback', 1, 1));
    await pending;
    await query.load();
    await query.search();

    expect(request.mock.calls.map(args => args[0])).toEqual([
      { keyword: '原筛选', page: 2, pageSize: 20 },
      { keyword: '原筛选', page: 1, pageSize: 20 },
      { keyword: '原筛选', page: 1, pageSize: 20 },
      { keyword: '新筛选', page: 1, pageSize: 20 }
    ]);
  });

  it('列表作用域销毁后，迟到结果不再填充列表', async () => {
    const pending = Promise.withResolvers<ReturnType<typeof response>>();
    const request = vi.fn().mockReturnValue(pending.promise);
    const scope = effectScope();
    const query = scope.run(() => usePaginatedList(request, { createQuery: () => ({}) }))!;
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
    const query = usePaginatedList(request, { createQuery: () => ({}) });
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
});
