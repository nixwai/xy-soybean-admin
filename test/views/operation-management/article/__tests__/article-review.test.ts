// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, h, KeepAlive, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import { createDiscreteApi } from 'naive-ui';
import { permission } from '@/directives/permission';
import ArticleReviewList from '@/views/operation-management/article/components/article-review-list.vue';
import ArticleViewTabs from '@/views/operation-management/article/components/article-view-tabs.vue';
import type { ArticleViewTab } from '@/views/operation-management/article/typings';

const api = vi.hoisted(() => ({
  fetchArticleReviewList: vi.fn(),
  fetchArticleReviewDetail: vi.fn(),
  fetchArticleReviewPublish: vi.fn(),
  fetchArticleReviewReject: vi.fn(),
  fetchArticleCategoryOptions: vi.fn()
}));
const hasAuth = vi.fn<(codes: string | readonly string[], mode?: 'any' | 'all') => boolean>(() => true);
vi.mock('@/service/api', () => api);
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth }) }));

const reviewItem: Api.Article.ReviewItem = {
  versionId: 'v2',
  articleId: 'a1',
  version: 2,
  title: '待审核文章',
  coverUrl: 'https://test.local/images/cover.jpg',
  categoryId: 'c1',
  categoryName: '测试分类',
  status: 'pending',
  submittedBy: 'u1',
  submittedByName: '运营',
  submittedAt: '2026-12-04T01:00:00.000Z',
  currentVersionId: 'v1',
  currentVersion: 1,
  isNewArticle: false
};

let dispose: (() => void) | undefined;
beforeEach(() => {
  HTMLElement.prototype.scrollTo = vi.fn();
  api.fetchArticleReviewList.mockResolvedValue({
    data: { items: [reviewItem], total: 1, totalPages: 1 },
    error: null
  });
  api.fetchArticleReviewDetail.mockResolvedValue({
    data: {
      articleId: reviewItem.articleId,
      versionId: reviewItem.versionId,
      version: reviewItem.version,
      status: reviewItem.status,
      title: reviewItem.title,
      summary: '审核摘要',
      categoryId: reviewItem.categoryId,
      categoryName: reviewItem.categoryName,
      coverUrl: reviewItem.coverUrl,
      bodyHtml: '<p>审核正文</p>',
      sourceVersionId: null,
      baseVersionId: reviewItem.currentVersionId,
      submittedBy: reviewItem.submittedBy,
      submittedByName: reviewItem.submittedByName,
      submittedAt: reviewItem.submittedAt,
      publishedBy: null,
      publishedByName: null,
      publishedAt: null,
      rejectedBy: null,
      rejectedByName: null,
      rejectedAt: null,
      rejectReason: null,
      isOnline: true,
      onlineChangedBy: 'u1',
      onlineChangedByName: '运营',
      onlineChangedAt: reviewItem.submittedAt,
      currentVersionId: reviewItem.currentVersionId,
      currentVersion: reviewItem.currentVersion,
      isNewArticle: false
    },
    error: null
  });
  api.fetchArticleReviewPublish.mockResolvedValue({
    data: { articleId: 'a1', versionId: 'v2', version: 2, isOnline: true, status: 'published' },
    error: null
  });
  api.fetchArticleReviewReject.mockResolvedValue({
    data: { versionId: 'v2', status: 'rejected', draftId: 'd2' },
    error: null
  });
  api.fetchArticleCategoryOptions.mockResolvedValue({ data: { items: [], hasNextPage: false }, error: null });
  hasAuth.mockReturnValue(true);
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.resetAllMocks();
});

function createRoot() {
  const root = document.createElement('div');
  document.body.append(root);
  return root;
}

