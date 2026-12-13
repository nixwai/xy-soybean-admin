import { getCurrentInstance, getCurrentScope, h, nextTick, onActivated, onDeactivated, onScopeDispose, ref } from 'vue';
import { useRouter } from 'vue-router';
import { NButton } from 'naive-ui';
import type { ModalReactive } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchArticleDraftCreate, fetchArticleDraftOpen, fetchArticleDraftReset } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';

type DraftReplacementChoice = boolean | null;
type ResolveChoice = (choice: DraftReplacementChoice) => void;

function isDraftTarget(data: Api.Article.Draft | null | undefined): data is Api.Article.Draft {
  return Boolean(
    data && typeof data.id === 'string' && data.id && Number.isSafeInteger(data.revision) && data.revision >= 0
  );
}

/** 取得要编辑的草稿；创建、打开、重置未成功时保留原页面。 */
export function useArticleDraftEntry() {
  const router = useRouter();
  const { hasAuth } = useAuth();
  const canEnter = () => hasAuth(PERMISSION_CODE.ARTICLE_EDIT);
  const pending = ref(false);
  let active = true;
  let generation = 0;
  let pendingReplacement: ResolveChoice | undefined;
  let replacementDialog: ModalReactive | undefined;

  /** 作废旧入口响应并取消待确认的替换，不改动已保存的草稿。 */
  function invalidate() {
    generation += 1;
    if (pendingReplacement) chooseReplacement(pendingReplacement, null);
    pending.value = false;
  }

  function stop() {
    active = false;
    invalidate();
  }

  if (getCurrentScope()) onScopeDispose(stop);
  if (getCurrentInstance()) {
    onActivated(() => {
      active = true;
    });
    onDeactivated(stop);
  }

  function settleReplacement(resolve: ResolveChoice, choice: DraftReplacementChoice) {
    if (pendingReplacement !== resolve) return false;
    pendingReplacement = undefined;
    resolve(choice);
    return true;
  }

  function chooseReplacement(resolve: ResolveChoice, choice: DraftReplacementChoice) {
    if (settleReplacement(resolve, choice) && replacementDialog) void nextTick(replacementDialog.destroy);
  }

  /** 替换确认未退场时忽略新请求；关闭或取消返回 null。 */
  function confirmReplacement() {
    const modal = window.$modal;
    if (replacementDialog || !modal) return Promise.resolve(null);

    return new Promise<DraftReplacementChoice>(resolve => {
      pendingReplacement = resolve;
      replacementDialog = modal.create({
        preset: 'dialog',
        type: 'warning',
        title: '这篇文章已有草稿',
        maskClosable: false,
        content: '使用选中的历史版本将替换当前草稿内容，已发布版本不受影响。也可以保留并继续编辑原草稿。',
        action: () => [
          h(NButton, { onClick: () => chooseReplacement(resolve, null) }, () => '取消'),
          h(NButton, { onClick: () => chooseReplacement(resolve, false) }, () => '继续原草稿'),
          h(NButton, { type: 'warning', onClick: () => chooseReplacement(resolve, true) }, () => '替换草稿')
        ],
        onUpdateShow(visible) {
          if (!visible) settleReplacement(resolve, null);
        },
        onBeforeLeave() {
          settleReplacement(resolve, null);
        },
        onAfterLeave() {
          replacementDialog = undefined;
        }
      });
    });
  }

  // 多个入口共用同一个锁，避免重复创建或并发切换草稿。
  async function enter(resolveDraftId: (isCurrent: () => boolean) => Promise<string | undefined> | string) {
    if (pending.value || !active || !canEnter()) return;

    const current = generation;
    const isCurrent = () => active && canEnter() && generation === current;
    pending.value = true;
    try {
      const id = await resolveDraftId(isCurrent);
      if (typeof id === 'string' && id && isCurrent()) {
        await router.push({ name: 'operation-management_article-edit', query: { draftId: id } });
      }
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
