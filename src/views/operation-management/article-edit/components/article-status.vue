<script setup lang="ts">
import { computed } from 'vue';
import { NTag, NText } from 'naive-ui';
import { useArticleDraftStore } from '../store/article-draft-store';

const props = defineProps<{ autosavePaused: boolean }>();
const store = useArticleDraftStore();
const formatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});
const lastSave = computed(() => {
  const updatedAt = store.draft?.updatedAt;
  if (!updatedAt) return null;
  const date = new Date(updatedAt);
  return Number.isNaN(date.getTime()) ? null : formatter.format(date);
});
/** 优先展示正在执行的操作，其次提示需要处理的保存或提交状态。 */
const state = computed(() => {
  if (store.isSubmitting) return { label: '提交处理中', type: 'info' as const };
  if (store.isSaving) return { label: '保存中…', type: 'info' as const };
  if (store.saveIssue) return { label: store.hasDraftConflict ? '草稿修订冲突' : '保存失败', type: 'error' as const };
  if (store.submitStage === 'conflict') return { label: '文章版本冲突', type: 'warning' as const };
  if (store.submitStage === 'uncertain') return { label: '提交结果待确认', type: 'warning' as const };
  if (store.submitStage === 'submitted') return { label: '已提交审核', type: 'success' as const };
  if (store.hasPendingUpload) return { label: '图片上传中', type: 'info' as const };
  if (store.isDirty) return { label: '有未保存修改', type: 'warning' as const };
  return { label: '已保存', type: 'success' as const };
});
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-9px gap-y-4px" role="status" aria-live="polite">
    <NTag :type="state.type" :bordered="false" size="small" round>{{ state.label }}</NTag>
    <NText v-if="lastSave" depth="3" class="text-12px">上次保存：{{ lastSave }}</NText>
    <NText depth="3" class="text-12px">{{ props.autosavePaused ? '自动保存已暂停' : '每 30 秒检查并自动保存' }}</NText>
  </div>
</template>