function mountReview() {
  const root = createRoot();
  const app = createApp(() => h(KeepAlive, null, () => h(ArticleReviewList))).use(createPinia());
  app.component('icon-mdi-refresh', { render: () => null });
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

function mountTabs() {
  const root = createRoot();
  const activeTab = ref<ArticleViewTab>('articles');
  const app = createApp(() =>
    h(ArticleViewTabs, {
      modelValue: activeTab.value,
      'onUpdate:modelValue': (value: ArticleViewTab) => {
        activeTab.value = value;
      }
    })
  ).use(createPinia());
  app.directive('permission', permission);
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

async function waitForReviewRow(root: HTMLElement) {
  await vi.waitFor(() => expect(root.querySelector('tbody')?.textContent).toContain(reviewItem.title));
}

function buttonByText(root: ParentNode, label: string) {
  return [...root.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === label);
}

it('待审核列表展示审核信息、封面预览并可预览正文', async () => {
  const root = mountReview();
  await waitForReviewRow(root);
  const rowText = root.querySelector('tbody')?.textContent ?? '';
  expect(rowText).toContain('v2');
  expect(rowText).toContain('运营');
  expect(rowText).toContain('更新');

  const coverLink = root.querySelector<HTMLAnchorElement>('tbody a.article-cover-link')!;
  expect(coverLink.getAttribute('href')).toBe(reviewItem.coverUrl);
  coverLink.click();
  await nextTick();
  expect(document.querySelector('.n-image-preview-container img')?.getAttribute('src')).toBe(reviewItem.coverUrl);
  const overlay = document.querySelector<HTMLElement>('.n-image-preview-overlay');
  expect(overlay).not.toBeNull();
  overlay?.click();
  await vi.waitFor(() => expect(document.querySelector('.n-image-preview-overlay')).toBeNull());

  const title = root.querySelector<HTMLButtonElement>('.article-title-button')!;
  title.click();
  await vi.waitFor(() => expect(api.fetchArticleReviewDetail).toHaveBeenCalledExactlyOnceWith({ versionId: 'v2' }));
  await vi.waitFor(() => expect(document.body.textContent).toContain('审核正文'));
});

it('具备发布权限时可从待审核列表发布文章并刷新列表', async () => {
  const root = mountReview();
  await waitForReviewRow(root);
  buttonByText(root, '发布')!.click();
  await nextTick();
  const confirm = buttonByText(document, '确认发布并上架')!;
  confirm.click();
  await vi.waitFor(() =>
    expect(api.fetchArticleReviewPublish).toHaveBeenCalledExactlyOnceWith({
      versionId: 'v2',
      expectedCurrentVersionId: 'v1'
    })
  );
  await vi.waitFor(() => expect(api.fetchArticleReviewList).toHaveBeenCalledTimes(2));
});

it('驳回时提交可选原因并刷新列表', async () => {
  const root = mountReview();
  await waitForReviewRow(root);
  buttonByText(root, '驳回')!.click();
  await nextTick();
  const reason = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="驳回原因"]')!;
  reason.value = '请修改正文';
  reason.dispatchEvent(new Event('input', { bubbles: true }));
  buttonByText(document, '确认驳回')!.click();
  await vi.waitFor(() =>
    expect(api.fetchArticleReviewReject).toHaveBeenCalledExactlyOnceWith({
      versionId: 'v2',
      expectedCurrentVersionId: 'v1',
      reason: '请修改正文'
    })
  );
  await vi.waitFor(() => expect(api.fetchArticleReviewList).toHaveBeenCalledTimes(2));
});

it('驳回原因留空时不提交 reason 字段', async () => {
  const root = mountReview();
  await waitForReviewRow(root);
  buttonByText(root, '驳回')!.click();
  await nextTick();
  buttonByText(document, '确认驳回')!.click();
  await vi.waitFor(() =>
    expect(api.fetchArticleReviewReject).toHaveBeenCalledExactlyOnceWith({
      versionId: 'v2',
      expectedCurrentVersionId: 'v1'
    })
  );
});

it('没有发布权限时不显示发布和驳回按钮', async () => {
  hasAuth.mockReturnValue(false);
  const root = mountReview();
  await waitForReviewRow(root);
  expect(root.textContent).not.toContain('发布');
  expect(root.textContent).not.toContain('驳回');
  expect(root.textContent).toContain('预览');
});

it('提交待审核筛选时携带标题并回到第一页', async () => {
  const root = mountReview();
  await waitForReviewRow(root);
  const input = root.querySelector<HTMLInputElement>('input[aria-label="待审核文章标题"]')!;
  input.value = '审核标题';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() =>
    expect(api.fetchArticleReviewList).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: '审核标题', page: 1, pageSize: 20 })
    )
  );
});

