<script setup lang="ts">
import { computed } from 'vue';
import { NAlert } from 'naive-ui';
import { ARTICLE_EDIT_PERMISSIONS } from '../../config/article-permissions';

const props = defineProps<{
  show: boolean;
  saving: boolean;
  canSave: boolean;
  issue: string | null;
  publishUncertain: boolean;
}>();
const emit = defineEmits<{ save: []; discard: []; cancel: [] }>();
const title = computed(() => (props.publishUncertain ? '发布结果尚未确认，仍要离开？' : '离开文章编辑？'));
</script>

<template>
  <NModal
    :show="props.show"
    preset="dialog"
    :title="title"
    :mask-closable="false"
    :close-on-esc="!props.saving"
    :closable="!props.saving"
    @update:show="!$event && emit('cancel')"
  >
    <div v-if="props.publishUncertain">离开后将无法在本页重试这次发布。你可以先留下并重试原发布请求。</div>
    <div v-else>可以保存草稿后再离开。放弃只丢弃本页未保存的修改，不会删除已保存的草稿。</div>
    <NAlert v-if="props.issue && !props.publishUncertain" type="warning" class="mt-12px" :show-icon="false">
      {{ props.issue }}
    </NAlert>
    <template #action>
      <NButton :disabled="props.saving" @click="emit('cancel')">继续编辑</NButton>
      <NButton :disabled="props.saving" @click="emit('discard')">
        {{ props.publishUncertain ? '仍然离开' : '放弃未保存修改' }}
      </NButton>
      <NButton
        v-show="!props.publishUncertain"
        v-permission.all="ARTICLE_EDIT_PERMISSIONS"
        type="primary"
        :loading="props.saving"
        :disabled="!props.canSave"
        @click="emit('save')"
      >
        保存并离开
      </NButton>
    </template>
  </NModal>
</template>
