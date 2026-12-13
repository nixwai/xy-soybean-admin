<script setup lang="ts">
import { NText } from 'naive-ui';
import { Ckeditor } from '@ckeditor/ckeditor5-vue';
import { ClassicEditor } from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import { useArticleDraftStore } from '../store/article-draft-store';
import { useArticleEditor } from '../hooks/use-article-editor';

const props = defineProps<{ disabled: boolean }>();
const store = useArticleDraftStore();
const { config, errorText, failed, editorKey, initialData, bindEditor, reportFailure, restart } = useArticleEditor();
</script>

<template>
  <NCard title="文章内容" size="medium" :segmented="{ content: true }" class="article-body-card">
    <template #header-extra><NText depth="3" class="text-12px">正文 HTML 最大 1 MiB</NText></template>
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
      <NText depth="3" class="text-12px">使用工具栏或拖入文件上传正文图片</NText>
    </div>
    <div v-if="errorText" class="mt-10px flex items-center gap-12px" role="status">
      <NText type="error">{{ errorText }}</NText>
      <NButton v-if="failed" text :disabled="props.disabled" @click="restart">重试编辑器</NButton>
    </div>
  </NCard>
</template>

<style scoped>
.article-body-card :deep(.ck-editor__editable_inline) {
  min-height: 304px;
  overflow-wrap: anywhere;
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
