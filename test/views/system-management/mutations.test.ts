import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAdminPasswordReset } from '@/views/system-management/admin/hooks/use-admin-password-reset';
import { useAdminRoleAssign } from '@/views/system-management/admin/hooks/use-admin-role-assign';
import { useAdminStatus } from '@/views/system-management/admin/hooks/use-admin-status';
import { useRoleDelete } from '@/views/system-management/role/hooks/use-role-delete';
import { useUserStatus } from '@/views/system-management/user/hooks/use-user-status';

const api = vi.hoisted(() => ({
  fetchAdminResetPassword: vi.fn(),
  fetchAdminRoleBind: vi.fn(),
  fetchAdminRoleUnbind: vi.fn(),
  fetchAdminUpdate: vi.fn(),
  fetchRoleSoftDelete: vi.fn(),
  fetchUserUpdate: vi.fn()
}));
const messages = vi.hoisted(() => ({ encrypt: vi.fn() }));
vi.mock('@/service/api', () => api);
vi.mock('@/utils/security', () => ({ encryptPassword: messages.encrypt }));

const admin: ApiManagement.Admin = {
  id: 'a1',
  username: 'operator',
  isActive: true,
  isRoot: false,
  roleIds: ['old'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z'
};
const role: ApiManagement.Role = {
  id: 'r1',
  code: 'operator',
  name: '操作员',
  isProtected: false,
  isActive: true,
  isSystem: false,
  description: null,
  deletedAt: null,
  permissionIds: []
};
type MutationResult = { data: null; error: Error | null };
const ok: MutationResult = { data: null, error: null };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockReset().mockResolvedValue(ok));
  vi.restoreAllMocks();
  vi.spyOn(window.$message!, 'success');
  vi.spyOn(window.$message!, 'warning');
  messages.encrypt.mockReset().mockImplementation(async (value: string) => `encrypted:${value}`);
});

afterEach(() => vi.restoreAllMocks());

describe('管理员密码重置', () => {
  it('使用目标账号及两份密文，成功关闭并刷新，重新打开恢复空模型', async () => {
    const onSuccess = vi.fn();
    const hook = useAdminPasswordReset({ onSuccess });
    hook.open(admin);
    hook.form.value.password = 'NextPass123';
    hook.form.value.currentPassword = 'Current123';
    await hook.submit();
    expect(api.fetchAdminResetPassword).toHaveBeenCalledExactlyOnceWith({
      id: 'a1',
      password: 'encrypted:NextPass123',
      currentPassword: 'encrypted:Current123'
    });
    expect(hook.showModal.value).toBe(false);
    expect(onSuccess).toHaveBeenCalledOnce();
    hook.open({ ...admin, id: 'a2' });
    expect(hook.form.value.password).toBe('');
    expect(hook.form.value.currentPassword).toBe('');
    expect(hook.target.value?.id).toBe('a2');
  });

  it('重复提交只发送一次，失败保留弹窗并可再次提交', async () => {
    const waiting = deferred<typeof ok>();
    api.fetchAdminResetPassword.mockReturnValueOnce(waiting.promise);
    const hook = useAdminPasswordReset();
    hook.open(admin);
    hook.form.value.password = 'NextPass1234';
    hook.form.value.currentPassword = 'Current1234';
    const first = hook.submit();
    await hook.submit();
    await vi.waitFor(() => expect(api.fetchAdminResetPassword).toHaveBeenCalledOnce());
    expect(hook.submitting.value).toBe(true);
    waiting.resolve({ data: null, error: new Error('denied') });
    await first;
    expect(hook.showModal.value).toBe(true);
    expect(hook.submitting.value).toBe(false);
    expect(window.$message!.success).not.toHaveBeenCalled();
    await hook.submit();
    expect(hook.showModal.value).toBe(false);
  });

  it('加密或请求异常向调用方传播且释放忙碌态，不提交明文', async () => {
    const hook = useAdminPasswordReset();
    hook.open(admin);
    const failure = new Error('key unavailable');
    messages.encrypt.mockRejectedValueOnce(failure);
    await expect(hook.submit()).rejects.toBe(failure);
    expect(api.fetchAdminResetPassword).not.toHaveBeenCalled();
    expect(hook.submitting.value).toBe(false);
    api.fetchAdminResetPassword.mockRejectedValueOnce(failure);
    await expect(hook.submit()).rejects.toBe(failure);
    expect(hook.submitting.value).toBe(false);
    expect(hook.showModal.value).toBe(true);
  });
});

