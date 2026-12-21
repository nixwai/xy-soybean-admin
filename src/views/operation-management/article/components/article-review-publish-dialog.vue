<script setup lang="ts">
import { NButton, NModal } from 'naive-ui';

const props = defineProps<{
  show: boolean;
  busy: boolean;
  item: Api.Article.ReviewItem | null;
}>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <NModal
    :show="props.show"
    preset="dialog"
    type="warning"
    title="确认发布并上架？"
    :mask-closable="false"
    :close-on-esc="!props.busy"
    :closable="!props.busy"
    @update:show="!$event && emit('cancel')"
  >
    <p v-if="props.item">将发布文章「{{ props.item.title }}」的 v{{ props.item.version }} 审核版本，并立即上架。</p>
    <p v-if="props.item" class="mt-8px text-13px opacity-70">
      提交人：{{ props.item.submittedByName }}；当前线上版本：{{
        props.item.currentVersionId ? `v${props.item.currentVersion}` : '无'
      }}。
    </p>
    <template #action>
      <NButton :disabled="props.busy" @click="emit('cancel')">取消</NButton>
      <NButton type="primary" :loading="props.busy" :disabled="props.busy" @click="emit('confirm')">
        确认发布并上架
      </NButton>
    </template>
  </NModal>
</template>
