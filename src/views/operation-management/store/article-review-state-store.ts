import { computed, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import { fetchArticleVersionList } from '@/service/api';

type ReviewState = Api.Article.VersionStatus | 'loading' | 'error';
type ArticleReviewState = { status: ReviewState; request: number };

/** 文章列表和历史版本共用文章级审核状态，未知状态下暂不开放编辑。 */
export const useArticleReviewStateStore = defineStore('article-review-state', () => {
  const states = shallowRef<Record<string, ArticleReviewState>>({});
  let sequence = 0;

  const hasPendingReview = computed(() => (articleId: string) => {
    const status = states.value[articleId]?.status;
    if (status === 'pending') return true;
    if (status === 'published' || status === 'rejected') return false;
    return null;
  });
  const editBlockReason = computed(() => (articleId: string) => {
    const pending = hasPendingReview.value(articleId);
    if (pending === true) return '文章已有待审核版本，请先完成审核';
    if (pending === false) return null;
    return states.value[articleId]?.status === 'error'
      ? '未能确认文章审核状态，请刷新列表重试。'
      : '正在确认文章审核状态，请稍候。';
  });

  function setStatus(articleId: string, status: ReviewState) {
    sequence += 1;
    states.value = { ...states.value, [articleId]: { status, request: sequence } };
    return sequence;
  }

  /** 提交或完成审核后立即同步状态，并作废此前的查询结果。 */
  function setPendingReview(articleId: string, pending: boolean) {
    setStatus(articleId, pending ? 'pending' : 'published');
  }

  /** 只有倒序历史的第一页能够更新文章状态，旧版本分页不能解除审核限制。 */
  async function loadVersions(query: Api.Article.VersionListQuery) {
    const request = query.page === 1 ? setStatus(query.articleId, 'loading') : null;
    const isCurrent = () => request !== null && states.value[query.articleId]?.request === request;
    try {
      const result = await fetchArticleVersionList(query);
      if (isCurrent()) {
        // 待审核时无法创建后续版本，因此首项始终代表最新审核状态。
        const latest = result.data?.items?.[0];
        const valid =
          !result.error &&
          latest?.articleId === query.articleId &&
          ['pending', 'published', 'rejected'].includes(latest.status);
        setStatus(query.articleId, valid ? latest!.status : 'error');
      }
      return result;
    } catch (error) {
      if (isCurrent()) setStatus(query.articleId, 'error');
      throw error;
    }
  }

  /** 复用版本列表的最小分页；失败原因由编辑入口展示，文章列表仍可查看。 */
  async function refresh(articleId: string) {
    try {
      await loadVersions({ articleId, page: 1, pageSize: 1 });
      return hasPendingReview.value(articleId) !== null;
    } catch {
      return false;
    }
  }

  /** 页面卸载时清空状态，使旧请求无法恢复上一会话的数据。 */
  function reset() {
    sequence += 1;
    states.value = {};
  }

  return { hasPendingReview, editBlockReason, setPendingReview, loadVersions, refresh, reset };
});
