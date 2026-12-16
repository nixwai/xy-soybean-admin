import { onScopeDispose, ref, shallowRef } from 'vue';
import type { ClassicEditor } from 'ckeditor5';
import { createArticleEditorConfig } from '../config/article-editor';
import { useArticleDraftStore } from '../store/article-draft-store';
import { useArticleEditorImages } from './use-article-editor-images';

/** 维护正文编辑器实例及当前上传会话，不让旧实例修改新草稿。 */
export function useArticleEditor() {
  const store = useArticleDraftStore();
  const session = store.session;
  const errorText = ref<string | null>(null);
  const failed = ref(false);
  const editorKey = ref(0);
  const editor = shallowRef<ClassicEditor | null>(null);
  /** 仅用于初始化或重开的正文快照，输入时不回灌编辑器。 */
  const initialData = ref(store.body.html);
  const isCurrent = () => store.session === session;
  const config = createArticleEditorConfig([
    useArticleEditorImages({
      beginUpload: () => {
        if (!isCurrent()) return () => {};
        errorText.value = null;
        return store.beginUpload();
      },
      rememberImage: url => {
        if (isCurrent()) store.rememberImage(url, session);
      },
      isStoredImage: url => isCurrent() && store.uploadedImages.has(url),
      reportError: message => {
        if (isCurrent()) errorText.value = message;
      }
    })
  ]);

  function bindEditor(instance: ClassicEditor) {
    if (!isCurrent()) return;
    editor.value = instance;
    failed.value = false;

    // 工具栏由页面样式吸顶，避免编辑器聚焦时将它固定到页头背后。
    const { stickyPanel } = instance.ui.view;
    stickyPanel.unbind('isActive');
    stickyPanel.isActive = false;

    instance.editing.view.change(writer => {
      const root = instance.editing.view.document.getRoot();
      if (root) writer.setAttribute('aria-label', '文章正文', root);
    });
    instance.model.document.on('change:data', () => {
      if (isCurrent() && editor.value === instance) store.setForm({ bodyHtml: instance.getData() });
    });
  }

  function reportFailure() {
    if (!isCurrent()) return;
    editor.value = null;
    failed.value = true;
    errorText.value = '正文编辑器暂时无法使用，请重新打开编辑器。';
  }

  /** 以当前正文的净化快照重建故障的编辑器。 */
  function restart() {
    if (!isCurrent()) return;
    editor.value = null;
    initialData.value = store.body.html;
    errorText.value = null;
    failed.value = false;
    editorKey.value += 1;
  }

  onScopeDispose(() => {
    editor.value = null;
  });
  return { config, errorText, failed, editorKey, initialData, bindEditor, reportFailure, restart };
}
