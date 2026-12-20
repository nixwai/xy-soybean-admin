// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import { localStg } from '@/utils/storage';
import { useTabStore } from '@/store/modules/tab';
import { getRoutePath } from '@/router/elegant/transform';

const state = vi.hoisted(() => ({ cache: false, resetRouteCache: vi.fn(), locale: 'first' }));
vi.mock('@/store/modules/route', () => ({
  useRouteStore: () => ({ routeHome: 'home', resetRouteCache: state.resetRouteCache })
}));
vi.mock('@/store/modules/theme', () => ({
  useThemeStore: () => ({
    tab: {
      get cache() {
        return state.cache;
      }
    }
  })
}));
vi.mock('@/locales', () => ({ $t: (key: string) => `${state.locale}:${key}` }));
vi.mock('@/router', () => ({
  get router() {
    return router;
  }
}));

const names = [
  'home',
  'operation-management_article',
  'operation-management_article-edit',
  'system-management_admin',
  'system-management_role'
] as const;
const routeLabels = {
  home: 'route.home',
  'operation-management_article': 'route.operation-management_article',
  'operation-management_article-edit': 'route.operation-management_article-edit',
  'system-management_admin': 'route.system-management_admin',
  'system-management_role': 'route.system-management_role'
} satisfies Record<(typeof names)[number], App.I18n.I18nKey>;
const page = { render: () => null };
let router: ReturnType<typeof createRouter>;
let tabs: ReturnType<typeof useTabStore>;

beforeEach(() => {
  state.cache = false;
  state.locale = 'first';
  state.resetRouteCache.mockReset();
  localStg.clear();
  setActivePinia(createPinia());
  router = createRouter({
    history: createMemoryHistory(),
    routes: names.map(name => ({
      name,
      path: getRoutePath(name),
      component: page,
      meta: { title: name, i18nKey: routeLabels[name] }
    }))
  });
  tabs = useTabStore();
  tabs.initHomeTab();
  router.afterEach((to, _from, failure) => {
    if (!failure) tabs.addTab(to);
  });
});
afterEach(() => {
  tabs.$dispose();
  localStg.clear();
});

async function openPages() {
  for (const name of names) await router.push({ name });
}

function tabId(name: (typeof names)[number]) {
  return getRoutePath(name);
}

function tabRoute(name: (typeof names)[number]): App.Global.TabRoute {
  const route = router.resolve({ name });
  return { name, path: route.path, meta: route.meta, fullPath: route.fullPath, query: route.query };
}

