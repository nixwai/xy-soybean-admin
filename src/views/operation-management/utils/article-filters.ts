import dayjs from 'dayjs';
import type {
  ArticleBasicSearchModel,
  ArticleCategorySearchModel,
  ArticleDateRange,
  ArticleListSearchModel
} from '@/views/operation-management/typings';

function toDateBounds(range: ArticleDateRange) {
  return range ? [dayjs(range[0]).startOf('day').toISOString(), dayjs(range[1]).endOf('day').toISOString()] : [];
}

/** 将分类筛选日期展开为包含所选日期全天的查询边界。 */
export function toCategoryFilters({ name, createdByName, createdRange }: ArticleCategorySearchModel) {
  const [createdFrom, createdTo] = toDateBounds(createdRange);
  return { name, createdByName, createdFrom, createdTo };
}

/** 将筛选控件的上下架数值转换为可区分未选择和 false 的查询值。 */
export function toArticleFilters({
  isOnline,
  createdByName,
  publishedByName,
  publishedRange,
  ...basic
}: ArticleListSearchModel) {
  const [publishedFrom, publishedTo] = toDateBounds(publishedRange);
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
