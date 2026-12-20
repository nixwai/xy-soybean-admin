<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { NButton, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { useAuth } from '@/hooks/business/auth';
import { useListActivation } from '@/hooks/common/list-activation';
import type { ArticleViewTab } from '@/views/operation-management/article/typings';
import { useArticleCategoryStore } from '@/views/operation-management/store/article-category-store';
import { useArticleReviewStateStore } from '@/views/operation-management/store/article-review-state-store';
import { useArticleDraftEntry } from './hooks/use-article-draft-entry';
import ArticleContentPreviewModal from './components/article-content-preview-modal.vue';
import ArticleDrafts from './components/article-drafts.vue';
import ArticleHistoryDrawer from './components/article-history-drawer.vue';
import ArticleList from './components/article-list.vue';
import ArticleReviewList from './components/article-review-list.vue';
import ArticleViewTabs from './components/article-view-tabs.vue';

const { hasAuth } = useAuth();
const categoryStore = useArticleCategoryStore();
const activeTab = ref<ArticleViewTab>('articles');
const previewModal = useTemplateRef('previewModal');
const articleHistoryDrawerRef = useTemplateRef('articleHistoryDrawerRef');
const { create, open, resume, pending, invalidate } = useArticleDraftEntry();

useListActivation(categoryStore.loadOptions);
onBeforeUnmount(categoryStore.reset);
onBeforeUnmount(useArticleReviewStateStore().reset);

/** 历史目标变更时，同步作废预览和进入编辑的请求。 */
function handleHistoryContextChange() {
  previewModal.value?.close();
  invalidate();
}

watch(activeTab, tab => {
  if (tab !== 'articles') previewModal.value?.close();
});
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
      <ArticleReviewList v-else-if="activeTab === 'review'" />
      <ArticleList
        v-else
        :entry-pending="pending"
        @edit="open"
        @history="articleHistoryDrawerRef?.open($event)"
        @preview="previewModal?.open($event)"
      />
    </KeepAlive>
    <ArticleHistoryDrawer
      ref="articleHistoryDrawerRef"
      :entry-pending="pending"
      @edit-version="open"
      @preview="previewModal?.open($event)"
      @context-changed="handleHistoryContextChange"
    />
    <ArticleContentPreviewModal ref="previewModal" />
  </NSpace>
</template>
