// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import { createPinia } from 'pinia';
import ArticlePage from '@/views/operation-management/article/index.vue';

const api = vi.hoisted(() => ({
  fetchArticleList: vi.fn(),
  fetchArticleDraftList: vi.fn(),
  fetchArticleCategoryOptions: vi.fn()
}));
vi.mock('@/service/api', () => api);
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth: () => true }) }));
vi.mock('@/views/operation-management/article/hooks/use-article-draft-entry', () => ({
  useArticleDraftEntry: () => ({ create: vi.fn(), open: vi.fn(), resume: vi.fn(), pending: false, invalidate: vi.fn() })
}));
vi.mock('@/views/operation-management/article/components/article-history-drawer.vue', () => ({
  default: { render: () => null }
}));

let dispose: (() => void) | undefined;
beforeEach(() => {
  const page = { data: { items: [], total: 0, totalPages: 0 }, error: null };
  api.fetchArticleList.mockResolvedValue(page);
  api.fetchArticleDraftList.mockResolvedValue(page);
  api.fetchArticleCategoryOptions.mockResolvedValue({ data: { items: [], hasNextPage: false }, error: null });
});
afterEach(() => {
  dispose?.();
  vi.resetAllMocks();
});

it('文章与草稿页签分别以独立卡片展示筛选区和列表，切回时保留原先筛选', async () => {
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(ArticlePage).use(createPinia());
  app.directive('permission', {});
  app.component('icon-mdi-refresh', { render: () => null });
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };

  const button = (label: string) =>
    [...root.querySelectorAll('button')].find(node => node.textContent?.trim() === label);
  const visible = (element: Element) => !element.closest('[style*="display: none"]');
  const expectCards = (form: HTMLFormElement, table: HTMLTableElement) => {
    const filterCard = form.closest('.n-card.card-wrapper');
    const tableCard = table.closest('.n-card.card-wrapper');
    expect(filterCard).not.toBeNull();
    expect(tableCard).not.toBeNull();
    expect(filterCard).not.toBe(tableCard);
    expect(filterCard?.contains(tableCard)).toBe(false);
  };

  await nextTick();
  expectCards(root.querySelector('form')!, root.querySelector('table')!);
  expect(api.fetchArticleDraftList).not.toHaveBeenCalled();
  const input = root.querySelector<HTMLInputElement>('input[aria-label="文章标题"]')!;
  input.value = '保留文章筛选';
  input.dispatchEvent(new Event('input', { bubbles: true }));

  button('我的草稿')?.click();
  await nextTick();
  expect(visible(input)).toBe(false);
  const draftForm = [...root.querySelectorAll('form')].find(visible)!;
  expectCards(draftForm, [...root.querySelectorAll('table')].find(visible)!);
  expect(api.fetchArticleDraftList).toHaveBeenCalledOnce();
  expect(button('新建文章')).toBeDefined();

  button('文章列表')?.click();
  await nextTick();
  expect(visible(draftForm)).toBe(false);
  const articleInput = [...root.querySelectorAll<HTMLInputElement>('input[aria-label="文章标题"]')].find(visible);
  expect(articleInput?.value).toBe('保留文章筛选');
  expect(api.fetchArticleList).toHaveBeenCalledOnce();
});
