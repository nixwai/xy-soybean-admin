<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { NButton, NCard, NDataTable, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchArticleCategoryList } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { useListActivation } from '@/hooks/common/list-activation';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { createArticleCategorySearch } from './config/constants';
import { createCategoryColumns } from './utils/category-columns';
import { toCategoryFilters } from './utils/category-filters';
import { useArticleCategoryDelete } from './hooks/use-article-category-delete';
import CategoryEditModal from './components/category-edit-modal.vue';
import CategorySearch from './components/category-search.vue';

const { hasAuth } = useAuth();
const categoryEditModalRef = useTemplateRef('categoryEditModalRef');
const { query, items, loading, errorText, pagination, load, search, reset } = usePaginatedList(
  fetchArticleCategoryList,
  {
    createQuery: createArticleCategorySearch,
    toFilters: toCategoryFilters
  }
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

useListActivation(load);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <CategorySearch v-model="query" :loading="loading" @search="search" @reset="reset" />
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
