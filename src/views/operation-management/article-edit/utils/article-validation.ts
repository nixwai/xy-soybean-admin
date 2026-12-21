import type { ArticleForm } from '@/views/operation-management/article-edit/typings';
import { ARTICLE_BODY_LIMIT } from '@/views/operation-management/config/article-content';
import type { ArticleHtmlAnalysis } from '@/views/operation-management/typings';
import { isArticleImageUrl } from '@/views/operation-management/utils/article-image-url';
import { ARTICLE_SUMMARY_LIMIT, ARTICLE_TITLE_LIMIT } from '../config/article-limits';

/** 统计面向用户显示的 Unicode 字符数。 */
export function countArticleCharacters(value: string) {
  return [...value].length;
}

/** 判断草稿字段是否在可持久化范围内；草稿允许未填写的字段。 */
export function getDraftValidationIssue(form: ArticleForm, body: ArticleHtmlAnalysis) {
  if (countArticleCharacters(form.title) > ARTICLE_TITLE_LIMIT) return `文章标题不能超过 ${ARTICLE_TITLE_LIMIT} 字`;
  if (countArticleCharacters(form.summary) > ARTICLE_SUMMARY_LIMIT) return `摘要不能超过 ${ARTICLE_SUMMARY_LIMIT} 字`;
  if (body.bytes > ARTICLE_BODY_LIMIT) return '正文 HTML 不能超过 1 MiB';
  if (form.coverUrl !== null && !isArticleImageUrl(form.coverUrl)) return '请重新上传有效的封面图片';
  if (body.hasInvalidImage) return '正文包含未上传或无效的图片，请移除后重新上传';
  return null;
}

/** 仅检查提交审核必填项；草稿内容限制不属于此判断。 */
export function getSubmitRequiredIssue(form: ArticleForm, body: ArticleHtmlAnalysis) {
  if (!form.title.replace(/[\p{White_Space}\p{Cf}]/gu, '')) return '请填写文章标题';
  if (!form.categoryId) return '请选择内容分类';
  if (!form.coverUrl) return '请上传封面图片';
  if (!body.visibleCharacters) return '请填写含有可见文字的文章正文';
  return null;
}
