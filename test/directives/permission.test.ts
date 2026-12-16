import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  isLogin: true,
  isRootAdmin: false,
  permissions: [] as string[]
}));

vi.mock('@/store/modules/auth', () => ({
  useAuthStore: () => ({
    isLogin: state.isLogin,
    isRootAdmin: state.isRootAdmin,
    userInfo: { permissions: state.permissions }
  })
}));

import { permission } from '@/directives/permission';

type MountedHook = (
  el: HTMLElement,
  binding: { value: string | readonly string[] | undefined; modifiers: { all?: boolean } }
) => void;

const mounted = permission.mounted as unknown as MountedHook;

/** 构造一个已挂在父节点上的元素桩，用于断言指令是否移除元素。 */
function createMountedElement() {
  const removeChild = vi.fn();
  const el = { parentNode: { removeChild } } as unknown as HTMLElement;

  return { el, removeChild };
}

function applyDirective(value: string | readonly string[] | undefined, modifiers = {}) {
  const { el, removeChild } = createMountedElement();
  mounted(el, { value, modifiers });

  return removeChild;
}

describe('v-permission 指令', () => {
  beforeEach(() => {
    state.isLogin = true;
    state.isRootAdmin = false;
    state.permissions = [];
    vi.clearAllMocks();
  });

  it('命中权限编码时保留元素', () => {
    state.permissions = ['article.edit'];
    expect(applyDirective('article.edit')).not.toHaveBeenCalled();
  });

  it('未命中权限编码时移除元素', () => {
    state.permissions = ['article.read'];
    const removeChild = applyDirective('article.edit');
    expect(removeChild).toHaveBeenCalledTimes(1);
  });

  it('传入编码数组时命中任一即保留', () => {
    state.permissions = ['article.read'];
    expect(applyDirective(['article.edit', 'article.read'])).not.toHaveBeenCalled();
  });

  it('默认模式忽略空项，.all 模式不会把空项当作已授权', () => {
    state.permissions = ['article.edit'];
    expect(applyDirective(['article.edit', ''])).not.toHaveBeenCalled();
    expect(applyDirective(['article.edit', ''], { all: true })).toHaveBeenCalledTimes(1);
  });

  it('使用 .all 时必须拥有全部权限，权限顺序不影响结果', () => {
    const codes = ['article.read', 'article.edit', 'article.publish'] as const;
    state.permissions = ['article.edit', 'article.read'];
    expect(applyDirective(codes, { all: true })).toHaveBeenCalledTimes(1);

    state.permissions = ['article.publish', 'article.edit', 'article.read'];
    expect(applyDirective(codes, { all: true })).not.toHaveBeenCalled();
  });

  it('使用 .all 时根管理员无需逐项授权，但取值不能为空且必须已登录', () => {
    state.isRootAdmin = true;
    expect(applyDirective(['article.read', 'article.edit'], { all: true })).not.toHaveBeenCalled();
    expect(applyDirective([], { all: true })).toHaveBeenCalledTimes(1);
    expect(applyDirective([''], { all: true })).toHaveBeenCalledTimes(1);
    expect(applyDirective(undefined, { all: true })).toHaveBeenCalledTimes(1);

    state.isLogin = false;
    expect(applyDirective(['article.read', 'article.edit'], { all: true })).toHaveBeenCalledTimes(1);
  });

  it('根管理员恒显示，未登录恒隐藏', () => {
    state.isRootAdmin = true;
    expect(applyDirective('article.edit')).not.toHaveBeenCalled();

    state.isLogin = false;
    expect(applyDirective('article.edit')).toHaveBeenCalledTimes(1);
  });

  it('取值缺省或为空按无权限处理', () => {
    state.permissions = ['article.edit'];
    expect(applyDirective(undefined)).toHaveBeenCalledTimes(1);
    expect(applyDirective('')).toHaveBeenCalledTimes(1);
    expect(applyDirective([])).toHaveBeenCalledTimes(1);
  });
});
