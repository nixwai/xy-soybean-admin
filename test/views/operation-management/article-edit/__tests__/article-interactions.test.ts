// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { RouterView, createMemoryHistory, createRouter } from 'vue-router';
import { createPinia } from 'pinia';
import {
  NButton,
  NInput,
  NModal,
  NLoadingBarProvider,
  NDialogProvider,
  NNotificationProvider,
  NMessageProvider
} from 'naive-ui';
import { permission } from '@/directives/permission';
import AppProvider from '@/components/common/app-provider.vue';
import ArticleEdit from '@/views/operation-management/article-edit/index.vue';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';

const api = vi.hoisted(() => ({
  fetchArticleDraftDetail: vi.fn(),
  fetchArticleDraftSave: vi.fn(),
  fetchArticleReviewSubmit: vi.fn(),
  fetchArticleDetail: vi.fn(),
  fetchArticleDraftReset: vi.fn()
}));
const auth = vi.hoisted(() => ({ permissions: ['article.read', 'article.edit'] }));
const { replaceTab } = vi.hoisted(() => ({ replaceTab: vi.fn() }));
vi.mock('@/service/api', () => api);
vi.mock('@/store/modules/auth', () => ({
  useAuthStore: () => ({ isLogin: true, isRootAdmin: false, userInfo: auth })
}));
vi.mock('@/store/modules/tab', () => ({ useTabStore: () => ({ replaceTab }) }));
vi.mock('@/store/modules/app', () => ({ useAppStore: () => ({ registerPageReloadGuard: () => vi.fn() }) }));
// 表单与上传控件不是本组导航、提交与弹窗连线的被测主体。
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
  id: 'd1',
  articleId: 'a1',
  sourceVersionId: 'online-1',
  baseVersionId: 'online-1',
  revision: 7,
  title: '原标题',
  summary: '',
  categoryId: 'c1',
  categoryName: '分类',
  coverUrl: 'https://test.local/images/article/cover.jpg',
  bodyHtml: '<p>原正文</p>',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  rejectReason: null
};
const success = { data: { articleId: 'a1', versionId: 'v2', version: 2, status: 'pending' }, error: null };
function failure(code: number) {
  return { data: null, error: { response: { status: 200, data: { code, message: '请求未完成' } } } };
}
let dispose: (() => void) | undefined;

beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockReset());
  auth.permissions = ['article.read', 'article.edit'];
  replaceTab.mockReset();
  api.fetchArticleDraftDetail.mockResolvedValue({ data: draft, error: null });
  api.fetchArticleDraftSave.mockImplementation(async data => ({
    data: { ...draft, ...data, revision: data.revision + 1 },
    error: null
  }));
  api.fetchArticleReviewSubmit.mockResolvedValue(success);
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

async function mountEditor() {
  const pinia = createPinia();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'operation-management_article-edit', path: '/edit', component: ArticleEdit },
      { name: 'operation-management_article', path: '/list', component: { render: () => h('p', '文章列表目标') } }
    ]
  });
  replaceTab.mockImplementation(name => router.replace({ name }));
  await router.push({ name: 'operation-management_article-edit', query: { draftId: draft.id } });
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(() => h(AppProvider, null, () => h(RouterView)))
    .use(pinia)
    .use(router);
  app
    .component('NLoadingBarProvider', NLoadingBarProvider)
    .component('NDialogProvider', NDialogProvider)
    .component('NNotificationProvider', NNotificationProvider)
    .component('NMessageProvider', NMessageProvider)
    .component('NButton', NButton)
    .component('NInput', NInput)
    .component('NModal', NModal);
  app.directive('permission', permission);
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  const store = useArticleDraftStore(pinia);
  await vi.waitFor(() => expect(store.draft?.id).toBe(draft.id));
  return { root, router, store };
}

function button(label: string) {
  const found = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    el => el.textContent?.trim() === label
  );
  expect(found).toBeDefined();
  return found!;
}

async function confirmSubmit() {
  button('提交审核').click();
  await vi.waitFor(() =>
    expect([...document.querySelectorAll('button')].some(el => el.textContent?.trim() === '确认提交')).toBe(true)
  );
  button('确认提交').click();
}

it('READ和EDIT而无PUBLISH也能从页面确认提交，成功后返回列表', async () => {
  const { router } = await mountEditor();
  expect(auth.permissions).not.toContain('article.publish');
  await confirmSubmit();
  await vi.waitFor(() =>
    expect(api.fetchArticleReviewSubmit).toHaveBeenCalledExactlyOnceWith({
      id: 'd1',
      revision: 7,
      expectedCurrentVersionId: 'online-1'
    })
  );
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('operation-management_article'));
});

it('40903显示失败状态并保留本地内容，不当作提交成功导航', async () => {
  api.fetchArticleReviewSubmit.mockResolvedValueOnce(failure(40903));
  const { root, router, store } = await mountEditor();
  store.setForm({ title: '本地保留内容' });
  await confirmSubmit();
  await vi.waitFor(() => expect(api.fetchArticleReviewSubmit).toHaveBeenCalledOnce());
  await vi.waitFor(() => expect(root.textContent).toContain('请求未完成'));
  expect(router.currentRoute.value.name).toBe('operation-management_article-edit');
  expect(store.form.title).toBe('本地保留内容');
});

