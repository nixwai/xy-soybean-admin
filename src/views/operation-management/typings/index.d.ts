/** 日期筛选控件的本地时间戳。 */
export type ArticleDateRange = [number, number] | null;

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
  publishedRange: ArticleDateRange;
}

/** 分类列表的筛选表单。 */
export interface ArticleCategorySearchModel {
  name: string;
  createdByName: string;
  createdRange: ArticleDateRange;
}

/** 文章管理页的视图页签。 */
export type ArticleViewTab = 'articles' | 'drafts';
