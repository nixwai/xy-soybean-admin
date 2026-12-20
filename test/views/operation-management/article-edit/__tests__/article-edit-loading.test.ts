// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { NButton, NInput, NModal } from 'naive-ui';
import ArticleEdit from '@/views/operation-management/article-edit/index.vue';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';

const { fetchArticleDraftDetail } = vi.hoisted(() => ({ fetchArticleDraftDetail: vi.fn() }));
vi.mock('@/service/api', () => ({ fetchArticleDraftDetail }));
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth: () => true }) }));
vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'operation-management_article-edit', query: { draftId: 'draft-1' } }),
  onBeforeRouteLeave: vi.fn(),
  onBeforeRouteUpdate: vi.fn(),
  useRouter: () => ({ push: vi.fn(), afterEach: () => vi.fn(), onError: () => vi.fn() })
}));
vi.mock('@/store/modules/tab', () => ({ useTabStore: () => ({ replaceTab: vi.fn() }) }));
vi.mock('@/store/modules/app', () => ({
  useAppStore: () => ({ registerPageReloadGuard: () => vi.fn() })
}));
vi.mock('@/views/operation-management/article-edit/components/article-basics.vue', () => ({
  default: { template: '<input aria-label="文章标题" />' }
}));
vi.mock('@/views/operation-management/article-edit/components/article-cover.vue', () => ({
  default: { render: () => null }
}));
vi.mock('@/views/operation-management/article-edit/components/article-body.vue', () => ({
  default: { render: () => null }
}));

const draft: Api.Article.Draft = {
  id: 'draft-1',
  articleId: null,
  sourceVersionId: null,
  baseVersionId: null,
  revision: 1,
  title: '草稿标题',
  summary: '',
  categoryId: null,
  categoryName: null,
  coverUrl: null,
  bodyHtml: '',
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
  rejectReason: null
};

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  vi.resetAllMocks();
});

type DraftResponse = { data: Api.Article.Draft | null; error: null };

function waitForDraftResponse() {
  let finish!: (response: DraftResponse) => void;
  fetchArticleDraftDetail.mockReturnValueOnce(
    new Promise<DraftResponse>(resolve => {
      finish = resolve;
    })
  );
  return finish;
}

function clickButton(text: string) {
  const button = [...document.querySelectorAll('button')].find(node => node.textContent?.trim() === text);
  expect(button).toBeDefined();
  button?.click();
}

it('初次加载与冲突重载都锁定整页，重载失败时恢复旧表单的交互', async () => {
  const finishInitial = waitForDraftResponse();
  const root = document.createElement('div');
  document.body.append(root);
  const pinia = createPinia();
  const app = createApp(ArticleEdit).use(pinia);
  app.component('NButton', NButton).component('NModal', NModal).component('NInput', NInput);
  app.directive('permission', {});
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };

  const content = () => root.querySelector<HTMLElement>('.n-spin-content > div');
  await nextTick();
  expect(root.querySelector('.n-spin-container[aria-busy="true"]')).not.toBeNull();
  expect(content()?.inert).toBe(true);
  expect(content()?.textContent ?? '').toContain('返回文章列表');
  finishInitial({ data: draft, error: null });
  await vi.waitFor(() => expect(root.querySelector('[aria-label="文章标题"]')).not.toBeNull());
  expect(content()?.inert).toBe(false);

  const store = useArticleDraftStore(pinia);
  store.setForm({ title: '本地修改' });
  store.markConflict();
  const finishReload = waitForDraftResponse();
  await nextTick();
  clickButton('加载服务器版');
  await nextTick();
  clickButton('丢弃本地修改并加载');
  await nextTick();
  expect(content()?.inert).toBe(true);
  expect(content()?.querySelector('[aria-label="文章标题"]')).not.toBeNull();
  expect(fetchArticleDraftDetail).toHaveBeenCalledTimes(2);

  finishReload({ data: null, error: null });
  await vi.waitFor(() => expect(content()?.inert).toBe(false));
  expect(root.querySelector('.n-spin-container[aria-busy="false"]')).not.toBeNull();
  expect(root.textContent).toContain('未能加载草稿，请重试。');
  expect(store.form.title).toBe('本地修改');
});
