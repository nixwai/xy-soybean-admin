import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleStatus } from '@/service/api';

/** 切换指定文章的上架状态，只在后端确认后刷新。 */
export function useArticleStatus(onSuccess: () => unknown) {
  const updatingId = ref<string | null>(null);
  let active = true;
  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
    });

  async function toggleStatus({ id, isOnline }: Api.Article.StatusRequest) {
    if (updatingId.value || !active) return;
    updatingId.value = id;
    try {
      const { error } = await fetchArticleStatus({ id, isOnline: !isOnline });
      if (!active) return;
      if (error) return;

      window.$message?.success(isOnline ? '文章已下架' : '文章已上架');
      await onSuccess();
    } catch {
      if (active) window.$message?.error('更新文章状态失败，请重试。');
    } finally {
      updatingId.value = null;
    }
  }

  return { updatingId, toggleStatus };
}
