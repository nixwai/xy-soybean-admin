// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import { useTabStore } from '@/store/modules/tab';

const { resetRouteCache } = vi.hoisted(() => ({ resetRouteCache: vi.fn() }));
vi.mock('@/store/modules/route', () => ({ useRouteStore: () => ({ routeHome: 'home', resetRouteCache }) }));
vi.mock('@/store/modules/theme', () => ({ useThemeStore: () => ({ tab: { cache: false } }) }));
vi.mock('@/locales', () => ({ $t: (key: string) => key }));
vi.mock('@/router', () => ({
  get router() {
    return testRouter;
  }
}));

const list = 'operation-management_article';
const edit = 'operation-management_article-edit';
const page = { render: () => null };
let testRouter: ReturnType<typeof createRouter>;

beforeEach(() => {
  vi.clearAllMocks();
  setActivePinia(createPinia());
  testRouter = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'home', path: '/', component: page, meta: { title: '首页' } },
      { name: list, path: '/article', component: page, meta: { title: '文章列表' } },
      { name: edit, path: '/article-edit', component: page, meta: { title: '文章编辑' } }
    ]
  });
});

async function openEditor() {
  const tabs = useTabStore();
  tabs.initHomeTab();
  testRouter.afterEach((to, _from, failure) => {
    if (!failure) tabs.addTab(to);
  });
  await testRouter.push({ name: list });
  await testRouter.push({ name: edit, query: { draftId: '19' } });
  return tabs;
}

it('返回列表后只关闭编辑页签，不清理目标列表缓存，也不把编辑页留在历史中', async () => {
  const tabs = await openEditor();
  const replace = vi.spyOn(testRouter, 'replace');

  await tabs.replaceTab(list);

  expect(testRouter.currentRoute.value.name).toBe(list);
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', list]);
  expect(tabs.activeTabId).toBe('/article');
  expect(resetRouteCache).toHaveBeenCalledExactlyOnceWith(edit);
  expect(replace).toHaveBeenCalledOnce();
});

it('离开确认取消时，返回列表和关闭当前页签都保留编辑页签', async () => {
  const tabs = await openEditor();
  testRouter.beforeEach(() => false);

  await tabs.replaceTab(list);
  await tabs.removeActiveTab();

  expect(testRouter.currentRoute.value.name).toBe(edit);
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', list, edit]);
  expect(tabs.activeTabId).toBe('/article-edit');
  expect(resetRouteCache).not.toHaveBeenCalled();
});
