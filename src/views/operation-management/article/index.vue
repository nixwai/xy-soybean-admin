<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import { NButton, NCard, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { useAuth } from '@/hooks/business/auth';
import type { ArticleViewTab } from '@/views/operation-management/article/typings';
import { useArticleCategoryStore } from '@/views/operation-management/store/article-category-store';
import { useArticleDraftEntry } from './hooks/use-article-draft-entry';
import ArticleDraftReplacementDialog from './components/article-draft-replacement-dialog.vue';
import ArticleDrafts from './components/article-drafts.vue';
import ArticleHistoryDrawer from './components/article-history-drawer.vue';
import ArticleList from './components/article-list.vue';
import ArticleViewTabs from './components/article-view-tabs.vue';

const editorRoute = 'operation-management_article-edit';
const router = useRouter();
const { hasAuth } = useAuth();
const categoryStore = useArticleCategoryStore();
const activeTab = ref<ArticleViewTab>('articles');
// 草稿面板首次被访问后才挂载，避免进入页面就发起草稿列表请求
const draftsVisited = ref(false);
const articleHistoryDrawerRef = useTemplateRef('articleHistoryDrawerRef');
const articleDraftReplacementDialogRef = useTemplateRef('articleDraftReplacementDialogRef');
const { create, open, resume, pending, invalidate } = useArticleDraftEntry(
  draftId => router.push({ name: editorRoute, query: { draftId } }),
  () => articleDraftReplacementDialogRef.value?.confirm() ?? Promise.resolve(null),
  () => hasAuth(PERMISSION_CODE.ARTICLE_EDIT)
);

/** 切到草稿页签时标记已访问，触发草稿面板挂载。 */
function handleTabChange(tab: ArticleViewTab) {
  if (tab === 'drafts') draftsVisited.value = true;
}

onMounted(categoryStore.loadOptions);
onBeforeUnmount(categoryStore.reset);
</script>

<template>
  <NCard title="文章管理" :bordered="false" class="card-wrapper">
    <template v-if="hasAuth(PERMISSION_CODE.ARTICLE_EDIT)" #header-extra>
      <NButton size="small" type="primary" :loading="pending" @click="create">新建文章</NButton>
    </template>
    <NSpace vertical :size="16">
      <NAlert v-if="categoryStore.errorText" type="error">
        {{ categoryStore.errorText }}
        <NButton text class="ml-8px" @click="categoryStore.loadOptions">重试分类</NButton>
      </NAlert>
      <ArticleViewTabs v-model="activeTab" @change="handleTabChange" />
      <div>
        <div v-show="activeTab === 'articles'">
          <ArticleList :entry-pending="pending" @edit="open" @history="articleHistoryDrawerRef?.open($event)" />
        </div>
        <div v-if="hasAuth(PERMISSION_CODE.ARTICLE_EDIT)" v-show="activeTab === 'drafts'">
          <ArticleDrafts v-if="draftsVisited" :entry-pending="pending" @resume="resume" />
        </div>
      </div>
    </NSpace>
    <ArticleDraftReplacementDialog ref="articleDraftReplacementDialogRef" />
    <ArticleHistoryDrawer
      ref="articleHistoryDrawerRef"
      :entry-pending="pending"
      @edit-version="open"
      @context-changed="invalidate"
    />
  </NCard>
</template>
