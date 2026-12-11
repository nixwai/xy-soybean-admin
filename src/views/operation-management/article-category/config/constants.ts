import type { FormRules } from 'naive-ui';
import type { ArticleCategorySearchModel } from '@/views/operation-management/article-category/typings';

/** 分类名称的最大长度。 */
export const ARTICLE_CATEGORY_NAME_MAX_LENGTH = 128;

/** 分类创建人筛选关键词的最大长度。 */
export const ARTICLE_CATEGORY_CREATOR_FILTER_MAX_LENGTH = 128;

/** 分类排序值由带符号的 32 位整数表示。 */
export const ARTICLE_CATEGORY_SORT_RANGE = { min: -2147483648, max: 2147483647 };

/** 分类筛选的初始状态。 */
export function createArticleCategorySearch(): ArticleCategorySearchModel {
  return { name: '', createdByName: '', createdRange: null };
}

/** 分类名称及排序的表单校验规则。 */
export const articleCategoryFormRules: FormRules = {
  name: { required: true, whitespace: true, message: '请输入分类名称', trigger: ['input', 'blur'] },
  sortOrder: { required: true, type: 'integer', message: '请输入整数排序值', trigger: ['change', 'blur'] }
};
