// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { createApp, defineComponent, h, KeepAlive, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import {
  NButton,
  NDialogProvider,
  NLoadingBarProvider,
  NMessageProvider,
  NInput,
  NModal,
  NNotificationProvider
} from 'naive-ui';
import AppProvider from '@/components/common/app-provider.vue';
import ArticleSubmitConflictDialog from '@/views/operation-management/article-edit/components/article-dialogs/article-submit-conflict-dialog.vue';
import { useArticleReviewSubmitConfirmation } from '@/views/operation-management/article-edit/hooks/use-article-review-submit-confirmation';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';
import { useArticleDraftEntry } from '@/views/operation-management/article/hooks/use-article-draft-entry';
import { useAssetFolderDelete } from '@/views/operation-management/asset/components/asset-folder-panel/hooks/use-asset-folder-delete';
import type { AssetTreeOption } from '@/views/operation-management/asset/typings';

const api = vi.hoisted(() => ({
  fetchArticleDraftCreate: vi.fn(),
  fetchArticleDraftOpen: vi.fn(),
  fetchArticleDraftReset: vi.fn(),
  fetchAssetFolderSoftDelete: vi.fn()
}));
const { push, hasAuth } = vi.hoisted(() => ({ push: vi.fn(), hasAuth: vi.fn() }));
vi.mock('@/service/api', () => api);
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth }) }));

const disposals: (() => void)[] = [];
beforeEach(() => hasAuth.mockReturnValue(true));
afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose());
  vi.resetAllMocks();
});

function mountModalOwner<T>(setup: () => T, cached = false) {
  let owner!: T;
  const visible = ref(true);
  const Owner = defineComponent({
    setup() {
      owner = setup();
      return () => null;
    }
  });
  const root = document.createElement('div');
  document.body.append(root);
  const renderOwner = () => (visible.value ? h(Owner) : null);
  const app = createApp(() => h(AppProvider, null, () => (cached ? h(KeepAlive, null, renderOwner) : renderOwner())));
  app.use(createPinia());
  app.component('NLoadingBarProvider', NLoadingBarProvider);
  app.component('NDialogProvider', NDialogProvider);
  app.component('NNotificationProvider', NNotificationProvider);
  app.component('NMessageProvider', NMessageProvider);
  app.mount(root);
  disposals.push(() => {
    app.unmount();
    root.remove();
  });
  return {
    owner,
    unmountOwner: () => {
      visible.value = false;
    },
    remountOwner: () => {
      visible.value = true;
    }
  };
}

function findButton(label: string) {
  return [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    button => button.textContent?.trim() === label
  );
}

function clickButton(label: string) {
  const button = findButton(label);
  expect(button).toBeDefined();
  button?.click();
}

function expectModalClosed(text: string) {
  return vi.waitFor(() => expect(document.body.textContent).not.toContain(text));
}

function mountDraftEntry(cached = false) {
  api.fetchArticleDraftOpen.mockResolvedValue({
    data: { draft: { id: 'draft-1', revision: 1, sourceVersionId: 'v1' } },
    error: null
  });
  api.fetchArticleDraftReset.mockResolvedValue({ data: { id: 'draft-1', revision: 2 }, error: null });
  return mountModalOwner(useArticleDraftEntry, cached);
}

const storedBodyImage = '<img src="https://test.local/images/article/body.jpg">';
const publishableDraft: Api.Article.Draft = {
  id: 'draft-1',
  articleId: null,
  sourceVersionId: null,
  baseVersionId: null,
  revision: 1,
  title: '测试文章',
  summary: '',
  categoryId: 'category-1',
  categoryName: '测试分类',
  coverUrl: 'https://test.local/images/article/cover.jpg',
  bodyHtml: `<p>正文</p>${storedBodyImage}`,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  rejectReason: null
};

