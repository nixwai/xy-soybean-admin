import createDOMPurify from 'dompurify';
import type { ArticleHtmlAnalysis } from '@/views/operation-management/typings';
import { ARTICLE_BODY_LIMIT } from '../config/article-content';
import { isArticleImageUrl } from './article-image-url';

const tags = [
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ol',
  'ul',
  'li',
  'blockquote',
  'a',
  'figure',
  'figcaption',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'colgroup',
  'col'
];
const allowedAttributes = [
  'href',
  'target',
  'rel',
  'src',
  'alt',
  'title',
  'style',
  'class',
  'width',
  'height',
  'type',
  'start',
  'colspan',
  'rowspan',
  'span',
  'scope',
  'data-list-item-id'
];
const contentClasses = new Set([
  'image',
  'image-inline',
  'image-style-align-left',
  'image-style-align-center',
  'image-style-align-right',
  'image-style-side',
  'table'
]);
const listMarkerClasses = new Set(['ck-list-marker-bold', 'ck-list-marker-italic']);
const invisibleMarkers = /[\p{White_Space}\p{Cf}]/gu;

function parseArticleHtml(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template;
}

/** 恢复服务器草稿中已经存在的文章图片地址。 */
export function readStoredArticleImages(html: string) {
  if (typeof document === 'undefined') return [];
  return [...parseArticleHtml(html).content.querySelectorAll('img')]
    .map(image => image.getAttribute('src'))
    .filter(isArticleImageUrl);
}

function cleanStyle(element: HTMLElement) {
  const align = element.style.textAlign.toLowerCase();
  if (/^(?:left|center|right|justify)$/.test(align)) element.setAttribute('style', `text-align: ${align}`);
  else element.removeAttribute('style');
}

function cleanPresentation(element: HTMLElement) {
  cleanStyle(element);
  const classes = [...element.classList].filter(
    name => contentClasses.has(name) || (element.localName === 'li' && listMarkerClasses.has(name))
  );
  if (classes.length) element.setAttribute('class', classes.join(' '));
  else element.removeAttribute('class');
  for (const name of ['width', 'height', 'colspan', 'rowspan', 'span', 'start']) {
    const value = element.getAttribute(name);
    if (value !== null && !/^[1-9]\d{0,4}$/.test(value)) element.removeAttribute(name);
  }
}

function cleanLink(link: HTMLAnchorElement) {
  const url = link.getAttribute('href');
  if (!url || !/^(?:https?:\/\/|mailto:|tel:)/i.test(url)) {
    link.removeAttribute('href');
    link.removeAttribute('target');
    link.removeAttribute('rel');
    return;
  }
  if (link.getAttribute('target') === '_blank') link.setAttribute('rel', 'noopener noreferrer');
  else {
    link.removeAttribute('target');
    link.removeAttribute('rel');
  }
}

/** 预览只保留本次编辑会话中已登记的合法图片。 */
function isRegisteredImage(src: unknown, uploaded: ReadonlySet<string>) {
  return isArticleImageUrl(src) && uploaded.has(src);
}

function cleanImages(fragment: DocumentFragment, uploaded: ReadonlySet<string>) {
  for (const image of fragment.querySelectorAll('img')) {
    const src = image.getAttribute('src');
    if (!isRegisteredImage(src, uploaded)) image.remove();
    else image.referrerPolicy = 'no-referrer';
  }
}

/** 在清理前识别预览可能丢弃的图片及备选来源。 */
function hasInvalidImages(fragment: DocumentFragment, uploaded: ReadonlySet<string>) {
  return [...fragment.querySelectorAll('img, picture')].some(image => {
    const src = image.getAttribute('src');
    return image.localName !== 'img' || !isRegisteredImage(src, uploaded) || image.hasAttribute('srcset');
  });
}

function removeHiddenElements(fragment: DocumentFragment) {
  for (const element of fragment.querySelectorAll<HTMLElement>('[hidden], [style]')) {
    if (
      element.hidden ||
      element.style.display === 'none' ||
      ['hidden', 'collapse'].includes(element.style.visibility)
    ) {
      element.remove();
    }
  }
}

/** 独立清理预览内容，并识别正文里的未上传图片及 UTF-8 大小。 */
export function analyzeArticleHtml(html: string, uploaded: ReadonlySet<string>): ArticleHtmlAnalysis {
  const bytes = new TextEncoder().encode(html).byteLength;
  if (!html || bytes > ARTICLE_BODY_LIMIT) return { html: '', visibleCharacters: 0, bytes, hasInvalidImage: false };

  const template = parseArticleHtml(html);
  const hasInvalidImage = hasInvalidImages(template.content, uploaded);
  removeHiddenElements(template.content);

  const fragment = createDOMPurify(document.defaultView ?? undefined).sanitize(template.innerHTML, {
    ALLOWED_TAGS: tags,
    ALLOWED_ATTR: allowedAttributes,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true
  });
  if (!fragment) return { html: '', visibleCharacters: 0, bytes, hasInvalidImage };
  fragment.querySelectorAll<HTMLElement>('*').forEach(cleanPresentation);
  fragment.querySelectorAll<HTMLAnchorElement>('a').forEach(cleanLink);
  cleanImages(fragment, uploaded);

  const visibleCharacters = [...(fragment.textContent ?? '').replace(invisibleMarkers, '')].length;
  const container = document.createElement('div');
  container.append(fragment);
  return { html: container.innerHTML, visibleCharacters, bytes, hasInvalidImage };
}
