<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { NAlert, NCard, NDataTable, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchArticleList } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { createArticleSearch } from '../config/constants';
import { createArticleColumns } from '../utils/article-columns';
import { toArticleFilters } from '../utils/article-filters';
import { useArticleStatus } from '../hooks/use-article-status';
import ArticleSearch from './article-search.vue';

const props = defineProps<{
  entryPending: boolean;
}>();
const emit = defineEmits<{
  edit: [articleId: string];
  history: [article: Api.Article.ArticleSummary];
}>();

const { hasAuth } = useAuth();
const { query, items, loading, errorText, pagination, load, search, reset } = usePaginatedList(fetchArticleList, {
  createQuery: createArticleSearch,
  toFilters: toArticleFilters
});
const { updatingId, toggleStatus } = useArticleStatus(load);
const columns = computed(() =>
  createArticleColumns({
    canEdit: hasAuth(PERMISSION_CODE.ARTICLE_EDIT),
    canChangeStatus: hasAuth(PERMISSION_CODE.ARTICLE_STATUS),
    entryPending: props.entryPending,
    updatingId: updatingId.value,
    onEdit: id => emit('edit', id),
    onHistory: row => emit('history', row),
    onStatus: toggleStatus
  })
);

onMounted(load);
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
        :scroll-x="1240"
      />
    </NCard>
  </NSpace>
</template>
