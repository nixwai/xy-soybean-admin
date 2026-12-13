// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { createApp, defineComponent, h, KeepAlive, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import {
  NButton,
  NDialogProvider,
  NLoadingBarProvider,
  NMessageProvider,
  NModal,
  NNotificationProvider
} from 'naive-ui';
import { permission } from '@/directives/permission';
import AppProvider from '@/components/common/app-provider.vue';
import ArticlePublishConflictDialog from '@/views/operation-management/article-edit/components/article-dialogs/article-publish-conflict-dialog.vue';
import { useArticlePublishConfirmation } from '@/views/operation-management/article-edit/hooks/use-article-publish-confirmation';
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
    data: { draft: { id: 'draft-1', revision: 1 }, replacementRequired: true },
    error: null
  });
  api.fetchArticleDraftReset.mockResolvedValue({ data: { id: 'draft-1', revision: 2 }, error: null });
  return mountModalOwner(useArticleDraftEntry, cached);
}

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
    await expectModalClosed('这篇文章已有草稿');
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
    await expectModalClosed('这篇文章已有草稿');
    expect(push).not.toHaveBeenCalled();

    const third = owner.open('article-3', 'version-3');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    document.querySelector<HTMLButtonElement>('.n-dialog__close')?.click();
    await third;
    await expectModalClosed('这篇文章已有草稿');

    const fourth = owner.open('article-4', 'version-4');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    unmountOwner();
    await fourth;
    await expectModalClosed('这篇文章已有草稿');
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
    await expectModalClosed('这篇文章已有草稿');
    expect(api.fetchArticleDraftReset).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(owner.pending.value).toBe(false);
  });

  it('缓存页面停用时取消确认，且不再接受进入请求', async () => {
    const { owner, unmountOwner } = mountDraftEntry(true);
    const opening = owner.open('article-1', 'version-1');
    await vi.waitFor(() => expect(findButton('替换草稿')).toBeDefined());
    unmountOwner();
    await opening;
    await expectModalClosed('这篇文章已有草稿');
    await owner.open('article-2', 'version-2');
    expect(api.fetchArticleDraftOpen).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it('发布前实时检查问题和权限，关闭后才执行有效确认', async () => {
    const disabled = ref(false);
    const issue = ref<string | null>('请填写标题');
    const publish = vi.fn();
    const { owner } = mountModalOwner(() => useArticlePublishConfirmation({ disabled, issue, onConfirm: publish }));
    owner.open();
    await nextTick();
    expect(document.body.textContent).toContain('请填写标题');
    expect(findButton('确认发布')?.disabled).toBe(true);
    issue.value = null;
    disabled.value = true;
    await nextTick();
    expect(findButton('确认发布')?.disabled).toBe(true);
    disabled.value = false;
    await nextTick();
    clickButton('确认发布');
    expect(publish).toHaveBeenCalledTimes(1);
    await expectModalClosed('确认发布文章？');
  });

  it('草稿会话切换时立即作废旧弹窗的发布确认', async () => {
    const publish = vi.fn();
    const { owner } = mountModalOwner(() => ({
      ...useArticlePublishConfirmation({ disabled: ref(false), issue: ref(null), onConfirm: publish }),
      store: useArticleDraftStore()
    }));
    owner.open();
    await nextTick();
    expect(findButton('确认发布')?.disabled).toBe(false);

    owner.store.reset();
    clickButton('确认发布');
    expect(publish).not.toHaveBeenCalled();
    await expectModalClosed('确认发布文章？');
  });

  it('发布冲突弹窗独立检查权限，打开后撤权立即禁用刷新', async () => {
    const allowed = ref(true);
    hasAuth.mockImplementation(() => allowed.value);
    const refresh = vi.fn();
    const root = document.createElement('div');
    document.body.append(root);
    const app = createApp(() =>
      h(ArticlePublishConflictDialog, { show: true, busy: false, message: null, version: null, onRefresh: refresh })
    );
    app.component('NModal', NModal);
    app.component('NButton', NButton);
    app.directive('permission', permission);
    disposals.push(() => {
      app.unmount();
      root.remove();
    });
    app.mount(root);
    await nextTick();

    const label = '重新获取线上版本';
    expect(findButton(label)?.disabled).toBe(false);
    clickButton(label);
    expect(refresh).toHaveBeenCalledTimes(1);
    allowed.value = false;
    await nextTick();
    expect(findButton(label)?.disabled).toBe(true);
    clickButton(label);
    expect(refresh).toHaveBeenCalledTimes(1);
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
