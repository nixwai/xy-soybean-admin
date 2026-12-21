import type { ArticleForm } from '../typings';

/** 提取独立的可编辑字段快照，不包含草稿标识或修订信息。 */
export function toArticleForm({ title, summary, categoryId, coverUrl, bodyHtml }: ArticleForm): ArticleForm {
  return { title, summary, categoryId, coverUrl, bodyHtml };
}

/** 判断响应是否属于当前草稿，并含有可继续编辑的表单和修订信息。 */
export function isArticleDraft(data: Api.Article.Draft | null, id: string) {
  if (!data || data.id !== id || !Number.isSafeInteger(data.revision) || data.revision < 0) return false;
  const {
    title,
    summary,
    bodyHtml,
    updatedAt,
    articleId,
    baseVersionId,
    categoryId,
    categoryName,
    coverUrl,
    rejectReason
  } = data;
  return (
    [title, summary, bodyHtml, updatedAt].every(value => typeof value === 'string') &&
    [articleId, baseVersionId, categoryId, categoryName, coverUrl, rejectReason].every(
      value => value === null || typeof value === 'string'
    )
  );
}

/** 只接受单值且非空的草稿路由参数。 */
export function getArticleDraftId(query: unknown) {
  return typeof query === 'string' && query.trim() ? query : null;
}
