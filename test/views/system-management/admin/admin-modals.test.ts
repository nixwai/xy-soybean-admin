// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, shallowRef } from 'vue';
import type { Component } from 'vue';
import { createPinia } from 'pinia';
import { createDiscreteApi } from 'naive-ui';
import AdminDeleteModal from '@/views/system-management/admin/components/admin-delete-modal.vue';
import AdminFormModal from '@/views/system-management/admin/components/admin-form-modal.vue';
import AdminPasswordModal from '@/views/system-management/admin/components/admin-password-modal.vue';
import AdminRoleModal from '@/views/system-management/admin/components/admin-role-modal.vue';

// jsdom不计算布局，给真实虚拟列表提供浏览器首次尺寸通知。
const resizeBoundary = vi.hoisted(() => {
  const original = Object.getOwnPropertyDescriptor(window, 'ResizeObserver');
  class MeasuredObserver implements ResizeObserver {
    readonly callback: ResizeObserverCallback;
    readonly targets = new Set<Element>();
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe(target: Element) {
      this.targets.add(target);
      queueMicrotask(() => {
        if (!this.targets.has(target)) return;
        const height = target.classList.contains('v-vl') ? 240 : 32;
        const size = { inlineSize: 400, blockSize: height };
        this.callback(
          [
            {
              target,
              contentRect: new DOMRect(0, 0, 400, height),
              borderBoxSize: [size],
              contentBoxSize: [size],
              devicePixelContentBoxSize: [size]
            }
          ],
          this
        );
      });
    }
    unobserve(target: Element) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
    }
  }
  const install = () =>
    Object.defineProperty(window, 'ResizeObserver', { configurable: true, writable: true, value: MeasuredObserver });
  install();
  return { original, install };
});

const api = vi.hoisted(() => ({
  fetchAdminCreate: vi.fn(),
  fetchAdminUpdate: vi.fn(),
  fetchAdminResetPassword: vi.fn(),
  fetchAdminSoftDelete: vi.fn(),
  fetchAdminRoleBind: vi.fn(),
  fetchAdminRoleUnbind: vi.fn()
}));
const encryption = vi.hoisted(() => vi.fn(async (value: string) => `encrypted:${value}`));
vi.mock('@/service/api', () => api);
vi.mock('@/utils/security', () => ({ encryptPassword: encryption }));
const disposals: Array<() => void> = [];
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
const originalScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');
const originalScrollBy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollBy');
const admin: ApiManagement.Admin = {
  id: 'a1',
  username: 'operator',
  isRoot: false,
  isActive: true,
  roleIds: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z'
};

beforeEach(() => {
  resizeBoundary.install();
  // 为真实下拉列表提供jsdom缺少的桌面媒体查询边界。
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    })
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
    configurable: true,
    writable: true,
    value(this: HTMLElement, options: ScrollToOptions) {
      this.scrollTop = options.top ?? this.scrollTop;
      this.scrollLeft = options.left ?? this.scrollLeft;
      this.dispatchEvent(new Event('scroll'));
    }
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollBy', {
    configurable: true,
    writable: true,
    value(this: HTMLElement, options: ScrollToOptions) {
      this.scrollTop += options.top ?? 0;
      this.scrollLeft += options.left ?? 0;
      this.dispatchEvent(new Event('scroll'));
    }
  });
  Object.values(api).forEach(fn => fn.mockReset().mockResolvedValue({ data: null, error: null }));
  encryption.mockClear();
  const services = createDiscreteApi(['message']);
  window.$message = services.message;
  disposals.push(services.unmount);
});
afterEach(() => {
  disposals
    .splice(0)
    .reverse()
    .forEach(dispose => dispose());
  if (originalMatchMedia) Object.defineProperty(window, 'matchMedia', originalMatchMedia);
  else Reflect.deleteProperty(window, 'matchMedia');
  if (originalScrollTo) Object.defineProperty(HTMLElement.prototype, 'scrollTo', originalScrollTo);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
  if (originalScrollBy) Object.defineProperty(HTMLElement.prototype, 'scrollBy', originalScrollBy);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollBy');
  if (resizeBoundary.original) Object.defineProperty(window, 'ResizeObserver', resizeBoundary.original);
  else Reflect.deleteProperty(window, 'ResizeObserver');
});

