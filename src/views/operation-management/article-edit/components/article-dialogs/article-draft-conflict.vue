<script setup lang="ts">
import { computed, ref } from 'vue';
import { NAlert } from 'naive-ui';
import { ARTICLE_EDIT_PERMISSIONS } from '../../config/article-permissions';
import { useArticleDraftStore } from '../../store/article-draft-store';

const props = defineProps<{ loading: boolean; disabled: boolean }>();
const emit = defineEmits<{ reload: [] }>();
const store = useArticleDraftStore();
const showCopy = ref(false);
const showReload = ref(false);
const copyMessage = ref('');
/** 可手动取回的完整表单，不包含服务端修订信息。 */
const localCopy = computed(() => JSON.stringify(store.form, null, 2));

async function copy() {
  try {
    await navigator.clipboard.writeText(localCopy.value);
    copyMessage.value = '已复制本页内容。';
  } catch {
    copyMessage.value = '无法自动复制，可以选中文本后手动复制。';
  }
}

function reload() {
  showReload.value = false;
  emit('reload');
}
</script>

<template>
  <NAlert v-if="store.saveIssue" :type="store.saveIssue.kind === 'conflict' ? 'warning' : 'error'">
    {{ store.saveIssue.message }}
    <div v-if="store.saveIssue.kind === 'conflict'" class="mt-10px flex flex-wrap gap-8px">
      <NButton
        size="small"
        secondary
        @click="
          showCopy = true;
          copyMessage = '';
        "
      >
        保留本页内容副本
      </NButton>
      <NButton
        v-permission.all="ARTICLE_EDIT_PERMISSIONS"
        size="small"
        secondary
        type="warning"
        :loading="props.loading"
        :disabled="props.disabled"
        @click="showReload = true"
      >
        加载服务器版
      </NButton>
    </div>
  </NAlert>
  <NModal v-model:show="showCopy" preset="dialog" title="保留本页内容副本" :style="{ width: '640px' }">
    <NInput :value="localCopy" type="textarea" :rows="10" :input-props="{ 'aria-label': '本页内容副本' }" readonly />
    <p class="mt-8px" role="status">{{ copyMessage }}</p>
    <template #action>
      <NButton @click="showCopy = false">关闭</NButton>
      <NButton type="primary" @click="copy">复制内容</NButton>
    </template>
  </NModal>
  <NModal v-model:show="showReload" preset="dialog" type="warning" title="确认加载服务器版？" :mask-closable="false">
    只有加载成功后才会替换当前表单。未保存的本页修改将丢弃，请先复制需要保留的内容。
    <template #action>
      <NButton @click="showReload = false">继续留在本页</NButton>
      <NButton v-permission.all="ARTICLE_EDIT_PERMISSIONS" type="warning" @click="reload">丢弃本地修改并加载</NButton>
    </template>
  </NModal>
</template>
