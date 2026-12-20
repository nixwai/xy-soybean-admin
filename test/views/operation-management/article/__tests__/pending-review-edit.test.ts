// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { useArticleReviewSubmit } from '@/views/operation-management/article-edit/hooks/use-article-review-submit';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';
import { useArticleReviewActions } from '@/views/operation-management/article/hooks/use-article-review-actions';
import ArticlePage from '@/views/operation-management/article/index.vue';

const api = vi.hoisted(() => ({
  fetchArticleList: vi.fn(),
  fetchArticleVersionList: vi.fn(),
  fetchArticleCategoryOptions: vi.fn(),
  fetchArticleReviewSubmit: vi.fn(),
  fetchArticleReviewPublish: vi.fn(),
  fetchArticleReviewReject: vi.fn()
}));
const entry = vi.hoisted(() => ({
  open: vi.fn(),
  create: vi.fn(),
  resume: vi.fn(),
  invalidate: vi.fn(),
  pending: false
}));
vi.mock('@/service/api', () => api);
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth: () => true }) }));
vi.mock('@/views/operation-management/article/hooks/use-article-draft-entry', () => ({
  useArticleDraftEntry: () => entry
}));

const timestamp = '2026-12-20T00:00:00Z';
const article: Api.Article.ArticleSummary = {
  id: 'a1',
  title: '待修改文章',
  coverUrl: 'https://example.com/images/article/cover.jpg',
  categoryId: 'c1',
  categoryName: '分类',
  currentVersionId: 'v2',
  version: 2,
  isOnline: true,
  readCount: 0,
  createdBy: 'u1',
  createdByName: '编辑',
  createdAt: timestamp,
  publishedBy: 'u1',
  publishedByName: '编辑',
  publishedAt: timestamp,
  onlineChangedBy: 'u1',
  onlineChangedByName: '编辑',
  onlineChangedAt: timestamp
};
const review: Api.Article.ReviewItem = {
  versionId: 'v3',
  articleId: article.id,
  version: 3,
  title: article.title,
  coverUrl: article.coverUrl,
  categoryId: article.categoryId,
  categoryName: article.categoryName,
  status: 'pending',
  submittedBy: 'u1',
  submittedByName: '编辑',
  submittedAt: timestamp,
  currentVersionId: 'v2',
  currentVersion: 2,
  isNewArticle: false
};
let latestStatus: Api.Article.VersionStatus;
let dispose: (() => void) | undefined;

function version(number: number, status: Api.Article.VersionStatus = 'published'): Api.Article.VersionSummary {
  return {
    id: `v${number}`,
    articleId: article.id,
    version: number,
    title: `历史版本 ${number}`,
    sourceVersionId: null,
    status,
    submittedBy: 'u1',
    submittedByName: '编辑',
    submittedAt: timestamp,
    publishedBy: null,
    publishedByName: null,
    publishedAt: null,
    rejectedBy: null,
    rejectedByName: null,
    rejectedAt: null,
    rejectReason: null
  };
}

function conflict(code: number) {
  return { data: null, error: { response: { status: 200, data: { code, message: '审核状态已变化' } } } };
}

beforeEach(() => {
  vi.resetAllMocks();
  latestStatus = 'published';
  HTMLElement.prototype.scrollTo ??= vi.fn();
  api.fetchArticleList.mockResolvedValue({
    data: { items: [article, { ...article, id: 'a2', title: '其他文章' }], total: 2, totalPages: 1 },
    error: null
  });
  api.fetchArticleCategoryOptions.mockResolvedValue({ data: { items: [], hasNextPage: false }, error: null });
  api.fetchArticleVersionList.mockImplementation(async (query: Api.Article.VersionListQuery) => ({
    data: {
      items:
        query.articleId === 'a2'
          ? [{ ...version(1), articleId: 'a2' }]
          : query.page === 2
            ? [version(1)]
            : query.pageSize === 1
              ? [version(3, latestStatus)]
              : [version(3, latestStatus), version(2)],
      total: query.articleId === 'a2' ? 1 : 21,
      totalPages: query.pageSize === 1 ? 21 : 2
    },
    error: null
  }));
  api.fetchArticleReviewSubmit.mockImplementation(async () => {
    latestStatus = 'pending';
    return { data: { articleId: article.id, versionId: 'v3', version: 3, status: 'pending' }, error: null };
  });
  api.fetchArticleReviewPublish.mockImplementation(async () => {
    latestStatus = 'published';
    return {
      data: { articleId: article.id, versionId: 'v3', version: 3, isOnline: true, status: 'published' },
      error: null
    };
  });
  api.fetchArticleReviewReject.mockImplementation(async () => {
    latestStatus = 'rejected';
    return { data: { versionId: 'v3', status: 'rejected', draftId: 'd1' }, error: null };
  });
});
afterEach(() => dispose?.());

