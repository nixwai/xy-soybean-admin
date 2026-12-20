import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import {
  getAllTabs,
  getDefaultHomeTab,
  getFixedTabIds,
  getFixedTabs,
  getRouteIcons,
  getTabByRoute,
  getTabIdByRoute,
  isTabInTabs,
  filterTabsById,
  filterTabsByIds,
  extractTabsByAllRoutes,
  reorderFixedTabs,
  updateTabByI18nKey,
  updateTabsByI18nKey,
  findTabByRouteName
} from '@/store/modules/tab/shared';
import { getRoutePath } from '@/router/elegant/transform';

const { translate } = vi.hoisted(() => ({ translate: vi.fn((key: string) => `translated:${key}`) }));
vi.mock('@/locales', () => ({ $t: translate }));
beforeEach(() => {
  translate.mockReset().mockImplementation(key => `translated:${key}`);
});
const routeKey = 'operation-management_article' as const;
function tab(id: string, extra: Partial<App.Global.Tab> = {}): App.Global.Tab {
  return { id, label: id, routeKey, routePath: getRoutePath(routeKey), fullPath: id, ...extra };
}

describe('页签路由与持久化数据契约', () => {
  it('多页签身份按查询键稳定排列，普通页签忽略查询变化', async () => {
    const route: App.Global.TabRoute = {
      name: routeKey,
      path: getRoutePath(routeKey),
      query: { z: '2', a: '1' },
      meta: { title: '文章', multiTab: true }
    };
    expect(getTabIdByRoute(route)).toBe(`${getRoutePath(routeKey)}?a=1&z=2`);
    expect(getTabIdByRoute({ ...route, meta: { title: '文章' } })).toBe(getRoutePath(routeKey));
    expect(
      getTabByRoute({
        ...route,
        fullPath: '/complete',
        meta: { ...route.meta, i18nKey: 'route.home', fixedIndexInTab: 0, icon: 'test:icon' }
      })
    ).toMatchObject({ label: 'translated:route.home', fullPath: '/complete', fixedIndex: 0, icon: 'test:icon' });
    const iconRouter = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/operation-management',
          component: { render: () => null },
          meta: { title: '目录', icon: 'parent', localIcon: 'old' },
          children: [
            {
              name: routeKey,
              path: 'article',
              component: { render: () => null },
              meta: { title: '文章', icon: 'child', localIcon: 'new' }
            }
          ]
        }
      ]
    });
    await iconRouter.push({ name: routeKey });
    expect(getRouteIcons(iconRouter.currentRoute.value)).toEqual({ icon: 'child', localIcon: 'new' });
    expect(getRouteIcons({ ...route, meta: { title: '文章', icon: 'parent' }, matched: [] }).icon).toBe('parent');
  });

  it('组合首页和固定页时去重、排序并尊重用户标题，不改输入数组顺序', () => {
    const home = tab('/home', { routeKey: 'home', routePath: '/home' });
    const entries = [
      tab('/one', { fixedIndex: 1 }),
      tab('/two', { fixedIndex: 0 }),
      tab('/three', { newLabel: '用户标题', oldLabel: '旧标题' }),
      home
    ];
    expect(getAllTabs(entries)).toEqual([]);
    const result = getAllTabs(entries, home);
    expect(result.map(t => t.id)).toEqual(['/home', '/two', '/one', '/three']);
    expect(result[3].label).toBe('用户标题');
    expect(entries.map(t => t.id)).toEqual(['/one', '/two', '/three', '/home']);
    expect(getAllTabs([tab('/old', { oldLabel: '保留的标题' })], home)[1].label).toBe('保留的标题');
    expect(getFixedTabs(entries).map(t => t.id)).toEqual(['/one', '/two']);
    expect(getFixedTabIds(entries)).toEqual(['/one', '/two']);
    reorderFixedTabs(entries);
    expect(entries.slice(0, 2).map(t => t.fixedIndex)).toEqual([0, 1]);
  });

  it('恢复缓存只保留存在的路由，过滤和查找支持多页签', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ name: routeKey, path: getRoutePath(routeKey), component: { render: () => null } }]
    });
    const one = tab(`${getRoutePath(routeKey)}?page=1`);
    const obsolete = tab('/system-management/user', {
      routeKey: 'system-management_user',
      routePath: '/system-management/user'
    });
    expect(extractTabsByAllRoutes(router, [one, obsolete])).toEqual([one]);
    expect(isTabInTabs(one.id, [one])).toBe(true);
    expect(filterTabsById(one.id, [one, obsolete])).toEqual([obsolete]);
    expect(filterTabsByIds([one.id, obsolete.id], [one, obsolete])).toEqual([]);
    expect(findTabByRouteName(routeKey, [one])).toBe(one);
    expect(findTabByRouteName('home', [one])).toBeUndefined();
  });

  it('首页优先使用真实路由信息，缺失时使用可用的默认地址与标签', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ name: 'home', path: '/home', component: { render: () => null }, meta: { title: '首页' } }]
    });
    expect(getDefaultHomeTab(router, 'home').label).toBe('首页');
    const empty = createRouter({ history: createMemoryHistory(), routes: [] });
    translate.mockReturnValueOnce('');
    expect(getDefaultHomeTab(empty, 'home')).toMatchObject({ id: '/home', routeKey: 'home', label: 'home' });
    const plain = tab('/plain');
    expect(updateTabByI18nKey(plain).label).toBe('/plain');
    expect(updateTabsByI18nKey([tab('/i18n', { i18nKey: 'route.home' })])[0].label).toBe('translated:route.home');
  });
});