describe('按需创建的确认弹窗', () => {
  it('页面可直接通过全局弹窗实例打开提示', async () => {
    const { owner: modal } = mountModalOwner(() => window.$modal);
    expect(modal).toBeDefined();
    const instance = modal?.create({ preset: 'dialog', title: '全局提示' });
    await nextTick();
    expect(document.body.textContent).toContain('全局提示');
    instance?.destroy();
    await expectModalClosed('全局提示');
  });

  it.each([
    ['替换草稿', true, true],
    ['继续原草稿', false, true],
    ['取消', false, false]
  ] as const)('草稿替换选择「%s」决定是否重置并进入编辑', async (label, resets, navigates) => {
    const { owner } = mountDraftEntry();
    const opening = owner.open('article-1', 'version-1');
    await vi.waitFor(() => expect(findButton(label)).toBeDefined());
    clickButton(label);
    await opening;
    if (resets) {
      expect(api.fetchArticleDraftReset).toHaveBeenCalledExactlyOnceWith({
        id: 'draft-1',
        revision: 1,
        sourceVersionId: 'version-1'
      });
    } else {
      expect(api.fetchArticleDraftReset).not.toHaveBeenCalled();
    }
    if (navigates)
      expect(push).toHaveBeenCalledExactlyOnceWith({
        name: 'operation-management_article-edit',
        query: { draftId: 'draft-1' }
      });
    else expect(push).not.toHaveBeenCalled();
    expect(owner.pending.value).toBe(false);
    await expectModalClosed('选择草稿编辑方式');
  });

  it('退场期间拒绝新确认，退场后手动重试才能打开', async () => {
    const { owner, unmountOwner } = mountDraftEntry();
    const first = owner.open('article-1', 'version-1');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    owner.invalidate();
    clickButton('替换草稿');
    const second = owner.open('article-2', 'version-2');
    await first;
    await vi.waitFor(() => expect(owner.pending.value).toBe(false));
    await second;
    await expectModalClosed('选择草稿编辑方式');
    expect(push).not.toHaveBeenCalled();

    const third = owner.open('article-3', 'version-3');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    document.querySelector<HTMLButtonElement>('.n-dialog__close')?.click();
    await third;
    await expectModalClosed('选择草稿编辑方式');

    const fourth = owner.open('article-4', 'version-4');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    unmountOwner();
    await fourth;
    await expectModalClosed('选择草稿编辑方式');
    expect(api.fetchArticleDraftReset).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('全局销毁时取消进入编辑，不重新打开', async () => {
    const { owner } = mountDraftEntry();
    const opening = owner.open('article-1', 'version-1');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    window.$modal?.destroyAll();
    await nextTick();
    findButton('替换草稿')?.click();
    await opening;
    await expectModalClosed('选择草稿编辑方式');
    expect(api.fetchArticleDraftReset).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(owner.pending.value).toBe(false);
  });

  it('缓存页面停用时取消确认，重新激活后可继续进入编辑', async () => {
    const { owner, unmountOwner, remountOwner } = mountDraftEntry(true);
    const opening = owner.open('article-1', 'version-1');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    unmountOwner();
    await opening;
    await expectModalClosed('选择草稿编辑方式');
    expect(api.fetchArticleDraftReset).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(owner.pending.value).toBe(false);

    remountOwner();
    await nextTick();
    await owner.resume('draft-2');
    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'operation-management_article-edit',
      query: { draftId: 'draft-2' }
    });
  });

  it('提交审核确认实时校验草稿内容，并独立响应禁用状态', async () => {
    const disabled = ref(false);
    const submit = vi.fn();
    const { owner } = mountModalOwner(() => {
      const store = useArticleDraftStore();
      store.openDraft({ ...publishableDraft, title: '' });
      return { ...useArticleReviewSubmitConfirmation({ disabled, onConfirm: submit }), store };
    });
    const label = '确认提交';
    owner.open();
    await nextTick();
    expect(document.body.textContent).toContain('请填写文章标题');
    expect(findButton(label)?.disabled).toBe(true);

    owner.store.setForm({ title: publishableDraft.title });
    await nextTick();
    expect(findButton(label)?.disabled).toBe(false);

    // 表单已失效但按钮尚未重绘时，也不能提交审核。
    owner.store.setForm({ bodyHtml: '<p>正文</p><img src="https://test.local/images/article/unregistered.jpg">' });
    clickButton(label);
    expect(submit).not.toHaveBeenCalled();
    await nextTick();
    expect(document.body.textContent).toContain('正文包含未上传或无效的图片');
    expect(findButton(label)?.disabled).toBe(true);

    owner.store.setForm({ bodyHtml: storedBodyImage });
    await nextTick();
    expect(document.body.textContent).toContain('请填写含有可见文字的文章正文');
    expect(findButton(label)?.disabled).toBe(true);

    owner.store.setForm({ bodyHtml: publishableDraft.bodyHtml });
    disabled.value = true;
    await nextTick();
    expect(document.body.textContent).toContain('将先保存本页修改');
    expect(findButton(label)?.disabled).toBe(true);
    clickButton(label);
    expect(submit).not.toHaveBeenCalled();

    disabled.value = false;
    await nextTick();
    expect(findButton(label)?.disabled).toBe(false);
    clickButton(label);
    clickButton(label);
    expect(submit).toHaveBeenCalledTimes(1);
    await expectModalClosed('确认提交审核？');
  });

  it('切换到另一份有效草稿时立即作废旧弹窗的提交审核确认', async () => {
    const submit = vi.fn();
    const { owner } = mountModalOwner(() => {
      const store = useArticleDraftStore();
      store.openDraft(publishableDraft);
      return { ...useArticleReviewSubmitConfirmation({ disabled: ref(false), onConfirm: submit }), store };
    });
    owner.open();
    await nextTick();
    expect(findButton('确认提交')?.disabled).toBe(false);

    owner.store.openDraft({ ...publishableDraft, id: 'draft-2' });
    clickButton('确认提交');
    expect(submit).not.toHaveBeenCalled();
    await expectModalClosed('确认提交审核？');

    owner.open();
    await nextTick();
    expect(findButton('确认提交')?.disabled).toBe(false);
    clickButton('确认提交');
    expect(submit).toHaveBeenCalledTimes(1);
    await expectModalClosed('确认提交审核？');
  });

  it('提交版本冲突弹窗可加载最新版本，禁用期间不触发加载', async () => {
    const disabled = ref(false);
    const reload = vi.fn();
    const root = document.createElement('div');
    document.body.append(root);
    const app = createApp(() =>
      h(ArticleSubmitConflictDialog, {
        show: true,
        busy: false,
        message: '文章版本已更新',
        disabled: disabled.value,
        onReload: reload
      })
    );
    app.component('NModal', NModal);
    app.component('NButton', NButton);
    app.component('NInput', NInput);
    disposals.push(() => {
      app.unmount();
      root.remove();
    });
    app.mount(root);
    await nextTick();

    const label = '加载最新版本';
    expect(findButton(label)?.disabled).toBe(false);
    clickButton(label);
    expect(reload).toHaveBeenCalledTimes(1);
    disabled.value = true;
    await nextTick();
    expect(findButton(label)?.disabled).toBe(true);
    clickButton(label);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('删除确认入口只接收已选中的节点', () => {
    expectTypeOf<ReturnType<typeof useAssetFolderDelete>['open']>().parameter(0).toEqualTypeOf<AssetTreeOption>();
  });

  it('取消文件夹删除后，退场中的按钮不能提交请求', async () => {
    const { owner } = mountModalOwner(() => useAssetFolderDelete({ onSuccess: vi.fn() }));
    owner.open({ key: 'folder-1', label: '测试文件夹', nodeType: 'folder', ownerId: 'admin-1' });
    await nextTick();
    clickButton('取消');
    clickButton('删除');
    expect(api.fetchAssetFolderSoftDelete).not.toHaveBeenCalled();
    await expectModalClosed('删除文件夹');
  });

  it('旧文件夹删除完成后不会关闭新打开的确认弹窗', async () => {
    const refresh = vi.fn();
    const { owner } = mountModalOwner(() => useAssetFolderDelete({ onSuccess: refresh }));
    const pending = Promise.withResolvers<{ error: null }>();
    api.fetchAssetFolderSoftDelete.mockReturnValueOnce(pending.promise);

    owner.open({ key: 'folder-1', label: '旧文件夹', nodeType: 'folder', ownerId: 'admin-1' });
    await nextTick();
    clickButton('删除');
    clickButton('取消');
    await expectModalClosed('删除文件夹');

    owner.open({ key: 'folder-2', label: '新文件夹', nodeType: 'folder', ownerId: 'admin-1' });
    pending.resolve({ error: null });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(document.body.textContent).toContain('确定删除“新文件夹”吗？');
    expect(api.fetchAssetFolderSoftDelete).toHaveBeenCalledExactlyOnceWith({ id: 'folder-1' });
  });

  it('文件夹删除仅提交一次，失败后保留弹窗并允许重试', async () => {
    const refresh = vi.fn();
    const { owner } = mountModalOwner(() => useAssetFolderDelete({ onSuccess: refresh }));
    const pending = Promise.withResolvers<{ error: Error }>();
    api.fetchAssetFolderSoftDelete.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ error: null });
    owner.open({ key: 'folder-1', label: '测试文件夹', nodeType: 'folder', ownerId: 'admin-1' });
    await nextTick();
    expect(document.body.textContent).toContain('确定删除“测试文件夹”吗？');
    clickButton('删除');
    clickButton('删除');
    expect(api.fetchAssetFolderSoftDelete).toHaveBeenCalledExactlyOnceWith({ id: 'folder-1' });
    await nextTick();
    expect(findButton('删除')?.classList.contains('n-button--loading')).toBe(true);
    pending.resolve({ error: new Error('暂时无法删除') });
    await vi.waitFor(() => expect(findButton('删除')?.classList.contains('n-button--loading')).toBe(false));
    expect(refresh).not.toHaveBeenCalled();
    clickButton('删除');
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await expectModalClosed('删除文件夹');
  });
});

