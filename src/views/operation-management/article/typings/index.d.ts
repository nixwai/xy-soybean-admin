/** 文章和草稿共用的筛选字段。 */
export interface ArticleBasicSearchModel {
  title: string;
  categoryId: string | null;
}

/** 文章列表的筛选表单。 */
export interface ArticleListSearchModel extends ArticleBasicSearchModel {
  isOnline: 0 | 1 | null;
  createdByName: string;
  publishedByName: string;
  publishedRange: [number, number] | null;
}

/** 待审核文章筛选表单。 */
export interface ArticleReviewSearchModel extends ArticleBasicSearchModel {
  submittedByName: string;
  submittedRange: [number, number] | null;
}

/** 文章管理页的视图页签。 */
export type ArticleViewTab = 'articles' | 'review' | 'drafts';
