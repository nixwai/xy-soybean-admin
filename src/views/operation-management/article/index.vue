<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue';
import { NButton, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { useAuth } from '@/hooks/business/auth';
import { useListActivation } from '@/hooks/common/list-activation';
import type { ArticleViewTab } from '@/views/operation-management/article/typings';
import { useArticleCategoryStore } from '@/views/operation-management/store/article-category-store';
import { useArticleDraftEntry } from './hooks/use-article-draft-entry';
import ArticleDrafts from './components/article-drafts.vue';
import ArticleHistoryDrawer from './components/article-history-drawer.vue';
import ArticleList from './components/article-list.vue';
import ArticleViewTabs from './components/article-view-tabs.vue';

const { hasAuth } = useAuth();
const categoryStore = useArticleCategoryStore();
const activeTab = ref<ArticleViewTab>('articles');
const articleHistoryDrawerRef = useTemplateRef('articleHistoryDrawerRef');
const { create, open, resume, pending, invalidate } = useArticleDraftEntry();

useListActivation(categoryStore.loadOptions);
onBeforeUnmount(categoryStore.reset);
</script>

<template>
  <NSpace vertical :size="16">
    <NSpace align="center" justify="space-between">
      <ArticleViewTabs v-model="activeTab" />
      <NButton
        v-if="hasAuth(PERMISSION_CODE.ARTICLE_EDIT)"
        size="small"
        type="primary"
        :loading="pending"
        @click="create"
      >
        新建文章
      </NButton>
    </NSpace>
    <KeepAlive>
      <ArticleDrafts
        v-if="activeTab === 'drafts' && hasAuth(PERMISSION_CODE.ARTICLE_EDIT)"
        :entry-pending="pending"
        @resume="resume"
      />
      <ArticleList v-else :entry-pending="pending" @edit="open" @history="articleHistoryDrawerRef?.open($event)" />
    </KeepAlive>
    <ArticleHistoryDrawer
      ref="articleHistoryDrawerRef"
      :entry-pending="pending"
      @edit-version="open"
      @context-changed="invalidate"
    />
  </NSpace>
</template>
