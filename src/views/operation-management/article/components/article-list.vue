<script setup lang="ts">
import { computed, onActivated, onDeactivated, ref } from 'vue';
import { NAlert, NCard, NDataTable, NImagePreview, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchArticleList } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { useArticleReviewStateStore } from '@/views/operation-management/store/article-review-state-store';
import { ARTICLE_COVER_COLUMN_WIDTH, createArticleSearch } from '../config/constants';
import { createArticleColumns } from '../utils/article-columns';
import { toArticleFilters } from '../utils/article-filters';
import { useArticleStatus } from '../hooks/use-article-status';
import ArticleSearch from './article-search.vue';

const props = defineProps<{
  entryPending: boolean;
}>();
const emit = defineEmits<{
  edit: [articleId: string];
  preview: [query: Api.Article.ContentQuery];
  history: [article: Api.Article.ArticleSummary];
}>();

const { hasAuth } = useAuth();
const reviewState = useArticleReviewStateStore();

/** 加载当前页文章时一并确认审核状态，避免只根据当前发布版本开放编辑。 */
async function fetchArticles(query: Api.Article.ArticleListQuery) {
  const result = await fetchArticleList(query);
  if (!result.error && result.data && hasAuth(PERMISSION_CODE.ARTICLE_EDIT)) {
    await Promise.all(result.data.items.map(row => reviewState.refresh(row.id)));
  }
  return result;
}

const { query, items, loading, errorText, pagination, load, search, reset } = usePaginatedList(fetchArticles, {
  createQuery: createArticleSearch,
  toFilters: toArticleFilters
});
const { updatingId, toggleStatus } = useArticleStatus(load);
const coverPreviewUrl = ref('');
const coverPreviewVisible = ref(false);
const columns = computed(() =>
  createArticleColumns({
    canEdit: hasAuth(PERMISSION_CODE.ARTICLE_EDIT),
    canChangeStatus: hasAuth(PERMISSION_CODE.ARTICLE_STATUS),
    entryPending: props.entryPending || loading.value,
    editBlockReason: id => errorText.value ?? reviewState.editBlockReason(id),
    updatingId: updatingId.value,
    onPreviewArticle: id => emit('preview', { id }),
    onPreviewCover: handlePreviewCover,
    onEdit: id => emit('edit', id),
    onHistory: row => emit('history', row),
    onStatus: toggleStatus
  })
);

/** 所有封面链接共用预览，用户打开时才提供图片地址。 */
function handlePreviewCover(coverUrl: string) {
  coverPreviewUrl.value = coverUrl;
  coverPreviewVisible.value = true;
}

onActivated(load);
onDeactivated(() => {
  coverPreviewVisible.value = false;
});
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <ArticleSearch v-model="query" :loading="loading" @search="search" @reset="reset" />
    </NCard>
    <NCard title="文章管理" :bordered="false" class="card-wrapper">
      <NAlert v-if="errorText" type="error">{{ errorText }}</NAlert>
      <NDataTable
        remote
        size="small"
        :columns="columns"
        :data="items"
        :loading="loading"
        :pagination="pagination"
        :row-key="row => row.id"
        :scroll-x="1340 + ARTICLE_COVER_COLUMN_WIDTH"
      />
      <NImagePreview v-model:show="coverPreviewVisible" :src="coverPreviewUrl" />
    </NCard>
  </NSpace>
</template>

<style scoped>
:deep(.article-title-button),
:deep(.article-cover-link) {
  display: block;
  min-height: 24px;
  overflow: hidden;
  text-decoration: underline;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.article-title-button) {
  max-width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0;
  text-align: start;
}

:deep(.article-title-button:focus-visible),
:deep(.article-cover-link:focus-visible) {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}
</style>
