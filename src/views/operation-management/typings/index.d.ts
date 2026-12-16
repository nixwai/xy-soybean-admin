/** 预览清理后的正文及其发布校验结果。 */
export interface ArticleHtmlAnalysis {
  html: string;
  visibleCharacters: number;
  bytes: number;
  hasInvalidImage: boolean;
}
