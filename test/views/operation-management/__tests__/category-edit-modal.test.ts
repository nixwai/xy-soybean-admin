// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, useTemplateRef } from 'vue';
import CategoryEditModal from '@/views/operation-management/article-category/components/category-edit-modal.vue';

const api = vi.hoisted(() => ({
  fetchArticleCategoryCreate: vi.fn(),
  fetchArticleCategoryUpdate: vi.fn()
}));
vi.mock('@/service/api', () => api);
vi.mock('@/locales', () => ({ $t: (key: string) => key }));

const nameRequired = '请输入分类名称';
let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
  vi.resetAllMocks();
});

function mountCategoryModal() {
  const saved = vi.fn();
  const root = document.createElement('div');
  const app = createApp({
    setup() {
      const modal = useTemplateRef<InstanceType<typeof CategoryEditModal>>('modal');
      return () => [
        h('button', { type: 'button', onClick: () => modal.value?.open() }, '新增分类'),
        h(CategoryEditModal, { ref: 'modal', onSaved: saved })
      ];
    }
  });
  document.body.append(root);
  app.mount(root);
  unmount = () => {
    app.unmount();
    root.remove();
  };

  async function open() {
    root.querySelector('button')!.click();
    await nextTick();
  }

  return { open, saved };
}

function findDialog() {
  return document.querySelector<HTMLElement>('[role="dialog"]');
}

function findValidationError() {
  return findDialog()?.querySelector('.n-form-item-feedback--error');
}

function getDialogButton(label: string) {
  const button = [...findDialog()!.querySelectorAll('button')].find(item => item.textContent?.trim() === label);
  if (!button) throw new Error(`找不到弹窗按钮：${label}`);
  return button;
}

describe('分类编辑弹窗', () => {
  it('空分类名称显示校验提示，不发送保存请求', async () => {
    const { open, saved } = mountCategoryModal();
    await open();
    expect(findValidationError()).toBeNull();

    getDialogButton('保存').click();

    await vi.waitFor(() => expect(findValidationError()?.textContent).toBe(nameRequired));
    expect(api.fetchArticleCategoryCreate).not.toHaveBeenCalled();
    expect(api.fetchArticleCategoryUpdate).not.toHaveBeenCalled();
    expect(saved).not.toHaveBeenCalled();
  });

  it('取消后重新打开时清除上一次的校验提示', async () => {
    const { open } = mountCategoryModal();
    await open();
    getDialogButton('保存').click();
    await vi.waitFor(() => expect(findValidationError()?.textContent).toBe(nameRequired));

    const dialog = findDialog();
    getDialogButton('取消').click();
    await nextTick();
    // 退场完成前重开，避免卸载旧表单替代清理校验。
    await open();

    expect(findDialog()).toBe(dialog);
    await vi.waitFor(() => expect(findValidationError()).toBeNull());
  });

  it('有效表单连续提交只保存一次，成功后关闭并通知调用方', async () => {
    const pending = Promise.withResolvers<{ error: null }>();
    api.fetchArticleCategoryCreate.mockReturnValue(pending.promise);
    const { open, saved } = mountCategoryModal();
    await open();
    const input = findDialog()!.querySelector<HTMLInputElement>('#article-category-name')!;
    input.value = '公告';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();

    const save = getDialogButton('保存');
    save.click();
    save.click();

    await vi.waitFor(() => expect(api.fetchArticleCategoryCreate).toHaveBeenCalled());
    expect(saved).not.toHaveBeenCalled();
    pending.resolve({ error: null });

    await vi.waitFor(() => expect(findDialog()).toBeNull());
    expect(api.fetchArticleCategoryCreate).toHaveBeenCalledExactlyOnceWith({ name: '公告', sortOrder: 0 });
    expect(saved).toHaveBeenCalledOnce();
  });
});
