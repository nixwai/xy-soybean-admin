// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import GlobalContent from '@/layouts/modules/global-content/index.vue';

vi.mock('@sa/materials', () => ({ LAYOUT_SCROLL_EL_ID: 'test-scroll' }));
vi.mock('@/store/modules/app', () => ({ useAppStore: () => ({ reloadFlag: true, setContentXScrollable: vi.fn() }) }));
vi.mock('@/store/modules/route', () => ({
  useRouteStore: () => ({ cacheRoutes: ['ListPage'], excludeCacheRoutes: [] })
}));
vi.mock('@/store/modules/tab', () => ({
  useTabStore: () => ({ getTabIdByRoute: (route: { path: string }) => route.path })
}));
vi.mock('@/store/modules/theme', () => ({ useThemeStore: () => ({ page: { animate: false } }) }));

it('切页始终重置布局滚动位置，返回时仍复用缓存页面', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/list', component: { name: 'ListPage', render: () => h('div', '列表') } },
      { path: '/other', component: { name: 'OtherPage', render: () => h('div', '其他') } }
    ]
  });
  const scrollElement = document.createElement('div');
  scrollElement.id = 'test-scroll';
  scrollElement.scrollTo = vi.fn(({ top, left }: ScrollToOptions) => {
    scrollElement.scrollTop = top ?? 0;
    scrollElement.scrollLeft = left ?? 0;
  }) as HTMLElement['scrollTo'];
  document.body.append(scrollElement);
  await router.push('/list');
  const app = createApp(GlobalContent).use(router);
  app.mount(scrollElement);

  try {
    const listPage = scrollElement.firstElementChild;
    scrollElement.scrollTo({ top: 128, left: 32 });

    await router.push('/other');
    await vi.waitFor(() => expect(scrollElement.textContent).toBe('其他'));
    expect(scrollElement.scrollTop).toBe(0);
    expect(scrollElement.scrollLeft).toBe(0);

    scrollElement.scrollTo({ top: 64, left: 16 });

    await router.push('/list');
    await vi.waitFor(() => expect(scrollElement.firstElementChild).toBe(listPage));
    expect(scrollElement.scrollTop).toBe(0);
    expect(scrollElement.scrollLeft).toBe(0);
  } finally {
    app.unmount();
    scrollElement.remove();
  }
});
