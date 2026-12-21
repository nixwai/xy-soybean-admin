<script setup lang="ts">
import { ref, watch } from 'vue';
import { NButton, NInput, NModal } from 'naive-ui';

const props = defineProps<{
  show: boolean;
  busy: boolean;
  item: Api.Article.ReviewItem | null;
}>();
const emit = defineEmits<{ confirm: [reason: string | undefined]; cancel: [] }>();
const reason = ref('');

watch(
  () => props.show,
  visible => {
    if (visible) reason.value = '';
  }
);

function confirm() {
  if (props.busy) return;
  const value = reason.value.trim();
  emit('confirm', value || undefined);
}
</script>

<template>
  <NModal
    :show="props.show"
    preset="dialog"
    type="warning"
    title="确认驳回？"
    :mask-closable="false"
    :close-on-esc="!props.busy"
    :closable="!props.busy"
    @update:show="!$event && emit('cancel')"
  >
    <p v-if="props.item">
      将驳回文章「{{ props.item.title }}」的 v{{ props.item.version }} 审核版本，并为提交人恢复可编辑草稿。
    </p>
    <NInput
      v-model:value="reason"
      class="mt-12px"
      type="textarea"
      :rows="4"
      :maxlength="500"
      show-count
      :input-props="{ 'aria-label': '驳回原因' }"
      placeholder="可选，填写后提交人会在草稿编辑页看到"
    />
    <template #action>
      <NButton :disabled="props.busy" @click="emit('cancel')">取消</NButton>
      <NButton type="warning" :loading="props.busy" :disabled="props.busy" @click="confirm">确认驳回</NButton>
    </template>
  </NModal>
</template>
