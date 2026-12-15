<script setup lang="ts">
import { computed, onActivated } from 'vue';
import { NAlert, NCard, NDataTable, NSpace } from 'naive-ui';
import { fetchArticleDraftList } from '@/service/api';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { createArticleDraftSearch } from '../config/constants';
import { toDraftFilters } from '../utils/article-filters';
import { createDraftColumns } from '../utils/draft-columns';
import { useArticleDraftDelete } from '../hooks/use-article-draft-delete';
import ArticleSearch from './article-search.vue';

const props = defineProps<{ entryPending: boolean }>();
const emit = defineEmits<{ resume: [id: string] }>();

const { query, items, loading, errorText, pagination, load, search, reset } = usePaginatedList(fetchArticleDraftList, {
  createQuery: createArticleDraftSearch,
  toFilters: toDraftFilters
});
const { deletingId, deleteDraft } = useArticleDraftDelete(load);
const columns = computed(() =>
  createDraftColumns({
    entryPending: props.entryPending,
    deletingId: deletingId.value,
    onResume: id => emit('resume', id),
    onDelete: deleteDraft
  })
);

onActivated(load);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <ArticleSearch v-model="query" :loading="loading" @search="search" @reset="reset" />
    </NCard>
    <NCard title="我的草稿" :bordered="false" class="card-wrapper">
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
    </NCard>
  </NSpace>
</template>
