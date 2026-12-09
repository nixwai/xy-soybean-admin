import { ClipboardPipeline, FileRepository, ViewUpcastWriter } from 'ckeditor5';
import type { Editor } from 'ckeditor5';
import type { ArticleEditorImageActions } from '@/views/operation-management/article-edit/typings';
import { createArticleImageAdapter } from './use-article-image-adapter';

function installClipboardImageFilter(
  editor: Editor,
  { isStoredImage, reportError }: Pick<ArticleEditorImageActions, 'isStoredImage' | 'reportError'>
) {
  editor.plugins.get(ClipboardPipeline).on(
    'inputTransformation',
    (_event, data) => {
      const { view } = editor.editing;
      const writer = new ViewUpcastWriter(view.document);
      const images = [...view.createRangeIn(data.content)]
        .map(({ item }) => item)
        .filter(item => item.is('element', 'img'));
      let stripped = false;
      for (const image of images) {
        if (!image.is('element')) continue;
        const src = image.getAttribute('src');
        writer.removeAttribute('srcset', image);
        if (!src || !isStoredImage(src)) {
          writer.remove(image);
          stripped = true;
        }
      }
      if (stripped) reportError('已移除外部或内嵌图片，请通过工具栏上传本地图片文件。');
    },
    { priority: 'high' }
  );
}

/** 对正文图片启用真实上传，并移除未登记的粘贴图片。 */
export function useArticleEditorImages({
  beginUpload,
  rememberImage,
  isStoredImage,
  reportError
}: ArticleEditorImageActions) {
  return function articleImageUpload(editor: Editor) {
    const repository = editor.plugins.get(FileRepository);
    const adapters = new Map<string, ReturnType<typeof createArticleImageAdapter>>();
    repository.createUploadAdapter = loader => {
      const adapter = createArticleImageAdapter(loader.file, {
        begin: beginUpload,
        remember: rememberImage,
        report: reportError
      });
      adapters.set(loader.id, adapter);
      return adapter;
    };
    repository.loaders.on('remove', (_event, loader) => {
      adapters.get(loader.id)?.abort?.();
      adapters.delete(loader.id);
    });
    editor.on('destroy', () => {
      adapters.forEach(adapter => adapter.abort?.());
      adapters.clear();
    });

    installClipboardImageFilter(editor, { isStoredImage, reportError });
  };
}
