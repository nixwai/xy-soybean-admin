import { ref } from 'vue';
import { fetchArticleReviewPublish, fetchArticleReviewReject } from '@/service/api';
import { getArticleRequestError } from '@/views/operation-management/article-edit/utils/article-error';

/** 处理待审核文章发布与驳回，并在状态冲突时刷新列表。 */
export function useArticleReviewActions(onSuccess: () => unknown) {
  const actingId = ref<string | null>(null);

  async function publish(item: Api.Article.ReviewItem) {
    if (actingId.value) return;
    actingId.value = item.versionId;
    try {
      const { data, error } = await fetchArticleReviewPublish({
        versionId: item.versionId,
        expectedCurrentVersionId: item.currentVersionId
      });
      if (error) {
        const { code } = getArticleRequestError(error);
        if (code === 40901 || code === 40904) await onSuccess();
        return;
      }
      window.$message?.success(data?.isOnline === false ? '文章已发布，当前为下架状态' : '文章已发布并上架');
      await onSuccess();
    } catch {
      window.$message?.error('发布审核文章失败，请重试。');
    } finally {
      actingId.value = null;
    }
  }

  async function reject(item: Api.Article.ReviewItem, reason?: string) {
    if (actingId.value) return;
    actingId.value = item.versionId;
    try {
      const { error } = await fetchArticleReviewReject({
        versionId: item.versionId,
        expectedCurrentVersionId: item.currentVersionId,
        ...(reason ? { reason } : {})
      });
      if (error) {
        const { code } = getArticleRequestError(error);
        if (code === 40901 || code === 40904) await onSuccess();
        return;
      }
      window.$message?.success('文章已驳回，已恢复提交人草稿');
      await onSuccess();
    } catch {
      window.$message?.error('驳回审核文章失败，请重试。');
    } finally {
      actingId.value = null;
    }
  }

  return { actingId, publish, reject };
}
