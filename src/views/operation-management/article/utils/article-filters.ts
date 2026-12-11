import { getLocalDayRangeBounds } from '@/utils/datetime';
import type { ArticleBasicSearchModel, ArticleListSearchModel } from '@/views/operation-management/article/typings';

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
