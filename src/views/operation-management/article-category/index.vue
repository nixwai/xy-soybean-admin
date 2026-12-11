<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { NButton, NCard, NDataTable, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchArticleCategoryList } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { createArticleCategorySearch } from '../config/article';
import { toCategoryFilters } from '../utils/article-filters';
import { useArticlePage } from '../hooks/use-article-page';
import { createCategoryColumns } from './utils/category-columns';
import { useArticleCategoryDelete } from './hooks/use-article-category-delete';
import CategoryEditModal from './components/category-edit-modal.vue';
import CategorySearch from './components/category-search.vue';

const { hasAuth } = useAuth();
const categoryEditModalRef = useTemplateRef('categoryEditModalRef');
const query = ref(createArticleCategorySearch());
const { items, loading, errorText, pagination, load, search } = useArticlePage(
  fetchArticleCategoryList,
  toCategoryFilters(query.value)
);
const { deletingId, deleteCategory } = useArticleCategoryDelete(load);

const columns = computed(() =>
  createCategoryColumns({
    canUpdate: hasAuth(PERMISSION_CODE.ARTICLE_CATEGORY_UPDATE),
    canDelete: hasAuth(PERMISSION_CODE.ARTICLE_CATEGORY_DELETE),
    deletingId: deletingId.value,
    onEdit: row => categoryEditModalRef.value?.open(row),
    onDelete: deleteCategory
  })
);

function handleSearch() {
  return search(toCategoryFilters(query.value));
}

function handleReset() {
  query.value = createArticleCategorySearch();
  return handleSearch();
}

onMounted(load);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <CategorySearch v-model="query" :loading="loading" @search="handleSearch" @reset="handleReset" />
    </NCard>
    <NCard title="文章分类" :bordered="false" class="card-wrapper">
      <template #header-extra>
        <NSpace>
          <NButton size="small" :loading="loading" @click="load">刷新</NButton>
          <NButton
            v-permission="PERMISSION_CODE.ARTICLE_CATEGORY_CREATE"
            size="small"
            type="primary"
            @click="categoryEditModalRef?.open()"
          >
            新建分类
          </NButton>
        </NSpace>
      </template>
      <NAlert v-if="errorText" type="error">{{ errorText }}</NAlert>
      <NDataTable
        remote
        size="small"
        :columns="columns"
        :data="items"
        :loading="loading"
        :pagination="pagination"
        :row-key="row => row.id"
        :scroll-x="920"
      />
    </NCard>
    <CategoryEditModal ref="categoryEditModalRef" @saved="load" />
  </NSpace>
</template>