describe('角色绑定差异与失败重试', () => {
  it('添加部分成功后停止，重试不重复绑定已成功角色，并保留输入账号', async () => {
    const onSuccess = vi.fn();
    api.fetchAdminRoleBind.mockResolvedValueOnce(ok).mockResolvedValueOnce({ data: null, error: new Error('failed') });
    const hook = useAdminRoleAssign({ onSuccess });
    hook.open(admin);
    hook.form.value.roleIds = ['new-a', 'new-b'];
    await hook.submit();
    expect(api.fetchAdminRoleUnbind).not.toHaveBeenCalled();
    expect(hook.showModal.value).toBe(true);
    expect(admin.roleIds).toEqual(['old']);
    expect(onSuccess).not.toHaveBeenCalled();
    await hook.submit();
    expect(api.fetchAdminRoleBind.mock.calls.map(([data]) => data.roleId)).toEqual(['new-a', 'new-b', 'new-b']);
    expect(api.fetchAdminRoleUnbind).toHaveBeenCalledExactlyOnceWith({ adminId: 'a1', roleId: 'old' });
    expect(hook.showModal.value).toBe(false);
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('解绑失败后只重试剩余角色，无差异时不发送请求', async () => {
    const onSuccess = vi.fn();
    const hook = useAdminRoleAssign({ onSuccess });
    hook.open({ ...admin, roleIds: ['one', 'two'] });
    hook.form.value.roleIds = [];
    api.fetchAdminRoleUnbind
      .mockResolvedValueOnce(ok)
      .mockResolvedValueOnce({ data: null, error: new Error('failed') });
    await hook.submit();
    expect(hook.showModal.value).toBe(true);
    await hook.submit();
    expect(api.fetchAdminRoleUnbind.mock.calls.map(([data]) => data.roleId)).toEqual(['one', 'two', 'two']);
    expect(api.fetchAdminRoleBind).not.toHaveBeenCalled();
    hook.open(admin);
    const before = api.fetchAdminRoleUnbind.mock.calls.length;
    await hook.submit();
    expect(api.fetchAdminRoleUnbind).toHaveBeenCalledTimes(before);
    expect(hook.showModal.value).toBe(false);
  });

  it('在途提交防重复，异常保留选择并释放忙碌状态', async () => {
    const hook = useAdminRoleAssign({ onSuccess: vi.fn() });
    hook.open(admin);
    hook.form.value.roleIds = ['new'];
    const wait = deferred<typeof ok>();
    api.fetchAdminRoleBind.mockReturnValueOnce(wait.promise);
    const first = hook.submit();
    await hook.submit();
    expect(api.fetchAdminRoleBind).toHaveBeenCalledOnce();
    wait.resolve(ok);
    await first;
    hook.open(admin);
    hook.form.value.roleIds = ['again'];
    const failure = new Error('offline');
    api.fetchAdminRoleBind.mockRejectedValueOnce(failure);
    await expect(hook.submit()).rejects.toBe(failure);
    expect(hook.submitting.value).toBe(false);
    expect(hook.showModal.value).toBe(true);
    expect(hook.form.value.roleIds).toEqual(['again']);
  });
});

it('受保护角色不删除；普通角色失败不刷新，成功才通知刷新', async () => {
  const onSuccess = vi.fn();
  const hook = useRoleDelete({ onSuccess });
  await hook.remove({ ...role, isProtected: true });
  expect(api.fetchRoleSoftDelete).not.toHaveBeenCalled();
  expect(window.$message!.warning).toHaveBeenCalledOnce();
  api.fetchRoleSoftDelete.mockResolvedValueOnce({ data: null, error: new Error('failed') });
  await hook.remove(role);
  expect(onSuccess).not.toHaveBeenCalled();
  await hook.remove(role);
  expect(api.fetchRoleSoftDelete).toHaveBeenLastCalledWith({ id: role.id });
  expect(onSuccess).toHaveBeenCalledOnce();
});

it.each(['admin', 'user'] as const)('%s 启停只提交一次，错误不刷新且异常后可重试', async kind => {
  const onSuccess = vi.fn();
  const request = kind === 'admin' ? api.fetchAdminUpdate : api.fetchUserUpdate;
  const hook =
    kind === 'admin'
      ? (() => {
          const h = useAdminStatus({ onSuccess });
          return { toggle: (isActive: boolean) => h.toggle({ ...admin, isActive }), pending: h.pendingId };
        })()
      : (() => {
          const h = useUserStatus({ onSuccess });
          return {
            toggle: (isActive: boolean) =>
              h.toggle({
                id: 'a1',
                openId: null,
                unionId: null,
                nickname: '用户',
                avatarUrl: null,
                isActive,
                lastLoginAt: null,
                createdAt: '2026-12-01T00:00:00.000Z',
                updatedAt: '2026-12-01T00:00:00.000Z'
              }),
            pending: h.pendingId
          };
        })();
  const wait = deferred<typeof ok>();
  request.mockReturnValueOnce(wait.promise);
  const first = hook.toggle(true);
  await hook.toggle(true);
  expect(request).toHaveBeenCalledExactlyOnceWith({ id: 'a1', isActive: false });
  expect(hook.pending.value).toBe('a1');
  wait.resolve(ok);
  await first;
  expect(onSuccess).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce({ data: null, error: new Error('failed') });
  await hook.toggle(false);
  expect(onSuccess).toHaveBeenCalledOnce();
  expect(hook.pending.value).toBe('');
  const failure = new Error('offline');
  request.mockRejectedValueOnce(failure);
  await expect(hook.toggle(false)).rejects.toBe(failure);
  expect(hook.pending.value).toBe('');
  await hook.toggle(false);
  expect(request).toHaveBeenLastCalledWith({ id: 'a1', isActive: true });
  expect(onSuccess).toHaveBeenCalledTimes(2);
});