it.each([true, false])('冲突内容复制成功=%s，始终保留可恢复的当前内容', async allowed => {
  const copy = vi.fn<(value: string) => Promise<void>>();
  if (allowed) copy.mockResolvedValue(undefined);
  else copy.mockRejectedValue(new Error('clipboard unavailable'));
  const oldClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
  const pinia = createPinia();
  const store = useArticleDraftStore(pinia);
  store.openDraft(publishableDraft);
  store.setForm({ title: '尚未保存的本地标题', bodyHtml: '<p>本地正文</p>' });
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(() => h(ArticleSubmitConflictDialog, { show: true, busy: false, message: '版本冲突' })).use(
    pinia
  );
  app.component('NModal', NModal).component('NButton', NButton).component('NInput', NInput);
  disposals.push(() => {
    app.unmount();
    root.remove();
    if (oldClipboard) Object.defineProperty(navigator, 'clipboard', oldClipboard);
    else Reflect.deleteProperty(navigator, 'clipboard');
  });
  app.mount(root);
  await nextTick();
  clickButton('复制本页内容');
  await vi.waitFor(() => expect(copy).toHaveBeenCalledOnce());
  expect(JSON.parse(copy.mock.calls[0][0])).toMatchObject({ title: '尚未保存的本地标题', bodyHtml: '<p>本地正文</p>' });
  const textarea = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="本页内容副本"]');
  expect(textarea?.readOnly).toBe(true);
  expect(textarea?.value).toContain('尚未保存的本地标题');
  await vi.waitFor(() => {
    const status = document.querySelector('[role="dialog"] [role="status"]');
    expect(status).not.toBeNull();
    expect(status?.textContent?.trim()).toBeTruthy();
  });
  expect(store.form.title).toBe('尚未保存的本地标题');
});
