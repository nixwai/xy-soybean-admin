<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import { NButton, NButtonGroup, NCard, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { useAuth } from '@/hooks/business/auth';
import { useArticleCategoryOptions } from './hooks/use-article-category-options';
import { useArticleDraftEntry } from './hooks/use-article-draft-entry';
import ArticleDraftReplacementDialog from './components/article-draft-replacement-dialog.vue';
import ArticleDrafts from './components/article-drafts.vue';
import ArticleHistoryDrawer from './components/article-history-drawer.vue';
import ArticleList from './components/article-list.vue';

const editorRoute = 'operation-management_article-edit';
const router = useRouter();
const { hasAuth } = useAuth();
const canEdit = computed(() => hasAuth(PERMISSION_CODE.ARTICLE_EDIT) && router.hasRoute(editorRoute));
const canChangeStatus = computed(() => hasAuth(PERMISSION_CODE.ARTICLE_STATUS));
const activeTab = ref<'articles' | 'drafts'>('articles');
const draftsVisited = ref(false);
const historyDrawer = useTemplateRef('historyDrawer');
const replacementDialog = useTemplateRef('replacementDialog');
const { options, loading: categoriesLoading, errorText: categoriesError, loadOptions } = useArticleCategoryOptions();
const { create, open, resume, pending, invalidate } = useArticleDraftEntry(
  draftId => router.push({ name: editorRoute, query: { draftId } }),
  () => replacementDialog.value?.confirm() ?? Promise.resolve(null),
  () => canEdit.value
);

function selectTab(tab: 'articles' | 'drafts') {
  activeTab.value = tab;
  if (tab === 'drafts') draftsVisited.value = true;
}

function handleTabKey(event: KeyboardEvent) {
  if (!canEdit.value) return;

  const wrap = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
  if (!wrap && event.key !== 'Home' && event.key !== 'End') return;

  event.preventDefault();
  const next = wrap
    ? activeTab.value === 'articles'
      ? 'drafts'
      : 'articles'
    : event.key === 'Home'
      ? 'articles'
      : 'drafts';
  selectTab(next);
  const tabList = event.currentTarget as HTMLElement;
  tabList.querySelector<HTMLElement>(`#article-${next}-tab`)?.focus();
}

onMounted(loadOptions);
</script>

<template>
  <NCard title="文章管理" :bordered="false" class="card-wrapper">
    <template v-if="canEdit" #header-extra>
      <NButton size="small" type="primary" :loading="pending" @click="create">新建文章</NButton>
    </template>
    <NSpace vertical :size="16">
      <NAlert v-if="categoriesError" type="error">
        {{ categoriesError }}
        <NButton text class="ml-8px" @click="loadOptions">重试分类</NButton>
      </NAlert>
      <NButtonGroup role="tablist" aria-label="文章视图" @keydown="handleTabKey">
        <NButton
          id="article-articles-tab"
          role="tab"
          aria-controls="article-articles-panel"
          :aria-selected="activeTab === 'articles'"
          :tabindex="activeTab === 'articles' ? 0 : -1"
          :type="activeTab === 'articles' ? 'primary' : 'default'"
          secondary
          @click="selectTab('articles')"
        >
          文章列表
        </NButton>
        <NButton
          v-if="canEdit"
          id="article-drafts-tab"
          role="tab"
          aria-controls="article-drafts-panel"
          :aria-selected="activeTab === 'drafts'"
          :tabindex="activeTab === 'drafts' ? 0 : -1"
          :type="activeTab === 'drafts' ? 'primary' : 'default'"
          secondary
          @click="selectTab('drafts')"
        >
          我的草稿
        </NButton>
      </NButtonGroup>
      <div
        v-show="activeTab === 'articles'"
        id="article-articles-panel"
        role="tabpanel"
        aria-labelledby="article-articles-tab"
      >
        <ArticleList
          :category-options="options"
          :categories-loading="categoriesLoading"
          :can-edit="canEdit"
          :can-change-status="canChangeStatus"
          :entry-pending="pending"
          @edit="open"
          @history="historyDrawer?.open($event)"
          @refresh-options="loadOptions"
        />
      </div>
      <div
        v-if="canEdit"
        v-show="activeTab === 'drafts'"
        id="article-drafts-panel"
        role="tabpanel"
        aria-labelledby="article-drafts-tab"
      >
        <ArticleDrafts
          v-if="draftsVisited"
          :category-options="options"
          :categories-loading="categoriesLoading"
          :entry-pending="pending"
          @resume="resume"
          @refresh-options="loadOptions"
        />
      </div>
    </NSpace>
    <ArticleDraftReplacementDialog ref="replacementDialog" />
    <ArticleHistoryDrawer
      ref="historyDrawer"
      :can-edit="canEdit"
      :entry-pending="pending"
      @edit-version="open"
      @context-changed="invalidate"
    />
  </NCard>
</template>