it('保存失败后的真实离开按钮可以取消、再次确认放弃且不删除草稿', async () => {
  const { router, store } = await mountEditor();
  store.setForm({ title: '未保存内容' });
  api.fetchArticleDraftSave.mockResolvedValueOnce(failure(50000));
  button('返回文章列表').click();
  await vi.waitFor(() =>
    expect([...document.querySelectorAll('button')].some(el => el.textContent?.trim() === '继续编辑')).toBe(true)
  );
  button('继续编辑').click();
  await nextTick();
  expect(router.currentRoute.value.name).toBe('operation-management_article-edit');
  expect(store.form.title).toBe('未保存内容');
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  api.fetchArticleDraftSave.mockResolvedValueOnce(failure(50000));
  button('返回文章列表').click();
  await vi.waitFor(() =>
    expect([...document.querySelectorAll('button')].some(el => el.textContent?.trim() === '放弃未保存修改')).toBe(true)
  );
  button('放弃未保存修改').click();
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('operation-management_article'));
  expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(2);
});

it('保存并离开通过真实事件重试保存，成功才放行', async () => {
  const { router, store } = await mountEditor();
  store.setForm({ title: '等待保存的新稿' });
  api.fetchArticleDraftSave.mockResolvedValueOnce(failure(50000));
  button('返回文章列表').click();
  await vi.waitFor(() =>
    expect([...document.querySelectorAll('button')].some(el => el.textContent?.trim() === '保存并离开')).toBe(true)
  );
  button('保存并离开').click();
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('operation-management_article'));
  expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(2);
  expect(api.fetchArticleDraftSave).toHaveBeenLastCalledWith(
    expect.objectContaining({ title: '等待保存的新稿', revision: 7 })
  );
});

it('提交结果未确认时离开确认不提供另存入口，取消后可以重试原请求', async () => {
  api.fetchArticleReviewSubmit.mockResolvedValueOnce({ data: null, error: null });
  const { router } = await mountEditor();
  await confirmSubmit();
  await vi.waitFor(() =>
    expect([...document.querySelectorAll('button')].some(el => el.textContent?.trim() === '重试同一次提交')).toBe(true)
  );
  button('返回文章列表').click();
  await vi.waitFor(() =>
    expect([...document.querySelectorAll('button')].some(el => el.textContent?.trim() === '仍然离开')).toBe(true)
  );
  expect(button('保存并离开').style.display).toBe('none');
  button('继续编辑').click();
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  expect(router.currentRoute.value.name).toBe('operation-management_article-edit');
  button('重试同一次提交').click();
  await vi.waitFor(() => expect(api.fetchArticleReviewSubmit).toHaveBeenCalledTimes(2));
  expect(api.fetchArticleReviewSubmit.mock.calls[0][0]).toEqual(api.fetchArticleReviewSubmit.mock.calls[1][0]);
  expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
});

it.each(['error', 'throw'] as const)('从冲突弹窗重载最新版本遇到%s不丢本地内容', async kind => {
  api.fetchArticleReviewSubmit.mockResolvedValueOnce(failure(40901));
  api.fetchArticleDetail.mockResolvedValueOnce({ data: { id: 'a1', currentVersionId: 'online-2' }, error: null });
  if (kind === 'error') api.fetchArticleDraftReset.mockResolvedValueOnce(failure(50000));
  else api.fetchArticleDraftReset.mockRejectedValueOnce(new Error('offline'));
  const { router, store } = await mountEditor();
  store.setForm({ title: '必须保留的本地稿' });
  await confirmSubmit();
  await vi.waitFor(() =>
    expect([...document.querySelectorAll('button')].some(el => el.textContent?.trim() === '加载最新版本')).toBe(true)
  );
  button('加载最新版本').click();
  await vi.waitFor(() => expect(api.fetchArticleDraftReset).toHaveBeenCalledOnce());
  await vi.waitFor(() => expect(button('加载最新版本').disabled).toBe(false));
  expect(store.form.title).toBe('必须保留的本地稿');
  expect(router.currentRoute.value.name).toBe('operation-management_article-edit');
  button('继续编辑').click();
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  expect(store.form.title).toBe('必须保留的本地稿');
});

it.each([
  ['纯图片', { bodyHtml: '<img src="https://test.local/images/article/body.jpg">' }, '请填写含有可见文字的文章正文'],
  ['空正文', { bodyHtml: '' }, '请填写含有可见文字的文章正文'],
  ['空白正文', { bodyHtml: '<p>&nbsp; &#8203;</p>' }, '请填写含有可见文字的文章正文'],
  ['缺少标题', { title: '' }, '请填写文章标题'],
  ['缺少分类', { categoryId: null }, '请选择内容分类'],
  ['缺少封面', { coverUrl: null }, '请上传封面图片']
])('%s时点击提交会显示既有缺失项，补全后仍须确认才提交', async (_name, patch, issue) => {
  api.fetchArticleDraftDetail.mockResolvedValueOnce({ data: { ...draft, ...patch }, error: null });
  const { store } = await mountEditor();
  button('提交审核').click();
  await vi.waitFor(() => expect(document.body.textContent).toContain(issue));
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain(issue);
  expect(button('确认提交').disabled).toBe(true);
  button('确认提交').click();
  expect(api.fetchArticleReviewSubmit).not.toHaveBeenCalled();
  expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
  button('再检查一下').click();
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());

  store.setForm({
    title: draft.title,
    categoryId: draft.categoryId,
    coverUrl: draft.coverUrl,
    bodyHtml: draft.bodyHtml
  });
  await nextTick();
  button('提交审核').click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('确认提交审核？'));
  expect(api.fetchArticleReviewSubmit).not.toHaveBeenCalled();
  button('确认提交').click();
  await vi.waitFor(() => expect(api.fetchArticleReviewSubmit).toHaveBeenCalledOnce());
});