function mountWorkspace(onSuccess: () => unknown = vi.fn()) {
  const root = document.createElement('div');
  document.body.append(root);
  let submitter!: ReturnType<typeof useArticleReviewSubmit>;
  let reviewer!: ReturnType<typeof useArticleReviewActions>;
  const app = createApp({
    setup() {
      useArticleDraftStore().openDraft({
        id: 'd1',
        articleId: article.id,
        sourceVersionId: 'v2',
        baseVersionId: 'v2',
        revision: 1,
        title: article.title,
        summary: '摘要',
        categoryId: article.categoryId,
        categoryName: article.categoryName,
        coverUrl: article.coverUrl,
        bodyHtml: '<p>正文</p>',
        rejectReason: null,
        createdAt: timestamp,
        updatedAt: timestamp
      });
      submitter = useArticleReviewSubmit({ save: async () => true, onSubmitted: vi.fn() });
      reviewer = useArticleReviewActions(onSuccess);
      return () => h(ArticlePage);
    }
  }).use(createPinia());
  app.directive('permission', {});
  app.component('icon-mdi-refresh', { render: () => null });
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return { root, submitter, reviewer };
}

function buttons(root: ParentNode, label: string) {
  return [...root.querySelectorAll<HTMLButtonElement>('button')].filter(button => button.textContent?.trim() === label);
}

function articleEditButtons(root: HTMLElement, title = article.title) {
  return [...root.querySelectorAll('tbody tr')]
    .filter(row => row.textContent?.includes(title))
    .flatMap(row => buttons(row, '编辑'));
}

async function waitForArticles(root: HTMLElement) {
  await vi.waitFor(() => {
    expect(articleEditButtons(root).length).toBeGreaterThan(0);
    expect(articleEditButtons(root).every(button => !button.disabled)).toBe(true);
  });
}

async function openHistory(root: HTMLElement) {
  buttons(root, '历史')[0].click();
  await vi.waitFor(() => expect(buttons(document.body, '从此版本编辑').length).toBe(2));
}

function expectBlocked(buttonsToCheck: HTMLButtonElement[]) {
  expect(buttonsToCheck.length).toBeGreaterThan(0);
  expect(buttonsToCheck.every(button => button.disabled)).toBe(true);
  expect(buttonsToCheck.every(button => button.title === '文章已有待审核版本，请先完成审核')).toBe(true);
  buttonsToCheck.forEach(button => button.click());
  expect(entry.open).not.toHaveBeenCalled();
}

it('提交审核后文章列表的全部编辑入口禁用，其他文章仍可编辑', async () => {
  const { root, submitter } = mountWorkspace();
  await waitForArticles(root);
  expect(await submitter.submit()).toBe(true);
  await nextTick();
  expectBlocked(articleEditButtons(root));
  expect(articleEditButtons(root, '其他文章').every(button => !button.disabled)).toBe(true);
});

it('提交审核后历史抽屉的所有版本均禁止编辑，翻到只有旧版本的页面仍不可绕过', async () => {
  const { root, submitter } = mountWorkspace();
  await waitForArticles(root);
  await openHistory(root);
  expect(await submitter.submit()).toBe(true);
  await nextTick();
  expectBlocked(buttons(document.body, '从此版本编辑'));
  const pageTwo = [...document.querySelectorAll<HTMLElement>('.n-drawer .n-pagination-item')].find(
    node => node.textContent === '2'
  );
  expect(pageTwo).toBeDefined();
  pageTwo!.click();
  await vi.waitFor(() => expect(document.querySelector('.n-drawer tbody')?.textContent).toContain('历史版本 1'));
  expectBlocked(buttons(document.body, '从此版本编辑'));
});

it.each(['published', 'rejected'] as const)('审核为 %s 后列表和全部历史版本的编辑入口恢复', async status => {
  const { root, submitter, reviewer } = mountWorkspace();
  await waitForArticles(root);
  await openHistory(root);
  expect(await submitter.submit()).toBe(true);
  await nextTick();
  expectBlocked(articleEditButtons(root));
  expectBlocked(buttons(document.body, '从此版本编辑'));
  if (status === 'published') await reviewer.publish(review);
  else await reviewer.reject(review, '需要调整');
  await nextTick();
  expect(articleEditButtons(root).every(button => !button.disabled)).toBe(true);
  expect(buttons(document.body, '从此版本编辑').every(button => !button.disabled)).toBe(true);
  buttons(document.body, '从此版本编辑')[1].click();
  expect(entry.open).toHaveBeenCalledWith(article.id, 'v2');
});

