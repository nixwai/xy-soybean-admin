import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleCategorySoftDelete } from '@/service/api';

/** 删除文章分类；失败时维持当前列表。 */
export function useArticleCategoryDelete(onSuccess: () => unknown) {
  const deletingId = ref<string | null>(null);
  let active = true;
  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
    });

  async function deleteCategory(id: string) {
    if (deletingId.value || !active) return;
    deletingId.value = id;
    try {
      const { error } = await fetchArticleCategorySoftDelete({ id });
      if (!active) return;
      if (error) return;

      window.$message?.success('分类已删除');
      await onSuccess();
    } catch {
      if (active) window.$message?.error('删除分类失败，请重试。');
    } finally {
      deletingId.value = null;
    }
  }

  return { deletingId, deleteCategory };
}
