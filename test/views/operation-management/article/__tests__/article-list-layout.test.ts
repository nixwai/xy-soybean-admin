// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, h, KeepAlive, nextTick, ref } from 'vue';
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

function mountPage(showPage = ref(true)) {
  const originalScrollTo = HTMLElement.prototype.scrollTo;
  HTMLElement.prototype.scrollTo = vi.fn();
  const root = document.createElement('div');
  document.body.append(root);
  const otherPage = { render: () => h('div', '其他页面') };
  const app = createApp(() => h(KeepAlive, null, () => h(showPage.value ? ArticlePage : otherPage))).use(createPinia());
  app.directive('permission', {});
  app.component('icon-mdi-refresh', { render: () => null });
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
    HTMLElement.prototype.scrollTo = originalScrollTo;
  };
  return root;
}

it('文章与草稿页签分别以独立卡片展示筛选区和列表，切回时保留原先筛选', async () => {
  const root = mountPage();
  const button = (label: string) =>
    [...root.querySelectorAll('button')].find(node => node.textContent?.trim() === label);
  const visible = (element: Element) => root.contains(element);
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
  expect(api.fetchArticleList).toHaveBeenCalledTimes(2);
});

it('返回文章管理时保留草稿页签，只刷新当前子列表一次', async () => {
  const showPage = ref(true);
  const root = mountPage(showPage);
  const draftTab = [...root.querySelectorAll('button')].find(node => node.textContent?.trim() === '我的草稿')!;
  draftTab.click();
  await nextTick();
  expect(api.fetchArticleDraftList).toHaveBeenCalledOnce();

  showPage.value = false;
  await nextTick();
  showPage.value = true;
  await nextTick();

  expect(root.querySelector('.n-card-header__main')?.textContent).toBe('我的草稿');
  expect(api.fetchArticleDraftList).toHaveBeenCalledTimes(2);
  expect(api.fetchArticleList).toHaveBeenCalledOnce();
});

const firstArticle = {
  id: 'a1',
  title: '文章一',
  coverUrl: `https://example.com/covers/${'long-cover-name-'.repeat(8)}.png?w=800&h=400`,
  categoryId: 'c1',
  categoryName: '公告',
  currentVersionId: 'v1',
  version: 1,
  isOnline: true,
  createdBy: 'u1',
  createdByName: '运营',
  createdAt: '2026-12-04T01:00:00.000Z',
  publishedBy: 'u1',
  publishedByName: '运营',
  publishedAt: '2026-12-04T01:00:00.000Z'
} satisfies Api.Article.ArticleSummary;
const secondArticle = { ...firstArticle, id: 'a2', title: '文章二', coverUrl: 'https://example.com/cover-2.png' };

it('在标题后显示完整封面链接，点击才打开共用预览并可用 Escape 关闭', async () => {
  api.fetchArticleList.mockResolvedValue({
    data: { items: [firstArticle, secondArticle], total: 2, totalPages: 1 },
    error: null
  });
  const root = mountPage();
  const previewImage = () => document.querySelector('.n-image-preview-container img');
  await vi.waitFor(() => expect(root.querySelector('tbody')?.textContent).toContain(firstArticle.title));
  expect([...root.querySelectorAll('th')].slice(0, 2).map(cell => cell.textContent)).toEqual(['文章标题', '封面']);
  expect(root.querySelector('img')).toBeNull();
  expect(previewImage()).toBeNull();

  for (const { coverUrl } of [firstArticle, secondArticle]) {
    const links = [...root.querySelectorAll<HTMLAnchorElement>('tbody a')];
    expect(links.map(link => link.getAttribute('href'))).toContain(coverUrl);
    const link = links.find(node => node.getAttribute('href') === coverUrl);
    expect(link?.textContent).toBe(coverUrl);
    expect(link?.title).toBe(coverUrl);
    expect(link?.tabIndex).toBe(0);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);

    await nextTick();
    expect(document.querySelectorAll('.n-image-preview-container')).toHaveLength(1);
    expect(previewImage()?.getAttribute('src')).toBe(coverUrl);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector('.n-image-preview-overlay')).toBeNull());
  }
});
