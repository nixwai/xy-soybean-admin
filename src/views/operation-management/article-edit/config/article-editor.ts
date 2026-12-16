import {
  Alignment,
  BlockQuote,
  Bold,
  Essentials,
  Heading,
  Image,
  ImageUpload,
  Italic,
  Link,
  List,
  Paragraph,
  Table,
  TableToolbar,
  Underline
} from 'ckeditor5';
import type { EditorConfig } from 'ckeditor5';
import zhCn from 'ckeditor5/translations/zh-cn.js';
import { IMAGE_UPLOAD_TYPES } from '@/constants/image-upload';

const articleEditorPlugins: NonNullable<EditorConfig['plugins']> = [
  Essentials,
  Paragraph,
  Heading,
  Bold,
  Italic,
  Underline,
  List,
  BlockQuote,
  Alignment,
  Link,
  Table,
  TableToolbar,
  Image,
  ImageUpload
];

const articleEditorToolbar = [
  'heading',
  '|',
  'bold',
  'italic',
  'underline',
  '|',
  'bulletedList',
  'numberedList',
  'blockQuote',
  'alignment',
  '|',
  'link',
  'insertTable',
  'uploadArticleImage',
  '|',
  'undo',
  'redo'
] satisfies NonNullable<EditorConfig['toolbar']>;

/** 配置文章正文的免费编辑能力、工具栏和扩展。 */
export function createArticleEditorConfig(extraPlugins: EditorConfig['extraPlugins']): EditorConfig {
  return {
    licenseKey: 'GPL',
    language: 'zh-cn',
    translations: [zhCn],
    root: { placeholder: '请输入文章正文' },
    plugins: [...articleEditorPlugins],
    extraPlugins,
    toolbar: [...articleEditorToolbar],
    heading: {
      options: [
        { model: 'paragraph', title: '正文', class: 'ck-heading_paragraph' },
        { model: 'heading1', view: 'h1', title: '标题 1', class: 'ck-heading_heading1' },
        { model: 'heading2', view: 'h2', title: '标题 2', class: 'ck-heading_heading2' },
        { model: 'heading3', view: 'h3', title: '标题 3', class: 'ck-heading_heading3' },
        { model: 'heading4', view: 'h4', title: '标题 4', class: 'ck-heading_heading4' }
      ]
    },
    alignment: { options: ['left', 'center', 'right', 'justify'] },
    link: {
      defaultProtocol: 'https://',
      allowedProtocols: ['http', 'https', 'mailto', 'tel'],
      addTargetToExternalLinks: true
    },
    table: { contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells'] },
    image: { upload: { types: [...IMAGE_UPLOAD_TYPES.editorTypes] } }
  };
}
