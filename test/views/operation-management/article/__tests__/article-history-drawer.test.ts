// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import ArticleHistoryDrawer from '@/views/operation-management/article/components/article-history-drawer.vue';

const { fetchArticleVersionList } = vi.hoisted(() => ({ fetchArticleVersionList: vi.fn() }));
vi.mock('@/service/api', () => ({ fetchArticleVersionList }));
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth: () => true }) }));

const timestamp = '2026-12-14T00:00:00Z';
const article: Api.Article.ArticleSummary = {
  id: 'a1',
  title: '测试文章',
  coverUrl: 'https://example.com/cover.png',
  categoryId: 'c1',
  categoryName: '测试分类',
  currentVersionId: 'v1',
  version: 1,
  isOnline: true,
  readCount: 0,
  createdBy: 'u1',
  createdByName: '运营',
  createdAt: timestamp,
  publishedBy: 'u1',
  publishedByName: '运营',
  publishedAt: timestamp,
  onlineChangedBy: 'u1',
  onlineChangedByName: '运营',
  onlineChangedAt: timestamp
};

function versions(title: string, articleId = article.id, total = 1, totalPages = 1) {
  const item: Api.Article.VersionSummary = {
    id: 'v1',
    articleId,
    version: 1,
    title,
    sourceVersionId: null,
    status: 'published',
    submittedBy: 'u1',
    submittedByName: '运营',
    submittedAt: timestamp,
    publishedBy: 'u1',
    publishedByName: '运营',
    publishedAt: timestamp,
    rejectedBy: null,
    rejectedByName: null,
    rejectedAt: null,
    rejectReason: null
  };
  return { data: { items: [item], total, totalPages }, error: null };
}

const onContextChanged = vi.fn();
let dispose: (() => void) | undefined;
beforeEach(() => {
  vi.resetAllMocks();
  HTMLElement.prototype.scrollTo ??= vi.fn();
});
afterEach(() => dispose?.());

function mountDrawer() {
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(ArticleHistoryDrawer, { entryPending: false, onContextChanged });
  const drawer = app.mount(root) as InstanceType<typeof ArticleHistoryDrawer>;
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return drawer;
}

it('挂载时不请求，同篇文章重复打开时回到第一页并保留每页条数', async () => {
  fetchArticleVersionList
    .mockResolvedValueOnce(versions('首次结果', 'a1', 75, 4))
    .mockResolvedValueOnce(versions('每页五十条的结果', 'a1', 75, 2))
    .mockResolvedValueOnce(versions('第二页结果', 'a1', 75, 2))
    .mockResolvedValueOnce(versions('更新结果'));
  const drawer = mountDrawer();
  await nextTick();
  expect(fetchArticleVersionList).not.toHaveBeenCalled();

  drawer.open(article);
  expect(fetchArticleVersionList).toHaveBeenCalledExactlyOnceWith({ articleId: 'a1', page: 1, pageSize: 20 });
  await vi.waitFor(() => expect(document.body.textContent).toContain('首次结果'));
  document.querySelector<HTMLElement>('.n-pagination .n-base-selection')!.click();
  await vi.waitFor(() => {
    const option = [...document.querySelectorAll<HTMLElement>('.n-base-select-option')].find(el =>
      el.textContent?.includes('50 / page')
    );
    expect(option).toBeDefined();
    option!.click();
  });
  await vi.waitFor(() => expect(document.body.textContent).toContain('每页五十条的结果'));
  const pageTwo = [...document.querySelectorAll<HTMLElement>('.n-pagination-item')].find(el => el.textContent === '2');
  expect(pageTwo).toBeDefined();
  pageTwo!.click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('第二页结果'));

  drawer.open(article);
  await vi.waitFor(() => expect(document.body.textContent).toContain('更新结果'));
  expect(document.body.textContent).not.toContain('第二页结果');
  expect(fetchArticleVersionList.mock.calls).toEqual([
    [{ articleId: 'a1', page: 1, pageSize: 20 }],
    [{ articleId: 'a1', page: 1, pageSize: 50 }],
    [{ articleId: 'a1', page: 2, pageSize: 50 }],
    [{ articleId: 'a1', page: 1, pageSize: 50 }]
  ]);
  expect(onContextChanged).toHaveBeenCalledOnce();
});

it('版本历史展示待审核、已驳回与已发布状态及审核元数据', async () => {
  fetchArticleVersionList.mockResolvedValueOnce({
    data: {
      items: [
        {
          ...versions('待审核版本').data.items[0],
          id: 'v3',
          version: 3,
          title: '待审核版本',
          status: 'pending',
          submittedByName: '提交人',
          publishedBy: null,
          publishedByName: null,
          publishedAt: null
        },
        {
          ...versions('驳回版本').data.items[0],
          id: 'v2',
          version: 2,
          title: '驳回版本',
          status: 'rejected',
          submittedByName: '提交人',
          publishedBy: null,
          publishedByName: null,
          publishedAt: null,
          rejectedBy: 'u2',
          rejectedByName: '审核人',
          rejectedAt: timestamp,
          rejectReason: '请补充来源'
        },
        versions('线上版本').data.items[0]
      ],
      total: 3,
      totalPages: 1
    },
    error: null
  });
  const drawer = mountDrawer();
  drawer.open(article);
  await vi.waitFor(() => expect(document.body.textContent).toContain('待审核版本'));
  expect(document.body.textContent).toContain('待审核');
  expect(document.body.textContent).toContain('已驳回');
  expect(document.body.textContent).toContain('已发布');
  expect(document.body.textContent).toContain('当前版本');
});

it('切换和关闭后忽略旧请求，重新打开时只显示新结果', async () => {
  const first = Promise.withResolvers<ReturnType<typeof versions>>();
  const second = Promise.withResolvers<ReturnType<typeof versions>>();
  fetchArticleVersionList
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockResolvedValueOnce(versions('重新打开结果', 'a2'));
  const drawer = mountDrawer();
  drawer.open(article);
  await nextTick();
  drawer.open({ ...article, id: 'a2' });
  await nextTick();
  first.resolve(versions('旧目标结果'));
  await first.promise;
  await nextTick();
  expect(document.body.textContent).not.toContain('旧目标结果');

  const closeButton = await vi.waitFor(() => {
    const close = document.querySelector<HTMLButtonElement>('button[aria-label="close"]');
    expect(close).not.toBeNull();
    return close!;
  });
  closeButton.click();
  await nextTick();
  second.resolve(versions('关闭后的结果', 'a2'));
  await second.promise;
  await nextTick();
  expect(fetchArticleVersionList).toHaveBeenCalledTimes(2);
  expect(document.body.textContent).not.toContain('关闭后的结果');

  drawer.open({ ...article, id: 'a2' });
  await vi.waitFor(() => expect(document.body.textContent).toContain('重新打开结果'));
  expect(fetchArticleVersionList).toHaveBeenLastCalledWith({ articleId: 'a2', page: 1, pageSize: 20 });
  expect(onContextChanged).toHaveBeenCalledTimes(4);
});
