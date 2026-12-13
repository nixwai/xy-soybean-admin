import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteLocationNormalized } from 'vue-router';
import { useArticleLeaveGuard } from '@/views/operation-management/article-edit/hooks/use-article-leave-guard';

type LeaveGuard = () => boolean | Promise<boolean>;
type RouteQuery = Pick<RouteLocationNormalized, 'query'>;

const hooks = vi.hoisted(() => ({
  onMounted: vi.fn<(callback: () => void) => void>(),
  onBeforeUnmount: vi.fn<(callback: () => void) => void>(),
  onBeforeRouteLeave: vi.fn<(guard: LeaveGuard) => void>(),
  onBeforeRouteUpdate: vi.fn<(guard: (to: RouteQuery, from: RouteQuery) => ReturnType<LeaveGuard>) => void>(),
  afterEach: vi.fn<(callback: () => void) => () => void>(),
  onError: vi.fn<(callback: (error: Error) => void) => () => void>(),
  registerPageReloadGuard: vi.fn<(guard: LeaveGuard) => () => void>()
}));

vi.mock('vue', async importOriginal => ({
  ...(await importOriginal<typeof import('vue')>()),
  onMounted: hooks.onMounted,
  onBeforeUnmount: hooks.onBeforeUnmount
}));
vi.mock('vue-router', () => ({
  onBeforeRouteLeave: hooks.onBeforeRouteLeave,
  onBeforeRouteUpdate: hooks.onBeforeRouteUpdate,
  useRouter: () => ({ afterEach: hooks.afterEach, onError: hooks.onError })
}));
vi.mock('@/store/modules/app', () => ({
  useAppStore: () => ({ registerPageReloadGuard: hooks.registerPageReloadGuard })
}));

function setup() {
  const request = vi.fn().mockResolvedValue(false);
  const finishNavigation = vi.fn();
  const beforeUnload = vi.fn();
  const isPublished = vi.fn().mockReturnValue(false);
  useArticleLeaveGuard({ request, finishNavigation, beforeUnload, isPublished });
  return { request, finishNavigation, beforeUnload, isPublished };
}

function route(draftId: string): RouteQuery {
  return { query: { draftId } };
}

describe('文章编辑页离开守卫', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('同一草稿的查询变化无需确认，实际换稿按离开结果处理', async () => {
    const { request } = setup();
    const [[guard]] = hooks.onBeforeRouteUpdate.mock.calls;
    expect(guard({ query: { draftId: '1', other: '2' } }, route('1'))).toBe(true);
    expect(request).not.toHaveBeenCalled();
    expect(await guard(route('2'), route('1'))).toBe(false);
    expect(request).toHaveBeenCalledOnce();
  });

  it('离开和后台刷新共用确认，发布成功后放行，但换稿仍按原规则确认', async () => {
    const { request, isPublished } = setup();
    const [[leave]] = hooks.onBeforeRouteLeave.mock.calls;
    const [[reload]] = hooks.registerPageReloadGuard.mock.calls;
    const [[update]] = hooks.onBeforeRouteUpdate.mock.calls;
    expect(await leave()).toBe(false);
    expect(await reload()).toBe(false);
    expect(request).toHaveBeenCalledTimes(2);
    isPublished.mockReturnValue(true);
    expect(leave()).toBe(true);
    expect(reload()).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    expect(await update(route('2'), route('1'))).toBe(false);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('路由组件加载失败时恢复离开状态，即使没有触发 afterEach', () => {
    const { finishNavigation } = setup();
    expect(hooks.onError).toHaveBeenCalledOnce();
    const [[onNavigationError]] = hooks.onError.mock.calls;
    onNavigationError(new Error('目标路由加载失败'));
    expect(finishNavigation).toHaveBeenCalledOnce();
  });

  it('导航结束恢复离开状态，卸载时清理全局守卫与浏览器监听', () => {
    const removeAfterEach = vi.fn();
    const removeOnError = vi.fn();
    const removeReload = vi.fn();
    hooks.afterEach.mockReturnValueOnce(removeAfterEach);
    hooks.onError.mockReturnValueOnce(removeOnError);
    hooks.registerPageReloadGuard.mockReturnValueOnce(removeReload);
    const addListener = vi.spyOn(window, 'addEventListener');
    const removeListener = vi.spyOn(window, 'removeEventListener');
    const { finishNavigation, beforeUnload } = setup();
    const [[mount]] = hooks.onMounted.mock.calls;
    const [[unmount]] = hooks.onBeforeUnmount.mock.calls;
    const [[afterNavigation]] = hooks.afterEach.mock.calls;

    expect(addListener).not.toHaveBeenCalled();
    mount();
    expect(addListener).toHaveBeenCalledExactlyOnceWith('beforeunload', beforeUnload);
    afterNavigation();
    expect(finishNavigation).toHaveBeenCalledOnce();
    unmount();
    expect(removeAfterEach).toHaveBeenCalledOnce();
    expect(removeOnError).toHaveBeenCalledOnce();
    expect(removeReload).toHaveBeenCalledOnce();
    expect(removeListener).toHaveBeenCalledExactlyOnceWith('beforeunload', beforeUnload);
  });
});