/** 通过组件向页面暴露的入口打开真实弹窗，外部接口保持隔离。 */
function mount<T extends object>(component: Component & (new () => T), props: Record<string, unknown> = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  const onSuccess = vi.fn();
  const instance = shallowRef<T | null>(null);
  const app = createApp(() => h(component, { ...props, onSuccess, ref: instance })).use(createPinia());
  app.mount(root);
  const handle = instance.value;
  if (!handle) throw new Error('组件公开入口未挂载');
  disposals.push(() => {
    app.unmount();
    root.remove();
  });
  return { handle, onSuccess };
}

function button(label: string) {
  const target = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    el => el.textContent?.trim() === label
  );
  expect(target).toBeDefined();
  return target!;
}

function input(label: string) {
  const item = [...document.querySelectorAll<HTMLElement>('.n-form-item')].find(
    el => el.querySelector('.n-form-item-label')?.textContent?.replaceAll('*', '').trim() === label
  );
  const field = item?.querySelector<HTMLInputElement>('input');
  expect(field).toBeDefined();
  return field!;
}

async function enter(label: string, value: string) {
  const field = input(label);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
}

async function closed() {
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
}

describe('管理员真实表单交互', () => {
  it('新增时拒绝空表单和不一致密码，合法输入才提交密文并关闭', async () => {
    const { handle, onSuccess } = mount(AdminFormModal);
    handle.openCreate();
    await nextTick();
    button('保存').click();
    await vi.waitFor(() => expect(document.querySelector('.n-form-item-feedback')?.textContent).toBeTruthy());
    expect(api.fetchAdminCreate).not.toHaveBeenCalled();
    await enter('用户名', 'operator.new');
    await enter('初始密码', 'NewPass1234');
    await enter('确认密码', 'Wrong1234');
    await enter('当前密码', 'Current1234');
    button('保存').click();
    await nextTick();
    expect(api.fetchAdminCreate).not.toHaveBeenCalled();
    await enter('确认密码', 'NewPass1234');
    button('保存').click();
    await vi.waitFor(() => expect(api.fetchAdminCreate).toHaveBeenCalledOnce());
    expect(api.fetchAdminCreate).toHaveBeenCalledWith({
      username: 'operator.new',
      password: 'encrypted:NewPass1234',
      isRoot: false,
      currentPassword: 'encrypted:Current1234'
    });
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    await closed();
  });

  it('编辑根账号改变身份仍需当前密码，服务端失败保留输入并允许重试', async () => {
    const { handle, onSuccess } = mount(AdminFormModal);
    handle.openEdit({ ...admin, isRoot: true });
    await nextTick();
    button('保存').click();
    await nextTick();
    expect(api.fetchAdminUpdate).not.toHaveBeenCalled();
    const switches = document.querySelectorAll<HTMLElement>('[role="dialog"] [role="switch"]');
    switches[0].click();
    await nextTick();
    expect(input('当前密码')).toBeDefined();
    await enter('当前密码', 'Current1234');
    await enter('用户名', 'renamed.operator');
    api.fetchAdminUpdate.mockResolvedValueOnce({ data: null, error: new Error('denied') });
    button('保存').click();
    await vi.waitFor(() => expect(api.fetchAdminUpdate).toHaveBeenCalledOnce());
    expect(onSuccess).not.toHaveBeenCalled();
    expect(input('用户名').value).toBe('renamed.operator');
    expect(api.fetchAdminUpdate.mock.calls[0][0]).not.toHaveProperty('password');
    expect(api.fetchAdminUpdate).toHaveBeenCalledWith({
      id: 'a1',
      username: 'renamed.operator',
      isActive: true,
      isRoot: false,
      currentPassword: 'encrypted:Current1234'
    });
    button('保存').click();
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
  });

  it('取消后重新新增恢复默认模型，不沿用上一编辑密码和身份', async () => {
    const { handle } = mount(AdminFormModal);
    handle.openEdit({ ...admin, isRoot: true });
    await nextTick();
    await enter('新密码', 'Changed1234');
    button('取消').click();
    await closed();
    handle.openCreate();
    await nextTick();
    expect(input('用户名').value).toBe('');
    expect(input('初始密码').value).toBe('');
    expect(api.fetchAdminCreate).not.toHaveBeenCalled();
  });

  it('重置密码验证确认字段与当前密码，成功后发出刷新事件', async () => {
    const { handle, onSuccess } = mount(AdminPasswordModal);
    handle.open(admin);
    await nextTick();
    await enter('新密码', 'NextPass123');
    await enter('确认新密码', 'Wrong123');
    await enter('当前密码', 'Current1234');
    button('确认重置').click();
    await nextTick();
    expect(api.fetchAdminResetPassword).not.toHaveBeenCalled();
    await enter('确认新密码', 'NextPass123');
    button('确认重置').click();
    await vi.waitFor(() =>
      expect(api.fetchAdminResetPassword).toHaveBeenCalledExactlyOnceWith({
        id: 'a1',
        password: 'encrypted:NextPass123',
        currentPassword: 'encrypted:Current1234'
      })
    );
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    await closed();
    handle.open({ ...admin, id: 'a2' });
    await nextTick();
    expect(input('新密码').value).toBe('');
    button('取消').click();
    await closed();
  });

  it('删除需复核密码，Enter失败保留弹窗，点击确认重试成功才刷新', async () => {
    const { handle, onSuccess } = mount(AdminDeleteModal);
    handle.open(admin);
    await nextTick();
    button('确认删除').click();
    await nextTick();
    expect(api.fetchAdminSoftDelete).not.toHaveBeenCalled();
    await enter('当前密码', 'Current1234');
    api.fetchAdminSoftDelete.mockResolvedValueOnce({ data: null, error: new Error('denied') });
    input('当前密码').dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    await vi.waitFor(() => expect(api.fetchAdminSoftDelete).toHaveBeenCalledOnce());
    expect(onSuccess).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    button('确认删除').click();
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(api.fetchAdminSoftDelete).toHaveBeenLastCalledWith({ id: 'a1', currentPassword: 'encrypted:Current1234' });
    await closed();
  });
});