it.each([
  ['publish', 'published', 40901],
  ['publish', 'published', 40904],
  ['reject', 'rejected', 40901],
  ['reject', 'rejected', 40904]
] as const)(
  '审核%s发生并发冲突后同步文章状态并恢复所有编辑入口（最终状态 %s，错误码 %s）',
  async (action, status, code) => {
    const onSuccess = vi.fn(() => api.fetchArticleList());
    const { root, submitter, reviewer } = mountWorkspace(onSuccess);
    await waitForArticles(root);
    await openHistory(root);
    expect(await submitter.submit()).toBe(true);
    await nextTick();
    expectBlocked(articleEditButtons(root));
    expectBlocked(buttons(document.body, '从此版本编辑'));

    latestStatus = status;
    const reviewRequest = action === 'publish' ? api.fetchArticleReviewPublish : api.fetchArticleReviewReject;
    reviewRequest.mockResolvedValueOnce(conflict(code));
    if (action === 'publish') await reviewer.publish(review);
    else await reviewer.reject(review, '需要调整');

    const stateRefreshCall = api.fetchArticleVersionList.mock.calls.findLast(
      ([query]) => query.articleId === article.id && query.page === 1 && query.pageSize === 1
    );
    expect(stateRefreshCall).toEqual([{ articleId: article.id, page: 1, pageSize: 1 }]);
    expect(stateRefreshCall).toBeDefined();
    const stateRefreshOrder = api.fetchArticleVersionList.mock.invocationCallOrder.at(-1)!;
    const listRefreshOrder = api.fetchArticleList.mock.invocationCallOrder.at(-1)!;
    expect(stateRefreshOrder).toBeLessThan(listRefreshOrder);
    expect(articleEditButtons(root).every(button => !button.disabled)).toBe(true);
    expect(buttons(document.body, '从此版本编辑').every(button => !button.disabled)).toBe(true);
    buttons(document.body, '从此版本编辑')[1].click();
    expect(entry.open).toHaveBeenCalledWith(article.id, 'v2');
    const pageTwo = [...document.querySelectorAll<HTMLElement>('.n-drawer .n-pagination-item')].find(
      node => node.textContent === '2'
    );
    expect(pageTwo).toBeDefined();
    pageTwo!.click();
    await vi.waitFor(() => expect(document.querySelector('.n-drawer tbody')?.textContent).toContain('历史版本 1'));
    expect(buttons(document.body, '从此版本编辑').every(button => !button.disabled)).toBe(true);
  }
);

it('并发冲突后的文章状态查询失败时安全禁用编辑，重试成功后恢复', async () => {
  const { root, submitter, reviewer } = mountWorkspace();
  await waitForArticles(root);
  await openHistory(root);
  expect(await submitter.submit()).toBe(true);
  await nextTick();

  api.fetchArticleVersionList.mockRejectedValueOnce(new Error('网络不可用'));
  api.fetchArticleReviewPublish.mockResolvedValueOnce(conflict(40901));
  await reviewer.publish(review);

  expect(articleEditButtons(root).every(button => button.disabled)).toBe(true);
  expect(articleEditButtons(root).every(button => button.title.includes('未能确认'))).toBe(true);
  expect(buttons(document.body, '从此版本编辑').every(button => button.disabled)).toBe(true);
  expect(buttons(document.body, '从此版本编辑').every(button => button.title?.includes('未能确认'))).toBe(true);

  api.fetchArticleVersionList.mockImplementation(async (query: Api.Article.VersionListQuery) => ({
    data: { items: [{ ...version(3), articleId: query.articleId }], total: 1, totalPages: 1 },
    error: null
  }));
  root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await waitForArticles(root);
  expect(buttons(document.body, '从此版本编辑').every(button => !button.disabled)).toBe(true);
});

it('首次加载已有 pending 时列表与历史入口都禁用', async () => {
  latestStatus = 'pending';
  const { root } = mountWorkspace();
  await vi.waitFor(() => expect(articleEditButtons(root).length).toBeGreaterThan(0));
  expectBlocked(articleEditButtons(root));
  await openHistory(root);
  expectBlocked(buttons(document.body, '从此版本编辑'));
});

it('审核动作失败时两个界面继续禁用编辑', async () => {
  const { root, submitter, reviewer } = mountWorkspace();
  await waitForArticles(root);
  await openHistory(root);
  expect(await submitter.submit()).toBe(true);
  api.fetchArticleReviewPublish.mockResolvedValue({ data: null, error: new Error('服务不可用') });
  api.fetchArticleReviewReject.mockResolvedValue({ data: null, error: new Error('服务不可用') });
  await reviewer.publish(review);
  await reviewer.reject(review, '需要调整');
  await nextTick();
  expectBlocked(articleEditButtons(root));
  expectBlocked(buttons(document.body, '从此版本编辑'));
});

it('审核状态查询失败时禁止列表编辑，查询重试成功后恢复', async () => {
  api.fetchArticleVersionList.mockResolvedValue({ data: null, error: new Error('网络不可用') });
  const { root } = mountWorkspace();
  await vi.waitFor(() => expect(articleEditButtons(root).length).toBeGreaterThan(0));
  expect(articleEditButtons(root).every(button => button.disabled)).toBe(true);
  expect(articleEditButtons(root).every(button => button.title.includes('未能确认'))).toBe(true);
  api.fetchArticleVersionList.mockImplementation(async (query: Api.Article.VersionListQuery) => ({
    data: { items: [{ ...version(3), articleId: query.articleId }], total: 1, totalPages: 1 },
    error: null
  }));
  root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await waitForArticles(root);
});
