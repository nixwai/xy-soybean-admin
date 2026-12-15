// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createApp, h, KeepAlive, nextTick, ref } from 'vue';
import AdminList from '@/views/system-management/admin/index.vue';
import UserList from '@/views/system-management/user/index.vue';

const api = vi.hoisted(() => ({ fetchAdminList: vi.fn(), fetchUserList: vi.fn(), fetchRoleList: vi.fn() }));
vi.mock('@/service/api', () => api);
vi.mock('@/store/modules/auth', () => ({ useAuthStore: () => ({ userInfo: { userId: 'self' } }) }));
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth: () => true }) }));

const row = {
  id: 'submitted-id',
  username: '示例管理员',
  nickname: '示例用户',
  isActive: true,
  isRoot: false,
  roleIds: [],
  openId: null,
  unionId: null,
  avatarUrl: null,
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z'
} satisfies ApiManagement.Admin & ApiManagement.User;

function page<T>(items: T[]) {
  return {
    data: {
      items,
      page: 1,
      pageSize: 20,
      total: items.length,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false
    },
    error: null
  };
}

afterEach(() => vi.resetAllMocks());

it.each([
  { name: '管理员', view: AdminList, fetchList: api.fetchAdminList },
  { name: '用户', view: UserList, fetchList: api.fetchUserList }
])('[$name] 列表失败时保留数据，刷新重试仍使用已提交的筛选', async ({ name, view, fetchList }) => {
  fetchList.mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([row]));
  api.fetchRoleList.mockResolvedValue(page([]));
  const root = document.createElement('div');
  const app = createApp(view);
  document.body.append(root);
  app.mount(root);
  const table = () => root.querySelector('.n-data-table');
  const alert = () => root.querySelector('[role="alert"]');
  const button = (label: string) => [...root.querySelectorAll('button')].find(el => el.textContent?.trim() === label)!;
  const editId = (value: string) => {
    const input = root.querySelector<HTMLInputElement>(`input[placeholder="${name} ID"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  try {
    await vi.waitFor(() => expect(button('查询').classList.contains('n-button--loading')).toBe(false));
    expect(alert()).toBeNull();
    editId(row.id);
    await nextTick();
    button('查询').click();
    expect(fetchList).toHaveBeenCalledTimes(2);
    expect(fetchList).toHaveBeenLastCalledWith(expect.objectContaining({ id: row.id, page: 1 }));
    await vi.waitFor(() => expect(table()?.textContent).toContain(row.id));

    editId('unsubmitted-id');
    fetchList.mockResolvedValueOnce({ error: new Error('offline'), data: null });
    button('刷新').click();
    await vi.waitFor(() => expect(alert()?.textContent).toBe('未能加载列表，请重试。'));
    expect(table()?.textContent).toContain(row.id);
    expect(fetchList).toHaveBeenLastCalledWith(expect.objectContaining({ id: row.id, page: 1 }));

    fetchList.mockResolvedValueOnce(page([]));
    button('刷新').click();
    await vi.waitFor(() => {
      expect(alert()).toBeNull();
      expect(table()).not.toBeNull();
      expect(table()?.textContent).not.toContain(row.id);
    });
    expect(fetchList).toHaveBeenCalledTimes(4);
    expect(fetchList).toHaveBeenLastCalledWith(expect.objectContaining({ id: row.id, page: 1 }));
    expect(root.querySelector<HTMLInputElement>(`input[placeholder="${name} ID"]`)?.value).toBe('unsubmitted-id');
    if (view === AdminList) expect(api.fetchRoleList).toHaveBeenCalledTimes(3);
  } finally {
    app.unmount();
    root.remove();
  }
});

it('返回缓存的用户列表时保留输入与页码，只按已提交条件请求一次最新数据', async () => {
  api.fetchUserList.mockResolvedValue({ data: { items: [row], total: 60, totalPages: 3 }, error: null });
  const root = document.createElement('div');
  const originalScrollTo = HTMLElement.prototype.scrollTo;
  HTMLElement.prototype.scrollTo = vi.fn();
  const showList = ref(true);
  const otherPage = { render: () => h('div', '其他页面') };
  const app = createApp(() => h(KeepAlive, null, () => h(showList.value ? UserList : otherPage)));
  document.body.append(root);
  app.mount(root);
  const input = () => root.querySelector<HTMLInputElement>('input[placeholder="用户 ID"]')!;
  const button = (label: string) => [...root.querySelectorAll('button')].find(el => el.textContent?.trim() === label)!;
  const setInput = (value: string) => {
    input().value = value;
    input().dispatchEvent(new Event('input', { bubbles: true }));
  };

  try {
    await vi.waitFor(() => expect(root.querySelector('.n-data-table')?.textContent).toContain(row.id));
    expect(api.fetchUserList).toHaveBeenCalledTimes(1);
    setInput('submitted-id');
    await nextTick();
    button('查询').click();
    await nextTick();
    const pageTwo = [...root.querySelectorAll<HTMLElement>('.n-pagination-item')].find(el => el.textContent === '2')!;
    await vi.waitFor(() => expect(pageTwo.classList.contains('n-pagination-item--disabled')).toBe(false));
    pageTwo.click();
    await nextTick();
    await vi.waitFor(() => expect(api.fetchUserList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    await vi.waitFor(() => expect(button('刷新').classList.contains('n-button--loading')).toBe(false));
    setInput('unsubmitted-id');
    await nextTick();

    showList.value = false;
    await nextTick();
    expect(input()).toBeNull();
    const freshRow = { ...row, id: 'fresh-id' };
    api.fetchUserList.mockResolvedValue({ data: { items: [freshRow], total: 60, totalPages: 3 }, error: null });
    showList.value = true;
    await vi.waitFor(() => expect(root.querySelector('.n-data-table')?.textContent).toContain(freshRow.id));
    expect(input().value).toBe('unsubmitted-id');
    expect(api.fetchUserList).toHaveBeenCalledTimes(4);
    expect(api.fetchUserList).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'submitted-id', page: 2 }));
  } finally {
    app.unmount();
    root.remove();
    HTMLElement.prototype.scrollTo = originalScrollTo;
  }
});
