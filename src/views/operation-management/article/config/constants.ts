import type {
  ArticleBasicSearchModel,
  ArticleListSearchModel,
  ArticleReviewSearchModel
} from '@/views/operation-management/article/typings';

/** 文章表格封面列宽度。 */
export const ARTICLE_COVER_COLUMN_WIDTH = 260;

/** 文章上下架筛选项。 */
export const ARTICLE_STATUS_OPTIONS = [
  { label: '上架', value: 1 },
  { label: '下架', value: 0 }
];

/** 文章标题筛选的最大长度。 */
export const ARTICLE_TITLE_FILTER_MAX_LENGTH = 40;

/** 首次发布人和最近发布人筛选关键词的最大长度。 */
export const ARTICLE_PUBLISHER_FILTER_MAX_LENGTH = 128;

/** 待审核提交人筛选关键词的最大长度。 */
export const ARTICLE_REVIEW_SUBMITTER_FILTER_MAX_LENGTH = 128;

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

/** 待审核筛选的初始状态。 */
export function createArticleReviewSearch(): ArticleReviewSearchModel {
  return {
    ...createArticleDraftSearch(),
    submittedByName: '',
    submittedRange: null
  };
}
