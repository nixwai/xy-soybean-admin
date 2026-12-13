import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleDraftDetail } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { ARTICLE_EDIT_PERMISSIONS } from '../config/article-permissions';
import { isArticleDraft } from '../utils/article-draft';
import { getArticleRequestError } from '../utils/article-error';
import { useArticleDraftStore } from '../store/article-draft-store';

/** 加载指定草稿；重载失败时不会清空本地编辑内容。 */
export function useArticleDraftLoad() {
  const { hasAuth } = useAuth();
  const canEdit = () => hasAuth(ARTICLE_EDIT_PERMISSIONS, 'all');
  const store = useArticleDraftStore();
  const loading = ref(false);
  const errorText = ref<string | null>(null);
  /** 当前加载批次；停止加载或发起下一次加载会作废旧批次。 */
  let generation = 0;

  async function load(id: string | null) {
    const current = ++generation;
    const session = store.session;
    loading.value = false;
    errorText.value = null;
    if (!id || !canEdit()) {
      errorText.value = !id ? '缺少有效的草稿编号，请从文章列表进入编辑。' : '当前账号没有查看和编辑此草稿的权限。';
      return false;
    }
    loading.value = true;
    try {
      const { data, error } = await fetchArticleDraftDetail({ id });
      if (current !== generation || store.session !== session) return false;
      if (error || !data || !isArticleDraft(data, id)) {
        errorText.value = getArticleRequestError(error).message ?? '未能加载草稿，请重试。';
        return false;
      }
      if (!canEdit()) {
        errorText.value = '当前账号没有查看和编辑此草稿的权限。';
        return false;
      }
      store.openDraft(data);
      return true;
    } catch {
      if (current === generation && store.session === session) errorText.value = '未能加载草稿，请重试。';
      return false;
    } finally {
      if (current === generation) loading.value = false;
    }
  }

  function open(id: string | null) {
    store.reset();
    return load(id);
  }

  /** 重载当前草稿；未成功前保留本地表单。 */
  function reload() {
    if (loading.value || store.isSaving || store.hasPendingUpload || store.isFormLocked) return Promise.resolve(false);
    return load(store.draft?.id ?? null);
  }

  function stop() {
    generation += 1;
    loading.value = false;
  }

  if (getCurrentScope()) onScopeDispose(stop);

  return { loading, errorText, open, reload };
}