it('角色为空时显示可理解状态，无差异保存不请求绑定', async () => {
  const { handle, onSuccess } = mount(AdminRoleModal, { roles: [] });
  handle.open({ ...admin, isRoot: true });
  await nextTick();
  expect(document.body.textContent).toContain('暂无可用角色');
  expect(document.body.textContent).toContain('根管理员拥有系统全部权限');
  button('保存').click();
  await closed();
  expect(api.fetchAdminRoleBind).not.toHaveBeenCalled();
  expect(api.fetchAdminRoleUnbind).not.toHaveBeenCalled();
  expect(onSuccess).not.toHaveBeenCalled();
});

it('分配角色从真实选项选择后只提交新增角色', async () => {
  const roles: ApiManagement.Role[] = [
    {
      id: 'old',
      code: 'old',
      name: '已绑定',
      description: null,
      isActive: true,
      isSystem: true,
      isProtected: false,
      permissionIds: [],
      deletedAt: null
    },
    {
      id: 'new',
      code: 'new',
      name: '新增角色',
      description: null,
      isActive: true,
      isSystem: false,
      isProtected: false,
      permissionIds: [],
      deletedAt: null
    },
    {
      id: 'inactive',
      code: 'inactive',
      name: '停用角色',
      description: null,
      isActive: false,
      isSystem: false,
      isProtected: false,
      permissionIds: [],
      deletedAt: null
    }
  ];
  const { handle, onSuccess } = mount(AdminRoleModal, { roles });
  handle.open({ ...admin, roleIds: ['old'] });
  await nextTick();
  document.querySelector<HTMLElement>('[role="dialog"] .n-base-selection')!.click();
  await vi.waitFor(() => expect(document.querySelectorAll('.n-base-select-option').length).toBeGreaterThan(0));
  const inactive = [...document.querySelectorAll<HTMLElement>('.n-base-select-option')].find(el =>
    el.textContent?.includes('停用角色')
  );
  expect(inactive?.classList.contains('n-base-select-option--disabled')).toBe(true);
  inactive!.click();
  await nextTick();
  expect(document.querySelector('[role="dialog"] .n-base-selection')?.textContent).not.toContain('停用角色');
  const option = [...document.querySelectorAll<HTMLElement>('.n-base-select-option')].find(el =>
    el.textContent?.includes('新增角色')
  );
  expect(option).toBeDefined();
  option!.click();
  await nextTick();
  expect(document.body.textContent).toContain('本次将新增 1 项绑定');
  button('保存').click();
  await vi.waitFor(() =>
    expect(api.fetchAdminRoleBind).toHaveBeenCalledExactlyOnceWith({ adminId: 'a1', roleId: 'new' })
  );
  expect(api.fetchAdminRoleUnbind).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
});
