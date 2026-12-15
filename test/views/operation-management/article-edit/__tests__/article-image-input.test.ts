// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClassicEditor, FileDialogButtonView } from 'ckeditor5';
import { createArticleEditorConfig } from '@/views/operation-management/article-edit/config/article-editor';
import { useArticleEditorImages } from '@/views/operation-management/article-edit/hooks/use-article-editor-images';

const { fetchArticleImageUpload } = vi.hoisted(() => ({ fetchArticleImageUpload: vi.fn() }));
vi.mock('@/service/api', () => ({ fetchArticleImageUpload }));

const gif = () => new File(['GIF89a'], 'animated.gif');

async function createEditor(reportError = vi.fn()) {
  const uploadImages = useArticleEditorImages({
    beginUpload: () => () => {},
    rememberImage: vi.fn(),
    isStoredImage: () => false,
    reportError
  });
  const config = createArticleEditorConfig([uploadImages]);
  return ClassicEditor.create({
    ...config,
    toolbar: { items: Array.isArray(config.toolbar) ? config.toolbar : [], shouldNotGroupWhenFull: true }
  });
}

describe('正文图片输入', () => {
  beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('工具栏选择器提供 MIME 和扩展名，并将空 MIME 文件交给上传适配器', async () => {
    const editor = await createEditor();
    fetchArticleImageUpload.mockResolvedValueOnce({
      data: { url: 'https://test.local/images/gif.gif', width: 1, height: 1 },
      error: null
    });
    try {
      expect(editor.config.get('image.upload.types')).toEqual(['jpeg', 'png', 'webp', 'avif', 'tiff', 'gif']);
      const picker = editor.ui.view.toolbar.items.find(item => item instanceof FileDialogButtonView);
      if (!(picker instanceof FileDialogButtonView)) throw new Error('缺少图片选择器');
      expect(picker.acceptedType).toContain('image/tiff,.tif,.tiff');
      picker.fire('done', [gif()]);
      await vi.waitFor(() =>
        expect(fetchArticleImageUpload).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/gif' }))
      );
      await vi.waitFor(() => expect(editor.getData()).toContain('https://test.local/images/gif.gif'));
    } finally {
      await editor.destroy();
      fetchArticleImageUpload.mockReset();
    }
  });

  it('富文本粘贴继续过滤外部和内嵌图片，不触发上传', async () => {
    const report = vi.fn();
    const editor = await createEditor(report);
    vi.spyOn(editor.editing.view, 'scrollToTheSelection').mockImplementation(() => undefined);
    try {
      const html = '<p>保留文字</p><img src="data:image/gif;base64,R0lGODlh">';
      editor.editing.view.document.fire('clipboardInput', {
        method: 'paste',
        content: html,
        dataTransfer: { types: ['Files', 'text/html'], files: [gif()], getData: () => html }
      });
      expect(editor.getData()).toBe('<p>保留文字</p>');
      expect(fetchArticleImageUpload).not.toHaveBeenCalled();
      expect(report).toHaveBeenCalledWith(expect.stringContaining('已移除'));
    } finally {
      await editor.destroy();
    }
  });

  it('无 HTML 的剪贴板文件可上传，超限时不交给编辑器读取', async () => {
    const report = vi.fn();
    const editor = await createEditor(report);
    try {
      const execute = vi.spyOn(editor, 'execute').mockImplementation(() => undefined);
      const oversized = gif();
      Object.defineProperty(oversized, 'size', { value: 30 * 1024 * 1024 + 1 });
      const file = gif();
      editor.editing.view.document.fire('clipboardInput', {
        method: 'paste',
        content: '',
        dataTransfer: { types: ['Files'], files: [file, oversized], getData: () => '' }
      });
      expect(execute).toHaveBeenCalledWith('uploadImage', { file: [file] });
      expect(report).toHaveBeenCalledWith(expect.stringContaining('30 MiB'));
    } finally {
      await editor.destroy();
    }
  });
});