it('只读账号仍可看到待审核页签，草稿页签需要编辑权限', async () => {
  hasAuth.mockImplementation(codes => {
    const list = typeof codes === 'string' ? [codes] : codes;
    return list.includes('article.read');
  });
  const root = mountTabs();
  await nextTick();
  expect([...root.querySelectorAll('button')].map(button => button.textContent?.trim())).toEqual([
    '文章列表',
    '待审核'
  ]);
});

const messageDisposals: Array<() => void> = [];
afterEach(() => {
  messageDisposals.splice(0).forEach(unmountMessage => unmountMessage());
});
function messageSpies() {
  const services = createDiscreteApi(['message']);
  messageDisposals.push(services.unmount);
  window.$message = services.message;
  return { success: vi.spyOn(services.message, 'success'), error: vi.spyOn(services.message, 'error') };
}

function reviewDetail(row: Api.Article.ReviewItem = reviewItem) {
  return {
    data: {
      ...row,
      summary: '审核摘要',
      bodyHtml: `<p>${row.title}正文</p>`,
      sourceVersionId: null,
      baseVersionId: row.currentVersionId,
      publishedBy: null,
      publishedByName: null,
      publishedAt: null,
      rejectedBy: null,
      rejectedByName: null,
      rejectedAt: null,
      rejectReason: null,
      isOnline: true,
      onlineChangedBy: 'u1',
      onlineChangedByName: '运营',
      onlineChangedAt: row.submittedAt
    },
    error: null
  };
}

/** 控制详情和动作的结算时序，验证真实界面上的加载与重复操作。 */
function pendingReview<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

it('审核预览等待详情、失败后允许从可见按钮重试', async () => {
  const pending = pendingReview<{ data: null; error: Error }>();
  api.fetchArticleReviewDetail.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(reviewDetail());
  const root = mountReview();
  await waitForReviewRow(root);
  root.querySelector<HTMLButtonElement>('.article-title-button')!.click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('正在加载待审核文章'));
  pending.resolve({ data: null, error: new Error('offline') });
  await vi.waitFor(() => expect(buttonByText(document, '重试加载')).toBeDefined());
  expect(document.body.textContent).not.toContain('待审核文章正文');
  buttonByText(document, '重试加载')!.click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('待审核文章正文'));
  expect(api.fetchArticleReviewDetail).toHaveBeenCalledTimes(2);
});

it.each(['missing', 'different-version'] as const)('审核预览拒绝%s详情而不展示错误正文', async kind => {
  api.fetchArticleReviewDetail.mockResolvedValueOnce(
    kind === 'missing'
      ? { data: null, error: null }
      : reviewDetail({ ...reviewItem, versionId: 'wrong', title: '错误版本' })
  );
  const root = mountReview();
  await waitForReviewRow(root);
  root.querySelector<HTMLButtonElement>('.article-title-button')!.click();
  await vi.waitFor(() => expect(buttonByText(document, '重试加载')).toBeDefined());
  expect(document.body.textContent).not.toContain('错误版本正文');
});

