// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, h, KeepAlive, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import ArticlePage from '@/views/operation-management/article/index.vue';

const api = vi.hoisted(() => ({
  fetchArticleList: vi.fn(),
  fetchArticleContent: vi.fn(),
  fetchArticleVersionList: vi.fn(),
  fetchArticleDraftList: vi.fn(),
  fetchArticleCategoryOptions: vi.fn()
}));
vi.mock('@/service/api', () => api);
const hasAuth = vi.fn(() => true);
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth }) }));
const draftEntry = vi.hoisted(() => ({
  create: vi.fn(),
  open: vi.fn(),
  resume: vi.fn(),
  pending: false,
  invalidate: vi.fn()
}));
vi.mock('@/views/operation-management/article/hooks/use-article-draft-entry', () => ({
  useArticleDraftEntry: () => draftEntry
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
  hasAuth.mockReset().mockReturnValue(true);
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

  button('草稿')?.click();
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
  const draftTab = [...root.querySelectorAll('button')].find(node => node.textContent?.trim() === '草稿')!;
  draftTab.click();
  await nextTick();
  expect(api.fetchArticleDraftList).toHaveBeenCalledOnce();

  showPage.value = false;
  await nextTick();
  showPage.value = true;
  await nextTick();

  expect(root.querySelector('.n-card-header__main')?.textContent).toBe('草稿');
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
  readCount: 0,
  createdBy: 'u1',
  createdByName: '运营',
  createdAt: '2026-12-04T01:00:00.000Z',
  publishedBy: 'u1',
  publishedByName: '运营',
  publishedAt: '2026-12-04T01:00:00.000Z',
  onlineChangedBy: '1',
  onlineChangedByName: '运营',
  onlineChangedAt: '2026-12-04T01:00:00.000Z'
} satisfies Api.Article.ArticleSummary;
const secondArticle = { ...firstArticle, id: 'a2', title: '文章二', coverUrl: 'https://example.com/cover-2.png' };

it('已发布文章列表展示接口返回的阅读量，包括零阅读', async () => {
  api.fetchArticleList.mockResolvedValue({
    data: {
      items: [
        { ...firstArticle, readCount: 0 },
        { ...secondArticle, readCount: 42 }
      ],
      total: 2,
      totalPages: 1
    },
    error: null
  });
  const root = mountPage();
  await vi.waitFor(() => expect(root.querySelector('tbody')?.textContent).toContain(firstArticle.title));
  const columnIndex = [...root.querySelectorAll('th')].findIndex(cell => cell.textContent === '阅读量');
  expect(columnIndex).toBeGreaterThanOrEqual(0);
  for (const [title, count] of [
    [firstArticle.title, '0'],
    [secondArticle.title, '42']
  ]) {
    const row = [...root.querySelectorAll('tbody tr')].find(item => item.textContent?.includes(title));
    expect(row?.children[columnIndex]?.textContent).toBe(count);
  }
});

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

const response = (versionId: string, title: string, articleId = firstArticle.id) => ({
  data: {
    articleId,
    versionId,
    title,
    summary: '发布摘要',
    coverUrl: firstArticle.coverUrl,
    bodyHtml:
      '<h1>发布正文</h1><ol><li class="ck-list-marker-bold"><strong>列表</strong></li></ol>' +
      '<figure class="image"><img src="https://example.com/images/content.png" onerror="alert(1)"></figure>' +
      '<p><img src="https://example.com/invalid.png"></p><script>window.invalid = true</script>'
  },
  error: null
});

function buttonIn(root: ParentNode, label: string) {
  const button = [...root.querySelectorAll('button')].find(node => node.textContent?.trim() === label);
  if (!button) throw new Error(`未找到按钮：${label}`);
  return button;
}

function showArticles() {
  api.fetchArticleList.mockResolvedValue({
    data: { items: [{ ...firstArticle, isOnline: false }, secondArticle], total: 2, totalPages: 1 },
    error: null
  });
}

it('下架文章标题按需查询当前发布正文，返回内容经清洗且不渲染封面', async () => {
  showArticles();
  api.fetchArticleContent.mockResolvedValue(response('v2', '当前发布标题'));
  const root = mountPage();
  const trigger = await vi.waitFor(() => buttonIn(root, firstArticle.title));
  expect(trigger.title).toBe(firstArticle.title);
  expect(api.fetchArticleContent).not.toHaveBeenCalled();
  trigger.click();
  const phone = await vi.waitFor(() => {
    const preview = document.querySelector('.phone-scroll');
    expect(preview).not.toBeNull();
    return preview!;
  });
  expect(api.fetchArticleContent).toHaveBeenCalledExactlyOnceWith({ id: firstArticle.id });
  expect(phone.querySelector('h3')?.textContent).toBe('当前发布标题');
  expect(phone.querySelector('h1')?.textContent).toBe('发布正文');
  expect(phone.querySelector('li')?.className).toBe('ck-list-marker-bold');
  expect(phone.querySelectorAll('img')).toHaveLength(1);
  expect(phone.querySelector('img')?.getAttribute('src')).toBe('https://example.com/images/content.png');
  expect(phone.querySelector('img')?.hasAttribute('onerror')).toBe(false);
  expect(phone.querySelector('script')).toBeNull();
});

it('只读账号可预览选中的历史版本，Escape 关闭预览后抽屉与焦点保留', async () => {
  hasAuth.mockReturnValue(false);
  showArticles();
  api.fetchArticleVersionList.mockResolvedValue({
    data: { items: [{ ...firstArticle, id: 'v1', articleId: firstArticle.id }], total: 1, totalPages: 1 },
    error: null
  });
  api.fetchArticleContent.mockResolvedValue(response('v1', '历史发布标题'));
  const root = mountPage();
  (await vi.waitFor(() => buttonIn(root, '历史'))).click();
  expect(draftEntry.invalidate).toHaveBeenCalledOnce();
  const trigger = await vi.waitFor(() => buttonIn(document.body, 'v1'));
  expect(document.body.textContent).not.toContain('从此版本编辑');
  expect(api.fetchArticleContent).not.toHaveBeenCalled();
  trigger.focus();
  trigger.click();
  await vi.waitFor(() => expect(document.querySelector('.phone-title')?.textContent).toBe('历史发布标题'));
  expect(api.fetchArticleContent).toHaveBeenCalledExactlyOnceWith({ id: firstArticle.id, versionId: 'v1' });
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  await vi.waitFor(() => expect(document.querySelector('.phone-scroll')).toBeNull());
  expect(buttonIn(document.body, 'v1')).toBe(trigger);
  expect(document.activeElement).toBe(trigger);
  expect(api.fetchArticleVersionList).toHaveBeenCalledOnce();
  expect(draftEntry.open).not.toHaveBeenCalled();
});

it('离开列表作废请求，重开失败后可重试且旧正文不会覆盖新预览', async () => {
  showArticles();
  const first = Promise.withResolvers<ReturnType<typeof response>>();
  api.fetchArticleContent
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ data: null, error: new Error('网络不可用') })
    .mockResolvedValueOnce(response('v3', '新目标正文', secondArticle.id));
  const showPage = ref(true);
  const root = mountPage(showPage);
  (await vi.waitFor(() => buttonIn(root, firstArticle.title))).click();
  showPage.value = false;
  await nextTick();
  showPage.value = true;
  await nextTick();
  (await vi.waitFor(() => buttonIn(root, secondArticle.title))).click();
  (await vi.waitFor(() => buttonIn(document.body, '重试加载'))).click();
  await vi.waitFor(() => expect(document.querySelector('.phone-title')?.textContent).toBe('新目标正文'));
  first.resolve(response('v2', '迟到的旧内容'));
  await first.promise;
  await nextTick();
  expect(document.querySelector('.phone-title')?.textContent).toBe('新目标正文');
  expect(api.fetchArticleContent.mock.calls).toEqual([
    [{ id: firstArticle.id }],
    [{ id: secondArticle.id }],
    [{ id: secondArticle.id }]
  ]);
});
