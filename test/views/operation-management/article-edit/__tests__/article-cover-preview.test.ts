// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { NButton, NCard } from 'naive-ui';
import ArticleCover from '@/views/operation-management/article-edit/components/article-cover.vue';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';

vi.mock('@/service/api', () => ({ fetchArticleImageUpload: vi.fn() }));

const coverUrl = 'https://test.local/images/article/cover.png';
const otherCoverUrl = 'https://test.local/images/article/other-cover.png';

function mountCover(disabled = false) {
  const root = document.createElement('div');
  document.body.append(root);
  const pinia = createPinia();
  const store = useArticleDraftStore(pinia);
  store.openDraft({
    id: '1',
    articleId: null,
    sourceVersionId: null,
    baseVersionId: null,
    revision: 1,
    title: '文章标题',
    summary: '',
    categoryId: null,
    categoryName: null,
    coverUrl,
    bodyHtml: '',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    rejectReason: null
  });
  const app = createApp(ArticleCover, { disabled }).use(pinia);
  app.component('NCard', NCard).component('NButton', NButton);
  app.mount(root);
  return {
    root,
    store,
    trigger: () => root.querySelector<HTMLButtonElement>('button[aria-label="放大预览封面图片"]'),
    dispose() {
      app.unmount();
      root.remove();
    }
  };
}

function previewImage() {
  return document.querySelector('.n-image-preview-container img');
}

it('可用封面按钮打开原图，按 Escape 关闭且不改变草稿，即使上传控件禁用', async () => {
  const { root, store, trigger, dispose } = mountCover(true);
  try {
    expect(root.querySelector('input[type="file"]:disabled')).not.toBeNull();
    expect(root.querySelector('.cover-thumb img')?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(previewImage()).toBeNull();
    const button = trigger();
    expect(button?.disabled).toBe(false);
    expect(button?.type).toBe('button');
    button?.click();
    await nextTick();
    expect(previewImage()?.getAttribute('src')).toBe(coverUrl);
    expect(previewImage()?.getAttribute('referrerpolicy')).toBe('no-referrer');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector('.n-image-preview-overlay')).toBeNull());
    expect(store.isDirty).toBe(false);
  } finally {
    dispose();
  }
});

it('更换封面后只预览新图片，移除后不再显示入口', async () => {
  const { root, store, trigger, dispose } = mountCover();
  try {
    trigger()?.click();
    await nextTick();
    expect(previewImage()?.getAttribute('src')).toBe(coverUrl);

    store.setForm({ coverUrl: otherCoverUrl });
    await nextTick();
    expect(document.querySelector('.n-image-preview-overlay')).toBeNull();
    trigger()?.click();
    await nextTick();
    expect(previewImage()?.getAttribute('src')).toBe(otherCoverUrl);

    store.setForm({ coverUrl: null });
    await nextTick();
    expect(previewImage()).toBeNull();
    expect(trigger()).toBeNull();
    expect(root.textContent).toContain('暂无封面');
  } finally {
    dispose();
  }
});

it('非法封面不显示预览，也不清除需要校验的原值', async () => {
  const { root, store, trigger, dispose } = mountCover();
  try {
    const invalidUrl = `${coverUrl}?unexpected=1`;
    store.setForm({ coverUrl: invalidUrl });
    await nextTick();

    expect(root.querySelector('.cover-thumb img')).toBeNull();
    expect(trigger()).toBeNull();
    expect(root.textContent).toContain('暂无封面');
    expect(store.form.coverUrl).toBe(invalidUrl);
    expect(store.draftIssue).toBe('请重新上传有效的封面图片');
  } finally {
    dispose();
  }
});
