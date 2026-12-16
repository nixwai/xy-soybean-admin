import { FileDialogButtonView, IconImageUpload, isHtmlInDataTransfer } from 'ckeditor5';
import type { Editor, ViewRange } from 'ckeditor5';
import { IMAGE_UPLOAD_TYPES } from '@/constants/image-upload';
import { getImageUploadSizeIssue } from '@/utils/image-upload';

/** 将工具栏选择、粘贴和拖入的本地文件交给同一个正文上传命令。 */
export function installArticleEditorImageInput(editor: Editor, reportError: (message: string) => void) {
  function uploadFiles(files: Iterable<File>, targetRanges?: readonly ViewRange[] | null) {
    const images = Array.from(files).filter(file => {
      const issue = getImageUploadSizeIssue(file);
      if (issue) reportError(`${file.name}：${issue}`);
      return !issue;
    });
    if (!images.length) return;
    editor.model.change(writer => {
      if (targetRanges) writer.setSelection(targetRanges.map(range => editor.editing.mapper.toModelRange(range)));
      editor.execute('uploadImage', { file: images });
    });
  }

  // 编辑器内置选择器会丢弃没有 MIME 的文件；交由适配器根据文件内容识别。
  editor.ui.componentFactory.add('uploadArticleImage', locale => {
    const picker = new FileDialogButtonView(locale);
    picker.set({
      acceptedType: IMAGE_UPLOAD_TYPES.accept,
      allowMultipleFiles: true,
      label: '上传本地图片',
      icon: IconImageUpload,
      tooltip: true
    });
    picker.bind('isEnabled').to(editor.commands.get('uploadImage')!);
    picker.on('done', (_event, files) => {
      uploadFiles(files);
      editor.editing.view.focus();
    });
    return picker;
  });

  editor.editing.view.document.on(
    'clipboardInput',
    (event, data) => {
      const { dataTransfer, targetRanges } = data;
      // 富文本粘贴仍走既有的内容过滤，不把外部 HTML 图片变成上传任务。
      if (
        !dataTransfer.files.length ||
        isHtmlInDataTransfer(dataTransfer) ||
        !editor.commands.get('uploadImage')?.isEnabled
      )
        return;
      event.stop();
      uploadFiles(dataTransfer.files, targetRanges);
    },
    { priority: 'high' }
  );
}
