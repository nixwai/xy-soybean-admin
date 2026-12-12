// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import ArticleCategorySelect from '@/views/operation-management/components/article-category-select.vue';
import { useArticleCategoryStore } from '@/views/operation-management/store/article-category-store';

const api = vi.hoisted(() => ({ fetchArticleCategoryOptions: vi.fn() }));
vi.mock('@/service/api', () => api);

afterEach(() => vi.resetAllMocks());

function mountSelect() {
  const pinia = createPinia();
  const store = useArticleCategoryStore(pinia);
  const value = ref<string | null>('original');
  const selected = vi.fn((id: string | null) => {
    value.value = id;
  });
  const root = document.createElement('div');
  const app = createApp(() =>
    h(ArticleCategorySelect, {
      value: value.value,
      selectedLabel: '原草稿的分类',
      placeholder: '选择分类',
      label: '内容分类',
      'onUpdate:value': selected
    })
  );
  app.use(pinia).component('icon-mdi-refresh', () => h('svg'));
  document.body.append(root);
  app.mount(root);
  return {
    store,
    root,
    selected,
    retry: () => root.querySelector<HTMLButtonElement>('button[aria-label="重试加载文章分类"]'),
    dispose: () => {
      app.unmount();
      root.remove();
    }
  };
}

describe('文章分类下拉', () => {
  it('仅失败时显示重试，保留原分类；再次失败更新原因，成功后隐藏按钮', async () => {
    const select = mountSelect();
    const failure = (message: string) => ({ data: null, error: { response: { data: { message } } } });
    try {
      expect(select.retry()).toBeNull();
      expect(select.root.textContent).toContain('原草稿的分类');
      expect(select.root.querySelector('input[aria-label="内容分类"]')).not.toBeNull();
      expect(select.root.querySelector('[role=status]')?.textContent).toBe('');
      api.fetchArticleCategoryOptions.mockResolvedValueOnce(failure('分类服务暂不可用'));
      await select.store.loadOptions();
      await nextTick();

      const retry = select.retry()!;
      expect(retry.getAttribute('type')).toBe('button');
      expect(retry.getAttribute('aria-description')).toBe('分类服务暂不可用');
      expect(select.root.querySelector('[role=status]')?.textContent).toBe('分类服务暂不可用');
      retry.focus();
      await nextTick();
      expect(document.querySelector('.n-tooltip')?.textContent).toContain('分类服务暂不可用');
      retry.blur();
      await vi.waitFor(() => expect(document.querySelector('.n-tooltip')).toBeNull());
      retry.dispatchEvent(new window.MouseEvent('mouseenter'));
      await vi.waitFor(() => expect(document.querySelector('.n-tooltip')?.textContent).toContain('分类服务暂不可用'));

      const pending = Promise.withResolvers<ReturnType<typeof failure>>();
      api.fetchArticleCategoryOptions.mockReturnValueOnce(pending.promise);
      retry.click();
      retry.click();
      await nextTick();
      expect(select.retry()).toBe(retry);
      expect(retry.getAttribute('aria-disabled')).toBe('true');
      expect(api.fetchArticleCategoryOptions).toHaveBeenCalledTimes(2);

      pending.resolve(failure('服务仍在恢复，请稍后重试'));
      await vi.waitFor(() => expect(retry.getAttribute('aria-description')).toBe('服务仍在恢复，请稍后重试'));
      retry.focus();
      api.fetchArticleCategoryOptions.mockResolvedValueOnce({
        data: { items: [{ id: 'c1', name: '分类一' }], hasNextPage: false },
        error: null
      });
      retry.click();
      await vi.waitFor(() => expect(select.retry()).toBeNull());
      expect(select.root.textContent).toContain('原草稿的分类');
      expect(select.selected).not.toHaveBeenCalled();
      expect(select.root.querySelector('.n-select')?.contains(document.activeElement)).toBe(true);
    } finally {
      select.dispose();
    }
  });

  it('重试结束时不抢回用户已移走的焦点', async () => {
    const select = mountSelect();
    const otherButton = document.createElement('button');
    document.body.append(otherButton);
    try {
      api.fetchArticleCategoryOptions.mockRejectedValueOnce(new Error('offline'));
      await select.store.loadOptions();
      const pending = Promise.withResolvers<{ data: { items: []; hasNextPage: false }; error: null }>();
      api.fetchArticleCategoryOptions.mockReturnValueOnce(pending.promise);

      const retry = select.retry()!;
      retry.focus();
      retry.click();
      otherButton.focus();
      pending.resolve({ data: { items: [], hasNextPage: false }, error: null });

      await vi.waitFor(() => expect(select.retry()).toBeNull());
      expect(document.activeElement).toBe(otherButton);
    } finally {
      otherButton.remove();
      select.dispose();
    }
  });
});