describe('页签公开操作与缓存', () => {
  it('重复访问不重复添加，非激活新增保留当前选择', async () => {
    await router.push({ name: names[1] });
    const active = tabs.activeTabId;
    tabs.addTab(tabRoute(names[2]), false);
    tabs.addTab(tabRoute(names[1]));
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', names[1], names[2]]);
    expect(tabs.activeTabId).toBe(active);
  });

  it('固定和取消固定调整可见顺序，首页始终保留', async () => {
    await openPages();
    tabs.fixTab(tabId(names[3]));
    tabs.fixTab(tabId(names[2]));
    expect(tabs.tabs.slice(0, 3).map(tab => tab.routeKey)).toEqual(['home', names[3], names[2]]);
    expect(tabs.isTabRetain(tabId(names[3]))).toBe(true);
    expect(tabs.isTabRetain(tabId('home'))).toBe(true);
    tabs.unfixTab(tabId(names[3]));
    expect(tabs.isTabRetain(tabId(names[3]))).toBe(false);
    expect(tabs.tabs[1].routeKey).toBe(names[2]);
    tabs.fixTab('closed-tab');
    tabs.unfixTab('closed-tab');
    expect(tabs.tabs).toHaveLength(5);
  });

  it('关闭非当前页签只淘汰对应缓存，重复关闭无副作用', async () => {
    await openPages();
    await tabs.removeTab(tabId(names[1]));
    expect(router.currentRoute.value.name).toBe(names[4]);
    expect(tabs.tabs.some(tab => tab.routeKey === names[1])).toBe(false);
    expect(state.resetRouteCache).toHaveBeenCalledExactlyOnceWith(names[1]);
    await tabs.removeTab(tabId(names[1]));
    expect(state.resetRouteCache).toHaveBeenCalledOnce();
    await tabs.removeTabByRouteName(names[2]);
    expect(tabs.tabs.some(tab => tab.routeKey === names[2])).toBe(false);
  });

  it('关闭当前最后页签切换到相邻页，清空后回首页', async () => {
    await openPages();
    await tabs.removeActiveTab();
    expect(router.currentRoute.value.name).toBe(names[3]);
    await tabs.clearTabs();
    expect(router.currentRoute.value.name).toBe('home');
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home']);
  });

  it('关闭左侧和右侧时保留固定页及选中范围', async () => {
    await openPages();
    tabs.fixTab(tabId(names[1]));
    await tabs.clearLeftTabs(tabId(names[3]));
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', names[1], names[3], names[4]]);
    await tabs.clearRightTabs(tabId(names[3]));
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', names[1], names[3]]);
    expect(router.currentRoute.value.name).toBe(names[3]);
    const before = tabs.tabs.map(tab => tab.id);
    await tabs.clearLeftTabs('closed-tab');
    await tabs.clearRightTabs('closed-tab');
    expect(tabs.tabs.map(tab => tab.id)).toEqual(before);
  });

  it('关闭首页右侧清理未固定页，没有可关闭页时不重置缓存', async () => {
    await openPages();
    tabs.fixTab(tabId(names[1]));
    await tabs.clearRightTabs(tabId('home'));
    await vi.waitFor(() => expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', names[1]]));
    state.resetRouteCache.mockClear();
    await tabs.clearTabs([tabId(names[1])]);
    expect(state.resetRouteCache).not.toHaveBeenCalled();
  });

  it('自定义标题可以恢复，切换语言更新未自定义的标题', async () => {
    await router.push({ name: names[1] });
    const original = tabs.tabs.find(tab => tab.routeKey === names[1])!.label;
    tabs.setTabLabel('处理中的文章');
    expect(tabs.tabs.find(tab => tab.routeKey === names[1])?.label).toBe('处理中的文章');
    tabs.resetTabLabel();
    expect(tabs.tabs.find(tab => tab.routeKey === names[1])?.label).toBe(original);
    tabs.setTabLabel('ignored', 'closed-tab');
    tabs.resetTabLabel('closed-tab');
    await router.push({ name: names[3] });
    state.locale = 'next';
    tabs.updateTabsByLocale();
    expect(tabs.homeTab?.label).toBe('next:route.home');
    expect(tabs.tabs.find(tab => tab.routeKey === names[3])?.label).toBe('next:route.system-management_admin');
  });

  it('缓存开关控制持久化，初始化丢弃已删除路由并恢复当前页', async () => {
    await router.push({ name: names[1] });
    tabs.cacheTabs();
    expect(localStg.get('globalTabs')).toBeNull();
    state.cache = true;
    tabs.cacheTabs();
    const saved = localStg.get('globalTabs')!;
    expect(saved.map(tab => tab.routeKey)).toEqual([names[1]]);
    localStg.set('globalTabs', [
      ...saved,
      {
        ...saved[0],
        id: '/system-management/user',
        routePath: '/system-management/user',
        routeKey: 'system-management_user'
      }
    ]);
    tabs.$dispose();
    setActivePinia(createPinia());
    tabs = useTabStore();
    tabs.initHomeTab();
    tabs.initTabStore(tabRoute(names[3]));
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', names[1], names[3]]);
    expect(tabs.activeTabId).toBe(tabId(names[3]));
  });

  it('离开守卫取消关闭全部时保留当前页签和缓存', async () => {
    await openPages();
    const before = tabs.tabs.map(tab => tab.id);
    const active = tabs.activeTabId;
    router.beforeEach(() => false);
    await tabs.clearTabs();
    expect(router.currentRoute.value.name).toBe(names[4]);
    expect(tabs.tabs.map(tab => tab.id)).toEqual(before);
    expect(tabs.activeTabId).toBe(active);
    expect(state.resetRouteCache).not.toHaveBeenCalled();
  });
});

it('已在首页时关闭其它页签，无需触发离开导航', async () => {
  await openPages();
  await router.push({ name: 'home' });
  const guard = vi.fn(() => false);
  router.beforeEach(guard);
  await tabs.clearTabs();
  expect(router.currentRoute.value.name).toBe('home');
  expect(tabs.activeTabId).toBe(tabId('home'));
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home']);
  expect(guard).not.toHaveBeenCalled();
  expect(state.resetRouteCache).toHaveBeenCalledTimes(4);
});

it('关闭全部被后续导航取代时保留页签集合与新活动页', async () => {
  await openPages();
  const before = tabs.tabs.map(tab => tab.id);
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  let entered = false;
  router.beforeEach(async to => {
    if (to.name === 'home') {
      entered = true;
      await gate;
    }
  });
  const closing = tabs.clearTabs();
  await vi.waitFor(() => expect(entered).toBe(true));
  const later = router.push({ name: names[2] });
  await later;
  release();
  await closing;
  expect(router.currentRoute.value.name).toBe(names[2]);
  expect(tabs.activeTabId).toBe(tabId(names[2]));
  expect(tabs.tabs.map(tab => tab.id)).toEqual(before);
  expect(state.resetRouteCache).not.toHaveBeenCalled();
});

it('关闭全部导航抛错时向调用方传播，保留原页签和缓存', async () => {
  await openPages();
  const before = tabs.tabs.map(tab => tab.id);
  const active = tabs.activeTabId;
  const failure = new Error('route unavailable');
  const onError = vi.fn();
  router.onError(onError);
  router.beforeEach(() => {
    throw failure;
  });
  await expect(tabs.clearTabs()).rejects.toBe(failure);
  expect(onError).toHaveBeenCalledWith(failure, expect.anything(), expect.anything());
  expect(router.currentRoute.value.name).toBe(names[4]);
  expect(tabs.activeTabId).toBe(active);
  expect(tabs.tabs.map(tab => tab.id)).toEqual(before);
  expect(state.resetRouteCache).not.toHaveBeenCalled();
});

it('关闭首页右侧时导航异常同样传播给调用方且不清页签', async () => {
  await openPages();
  const before = tabs.tabs.map(tab => tab.id);
  const active = tabs.activeTabId;
  const failure = new Error('target navigation failed');
  router.onError(vi.fn());
  router.beforeEach(() => {
    throw failure;
  });
  await expect(tabs.clearRightTabs(tabId('home'))).rejects.toBe(failure);
  expect(tabs.tabs.map(tab => tab.id)).toEqual(before);
  expect(tabs.activeTabId).toBe(active);
  expect(state.resetRouteCache).not.toHaveBeenCalled();
});
