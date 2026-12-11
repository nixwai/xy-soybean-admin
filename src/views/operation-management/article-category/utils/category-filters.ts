import { getLocalDayRangeBounds } from '@/utils/datetime';
import type { ArticleCategorySearchModel } from '@/views/operation-management/article-category/typings';

/** 将分类筛选日期展开为包含所选日期全天的查询边界。 */
export function toCategoryFilters({ name, createdByName, createdRange }: ArticleCategorySearchModel) {
  const [createdFrom, createdTo] = getLocalDayRangeBounds(createdRange);
  return { name, createdByName, createdFrom, createdTo };
}
