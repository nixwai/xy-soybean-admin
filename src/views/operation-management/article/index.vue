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
// 草稿面板首次被访问后才挂载，避免进入页面就发起草稿列表请求
const draftsVisited = ref(false);
const articleHistoryDrawerRef = useTemplateRef('articleHistoryDrawerRef');
const articleDraftReplacementDialogRef = useTemplateRef('articleDraftReplacementDialogRef');
const { options, loading: categoriesLoading, errorText: categoriesError, loadOptions } = useArticleCategoryOptions();
const { create, open, resume, pending, invalidate } = useArticleDraftEntry(
  draftId => router.push({ name: editorRoute, query: { draftId } }),
  () => articleDraftReplacementDialogRef.value?.confirm() ?? Promise.resolve(null),
  () => canEdit.value
);

function selectTab(tab: 'articles' | 'drafts') {
  activeTab.value = tab;
  if (tab === 'drafts') draftsVisited.value = true;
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
      <NButtonGroup>
        <NButton :type="activeTab === 'articles' ? 'primary' : 'default'" secondary @click="selectTab('articles')">
          文章列表
        </NButton>
        <NButton
          v-if="canEdit"
          :type="activeTab === 'drafts' ? 'primary' : 'default'"
          secondary
          @click="selectTab('drafts')"
        >
          我的草稿
        </NButton>
      </NButtonGroup>
      <div>
        <div v-show="activeTab === 'articles'">
          <ArticleList
            :category-options="options"
            :categories-loading="categoriesLoading"
            :can-edit="canEdit"
            :can-change-status="canChangeStatus"
            :entry-pending="pending"
            @edit="open"
            @history="articleHistoryDrawerRef?.open($event)"
            @refresh-options="loadOptions"
          />
        </div>
        <div v-if="canEdit" v-show="activeTab === 'drafts'">
          <ArticleDrafts
            v-if="draftsVisited"
            :category-options="options"
            :categories-loading="categoriesLoading"
            :entry-pending="pending"
            @resume="resume"
            @refresh-options="loadOptions"
          />
        </div>
      </div>
    </NSpace>
    <ArticleDraftReplacementDialog ref="articleDraftReplacementDialogRef" />
    <ArticleHistoryDrawer
      ref="articleHistoryDrawerRef"
      :can-edit="canEdit"
      :entry-pending="pending"
      @edit-version="open"
      @context-changed="invalidate"
    />
  </NCard>
</template>
