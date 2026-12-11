import { computed, getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleCategoryCreate, fetchArticleCategoryUpdate } from '@/service/api';
import { ARTICLE_CATEGORY_SORT_RANGE, ARTICLE_CATEGORY_NAME_MAX_LENGTH } from '../config/constants';

type CategoryFormFields = { name: string; sortOrder: number | null };
type CategoryEditTarget = Pick<Api.Article.Category, 'id' | 'name' | 'sortOrder'>;

/** 维护分类编辑表单并提交创建或更新。 */
export function useArticleCategoryForm() {
  let generation = 0;
  let active = true;
  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
      generation += 1;
    });
  const id = ref<string | null>(null);
  const model = ref<CategoryFormFields>({ name: '', sortOrder: 0 });
  const saving = ref(false);
  const isEdit = computed(() => id.value !== null);

  function reset(row?: CategoryEditTarget) {
    generation += 1;
    saving.value = false;
    id.value = row?.id ?? null;
    model.value = row ? { name: row.name, sortOrder: row.sortOrder } : { name: '', sortOrder: 0 };
  }

  /** 仅保存当前打开的表单，避免旧表单校验结束后误提交。 */
  async function save(form: CategoryFormFields) {
    if (!active || saving.value || form !== model.value) return false;

    const name = form.name.trim();
    const { sortOrder } = form;
    const { min, max } = ARTICLE_CATEGORY_SORT_RANGE;
    if (!name || Array.from(name).length > ARTICLE_CATEGORY_NAME_MAX_LENGTH) return false;
    if (sortOrder === null || !Number.isInteger(sortOrder) || sortOrder < min || sortOrder > max) return false;

    const current = generation;
    saving.value = true;
    try {
      const data = { name, sortOrder };
      const result = id.value
        ? await fetchArticleCategoryUpdate({ ...data, id: id.value })
        : await fetchArticleCategoryCreate(data);
      return active && current === generation && !result.error;
    } catch {
      if (active && current === generation) window.$message?.error('保存分类失败，请重试。');
      return false;
    } finally {
      if (current === generation) saving.value = false;
    }
  }

  return { model, saving, isEdit, reset, save };
}
