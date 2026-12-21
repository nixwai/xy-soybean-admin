import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRouterPush } from '@/hooks/common/router';

const routes = vi.hoisted(() => ({
  global: {
    push: vi.fn(),
    back: vi.fn(),
    currentRoute: { value: { fullPath: '/home?q=one', query: {} } },
    getRoutes: vi.fn()
  },
  scoped: { push: vi.fn(), back: vi.fn(), getRoutes: vi.fn() }
}));
vi.mock('@/router', () => ({ router: routes.global }));
vi.mock('vue-router', () => ({ useRouter: () => routes.scoped }));

beforeEach(() => {
  vi.clearAllMocks();
  routes.global.currentRoute.value = { fullPath: '/home?q=one', query: {} };
  routes.global.getRoutes.mockReturnValue([]);
  routes.scoped.getRoutes.mockReturnValue([]);
});

describe('页面导航公开契约', () => {
  it('组件内外分别使用对应router，并只提交非空查询与路径参数', async () => {
    const scoped = useRouterPush();
    await scoped.routerPushByKey('home', { query: { q: '文章' }, params: { id: 'a1' } });
    expect(routes.scoped.push).toHaveBeenLastCalledWith({ name: 'home', query: { q: '文章' }, params: { id: 'a1' } });
    await scoped.routerPushByKey('home', { query: {}, params: {} });
    expect(routes.scoped.push).toHaveBeenLastCalledWith({ name: 'home' });
    const global = useRouterPush(false);
    await global.routerPushByKey('home');
    global.routerBack();
    expect(routes.global.push).toHaveBeenCalledWith({ name: 'home' });
    expect(routes.global.back).toHaveBeenCalledOnce();
  });

  it('使用路由公开meta中的查询值，未配置时保持普通导航', async () => {
    routes.scoped.getRoutes.mockReturnValue([{ name: 'home', meta: { query: [{ key: 'filter', value: 'active' }] } }]);
    const hook = useRouterPush();
    await hook.routerPushByKeyWithMetaQuery('home');
    expect(routes.scoped.push).toHaveBeenLastCalledWith({ name: 'home', query: { filter: 'active' } });
    routes.scoped.getRoutes.mockReturnValue([]);
    await hook.routerPushByKeyWithMetaQuery('home');
    expect(routes.scoped.push).toHaveBeenLastCalledWith({ name: 'home' });
  });

  it('登录跳转默认携带当前完整地址，显式地址与登录模块可以覆盖', async () => {
    const hook = useRouterPush();
    await hook.toLogin();
    expect(routes.scoped.push).toHaveBeenLastCalledWith({
      name: 'login',
      params: { module: 'pwd-login' },
      query: { redirect: '/home?q=one' }
    });
    await hook.toLogin('code-login', '/chosen');
    expect(routes.scoped.push).toHaveBeenLastCalledWith({
      name: 'login',
      params: { module: 'code-login' },
      query: { redirect: '/chosen' }
    });
    routes.global.currentRoute.value.query = { redirect: '/chosen', campaign: 'test' };
    await hook.toggleLoginModule('register');
    expect(routes.scoped.push).toHaveBeenLastCalledWith({
      name: 'login',
      params: { module: 'register' },
      query: { redirect: '/chosen', campaign: 'test' }
    });
  });

  it('登录后按选择恢复地址，无地址或禁用恢复时回首页', async () => {
    const hook = useRouterPush(false);
    routes.global.currentRoute.value.query = { redirect: '/chosen' };
    await hook.redirectFromLogin();
    expect(routes.global.push).toHaveBeenLastCalledWith('/chosen');
    await hook.redirectFromLogin(false);
    expect(routes.global.push).toHaveBeenLastCalledWith({ name: 'root' });
    routes.global.currentRoute.value.query = {};
    await hook.redirectFromLogin();
    expect(routes.global.push).toHaveBeenLastCalledWith({ name: 'root' });
  });
});
