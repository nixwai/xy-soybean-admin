import { ARTICLE_IMAGE_PATH } from '../config/article-content';

/** 识别无凭据、查询参数或片段的完整文章图片地址。 */
export function isArticleImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /[\s\\\p{Cc}]/u.test(value)) return false;
  try {
    const url = new URL(value);
    const pathPosition = url.pathname.indexOf(ARTICLE_IMAGE_PATH);
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      pathPosition >= 0 &&
      url.pathname.length > pathPosition + ARTICLE_IMAGE_PATH.length
    );
  } catch {
    return false;
  }
}
