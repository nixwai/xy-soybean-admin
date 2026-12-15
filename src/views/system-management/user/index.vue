<script setup lang="ts">
import { computed } from 'vue';
import { NAlert, NButton, NCard, NDataTable, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchUserList } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { useListActivation } from '@/hooks/common/list-activation';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { createDefaultUserQuery } from './config/constants';
import { createUserColumns } from './utils/user-columns';
import { toUserFilters } from './utils/user-filters';
import { useUserStatus } from './hooks/use-user-status';
import UserSearchForm from './components/user-search-form.vue';

const { hasAuth } = useAuth();
const { query, items, loading, errorText, pagination, load, search, reset } = usePaginatedList(fetchUserList, {
  createQuery: createDefaultUserQuery,
  toFilters: toUserFilters
});
const { pendingId, toggle: toggleStatus } = useUserStatus({ onSuccess: load });

const columns = computed(() =>
  createUserColumns({
    canUpdate: hasAuth(PERMISSION_CODE.USER_UPDATE),
    pendingStatusId: pendingId,
    onToggleStatus: toggleStatus
  })
);

useListActivation(load);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <UserSearchForm v-model:query="query" :loading="loading" @search="search" @reset="reset" />
    </NCard>

    <NCard title="用户管理" :bordered="false" class="card-wrapper">
      <template #header-extra>
        <NButton size="small" :loading="loading" @click="load">刷新</NButton>
      </template>
      <NAlert v-if="errorText" type="error">{{ errorText }}</NAlert>
      <NDataTable
        remote
        size="small"
        :columns="columns"
        :data="items"
        :loading="loading"
        :pagination="pagination"
        :scroll-x="1080"
        :row-key="row => row.id"
      />
    </NCard>
  </NSpace>
</template>
