/** 用户正在编辑的草稿业务字段。 */
export type ArticleForm = Pick<Api.Article.Draft, 'title' | 'summary' | 'categoryId' | 'coverUrl' | 'bodyHtml'>;

/** 同一保存流程的触发来源。 */
export type ArticleSaveSource = 'auto' | 'manual' | 'leave' | 'publish';

/** 保存结果需要在页面各区域共同显示的失败状态。 */
export interface ArticleSaveIssue {
  kind: 'failure' | 'conflict' | 'permission';
  message: string;
}

/** 预览清理后的正文及其发布校验结果。 */
export interface ArticleHtmlAnalysis {
  html: string;
  visibleCharacters: number;
  bytes: number;
  hasInvalidImage: boolean;
}

/** 编辑器图片会话的上传、登记和反馈入口。 */
export interface ArticleEditorImageActions {
  beginUpload: () => () => void;
  rememberImage: (url: string) => void;
  isStoredImage: (url: string) => boolean;
  reportError: (message: string) => void;
}

/** 当前草稿的发布确认及结果状态。 */
export interface ArticlePublishState {
  stage: 'idle' | 'conflict' | 'uncertain' | 'published';
  busy: boolean;
  message: string | null;
  onlineVersion: Api.Article.ArticleSummary | null;
}
