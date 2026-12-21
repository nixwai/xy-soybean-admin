// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeepAlive, createApp, defineComponent, h, nextTick, onUnmounted, ref } from 'vue';
import { RouterView, createMemoryHistory, createRouter, onBeforeRouteLeave } from 'vue-router';
import type { RouteRecordRaw } from 'vue-router';
import { createPinia } from 'pinia';
import { localStg } from '@/utils/storage';
import { useAuthStore } from '@/store/modules/auth';
import { useRouteStore } from '@/store/modules/route';
import { useTabStore } from '@/store/modules/tab';
import { resetSetupStore } from '@/store/plugins';
import { createRouteGuard } from '@/router/guard/route';

const api = vi.hoisted(() => ({ fetchAuthAdminLogin: vi.fn(), fetchAdminMe: vi.fn(), fetchAuthLogout: vi.fn() }));
const state = vi.hoisted(() => ({ cache: true, allowLeave: true, disposed: [] as string[] }));
vi.mock('@/service/api', () => api);
vi.mock('@/locales', () => ({ $t: (key: string) => key }));
vi.mock('@/hooks/common/icon', () => ({ useSvgIcon: () => ({ SvgIconVNode: () => null }) }));
vi.mock('@/store/modules/theme', () => ({
  useThemeStore: () => ({
    tab: {
      get cache() {
        return state.cache;
      }
    }
  })
}));
vi.mock('@/router', () => ({
  get router() {
    return router;
  }
}));
// 只替换路由表和页面边界，保留真实鉴权、页签、路由 Store 与导航守卫。
vi.mock('@/router/routes/builtin', () => ({
  ROOT_ROUTE: { name: 'root', path: '/', redirect: '/home', meta: { constant: true, title: 'root' } }
}));
vi.mock('@/router/routes', () => ({
  createStaticRoutes: () => ({ constantRoutes: constants(), authRoutes: protectedRoutes() }),
  getAuthVueRoutes: (routes: RouteRecordRaw[]) => routes
}));

const article = 'operation-management_article';
const category = 'operation-management_article-category';
const paths = {
  home: '/home',
  [article]: '/operation-management/article',
  [category]: '/operation-management/article-category'
};
let router: ReturnType<typeof createRouter>;
let auth: ReturnType<typeof useAuthStore>;
let tabs: ReturnType<typeof useTabStore>;
let routes: ReturnType<typeof useRouteStore>;
let cleanup: () => void;
let rootElement: HTMLElement;

function page(name: string) {
  return defineComponent({
    name,
    setup() {
      const content = ref('本地未保存内容');
      onBeforeRouteLeave(() => state.allowLeave);
      onUnmounted(() => state.disposed.push(name));
      return () =>
        h('input', {
          'aria-label': name,
          value: content.value,
          onInput: (event: Event) => {
            content.value = (event.target as HTMLInputElement).value;
          }
        });
    }
  });
}

function constants(): RouteRecordRaw[] {
  return [
    { name: 'root', path: '/', redirect: '/home', meta: { constant: true, title: 'root' } },
    {
      name: 'login',
      path: '/login/:module?',
      component: { render: () => h('p', '登录') },
      meta: { constant: true, title: '登录' }
    },
    {
      name: '403',
      path: '/403',
      component: { render: () => h('p', '无权限') },
      meta: { constant: true, title: '无权限' }
    },
    {
      name: 'not-found',
      path: '/:pathMatch(.*)*',
      component: { render: () => null },
      meta: { constant: true, title: 'not-found' }
    }
  ];
}

const Layout = defineComponent({
  setup() {
    const routeStore = useRouteStore();
    return () =>
      h(RouterView, null, {
        default: ({ Component, route }: { Component: Parameters<typeof h>[0]; route: { path: string } }) =>
          h(KeepAlive, { include: routeStore.cacheRoutes, exclude: routeStore.excludeCacheRoutes }, () =>
            Component ? h(Component, { key: route.path }) : null
          )
      });
  }
});

function protectedRoutes(): RouteRecordRaw[] {
  const pages = Object.entries(paths).map(([name, routePath], order) => ({
    name,
    path: routePath,
    component: page(name),
    meta: { title: name, keepAlive: true, order, permission: name === 'home' ? undefined : 'article.read' }
  }));
  return [{ name: 'test-layout', path: '/test-layout', component: Layout, children: pages }];
}

