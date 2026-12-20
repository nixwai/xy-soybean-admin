// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { RouterView, createMemoryHistory, createRouter } from 'vue-router';
import { createPinia } from 'pinia';
import { permission } from '@/directives/permission';
import ArticlePage from '@/views/operation-management/article/index.vue';

const api = vi.hoisted(() => ({
  fetchArticleList: vi.fn(),
  fetchArticleContent: vi.fn(),
  fetchArticleVersionList: vi.fn(),
  fetchArticleDraftList: vi.fn(),
  fetchArticleCategoryOptions: vi.fn(),
  fetchArticleDraftCreate: vi.fn(),
  fetchArticleDraftOpen: vi.fn(),
  fetchArticleDraftReset: vi.fn(),
  fetchArticleDraftDelete: vi.fn()
}));
vi.mock('@/service/api', () => api);
vi.mock('@/store/modules/auth', () => ({
  useAuthStore: () => ({
    isLogin: true,
    isRootAdmin: false,
    userInfo: { permissions: ['article.read', 'article.edit'] }
  })
}));
const row: Api.Article.DraftSummary = {
  id: 'draft-selected',
  articleId: 'article-not-draft-id',
  sourceVersionId: 'v1',
  baseVersionId: 'v1',
  revision: 3,
  title: '我的待续编草稿',
  categoryId: 'c1',
  categoryName: '分类',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z'
};
const empty = { data: { items: [], total: 0, totalPages: 0 }, error: null };
const withRow = { data: { items: [row], total: 1, totalPages: 1 }, error: null };
let dispose: (() => void) | undefined;
beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockReset());
  api.fetchArticleList.mockResolvedValue(empty);
  api.fetchArticleDraftList.mockResolvedValue(withRow);
  api.fetchArticleCategoryOptions.mockResolvedValue({ data: { items: [], hasNextPage: false }, error: null });
  HTMLElement.prototype.scrollTo = vi.fn();
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'operation-management_article', path: '/article', component: ArticlePage },
      {
        name: 'operation-management_article-edit',
        path: '/editor',
        component: { render: () => h('p', '编辑草稿目标') }
      }
    ]
  });
  await router.push({ name: 'operation-management_article' });
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(() => h(RouterView))
    .use(createPinia())
    .use(router);
  app.directive('permission', permission);
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  await nextTick();
  const drafts = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
    button => button.textContent?.trim() === '草稿'
  );
  expect(drafts).toBeDefined();
  drafts!.click();
  await nextTick();
  return { root, router };
}

function continueButton(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLButtonElement>('button')].find(
    button => button.textContent?.trim() === '继续编辑'
  );
}

it('从本人草稿行以草稿ID进入编辑，在途重复点击不再次导航', async () => {
  const { root, router } = await mountPage();
  await vi.waitFor(() => expect(continueButton(root)).toBeDefined());
  let allow!: () => void;
  const gate = new Promise<void>(resolve => {
    allow = resolve;
  });
  router.beforeEach(async to => {
    if (to.name === 'operation-management_article-edit') await gate;
  });
  const push = vi.spyOn(router, 'push');
  continueButton(root)!.click();
  await nextTick();
  continueButton(root)!.click();
  await vi.waitFor(() => expect(push).toHaveBeenCalledOnce());
  expect(continueButton(root)?.disabled).toBe(true);
  allow();
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('operation-management_article-edit'));
  expect(router.currentRoute.value.query.draftId).toBe('draft-selected');
  expect(api.fetchArticleDraftOpen).not.toHaveBeenCalled();
});

it('草稿请求失败后可从现有查询恢复，空结果不残留续编目标', async () => {
  let fail!: (value: { data: null; error: Error }) => void;
  api.fetchArticleDraftList
    .mockReturnValueOnce(
      new Promise(resolve => {
        fail = resolve;
      })
    )
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce(withRow);
  const { root } = await mountPage();
  expect(continueButton(root)).toBeUndefined();
  fail({ data: null, error: new Error('草稿列表暂不可用') });
  await vi.waitFor(() => expect(root.querySelector('.n-alert')).not.toBeNull());
  root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(api.fetchArticleDraftList).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(root.querySelector('.n-alert')).toBeNull());
  expect(continueButton(root)).toBeUndefined();
  const input = root.querySelector<HTMLInputElement>('input[aria-label="文章标题"]')!;
  input.value = '我的待续编草稿';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(continueButton(root)).toBeDefined());
  expect(api.fetchArticleDraftList).toHaveBeenLastCalledWith(
    expect.objectContaining({ title: '我的待续编草稿', page: 1 })
  );
});