it('关闭A预览后打开B，迟到A不得覆盖B或重新显示加载状态', async () => {
  const second = { ...reviewItem, articleId: 'a2', versionId: 'v4', title: '第二篇待审' };
  api.fetchArticleReviewList.mockResolvedValue({
    data: { items: [reviewItem, second], total: 2, totalPages: 1 },
    error: null
  });
  const first = pendingReview<ReturnType<typeof reviewDetail>>();
  api.fetchArticleReviewDetail.mockReturnValueOnce(first.promise).mockResolvedValueOnce(reviewDetail(second));
  const root = mountReview();
  await waitForReviewRow(root);
  await vi.waitFor(() => expect(root.querySelectorAll('.article-title-button')).toHaveLength(2));
  root.querySelectorAll<HTMLButtonElement>('.article-title-button')[0].click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('正在加载待审核文章'));
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('正在加载待审核文章'));
  root.querySelectorAll<HTMLButtonElement>('.article-title-button')[1].click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('第二篇待审正文'));
  first.resolve(reviewDetail());
  await nextTick();
  await nextTick();
  expect(document.body.textContent).toContain('第二篇待审正文');
  expect(document.body.textContent).not.toContain('待审核文章正文');
});

it('审核预览请求抛错显示错误，关闭后不残留失败弹层', async () => {
  api.fetchArticleReviewDetail.mockRejectedValueOnce(new Error('offline'));
  const root = mountReview();
  await waitForReviewRow(root);
  root.querySelector<HTMLButtonElement>('.article-title-button')!.click();
  await vi.waitFor(() => expect(buttonByText(document, '重试加载')).toBeDefined());
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  await vi.waitFor(() => expect(buttonByText(document, '重试加载')).toBeUndefined());
});

it.each([
  ['publish', 40901],
  ['publish', 40904],
  ['reject', 40901],
  ['reject', 40904]
] as const)('%s收到业务冲突%s后刷新列表，不发成功通知', async (action, code) => {
  const { success } = messageSpies();
  api.fetchArticleReviewList
    .mockResolvedValueOnce({ data: { items: [reviewItem], total: 1, totalPages: 1 }, error: null })
    .mockResolvedValueOnce({ data: { items: [], total: 0, totalPages: 0 }, error: null });
  const request = action === 'publish' ? api.fetchArticleReviewPublish : api.fetchArticleReviewReject;
  request.mockResolvedValueOnce({
    data: null,
    error: { response: { status: 200, data: { code, message: '状态冲突' } } }
  });
  const root = mountReview();
  await waitForReviewRow(root);
  buttonByText(root, action === 'publish' ? '发布' : '驳回')!.click();
  await nextTick();
  buttonByText(document, action === 'publish' ? '确认发布并上架' : '确认驳回')!.click();
  await vi.waitFor(() => expect(api.fetchArticleReviewList).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(root.querySelectorAll('.article-title-button')).toHaveLength(0));
  expect(success).not.toHaveBeenCalled();
});

it.each(['publish', 'reject'] as const)('%s在途防重复，异常释放操作状态并可以再次发起', async action => {
  const { success, error } = messageSpies();
  const request = action === 'publish' ? api.fetchArticleReviewPublish : api.fetchArticleReviewReject;
  const pending = pendingReview<unknown>();
  request.mockReturnValueOnce(pending.promise);
  const root = mountReview();
  await waitForReviewRow(root);
  const openLabel = action === 'publish' ? '发布' : '驳回';
  const confirmLabel = action === 'publish' ? '确认发布并上架' : '确认驳回';
  buttonByText(root, openLabel)!.click();
  await nextTick();
  const confirm = buttonByText(document, confirmLabel)!;
  confirm.click();
  await nextTick();
  confirm.click();
  expect(request).toHaveBeenCalledOnce();
  pending.reject(new Error('offline'));
  await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
  expect(success).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(buttonByText(root, openLabel)?.disabled).toBe(false));
  buttonByText(root, openLabel)!.click();
  await nextTick();
  await vi.waitFor(() => expect(buttonByText(document, confirmLabel)).toBeDefined());
  buttonByText(document, confirmLabel)!.click();
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(success).toHaveBeenCalledOnce());
});
