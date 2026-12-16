// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';
import { usePermissionCatalog } from '@/views/system-management/hooks/use-permission-catalog';
import RolePage from '@/views/system-management/role/index.vue';

const api = vi.hoisted(() => ({
  fetchRoleList: vi.fn(),
  fetchPermissionList: vi.fn(),
  fetchPermissionAssignableList: vi.fn(),
  fetchRolePermissionBind: vi.fn(),
  fetchRolePermissionUnbind: vi.fn(),
  fetchRoleSoftDelete: vi.fn(),
  fetchRoleUpdate: vi.fn()
}));
vi.mock('@/service/api', () => api);
vi.mock('@/views/system-management/role/components/role-form-modal.vue', () => ({ default: { render: () => null } }));
vi.mock('@/views/system-management/role/components/role-search-form.vue', () => ({ default: { render: () => null } }));

const role: ApiManagement.Role = {
  id: 'role-1',
  code: 'test',
  name: '测试角色',
  description: null,
  isActive: true,
  isSystem: false,
  isProtected: false,
  permissionIds: ['permission-1'],
  deletedAt: null
};
const emptyCatalog = { error: null, data: { groups: [], total: 0 } };
const failedCatalog = { error: new Error('offline'), data: null };
let dispose: (() => void) | undefined;

beforeEach(() => {
  api.fetchRoleList.mockResolvedValue({ data: { items: [role], total: 1, totalPages: 1 }, error: null });
  api.fetchRolePermissionUnbind.mockResolvedValue({ error: null });
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.resetAllMocks();
});

function findButton(label: string) {
  return [...document.body.querySelectorAll('button')].find(node => node.textContent?.trim() === label);
}

function mountRolePage() {
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(RolePage);
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
}

describe('角色授权目录', () => {
  it('加载中和失败时不能打开授权，成功的空目录仍可清理失效绑定', async () => {
    const pending = Promise.withResolvers<typeof failedCatalog>();
    api.fetchPermissionAssignableList.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(emptyCatalog);
    mountRolePage();

    await vi.waitFor(() => expect(findButton('权限')?.disabled).toBe(true));
    expect(findButton('1 项')?.disabled).toBe(true);
    findButton('权限')?.click();
    expect(document.body.textContent).not.toContain('分配权限 - 测试角色');

    pending.resolve(failedCatalog);
    await vi.waitFor(() => expect(document.body.textContent).toContain('未能加载权限目录'));
    findButton('1 项')?.click();
    expect(document.body.textContent).not.toContain('分配权限 - 测试角色');
    expect(api.fetchRolePermissionUnbind).not.toHaveBeenCalled();

    findButton('刷新')?.click();
    await vi.waitFor(() => expect(findButton('权限')?.disabled).toBe(false));
    findButton('权限')?.click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('暂无可分配权限'));
    const submitting = Promise.withResolvers<{ error: null }>();
    api.fetchRolePermissionUnbind.mockReturnValueOnce(submitting.promise);
    findButton('保存')?.click();
    await vi.waitFor(() => expect(findButton('取消')?.disabled).toBe(true));
    await vi.waitFor(() =>
      expect(api.fetchRolePermissionUnbind).toHaveBeenCalledExactlyOnceWith({
        roleId: 'role-1',
        permissionIds: ['permission-1']
      })
    );
    submitting.resolve({ error: null });
    await vi.waitFor(() => expect(document.body.textContent).not.toContain('分配权限 - 测试角色'));
  });

  it('授权弹窗使用打开时的目录，后续刷新失败不复用旧目录开启新授权', async () => {
    const permission = { id: 'permission-1', name: '示例权限' };
    api.fetchPermissionAssignableList
      .mockResolvedValueOnce({
        error: null,
        data: { groups: [{ category: 'test', categoryName: '测试目录', permissions: [permission] }], total: 1 }
      })
      .mockResolvedValueOnce(emptyCatalog)
      .mockResolvedValueOnce(failedCatalog);
    mountRolePage();

    await vi.waitFor(() => expect(findButton('权限')?.disabled).toBe(false));
    findButton('权限')?.click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('示例权限'));
    findButton('刷新')?.click();
    await vi.waitFor(() => expect(api.fetchPermissionAssignableList).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(findButton('权限')?.disabled).toBe(false));
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('示例权限');
    expect(dialog?.textContent).toContain('未调整权限绑定');
    findButton('保存')?.click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
    expect(api.fetchRolePermissionUnbind).not.toHaveBeenCalled();

    findButton('刷新')?.click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('未能加载权限目录'));
    expect(findButton('权限')?.disabled).toBe(true);
    expect(findButton('1 项')?.disabled).toBe(true);
  });

  it('较早的请求失败不会提前关闭当前请求的加载态', async () => {
    const prior = Promise.withResolvers<typeof failedCatalog>();
    const current = Promise.withResolvers<typeof emptyCatalog>();
    api.fetchPermissionList.mockReturnValueOnce(prior.promise).mockReturnValueOnce(current.promise);
    const catalog = usePermissionCatalog();
    const oldLoad = catalog.loadPermissionCatalog();
    const newLoad = catalog.loadPermissionCatalog();

    prior.resolve(failedCatalog);
    await oldLoad;
    expect(catalog.permissionLoading.value).toBe(true);
    expect(catalog.permissionGroups.value).toBeNull();
    expect(catalog.permissionErrorText.value).toBeNull();

    current.resolve(emptyCatalog);
    await newLoad;
    expect(catalog.permissionLoading.value).toBe(false);
    expect(catalog.permissionGroups.value).toEqual([]);
    expect(catalog.permissionErrorText.value).toBeNull();
  });

  it('较早的成功响应不会覆盖最新目录', async () => {
    const previous = Promise.withResolvers<typeof emptyCatalog>();
    const groups = [{ category: 'recent', categoryName: '最新目录', permissions: [] }];
    api.fetchPermissionList
      .mockReturnValueOnce(previous.promise)
      .mockResolvedValueOnce({ error: null, data: { groups, total: 0 } });
    const catalog = usePermissionCatalog();
    const oldLoad = catalog.loadPermissionCatalog();
    await catalog.loadPermissionCatalog();
    previous.resolve(emptyCatalog);
    await oldLoad;
    expect(catalog.permissionGroups.value).toEqual(groups);
  });
});
