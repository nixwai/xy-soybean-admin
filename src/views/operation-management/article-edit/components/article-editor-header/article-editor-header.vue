<script setup lang="ts">
import { ARTICLE_EDIT_PERMISSIONS, ARTICLE_PUBLISH_PERMISSIONS } from '../../config/article-permissions';
import ArticleStatus from '../article-status/article-status.vue';

const props = defineProps<{
  hasDraft: boolean;
  autosavePaused: boolean;
  backDisabled: boolean;
  saveDisabled: boolean;
  saving: boolean;
  showPublish: boolean;
  publishDisabled: boolean;
  publishing: boolean;
}>();

const emit = defineEmits<{ back: []; save: []; publish: [] }>();
</script>

<template>
  <div class="mb-16px flex flex-wrap items-center justify-between gap-x-20px gap-y-12px">
    <div class="min-w-0">
      <h1 class="mb-6px text-22px font-650">编辑文章</h1>
      <ArticleStatus v-if="props.hasDraft" :working="props.publishing" :autosave-paused="props.autosavePaused" />
    </div>
    <div class="flex flex-shrink-0 flex-wrap items-center gap-8px">
      <NButton :disabled="props.backDisabled" @click="emit('back')">返回文章列表</NButton>
      <NButton
        v-show="props.hasDraft"
        v-permission.all="ARTICLE_EDIT_PERMISSIONS"
        :loading="props.saving"
        :disabled="props.saveDisabled"
        @click="emit('save')"
      >
        保存草稿
      </NButton>
      <NButton
        v-show="props.hasDraft && props.showPublish"
        v-permission.all="ARTICLE_PUBLISH_PERMISSIONS"
        type="primary"
        :disabled="props.publishDisabled"
        :loading="props.publishing"
        @click="emit('publish')"
      >
        发布文章
      </NButton>
    </div>
  </div>
</template>
