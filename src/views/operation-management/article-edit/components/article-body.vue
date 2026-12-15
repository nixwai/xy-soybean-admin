<script setup lang="ts">
import { NText } from 'naive-ui';
import { Ckeditor } from '@ckeditor/ckeditor5-vue';
import { ClassicEditor } from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import { IMAGE_UPLOAD_MAX_MIB, IMAGE_UPLOAD_TYPES } from '@/constants/image-upload';
import { useArticleDraftStore } from '../store/article-draft-store';
import { useArticleEditor } from '../hooks/use-article-editor';

const props = defineProps<{ disabled: boolean }>();
const store = useArticleDraftStore();
const { config, errorText, failed, editorKey, initialData, bindEditor, reportFailure, restart } = useArticleEditor();
</script>

<template>
  <div class="article-body-card">
    <Ckeditor
      :key="editorKey"
      :editor="ClassicEditor"
      :config="config"
      :model-value="initialData"
      :disabled="props.disabled"
      disable-two-way-data-binding
      @ready="bindEditor"
      @error="reportFailure"
    />
    <div class="mt-10px flex flex-wrap items-center justify-between gap-6px">
      <NText depth="3" class="text-12px">{{ store.body.visibleCharacters }} 字</NText>
      <NText depth="3" class="text-12px">
        可选择、粘贴或拖入 {{ IMAGE_UPLOAD_TYPES.label }} 图片，单张不超过 {{ IMAGE_UPLOAD_MAX_MIB }} MiB
      </NText>
    </div>
    <div v-if="errorText" class="mt-10px flex items-center gap-12px" role="status">
      <NText type="error">{{ errorText }}</NText>
      <NButton v-if="failed" text :disabled="props.disabled" @click="restart">重试编辑器</NButton>
    </div>
  </div>
</template>

<style scoped>
.article-body-card {
  /* 滚动到底时，内容卡片正好占满吸顶页头以下的剩余空间。 */
  display: flex;
  flex-direction: column;
  min-height: 420px;
  height: calc(
    100dvh - var(--soy-header-height, 0px) - var(--soy-tab-height, 0px) - var(--article-editor-header-height, 0px) -
      28px
  );
}

.article-body-card :deep(.n-card-content) {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
}

.article-body-card :deep(.ck-editor__top) {
  position: sticky;
  z-index: 2;
  top: calc(var(--soy-content-sticky-top, 0px) + var(--article-editor-header-height, 0px));
}

.article-body-card :deep(.ck.ck-editor) {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
}

.article-body-card :deep(.ck-editor__main) {
  flex: 1;
  min-height: 0;
}

.article-body-card :deep(.ck-editor__editable_inline) {
  height: 100%;
  overflow-y: auto;
  overflow-wrap: anywhere;
}

.article-body-card :deep(.ck-content figure.image) {
  width: 100%;
  max-width: 380px;
  margin-inline: 0 auto;
}

.article-body-card :deep(.ck-content figure.image > img) {
  width: 100%;
  height: auto;
}

.article-body-card :deep(.ck-content :is(h1, h2, h3, h4)) {
  font-weight: 600;
}

.article-body-card :deep(.ck-content h1) {
  font-size: 1.75em;
}

.article-body-card :deep(.ck-content h2) {
  font-size: 1.5em;
}

.article-body-card :deep(.ck-content h3) {
  font-size: 1.25em;
}

.article-body-card :deep(.ck-content h4) {
  font-size: 1.125em;
}

.article-body-card :deep(.ck-content ol),
.article-body-card :deep(.ck-content ul) {
  padding-inline-start: 1.6em;
}

.article-body-card :deep(.ck-content ol) {
  list-style: decimal;
}

.article-body-card :deep(.ck-content ul) {
  list-style: disc;
}
</style>
