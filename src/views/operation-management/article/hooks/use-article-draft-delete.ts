import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleDraftHardDelete } from '@/service/api';

/** 删除当前修订的草稿；修订冲突时刷新，而不是按新修订重试删除。 */
export function useArticleDraftDelete(onChange: () => unknown) {
  const deletingId = ref<string | null>(null);
  let active = true;
  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
    });

  async function deleteDraft({ id, revision }: Api.Article.DraftRevisionRequest) {
    if (deletingId.value || !active) return;
    deletingId.value = id;
    try {
      const { error } = await fetchArticleDraftHardDelete({ id, revision });
      if (!active) return;
      if (error) {
        if (String(error.response?.data?.code) === '40902') await onChange();
        return;
      }

      window.$message?.success('草稿已删除');
      await onChange();
    } catch {
      if (active) window.$message?.error('删除草稿失败，请重试。');
    } finally {
      deletingId.value = null;
    }
  }

  return { deletingId, deleteDraft };
}
