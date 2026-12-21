import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  uploadArticleCoverImage,
  uploadArticleImage
} from '@/views/operation-management/article-edit/hooks/use-article-image-upload';
import {
  getDraftValidationIssue,
  getSubmitRequiredIssue
} from '@/views/operation-management/article-edit/utils/article-validation';
import { analyzeArticleHtml } from '@/views/operation-management/utils/article-html';

const api = vi.hoisted(() => ({ fetchArticleImageUpload: vi.fn(), fetchArticleImageUploadCover: vi.fn() }));
vi.mock('@/service/api', () => api);

const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new () => { window: Window } };
const dom = new JSDOM();
const upload = { url: 'https://test.local/images/article/test.jpg', width: 1, height: 1 };
const allowedImages = new Set([upload.url]);
const form = {
  title: '文章标题',
  summary: '摘要',
  coverUrl: upload.url,
  categoryId: '1',
  categoryName: '分类',
  bodyHtml: '<p>正文</p>'
};

function png() {
  const binary = atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg=='
  );
  return new globalThis.File([Uint8Array.from(binary, letter => letter.charCodeAt(0))], 'image.png', {
    type: 'image/png'
  });
}

describe('文章内容及上传', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('document', dom.window.document);
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(['images/root.png', 'images/shared/body.png', 'images/article/cover.jpg'])(
    '接受 images 目录下的上传、封面和预览地址：%s',
    async path => {
      const file = png();
      const url = `https://test.local/media/${path}`;
      const data = { ...upload, url };
      api.fetchArticleImageUpload.mockResolvedValueOnce({ data, error: null });
      expect(await uploadArticleImage(file)).toEqual(data);
      expect(api.fetchArticleImageUpload).toHaveBeenCalledExactlyOnceWith(file);
      const result = analyzeArticleHtml(`<img src="${url}">`, new Set([url]));
      expect(result.html).toContain(`<img src="${url}">`);
      expect(getDraftValidationIssue({ ...form, coverUrl: url }, result)).toBeNull();
    }
  );

  it('不提交 MIME 伪装文件、不支持文件和超限图片', async () => {
    await expect(
      uploadArticleImage(new globalThis.File(['plain'], 'fake.jpg', { type: 'image/jpeg' }))
    ).rejects.toThrow('JPG');
    await expect(uploadArticleImage(new globalThis.File([], 'empty.png', { type: 'image/png' }))).rejects.toThrow();
    const image = new globalThis.File([new Uint8Array(30 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' });
    await expect(uploadArticleImage(image)).rejects.toThrow('30 MiB');
    expect(api.fetchArticleImageUpload).not.toHaveBeenCalled();
  });

  it('正文接受无 MIME 的 GIF，封面拒绝 GIF 并使用独立的封面接口', async () => {
    const gif = new File(['GIF89a'], 'animated.gif');
    api.fetchArticleImageUpload.mockResolvedValueOnce({ data: upload, error: null });
    api.fetchArticleImageUploadCover.mockResolvedValueOnce({ data: upload, error: null });

    await expect(uploadArticleImage(gif)).resolves.toEqual(upload);
    expect(api.fetchArticleImageUpload).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ type: 'image/gif' }));
    await expect(uploadArticleCoverImage(gif)).rejects.toThrow('不支持 GIF');
    expect(api.fetchArticleImageUploadCover).not.toHaveBeenCalled();
    const cover = png();
    await expect(uploadArticleCoverImage(cover)).resolves.toEqual(upload);
    expect(api.fetchArticleImageUploadCover).toHaveBeenCalledExactlyOnceWith(cover);
  });

  it('网络或无效的图片响应不会被当作上传成功', async () => {
    for (const data of [
      { ...upload, url: 'blob:temporary' },
      { ...upload, width: 0 },
      { ...upload, height: 1.5 }
    ]) {
      api.fetchArticleImageUpload.mockResolvedValueOnce({ data, error: null });
      await expect(uploadArticleImage(png())).rejects.toThrow('无效');
    }
    api.fetchArticleImageUpload.mockResolvedValueOnce({ data: null, error: new Error('网络中断') });
    await expect(uploadArticleImage(png())).rejects.toThrow('上传失败');
  });

  it('预览保留文章排版和已上传图片，过滤事件、活动内容、危险协议及外部图片', () => {
    const input = `<h2 style="text-align:center;position:fixed" id="attack">标题</h2>
      <p onclick="attack()"><strong>加粗</strong><a href="javascript:alert(1)">危险链接</a></p>
      <script>attack()</script><svg><title>svg</title></svg><iframe src="https://example.com"></iframe>
      <figure class="image evil"><img src="${upload.url}" srcset="https://example.com/a.png 2x" onerror="attack()"></figure>
      <img src="https://example.com/a.png"><img src="data:image/png;base64,aa"><img src="blob:pending">`;
    const result = analyzeArticleHtml(input, allowedImages);
    expect(result.html).toContain('<h2 style="text-align: center">');
    expect(result.html).toContain('<strong>加粗</strong>');
    expect(result.html).toContain(`<img src="${upload.url}">`);
    expect(result.html).not.toMatch(
      /onclick|onerror|attack|javascript:|<script|<svg|<iframe|srcset=|class="image evil"|example.com\/a.png|base64|blob:/
    );
    expect(result.hasInvalidImage).toBe(true);
  });

  it('草稿允许空字段，提交审核需要类别、封面、标题和可见文本，不接受仅图片或不可见字符', () => {
    const empty = { ...form, title: '', summary: '', coverUrl: null, categoryId: null, bodyHtml: '' };
    expect(getDraftValidationIssue(empty, analyzeArticleHtml('', allowedImages))).toBeNull();
    for (const incomplete of [
      { ...form, title: '  ' },
      { ...form, categoryId: null },
      { ...form, coverUrl: null }
    ]) {
      expect(getSubmitRequiredIssue(incomplete, analyzeArticleHtml(incomplete.bodyHtml, allowedImages))).not.toBeNull();
    }
    const invisible = `<p>&nbsp;\u200B<br/></p><p style="display:none">隐藏</p><p hidden>隐藏</p><img src="${upload.url}" alt="图片不算正文"/>`;
    expect(
      getSubmitRequiredIssue({ ...form, bodyHtml: invisible }, analyzeArticleHtml(invisible, allowedImages))
    ).toContain('正文');
    expect(getSubmitRequiredIssue(form, analyzeArticleHtml(form.bodyHtml, allowedImages))).toBeNull();
  });

  it('按字符限制标题与摘要、按 UTF-8 体积限制 HTML，拒绝上传占位和外部图片', () => {
    expect(
      getDraftValidationIssue(
        { ...form, title: '🙂'.repeat(40), summary: '中'.repeat(100) },
        analyzeArticleHtml(form.bodyHtml, allowedImages)
      )
    ).toBeNull();
    expect(
      getDraftValidationIssue({ ...form, title: '🙂'.repeat(41) }, analyzeArticleHtml(form.bodyHtml, allowedImages))
    ).toContain('40');
    expect(
      getDraftValidationIssue({ ...form, summary: '中'.repeat(101) }, analyzeArticleHtml(form.bodyHtml, allowedImages))
    ).toContain('100');
    const oversized = `<p>${'中'.repeat(350_000)}</p>`;
    expect(
      getDraftValidationIssue({ ...form, bodyHtml: oversized }, analyzeArticleHtml(oversized, allowedImages))
    ).toContain('1 MiB');
    for (const image of [
      '<figure class="image"><img></figure>',
      '<img src="blob:uploading">',
      '<img src="https://external.example/a.jpg">'
    ]) {
      expect(getDraftValidationIssue({ ...form, bodyHtml: image }, analyzeArticleHtml(image, allowedImages))).toContain(
        '图片'
      );
    }
  });
  it('按服务端保留安全排版标记，外链新窗口没有 opener', () => {
    const input = `<figure class="image evil"><img src="${upload.url}" width="800" height="-1"/></figure>
      <figure class="table"><table><tbody><tr><td colspan="2" span="3">单元格</td></tr></tbody></table></figure>
      <ol start="3"><li data-list-item-id="item-1" data-other="drop">列表项</li></ol>
      <a href="https://example.test/" target="_blank" rel="opener">链接</a><a href="//example.test">未指定协议</a>`;
    const result = analyzeArticleHtml(input, allowedImages);
    expect(result.html).toContain('<figure class="image">');
    expect(result.html).toContain('<figure class="table">');
    expect(result.html).toContain('width="800"');
    expect(result.html).not.toContain('height="-1"');
    expect(result.html).toContain('colspan="2"');
    expect(result.html).toContain('span="3"');
    expect(result.html).toContain('start="3"');
    expect(result.html).toContain('data-list-item-id="item-1"');
    expect(result.html).not.toContain('data-other');
    expect(result.html).toContain('target="_blank" rel="noopener noreferrer"');
    expect(result.html).not.toContain('href="//example.test"');
  });

  it('只认可完整上传地址，不接收相对路径、查询串、片段或凭据', async () => {
    for (const url of [
      '/images/article/a.png',
      'https://test.local/images/',
      'https://test.local/images-other/a.png',
      'https://test.local/assets/a.png',
      `${upload.url}?x=1`,
      `${upload.url}#frag`,
      'https://user@test.local/images/article/a.jpg'
    ]) {
      api.fetchArticleImageUpload.mockResolvedValueOnce({ data: { ...upload, url }, error: null });
      await expect(uploadArticleImage(png())).rejects.toThrow('无效');
    }
  });

  it('运行时配置不承担上传或编辑器事件，副作用只由资源 hook 管理', () => {
    const configPath = fileURLToPath(
      new URL('../../../../../src/views/operation-management/article-edit/config/article-editor.ts', import.meta.url)
    );
    const code = readFileSync(configPath, 'utf8');
    expect(code).not.toContain('createArticleEditorImages');
    expect(code).not.toContain('interface EditorImageActions');
    const utils = fileURLToPath(
      new URL('../../../../../src/views/operation-management/article-edit/utils/', import.meta.url)
    );
    for (const name of readdirSync(utils)) {
      expect(readFileSync(`${utils}/${name}`, 'utf8')).not.toContain("from '@/service/api'");
    }
  });
});
