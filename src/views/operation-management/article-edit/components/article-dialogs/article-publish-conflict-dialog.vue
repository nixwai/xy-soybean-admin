<script setup lang="ts">
import { computed } from 'vue';
import { useAuth } from '@/hooks/business/auth';
import { ARTICLE_PUBLISH_PERMISSIONS } from '../../config/article-permissions';

const props = defineProps<{
  show: boolean;
  busy: boolean;
  message: string | null;
  version: Api.Article.ArticleSummary | null;
}>();
const emit = defineEmits<{ confirm: [id: string]; refresh: []; cancel: [] }>();

const { hasAuth } = useAuth();
const canPublish = computed(() => hasAuth(ARTICLE_PUBLISH_PERMISSIONS, 'all'));
</script>

<template>
  <NModal
    :show="props.show"
    preset="dialog"
    type="warning"
    title="线上版本已更新"
    :mask-closable="false"
    :close-on-esc="!props.busy"
    :closable="!props.busy"
    @update:show="!$event && emit('cancel')"
  >
    <p>{{ props.message }}</p>
    <dl v-if="props.version" class="mt-12px grid grid-cols-[auto_1fr] gap-x-12px gap-y-5px break-all">
      <dt>标题</dt>
      <dd>{{ props.version.title }}</dd>
      <dt>版本</dt>
      <dd>V{{ props.version.version }}</dd>
      <dt>版本 ID</dt>
      <dd>{{ props.version.currentVersionId }}</dd>
      <dt>发布时间</dt>
      <dd>{{ props.version.publishedAt || '—' }}</dd>
    </dl>
    <template #action>
      <NButton :disabled="props.busy" @click="emit('cancel')">取消发布</NButton>
      <NButton
        v-show="!props.version"
        v-permission.all="ARTICLE_PUBLISH_PERMISSIONS"
        :loading="props.busy"
        :disabled="!canPublish"
        @click="emit('refresh')"
      >
        重新获取线上版本
      </NButton>
      <NButton
        v-show="props.version"
        v-permission.all="ARTICLE_PUBLISH_PERMISSIONS"
        type="warning"
        :disabled="!canPublish || props.busy"
        @click="props.version?.currentVersionId && emit('confirm', props.version.currentVersionId)"
      >
        确认基于此版本发布
      </NButton>
    </template>
  </NModal>
</template>