function identity(id: string, canRead = false) {
  const names = canRead ? Object.keys(paths) : ['home'];
  return {
    id,
    userName: id,
    roles: [canRead ? 'editor' : 'guest'],
    isRoot: id === 'root',
    buttons: [],
    permissions: canRead ? ['article.read', 'article.edit'] : [],
    menus: names.map((name, order) => ({
      id: name,
      path: paths[name as keyof typeof paths],
      title: name,
      order,
      permissionCode: name === 'home' ? null : 'article.read'
    }))
  };
}

async function login(id: string, canRead = false) {
  api.fetchAdminMe.mockResolvedValueOnce({ data: identity(id, canRead), error: null });
  await auth.login(id, 'test-boundary-password');
  await nextTick();
}

async function openOldTabs() {
  await login('root', true);
  await router.push({ name: article });
  await router.push({ name: category });
  tabs.fixTab(paths[article]);
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', article, category]);
  expect(routes.cacheRoutes).toContain(article);
}

beforeEach(async () => {
  vi.stubEnv('VITE_AUTH_ROUTE_MODE', 'dynamic');
  vi.stubEnv('VITE_ROUTE_HOME', 'home');
  state.cache = true;
  state.allowLeave = true;
  state.disposed = [];
  localStg.clear();
  Object.values(api).forEach(fn => fn.mockReset());
  api.fetchAuthAdminLogin.mockResolvedValue({
    data: { accessToken: 'test-access', refreshToken: 'test-refresh' },
    error: null
  });
  api.fetchAuthLogout.mockResolvedValue({ error: null });
  const pinia = createPinia().use(resetSetupStore);
  router = createRouter({ history: createMemoryHistory(), routes: constants() });
  const app = createApp({
    setup() {
      auth = useAuthStore();
      tabs = useTabStore();
      routes = useRouteStore();
      return () =>
        h('main', [
          h(
            'nav',
            tabs.tabs.map(tab => h('span', { key: tab.id }, tab.label))
          ),
          h(RouterView)
        ]);
    }
  })
    .use(pinia)
    .use(router);
  app.runWithContext(() => {
    auth = useAuthStore();
    tabs = useTabStore();
    routes = useRouteStore();
  });
  createRouteGuard(router);
  router.afterEach((to, from, failure) => {
    if (failure || to.meta.constant || !auth.isLogin) return;
    if (from.meta.constant) tabs.initTabStore(to);
    else tabs.addTab(to);
  });
  router.onError(() => undefined);
  await router.push({ name: 'login', params: { module: 'pwd-login' } });
  rootElement = document.createElement('div');
  document.body.append(rootElement);
  app.mount(rootElement);
  cleanup = () => {
    app.unmount();
    rootElement.remove();
  };
});
afterEach(() => {
  cleanup?.();
  localStg.clear();
  vi.unstubAllEnvs();
});

describe('鉴权会话与页签缓存边界', () => {
  it.each([
    ['无文章权限', 'noarticle', false],
    ['另一编辑角色', 'editor2', true]
  ])('root退出后切换%s，清理固定页签并建立新身份活动页', async (_label, id, canRead) => {
    await openOldTabs();
    await auth.resetStore();
    await login(id, canRead);
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home']);
    expect(tabs.activeTabId).toBe(paths.home);
    expect(router.currentRoute.value.name).toBe('home');
    expect(rootElement.querySelector('nav')?.textContent).toBe('home');
    expect(localStg.get('globalTabs')).toBeNull();
    expect(state.disposed).toContain(article);
    expect(state.disposed).toContain(category);
    expect(router.hasRoute(article)).toBe(canRead);
  });

  it('普通关闭被离开守卫取消时保留页签、输入与缓存实例', async () => {
    await openOldTabs();
    await router.push({ name: article });
    tabs.unfixTab(paths[article]);
    const input = rootElement.querySelector<HTMLInputElement>('input')!;
    input.value = '必须保留的未保存内容';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    state.allowLeave = false;
    const before = tabs.tabs.map(tab => tab.id);
    const disposed = [...state.disposed];
    await tabs.clearTabs();
    expect(tabs.tabs.map(tab => tab.id)).toEqual(before);
    expect(tabs.activeTabId).toBe(paths[article]);
    expect(rootElement.querySelector('input')).toBe(input);
    expect(input.value).toBe('必须保留的未保存内容');
    expect(state.disposed).toEqual(disposed);
  });

  it('启用持久页签时同身份重新登录仍按既有策略恢复页签，但不复用旧组件', async () => {
    await openOldTabs();
    await auth.resetStore();
    await login('root', true);
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', article, category]);
    expect(router.currentRoute.value.name).toBe(category);
    expect(tabs.activeTabId).toBe(paths[category]);
    expect(state.disposed).toContain(article);
    expect(state.disposed).toContain(category);
  });

  it('关闭持久化后同身份仅打开既有重定向目标，不恢复其他内存页签', async () => {
    state.cache = false;
    await openOldTabs();
    await auth.resetStore();
    await login('root', true);
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', category]);
    expect(tabs.activeTabId).toBe(paths[category]);
  });

  it('退出导航取消时已结束的身份仍清理视图，后续换号不残留', async () => {
    await openOldTabs();
    state.allowLeave = false;
    await auth.resetStore();
    expect(auth.isLogin).toBe(false);
    expect(tabs.tabs.some(tab => [article, category].includes(tab.routeKey))).toBe(false);
    expect(routes.cacheRoutes).not.toContain(article);
    state.allowLeave = true;
    await login('noarticle');
    expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home']);
    expect(tabs.activeTabId).toBe(paths.home);
  });
});

