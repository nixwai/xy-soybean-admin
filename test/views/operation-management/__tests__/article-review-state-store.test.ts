import { beforeEach, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useArticleReviewActions } from '@/views/operation-management/article/hooks/use-article-review-actions';
import { useArticleReviewStateStore } from '@/views/operation-management/store/article-review-state-store';

const { fetchArticleVersionList, fetchArticleReviewPublish, fetchArticleReviewReject } = vi.hoisted(() => ({
  fetchArticleVersionList: vi.fn(),
  fetchArticleReviewPublish: vi.fn(),
  fetchArticleReviewReject: vi.fn()
}));
vi.mock('@/service/api', () => ({ fetchArticleVersionList, fetchArticleReviewPublish, fetchArticleReviewReject }));

function page(status: Api.Article.VersionStatus, articleId = 'a1') {
  return { data: { items: [{ articleId, status }], total: 1, totalPages: 1 }, error: null };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
});

it('仅用文章读权限下已有的倒序版本接口确认状态，未知或查询中保持禁用', async () => {
  const store = useArticleReviewStateStore();
  expect(store.hasPendingReview('a1')).toBeNull();
  expect(store.editBlockReason('a1')).toBeTruthy();
  const request = Promise.withResolvers<ReturnType<typeof page>>();
  fetchArticleVersionList.mockReturnValue(request.promise);
  const loading = store.refresh('a1');
  expect(store.editBlockReason('a1')).toContain('正在确认');
  request.resolve(page('pending'));
  expect(await loading).toBe(true);
  expect(fetchArticleVersionList).toHaveBeenCalledExactlyOnceWith({ articleId: 'a1', page: 1, pageSize: 1 });
  expect(store.hasPendingReview('a1')).toBe(true);
  expect(store.editBlockReason('a1')).toBe('文章已有待审核版本，请先完成审核');
});

it.each(['published', 'rejected'] as const)('最新版本为 %s 时恢复编辑，其他文章保持独立', async status => {
  const store = useArticleReviewStateStore();
  store.setPendingReview('a1', true);
  store.setPendingReview('a2', true);
  fetchArticleVersionList.mockResolvedValue(page(status));
  await store.refresh('a1');
  expect(store.hasPendingReview('a1')).toBe(false);
  expect(store.editBlockReason('a1')).toBeNull();
  expect(store.hasPendingReview('a2')).toBe(true);
});

it.each([
  { data: null, error: new Error('网络不可用') },
  { data: { items: [], total: 0, totalPages: 0 }, error: null },
  page('published', 'other-article'),
  { data: { items: [{ articleId: 'a1', status: 'unknown' }], total: 1, totalPages: 1 }, error: null }
])('接口失败、空数据或状态非法时禁止编辑，重试成功后恢复', async result => {
  const store = useArticleReviewStateStore();
  fetchArticleVersionList.mockResolvedValueOnce(result).mockResolvedValueOnce(page('published'));
  await store.refresh('a1');
  expect(store.hasPendingReview('a1')).toBeNull();
  expect(store.editBlockReason('a1')).toContain('未能确认');
  await store.refresh('a1');
  expect(store.editBlockReason('a1')).toBeNull();
});

it('异常也保留禁用和可重试提示', async () => {
  const store = useArticleReviewStateStore();
  fetchArticleVersionList.mockRejectedValueOnce(new Error('断网'));
  expect(await store.refresh('a1')).toBe(false);
  expect(store.editBlockReason('a1')).toContain('未能确认');
});

it('旧版本分页不能解除文章级 pending 限制', async () => {
  const store = useArticleReviewStateStore();
  store.setPendingReview('a1', true);
  fetchArticleVersionList.mockResolvedValue(page('published'));
  await store.loadVersions({ articleId: 'a1', page: 2, pageSize: 20 });
  expect(store.hasPendingReview('a1')).toBe(true);
});

it.each(['submit', 'review', 'reset'] as const)('%s 后丢弃此前在途的旧版本响应', async action => {
  const store = useArticleReviewStateStore();
  const request = Promise.withResolvers<ReturnType<typeof page>>();
  fetchArticleVersionList.mockReturnValue(request.promise);
  const loading = store.refresh('a1');
  if (action === 'reset') store.reset();
  else store.setPendingReview('a1', action === 'submit');
  request.resolve(page(action === 'submit' ? 'published' : 'pending'));
  await loading;
  expect(store.hasPendingReview('a1')).toBe(action === 'reset' ? null : action === 'submit');
});

it('同篇文章晚到的旧查询不能覆盖新查询', async () => {
  const store = useArticleReviewStateStore();
  const request = Promise.withResolvers<ReturnType<typeof page>>();
  fetchArticleVersionList.mockReturnValueOnce(request.promise).mockResolvedValueOnce(page('pending'));
  const old = store.refresh('a1');
  await store.refresh('a1');
  request.resolve(page('published'));
  await old;
  expect(store.hasPendingReview('a1')).toBe(true);
});

it.each(['publish', 'reject'] as const)('页面会话结束后忽略晚到的 %s 结果，不恢复旧审核状态', async action => {
  const store = useArticleReviewStateStore();
  store.setPendingReview('a1', true);
  const request = Promise.withResolvers<{ data: null; error: null }>();
  fetchArticleReviewPublish.mockReturnValue(request.promise);
  fetchArticleReviewReject.mockReturnValue(request.promise);
  const scope = effectScope();
  const onSuccess = vi.fn();
  const actions = scope.run(() => useArticleReviewActions(onSuccess))!;
  const result = actions[action]({
    articleId: 'a1',
    versionId: 'v3',
    currentVersionId: 'v2'
  } as Api.Article.ReviewItem);
  scope.stop();
  store.reset();
  request.resolve({ data: null, error: null });
  await result;
  expect(store.hasPendingReview('a1')).toBeNull();
  expect(onSuccess).not.toHaveBeenCalled();
});
