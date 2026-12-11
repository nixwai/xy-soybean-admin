<script setup lang="ts">
import { ref } from 'vue';
import { ARTICLE_PUBLISH_PERMISSIONS } from '../../config/article-permissions';

const props = defineProps<{ disabled: boolean; issue: string | null }>();
const emit = defineEmits<{ confirm: [] }>();
const show = ref(false);

/** 打开本次发布确认，不触发保存或发布请求。 */
function open() {
  if (!props.disabled) show.value = true;
}

function handleConfirm() {
  if (props.disabled || props.issue) return;
  show.value = false;
  emit('confirm');
}

defineExpose({ open });
</script>

<template>
  <NModal v-model:show="show" preset="dialog" title="确认发布文章？" :mask-closable="false">
    <p v-if="props.issue">{{ props.issue }}</p>
    <p v-else>将先保存本页修改，再把草稿发布为文章的最新版本。</p>
    <template #action>
      <NButton @click="show = false">再检查一下</NButton>
      <NButton
        v-permission.all="ARTICLE_PUBLISH_PERMISSIONS"
        type="primary"
        :disabled="props.disabled || Boolean(props.issue)"
        @click="handleConfirm"
      >
        确认发布
      </NButton>
    </template>
  </NModal>
</template>
