<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { NDataTable, NSpace } from 'naive-ui';
import type { SelectOption } from 'naive-ui';
import { fetchArticleList } from '@/service/api';
import { createArticleSearch } from '../../config/article';
import { toArticleFilters } from '../../utils/article-filters';
import { createArticleColumns } from '../utils/article-columns';
import { useArticlePage } from '../../hooks/use-article-page';
import { useArticleStatus } from '../hooks/use-article-status';
import ArticleSearch from './article-search.vue';

const props = defineProps<{
  categoryOptions: SelectOption[];
  categoriesLoading: boolean;
  canEdit: boolean;
  canChangeStatus: boolean;
  entryPending: boolean;
}>();
const emit = defineEmits<{
  edit: [articleId: string];
  history: [article: Api.Article.ArticleSummary];
  refreshOptions: [];
}>();

const query = ref(createArticleSearch());
const { items, loading, errorText, pagination, load, search } = useArticlePage(
  fetchArticleList,
  toArticleFilters(query.value)
);
const { updatingId, toggleStatus } = useArticleStatus(load);
const columns = computed(() =>
  createArticleColumns({
    canEdit: props.canEdit,
    canChangeStatus: props.canChangeStatus,
    entryPending: props.entryPending,
    updatingId: updatingId.value,
    onEdit: id => emit('edit', id),
    onHistory: row => emit('history', row),
    onStatus: toggleStatus
  })
);

function handleSearch() {
  return search(toArticleFilters(query.value));
}

function handleReset() {
  query.value = createArticleSearch();
  return handleSearch();
}

function handleRefresh() {
  emit('refreshOptions');
  return load();
}

onMounted(load);
</script>

<template>
  <NSpace vertical :size="16">
    <ArticleSearch
      v-model="query"
      :options="props.categoryOptions"
      :categories-loading="props.categoriesLoading"
      :loading="loading"
      @search="handleSearch"
      @reset="handleReset"
      @refresh="handleRefresh"
    />
    <NAlert v-if="errorText" type="error">{{ errorText }}</NAlert>
    <NDataTable
      remote
      size="small"
      :columns="columns"
      :data="items"
      :loading="loading"
      :pagination="pagination"
      :row-key="row => row.id"
      :scroll-x="1240"
    />
  </NSpace>
</template>
