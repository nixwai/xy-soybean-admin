import type { FormRules } from 'naive-ui';
import type {
  ArticleBasicSearchModel,
  ArticleCategorySearchModel,
  ArticleListSearchModel
} from '@/views/operation-management/typings';

/** 文章表格的默认分页大小。 */
export const ARTICLE_PAGE_SIZE = 20;

/** 文章表格可选的每页条数。 */
export const ARTICLE_PAGE_SIZES = [10, 20, 50, 100];

/** 文章上下架筛选项。 */
export const ARTICLE_STATUS_OPTIONS = [
  { label: '上架', value: 1 },
  { label: '下架', value: 0 }
];

/** 文章标题筛选的最大长度。 */
export const ARTICLE_TITLE_FILTER_MAX_LENGTH = 40;

/** 分类名称及姓名筛选的最大长度。 */
export const ARTICLE_TEXT_MAX_LENGTH = 128;

/** 分类排序值由带符号的 32 位整数表示。 */
export const ARTICLE_CATEGORY_SORT_RANGE = { min: -2147483648, max: 2147483647 };

/** 草稿筛选的初始状态。 */
export function createArticleDraftSearch(): ArticleBasicSearchModel {
  return { title: '', categoryId: null };
}

/** 文章筛选的初始状态。 */
export function createArticleSearch(): ArticleListSearchModel {
  return {
    ...createArticleDraftSearch(),
    isOnline: null,
    createdByName: '',
    publishedByName: '',
    publishedRange: null
  };
}

/** 分类筛选的初始状态。 */
export function createArticleCategorySearch(): ArticleCategorySearchModel {
  return { name: '', createdByName: '', createdRange: null };
}

/** 分类名称及排序的表单校验规则。 */
export const articleCategoryFormRules: FormRules = {
  name: { required: true, whitespace: true, message: '请输入分类名称', trigger: ['input', 'blur'] },
  sortOrder: { required: true, type: 'integer', message: '请输入整数排序值', trigger: ['change', 'blur'] }
};
