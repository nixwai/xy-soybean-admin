import { getLocalDayRangeBounds } from '@/utils/datetime';
import type {
  ArticleBasicSearchModel,
  ArticleListSearchModel,
  ArticleReviewSearchModel
} from '@/views/operation-management/article/typings';

/** 将筛选控件的上下架数值转换为可区分未选择和 false 的查询值。 */
export function toArticleFilters({
  isOnline,
  createdByName,
  publishedByName,
  publishedRange,
  ...basic
}: ArticleListSearchModel) {
  const [publishedFrom, publishedTo] = getLocalDayRangeBounds(publishedRange);
  return {
    ...toDraftFilters(basic),
    isOnline: isOnline === null ? undefined : isOnline === 1,
    createdByName,
    publishedByName,
    publishedFrom,
    publishedTo
  };
}

/** 仅传递草稿接口支持的筛选字段。 */
export function toDraftFilters({ title, categoryId }: ArticleBasicSearchModel) {
  return { title, categoryId: categoryId ?? undefined };
}

/** 将待审核筛选转换为接口查询参数。 */
export function toArticleReviewFilters({
  title,
  categoryId,
  submittedByName,
  submittedRange
}: ArticleReviewSearchModel) {
  const [submittedFrom, submittedTo] = getLocalDayRangeBounds(submittedRange);
  return {
    title,
    categoryId: categoryId ?? undefined,
    submittedByName,
    submittedFrom,
    submittedTo
  };
}
