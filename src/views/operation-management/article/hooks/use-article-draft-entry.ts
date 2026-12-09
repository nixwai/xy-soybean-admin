import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleDraftCreate, fetchArticleDraftOpen, fetchArticleDraftReset } from '@/service/api';

function isDraftTarget(data: Api.Article.Draft | null | undefined): data is Api.Article.Draft {
  return Boolean(
    data && typeof data.id === 'string' && data.id && Number.isSafeInteger(data.revision) && data.revision >= 0
  );
}

/** 取得要编辑的草稿；创建、打开、重置未成功时保留原页面。 */
export function useArticleDraftEntry(
  navigate: (draftId: string) => unknown,
  confirmReplacement: () => Promise<boolean | null>,
  canEnter: () => boolean = () => true
) {
  const pending = ref(false);
  let active = true;
  let generation = 0;

  /** 作废旧入口响应，保留后台已经确认的草稿。 */
  function invalidate() {
    generation += 1;
    pending.value = false;
  }

  function stop() {
    active = false;
    invalidate();
  }

  if (getCurrentScope()) onScopeDispose(stop);

  // 多个入口共用同一个锁，避免重复创建或并发切换草稿。
  async function enter(resolveDraftId: (isCurrent: () => boolean) => Promise<string | undefined> | string) {
    if (pending.value || !active || !canEnter()) return;

    const current = generation;
    const isCurrent = () => active && canEnter() && generation === current;
    pending.value = true;
    try {
      const id = await resolveDraftId(isCurrent);
      if (typeof id === 'string' && id && isCurrent()) await navigate(id);
    } catch {
      if (isCurrent()) window.$message?.error('未能进入文章编辑，请重试。');
    } finally {
      if (current === generation) pending.value = false;
    }
  }

  function create() {
    return enter(async () => {
      const { data, error } = await fetchArticleDraftCreate();
      if (!error && isDraftTarget(data)) return data.id;
      if (!error) window.$message?.error('服务器返回了无效的草稿信息，请重试。');
      return undefined;
    });
  }

  function open(articleId: string, sourceVersionId?: string) {
    return enter(async isCurrent => {
      const { data, error } = await fetchArticleDraftOpen(
        sourceVersionId ? { articleId, sourceVersionId } : { articleId }
      );
      if (!isCurrent() || error || !data) return undefined;
      if (!isDraftTarget(data.draft) || typeof data.replacementRequired !== 'boolean') {
        window.$message?.error('服务器返回了无效的草稿信息，请重试。');
        return undefined;
      }
      if (!sourceVersionId || !data.replacementRequired) return data.draft.id;
      const replace = await confirmReplacement();
      if (!isCurrent()) return undefined;
      if (replace === null) return undefined;
      if (!replace) return data.draft.id;

      const result = await fetchArticleDraftReset({
        id: data.draft.id,
        revision: data.draft.revision,
        sourceVersionId
      });
      if (!isCurrent() || result.error) return undefined;
      if (
        !isDraftTarget(result.data) ||
        result.data?.id !== data.draft.id ||
        result.data.revision <= data.draft.revision
      ) {
        window.$message?.error('未能确认草稿替换结果，请从我的草稿重新打开。');
        return undefined;
      }
      return result.data.id;
    });
  }

  function resume(draftId: string) {
    return enter(() => draftId);
  }

  return { pending, create, open, resume, invalidate };
}
