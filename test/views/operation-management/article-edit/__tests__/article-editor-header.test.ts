// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, reactive } from 'vue';
import type { App } from 'vue';
import { createPinia } from 'pinia';
import { NButton, NInput, NModal } from 'naive-ui';
import { permission } from '@/directives/permission';
import ArticleEditorHeader from '@/views/operation-management/article-edit/components/article-editor-header.vue';
import { ARTICLE_EDIT_PERMISSIONS } from '@/views/operation-management/article-edit/config/article-permissions';
import ArticleEdit from '@/views/operation-management/article-edit/index.vue';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';

const { auth, fetchArticleDraftDetail, replaceTab } = vi.hoisted(() => ({
  auth: { permissions: [] as string[] },
  fetchArticleDraftDetail: vi.fn(),
  replaceTab: vi.fn()
}));
const route = reactive({ query: { draftId: 'draft-1' } });

vi.mock('@/store/modules/auth', () => ({
  useAuthStore: () => ({ isLogin: true, isRootAdmin: false, userInfo: auth })
}));
vi.mock('@/service/api', () => ({ fetchArticleDraftDetail }));
vi.mock('vue-router', () => ({
  useRoute: () => route,
  onBeforeRouteLeave: vi.fn(),
  onBeforeRouteUpdate: vi.fn(),
  useRouter: () => ({ afterEach: () => vi.fn(), onError: () => vi.fn() })
}));
vi.mock('@/store/modules/tab', () => ({ useTabStore: () => ({ replaceTab }) }));
vi.mock('@/store/modules/app', () => ({
  useAppStore: () => ({ registerPageReloadGuard: () => vi.fn() })
}));
vi.mock('@/views/operation-management/article-edit/components/article-basics.vue', () => ({
  default: { render: () => null }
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
  route.query.draftId = draft.id;
  fetchArticleDraftDetail.mockReset();
  replaceTab.mockReset();
  vi.unstubAllGlobals();
});

function mount(app: App) {
  const root = document.createElement('div');
  document.body.append(root);
  app.component('NButton', NButton).component('NModal', NModal).component('NInput', NInput);
  app.directive('permission', permission);
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

function mountEditor(permissions: readonly string[]) {
  auth.permissions = [...permissions];
  fetchArticleDraftDetail.mockResolvedValue({ data: draft, error: null });
  const pinia = createPinia();
  const root = mount(createApp(ArticleEdit).use(pinia));
  const header = () => root.querySelector('header');
  const visibleActions = () =>
    [...(header()?.querySelectorAll('button') ?? [])]
      .filter(button => button.style.display !== 'none')
      .map(button => button.textContent?.trim());
  const status = () => header()?.querySelector('[role="status"]') ?? null;
  return { root, visibleActions, status, store: useArticleDraftStore(pinia) };
}

describe('文章编辑页头', () => {
  it('布局接收标题、状态和操作插槽，不渲染默认业务内容', () => {
    const root = mount(
      createApp({
        render: () =>
          h(ArticleEditorHeader, null, {
            title: () => '自定义标题',
            status: () => h('span', '自定义状态'),
            actions: () => h('button', '自定义操作')
          })
      })
    );
    const header = root.querySelector('header.n-card');
    expect(header).not.toBeNull();
    expect(header?.querySelector('h1')?.textContent).toBe('自定义标题');
    expect(root.querySelector('span')?.parentElement).toBe(root.querySelector('h1')?.parentElement);
    expect([...root.querySelectorAll('button')].map(button => button.textContent)).toEqual(['自定义操作']);
  });

  it('具备编辑权限时，换稿前后显示保存与提交审核操作', async () => {
    const { visibleActions, status } = mountEditor(ARTICLE_EDIT_PERMISSIONS);
    expect(visibleActions()).toEqual(['返回文章列表']);
    expect(status()).toBeNull();
    await vi.waitFor(() => expect(visibleActions()).toEqual(['返回文章列表', '保存草稿', '提交审核']));
    expect(status()).not.toBeNull();

    fetchArticleDraftDetail.mockResolvedValueOnce({ data: { ...draft, id: 'draft-2' }, error: null });
    route.query.draftId = 'draft-2';
    await nextTick();
    expect(visibleActions()).toEqual(['返回文章列表']);
    expect(status()).toBeNull();
    await vi.waitFor(() => expect(visibleActions()).toEqual(['返回文章列表', '保存草稿', '提交审核']));
    expect(status()).not.toBeNull();
  });

  it('返回列表失败时发出消息，不在页面内显示错误', async () => {
    const error = vi.fn();
    vi.stubGlobal('$message', { error });
    replaceTab.mockRejectedValueOnce(new Error('目标路由加载失败'));
    const { root, status } = mountEditor(ARTICLE_EDIT_PERMISSIONS);
    await vi.waitFor(() => expect(status()).not.toBeNull());
    const back = [...root.querySelectorAll('button')].find(button => button.textContent?.trim() === '返回文章列表');
    expect(back).toBeDefined();
    back?.click();

    await vi.waitFor(() => expect(error).toHaveBeenCalledExactlyOnceWith('未能返回文章列表，请重试。'));
    expect(replaceTab).toHaveBeenCalledExactlyOnceWith('operation-management_article');
    expect(root.textContent).not.toContain('未能返回文章列表，请重试。');
  });

  it('状态区随已确认的保存时间更新，非法时间不展示', async () => {
    const { status, store } = mountEditor(ARTICLE_EDIT_PERMISSIONS);
    await vi.waitFor(() => expect(status()?.textContent).toContain('上次保存：'));
    const sent = store.snapshot()!;
    const updatedAt = new Date(2026, 11, 1, 8, 9, 10).toISOString();

    store.markSaved(sent, { ...draft, revision: 2, updatedAt });
    await nextTick();
    expect(status()?.textContent).toContain('08:09:10');

    store.openDraft({ ...draft, updatedAt: 'invalid' });
    await nextTick();
    expect(status()?.textContent).not.toContain('上次保存：');
  });

  it('具备编辑权限时按业务状态显隐提交审核按钮', async () => {
    const { visibleActions, store } = mountEditor(ARTICLE_EDIT_PERMISSIONS);
    await vi.waitFor(() => expect(visibleActions()).toContain('提交审核'));
    store.setSubmitState({ stage: 'submitted' });
    await nextTick();
    expect(visibleActions()).not.toContain('提交审核');
  });
});
