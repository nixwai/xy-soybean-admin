import { computed, getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleDetail, fetchArticleDraftReset, fetchArticleReviewSubmit } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import type { ArticleSaveSource } from '@/views/operation-management/article-edit/typings';
import { useArticleReviewStateStore } from '@/views/operation-management/store/article-review-state-store';
import { ARTICLE_EDIT_PERMISSIONS } from '../config/article-permissions';
import { isArticleDraft } from '../utils/article-draft';
import { getArticleRequestError } from '../utils/article-error';
import { useArticleDraftStore } from '../store/article-draft-store';

interface SubmitOptions {
  /** 保存当前草稿，返回是否成功。 */
  save: (source: ArticleSaveSource) => Promise<boolean>;
  /** 提交审核完成后的页面跳转。 */
  onSubmitted: (result: Api.Article.SubmitReviewResponse) => void;
}

const uncertainText = '暂未收到提交审核结果。可以按相同修订和版本重试，不会重复提交草稿。';

/** 判断提交审核响应是否包含有效的版本结果。 */
function isSubmitResponse(data: Api.Article.SubmitReviewResponse | null): data is Api.Article.SubmitReviewResponse {
  return Boolean(
    data &&
    typeof data.articleId === 'string' &&
    data.articleId &&
    typeof data.versionId === 'string' &&
    data.versionId &&
    Number.isSafeInteger(data.version) &&
    data.version > 0 &&
    ['pending', 'published', 'rejected'].includes(data.status)
  );
}

/** 冻结草稿并提交审核，处理版本冲突和结果不明时的重试。 */
export function useArticleReviewSubmit({ save, onSubmitted }: SubmitOptions) {
  const { hasAuth } = useAuth();
  const canSubmit = computed(() => hasAuth(ARTICLE_EDIT_PERMISSIONS, 'all'));
  const store = useArticleDraftStore();
  const reviewState = useArticleReviewStateStore();
  const message = ref<string | null>(null);
  /** 尚未确认完成的提交请求；重试沿用这里的草稿修订号。 */
  let pending: Api.Article.SubmitReviewRequest | null = null;
  /** 当前提交上下文标记，用于丢弃已作废的提交结果。 */
  let generation = 0;

  /** 作废当前提交上下文并恢复初始状态。 */
  function reset() {
    generation += 1;
    store.resetSubmitState();
    message.value = null;
    pending = null;
  }

  async function send(request: Api.Article.SubmitReviewRequest, session: number, current: number) {
    try {
      const { data, error } = await fetchArticleReviewSubmit(request);
      if (store.session !== session || current !== generation) return false;
      if (!error && isSubmitResponse(data)) {
        pending = null;
        reviewState.setPendingReview(data.articleId, data.status === 'pending');
        store.setSubmitState({ stage: 'submitted' });
        message.value = null;
        window.$message?.success(data.status === 'pending' ? '文章已提交审核' : '该版本已完成审核，请查看列表');
        onSubmitted(data);
        return true;
      }
      const { code, isRejection, isPermission, message: reason } = getArticleRequestError(error);
      if (code === 40901) {
        pending = null;
        store.setSubmitState({ stage: 'conflict' });
        message.value = reason ?? '文章当前版本已更新，请复制本页内容后加载最新版本';
      } else if (code === 40902) {
        reset();
        store.markConflict();
      } else if (store.submitStage === 'uncertain' && isPermission) {
        message.value = '该次提交结果仍未确认。请恢复编辑权限后重试原请求。';
      } else if (code === 40903 || code === 40904 || isRejection) {
        pending = null;
        store.setSubmitState({ stage: 'idle' });
        message.value =
          reason ?? (code === 40903 ? '文章已有待审核版本，请先完成审核' : '未能提交审核，请检查权限或文章内容');
      } else {
        store.setSubmitState({ stage: 'uncertain' });
        message.value = uncertainText;
      }
    } catch {
      if (store.session === session && current === generation) {
        store.setSubmitState({ stage: 'uncertain' });
        message.value = uncertainText;
      }
    }
    return false;
  }

  /** 保存当前草稿并提交审核。 */
  async function submit() {
    if (
      store.isSubmitting ||
      store.submitStage !== 'idle' ||
      !canSubmit.value ||
      !store.draft ||
      store.hasPendingUpload ||
      store.hasDraftConflict
    )
      return false;
    message.value = store.submitIssue;
    if (message.value) return false;
    const { session } = store;
    const current = generation;
    store.setSubmitState({ busy: true });
    try {
      if (!(await save('submit')) || store.session !== session || current !== generation) return false;
      if (store.isDirty || store.hasPendingUpload || !canSubmit.value) return false;
      const { id, revision, baseVersionId } = store.draft;
      pending = { id, revision, expectedCurrentVersionId: baseVersionId };
      return await send(pending, session, current);
    } finally {
      if (store.session === session && current === generation) store.setSubmitState({ busy: false });
    }
  }

  async function retryAttempt(request: Api.Article.SubmitReviewRequest) {
    const { session } = store;
    const current = generation;
    store.setSubmitState({ busy: true });
    try {
      return await send(request, session, current);
    } finally {
      if (store.session === session && current === generation) store.setSubmitState({ busy: false });
    }
  }

  /** 重试尚未确认的同一次提交，不重新保存草稿。 */
  function retry() {
    if (store.isSubmitting || store.submitStage !== 'uncertain' || !pending || !canSubmit.value)
      return Promise.resolve(false);
    return retryAttempt(pending);
  }

  /** 版本冲突后以最新线上版本重置草稿，用户需先复制本页内容。 */
  async function reloadLatestVersion() {
    if (store.isSubmitting || store.submitStage !== 'conflict' || !store.draft?.articleId) return false;
    const { session } = store;
    const current = generation;
    const draft = store.draft;
    if (!draft?.articleId) return false;
    const articleId = draft.articleId;
    message.value = null;
    store.setSubmitState({ busy: true });
    try {
      const detail = await fetchArticleDetail({ id: articleId });
      if (store.session !== session || current !== generation) return false;
      if (detail.error || !detail.data?.currentVersionId) {
        message.value = '未能获取最新线上版本，请稍后重试';
        return false;
      }
      const result = await fetchArticleDraftReset({
        id: draft.id,
        revision: draft.revision,
        sourceVersionId: detail.data.currentVersionId
      });
      if (store.session !== session || current !== generation) return false;
      if (result.error || !result.data || !isArticleDraft(result.data, draft.id)) {
        message.value = '未能加载最新版本，请稍后重试';
        return false;
      }
      pending = null;
      store.openDraft(result.data);
      return true;
    } catch {
      if (store.session === session && current === generation) message.value = '未能加载最新版本，请稍后重试';
      return false;
    } finally {
      if (store.session === session && current === generation) store.setSubmitState({ busy: false });
    }
  }

  /** 取消版本冲突处理并解锁本地编辑。 */
  function cancelConflict() {
    if (!store.isSubmitting && store.submitStage === 'conflict') reset();
  }

  if (getCurrentScope())
    onScopeDispose(() => {
      generation += 1;
    });

  return { message, submit, retry, reloadLatestVersion, cancelConflict, reset };
}
