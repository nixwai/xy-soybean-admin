<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { NDataTable, NSpace } from 'naive-ui';
import type { SelectOption } from 'naive-ui';
import { fetchArticleDraftList } from '@/service/api';
import { createArticleDraftSearch } from '../../config/article';
import { toDraftFilters } from '../../utils/article-filters';
import { createDraftColumns } from '../utils/draft-columns';
import { useArticlePage } from '../../hooks/use-article-page';
import { useArticleDraftDelete } from '../hooks/use-article-draft-delete';
import ArticleSearch from './article-search.vue';

const props = defineProps<{ categoryOptions: SelectOption[]; categoriesLoading: boolean; entryPending: boolean }>();
const emit = defineEmits<{ resume: [id: string]; refreshOptions: [] }>();

const query = ref(createArticleDraftSearch());
const { items, loading, errorText, pagination, load, search } = useArticlePage(
  fetchArticleDraftList,
  toDraftFilters(query.value)
);
const { deletingId, deleteDraft } = useArticleDraftDelete(load);
const columns = computed(() =>
  createDraftColumns({
    entryPending: props.entryPending,
    deletingId: deletingId.value,
    onResume: id => emit('resume', id),
    onDelete: deleteDraft
  })
);

function handleSearch() {
  return search(toDraftFilters(query.value));
}

function handleReset() {
  query.value = createArticleDraftSearch();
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
      :scroll-x="990"
    />
  </NSpace>
</template>
