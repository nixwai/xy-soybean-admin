import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import type { FormInst } from 'naive-ui';
import { useArticleCategoryForm } from '@/views/operation-management/article-category/hooks/use-article-category-form';
import { useArticleCategoryFormUi } from '@/views/operation-management/article-category/hooks/use-article-category-form-ui';
import { useArticleDraftDelete } from '@/views/operation-management/article/hooks/use-article-draft-delete';
import { useArticleStatus } from '@/views/operation-management/article/hooks/use-article-status';

const { create, update, remove, status } = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  status: vi.fn()
}));
vi.mock('@/locales', () => ({ $t: (key: string) => key }));
vi.mock('@/service/api', () => ({
  fetchArticleCategoryCreate: create,
  fetchArticleCategoryUpdate: update,
  fetchArticleDraftHardDelete: remove,
  fetchArticleStatus: status
}));

describe('文章管理操作', () => {
  beforeEach(() => vi.resetAllMocks());

  it('分类保存按新建/编辑选择接口，保留合法排序值 0', async () => {
    const form = useArticleCategoryForm();
    create.mockResolvedValue({ error: null });
    update.mockResolvedValue({ error: null });
    form.reset();
    form.model.value = { name: ' 公告 ', sortOrder: 0 };

    expect(await form.save()).toBe(true);
    expect(create).toHaveBeenCalledExactlyOnceWith({ name: '公告', sortOrder: 0 });

    form.reset({ id: 'c1', name: '原分类', sortOrder: 1 });
    form.model.value.sortOrder = 0;
    expect(await form.save()).toBe(true);
    expect(update).toHaveBeenCalledExactlyOnceWith({ id: 'c1', name: '原分类', sortOrder: 0 });
  });

  it('分类表单不提交超过接口取值范围的名称或排序', async () => {
    const form = useArticleCategoryForm();
    form.model.value = { name: '公告', sortOrder: 2147483648 };
    expect(await form.save()).toBe(false);
    form.model.value = { name: '文'.repeat(129), sortOrder: 0 };
    expect(await form.save()).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it('草稿删除带修订号，遇到冲突先刷新而不重试', async () => {
    const reload = vi.fn();
    const { deleteDraft } = useArticleDraftDelete(reload);
    remove.mockResolvedValueOnce({ error: { response: { data: { code: 40902 } } } });

    await deleteDraft({ id: 'd1', revision: 7 });

    expect(remove).toHaveBeenCalledExactlyOnceWith({ id: 'd1', revision: 7 });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('下架时提交 false，只在变更成功后刷新', async () => {
    const reload = vi.fn();
    const { toggleStatus } = useArticleStatus(reload);
    status
      .mockResolvedValueOnce({ error: new Error() })
      .mockResolvedValueOnce({ error: null, data: { isOnline: false } });

    await toggleStatus({ id: 'a1', isOnline: true });
    expect(reload).not.toHaveBeenCalled();

    await toggleStatus({ id: 'a1', isOnline: true });
    expect(status).toHaveBeenLastCalledWith({ id: 'a1', isOnline: false });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('分类表单切换目标后，迟到的保存不能关闭或覆盖新表单', async () => {
    const form = useArticleCategoryForm();
    form.reset({ id: 'c1', name: '旧分类', sortOrder: 1 });
    const pending = Promise.withResolvers<{ error: null }>();
    update.mockReturnValueOnce(pending.promise);
    const saving = form.save();
    form.reset({ id: 'c2', name: '新分类', sortOrder: 2 });
    pending.resolve({ error: null });
    expect(await saving).toBe(false);
    expect(form.model.value).toEqual({ name: '新分类', sortOrder: 2 });
    expect(form.saving.value).toBe(false);
  });

  it('列表卸载后，迟到的状态更新不再提示或刷新；请求异常可重试', async () => {
    const reload = vi.fn();
    const scope = effectScope();
    const action = scope.run(() => useArticleStatus(reload))!;
    const pending = Promise.withResolvers<{ error: null }>();
    status.mockReturnValueOnce(pending.promise);
    const changing = action.toggleStatus({ id: 'a1', isOnline: true });
    scope.stop();
    pending.resolve({ error: null });
    await changing;
    expect(reload).not.toHaveBeenCalled();
    const retry = useArticleStatus(reload);
    status.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ error: null });
    await expect(retry.toggleStatus({ id: 'a1', isOnline: true })).resolves.toBeUndefined();
    expect(retry.updatingId.value).toBeNull();
    await retry.toggleStatus({ id: 'a1', isOnline: true });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('分类弹窗重新打开后，旧表单校验通过也不能提交新目标', async () => {
    const ui = useArticleCategoryFormUi();
    const response = Promise.withResolvers<void>();
    ui.formRef.value = { validate: vi.fn(() => response.promise), restoreValidation: vi.fn() } as unknown as FormInst;
    ui.prepareForm();
    const validating = ui.validateForm();
    ui.prepareForm();
    response.resolve();
    expect(await validating).toBe(false);
    expect(await ui.validateForm()).toBe(true);
    ui.invalidateForm();
  });

  it('分类表单校验期间不启动第二次提交校验', async () => {
    const ui = useArticleCategoryFormUi();
    const response = Promise.withResolvers<void>();
    const validate = vi.fn(() => response.promise);
    ui.formRef.value = { validate, restoreValidation: vi.fn() } as unknown as FormInst;
    const first = ui.validateForm();
    const second = ui.validateForm();
    response.resolve();
    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(validate).toHaveBeenCalledOnce();
    expect(ui.validating.value).toBe(false);
  });
});
