<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { NButton, NModal } from 'naive-ui';

const show = ref(false);
let finish: ((choice: boolean | null) => void) | null = null;

/** 明确选择替换、继续原草稿，或取消此次进入。 */
function confirm() {
  finish?.(null);
  show.value = true;
  return new Promise<boolean | null>(resolve => {
    finish = resolve;
  });
}

function choose(choice: boolean | null) {
  show.value = false;
  const resolve = finish;
  finish = null;
  resolve?.(choice);
}

onBeforeUnmount(() => choose(null));
defineExpose({ confirm });
</script>

<template>
  <NModal
    :show="show"
    preset="dialog"
    type="warning"
    title="这篇文章已有草稿"
    :mask-closable="false"
    @update:show="!$event && choose(null)"
  >
    使用选中的历史版本将替换当前草稿内容，已发布版本不受影响。也可以保留并继续编辑原草稿。
    <template #action>
      <NButton @click="choose(null)">取消</NButton>
      <NButton @click="choose(false)">继续原草稿</NButton>
      <NButton type="warning" @click="choose(true)">替换草稿</NButton>
    </template>
  </NModal>
</template>
