/** 草稿自动保存的脏检查周期。 */
export const ARTICLE_AUTOSAVE_MS = 30_000;

/** 草稿标题的字符上限。 */
export const ARTICLE_TITLE_LIMIT = 40;

/** 草稿摘要的字符上限。 */
export const ARTICLE_SUMMARY_LIMIT = 100;

/** 正文 HTML 的 UTF-8 字节上限。 */
export const ARTICLE_BODY_LIMIT = 1024 * 1024;

/** 单张文章图片的字节上限。 */
export const ARTICLE_IMAGE_LIMIT = 5 * 1024 * 1024;

/** 文章图片的公开地址路径前缀。 */
export const ARTICLE_IMAGE_PATH = '/images/article/';
