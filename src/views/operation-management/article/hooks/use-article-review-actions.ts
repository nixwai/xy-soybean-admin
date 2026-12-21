import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { fetchArticleReviewPublish, fetchArticleReviewReject } from '@/service/api';
import { getArticleRequestError } from '@/views/operation-management/article-edit/utils/article-error';
import { useArticleReviewStateStore } from '@/views/operation-management/store/article-review-state-store';

/** 处理待审核文章发布与驳回，并在状态冲突时同步文章级审核状态。 */
export function useArticleReviewActions(onSuccess: () => unknown) {
  const actingId = ref<string | null>(null);
  const reviewState = useArticleReviewStateStore();
  let active = true;
  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
    });

  async function publish(item: Api.Article.ReviewItem) {
    if (!active || actingId.value) return;
    actingId.value = item.versionId;
    try {
      const { data, error } = await fetchArticleReviewPublish({
        versionId: item.versionId,
        expectedCurrentVersionId: item.currentVersionId
      });
      if (!active) return;
      if (error) {
        const { code } = getArticleRequestError(error);
        if (code === 40901 || code === 40904) {
          await reviewState.refresh(item.articleId);
          if (active) await onSuccess();
        }
        return;
      }
      reviewState.setPendingReview(item.articleId, false);
      window.$message?.success(data?.isOnline === false ? '文章已发布，当前为下架状态' : '文章已发布并上架');
      await onSuccess();
    } catch {
      if (active) window.$message?.error('发布审核文章失败，请重试。');
    } finally {
      actingId.value = null;
    }
  }

  async function reject(item: Api.Article.ReviewItem, reason?: string) {
    if (!active || actingId.value) return;
    actingId.value = item.versionId;
    try {
      const { error } = await fetchArticleReviewReject({
        versionId: item.versionId,
        expectedCurrentVersionId: item.currentVersionId,
        ...(reason ? { reason } : {})
      });
      if (!active) return;
      if (error) {
        const { code } = getArticleRequestError(error);
        if (code === 40901 || code === 40904) {
          await reviewState.refresh(item.articleId);
          if (active) await onSuccess();
        }
        return;
      }
      reviewState.setPendingReview(item.articleId, false);
      window.$message?.success('文章已驳回，已恢复提交人草稿');
      await onSuccess();
    } catch {
      if (active) window.$message?.error('驳回审核文章失败，请重试。');
    } finally {
      actingId.value = null;
    }
  }

  return { actingId, publish, reject };
}
