<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NInput, NModal } from 'naive-ui';
import { useArticleDraftStore } from '../../store/article-draft-store';

const props = defineProps<{
  show: boolean;
  busy: boolean;
  message: string | null;
  disabled?: boolean;
}>();
const emit = defineEmits<{ reload: []; cancel: [] }>();
const store = useArticleDraftStore();
const showCopy = ref(false);
const copyMessage = ref('');
const localCopy = computed(() => JSON.stringify(store.form, null, 2));

watch(
  () => props.show,
  visible => {
    if (!visible) return;
    showCopy.value = false;
    copyMessage.value = '';
  }
);

async function copy() {
  showCopy.value = true;
  try {
    await navigator.clipboard.writeText(localCopy.value);
    copyMessage.value = '已复制本页内容。';
  } catch {
    copyMessage.value = '无法自动复制，可以选中上方文本后手动复制。';
  }
}
</script>

<template>
  <NModal
    :show="props.show"
    preset="dialog"
    type="warning"
    title="文章版本已更新"
    :mask-closable="false"
    :close-on-esc="!props.busy"
    :closable="!props.busy"
    @update:show="!$event && emit('cancel')"
  >
    <p>{{ props.message || '文章当前版本已更新，本次提交审核未生效。' }}</p>
    <p class="mt-8px text-13px opacity-70">提交审核不会覆盖线上版本。请先复制本页内容，再加载最新版本并重新编辑。</p>
    <NInput
      v-if="showCopy"
      class="mt-10px"
      :value="localCopy"
      type="textarea"
      :rows="8"
      readonly
      :input-props="{ 'aria-label': '本页内容副本' }"
    />
    <p v-if="copyMessage" class="mt-8px" role="status">{{ copyMessage }}</p>
    <template #action>
      <NButton :disabled="props.busy" @click="emit('cancel')">继续编辑</NButton>
      <NButton :disabled="props.busy" @click="copy">复制本页内容</NButton>
      <NButton type="warning" :loading="props.busy" :disabled="props.disabled || props.busy" @click="emit('reload')">
        加载最新版本
      </NButton>
    </template>
  </NModal>
</template>
