/** 分类列表的筛选表单。 */
export interface ArticleCategorySearchModel {
  name: string;
  createdByName: string;
  createdRange: [number, number] | null;
}
