// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { ClassicEditor } from 'ckeditor5';
import { createArticleEditorConfig } from '@/views/operation-management/article-edit/config/article-editor';
import { analyzeArticleHtml } from '@/views/operation-management/article-edit/utils/article-html';

describe('文章正文标题', () => {
  it('标题 1 输出 h1，并与已有标题层级一起保留在正文和预览中', async () => {
    const existingHeadings = '<h2>二级</h2><h3>三级</h3><h4>四级</h4>';
    const expected = `<h1>一级</h1>${existingHeadings}`;
    const editor = await ClassicEditor.create({
      ...createArticleEditorConfig([]),
      root: { initialData: `<p>一级</p>${existingHeadings}` },
      toolbar: { items: [], shouldNotGroupWhenFull: true }
    });

    try {
      editor.model.change(writer => {
        writer.setSelection(editor.model.document.getRoot()!.getChild(0)!, 0);
      });
      editor.execute('heading', { value: 'heading1' });

      const body = analyzeArticleHtml(editor.getData(), new Set());
      expect(body.html).toBe(expected);
      editor.setData(body.html);
      expect(editor.getData()).toBe(expected);
    } finally {
      await editor.destroy();
    }
  });
});