it('退出导航被新导航取代时仍清除旧身份页签与缓存', async () => {
  await openOldTabs();
  let release!: () => void;
  let entered = false;
  const pending = new Promise<void>(resolve => {
    release = resolve;
  });
  const remove = router.beforeEach(async to => {
    if (to.name === 'login') {
      entered = true;
      await pending;
    }
  });
  const resetting = auth.resetStore();
  await vi.waitFor(() => expect(entered).toBe(true));
  await router.push({ name: '403' });
  release();
  await resetting;
  remove();
  expect(tabs.tabs.some(tab => [article, category].includes(tab.routeKey))).toBe(false);
  expect(tabs.activeTabId).toBe('');
  expect(routes.cacheRoutes).not.toContain(article);
  await login('noarticle');
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home']);
});

it('退出导航抛错和注销网络失败均有收束，不把旧页签留给下一身份', async () => {
  await openOldTabs();
  api.fetchAuthLogout.mockRejectedValueOnce(new Error('logout offline'));
  const errorMessage = vi.fn();
  window.$message = { error: errorMessage } as never;
  const remove = router.beforeEach(to => {
    if (to.name === 'login') throw new Error('navigation failed');
  });
  await expect(auth.resetStore()).resolves.toBeUndefined();
  expect(errorMessage).toHaveBeenCalledOnce();
  expect(tabs.tabs.some(tab => [article, category].includes(tab.routeKey))).toBe(false);
  expect(routes.cacheRoutes).not.toContain(article);
  remove();
  await login('noarticle');
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home']);
});

it.each(['取消', '抛错', '取代'])('换号登录导航%s后不显示旧页签，后续导航能建立一致的活动页签', async kind => {
  await openOldTabs();
  await auth.resetStore();
  let release!: () => void;
  let entered = false;
  const pending = new Promise<void>(resolve => {
    release = resolve;
  });
  const remove = router.beforeEach(async to => {
    if (to.name !== 'home') return;
    entered = true;
    if (kind === '取消') return false;
    if (kind === '抛错') throw new Error('login navigation failed');
    await pending;
  });
  window.$message = { error: vi.fn() } as never;
  const signingIn = login('noarticle');
  if (kind === '取代') {
    await vi.waitFor(() => expect(entered).toBe(true));
    await router.push({ name: '403' });
    release();
  }
  await expect(signingIn).resolves.toBeUndefined();
  expect(tabs.tabs.some(tab => [article, category].includes(tab.routeKey))).toBe(false);
  expect(tabs.activeTabId).toBe('');
  expect(routes.cacheRoutes).not.toContain(article);
  expect(auth.loginLoading).toBe(false);
  remove();
  await router.replace({ name: 'home' });
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home']);
  expect(tabs.activeTabId).toBe(paths.home);
});

it('重复结束会话不重新加入旧授权路由或缓存，也不覆盖同身份持久恢复集合', async () => {
  await openOldTabs();
  await auth.resetStore();
  const persisted = localStg.get('globalTabs');
  await auth.resetStore();
  expect(localStg.get('globalTabs')).toEqual(persisted);
  expect(router.hasRoute(article)).toBe(false);
  expect(router.hasRoute(category)).toBe(false);
  expect(router.hasRoute('login')).toBe(true);
  expect(router.hasRoute('403')).toBe(true);
  expect(routes.cacheRoutes).not.toContain(article);
  expect(routes.cacheRoutes).not.toContain(category);
  await login('root', true);
  expect(router.hasRoute(article)).toBe(true);
  expect(tabs.tabs.map(tab => tab.routeKey)).toEqual(['home', article, category]);
});
