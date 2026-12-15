<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { NAlert, NButton, NCard, NDataTable, NSpace } from 'naive-ui';
import { fetchAdminList } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
import { useListActivation } from '@/hooks/common/list-activation';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { createDefaultAdminQuery } from './config/constants';
import { createAdminColumns } from './utils/admin-columns';
import { toAdminFilters } from './utils/admin-filters';
import { useAdminStatus } from './hooks/use-admin-status';
import { useRoleOptions } from './hooks/use-role-options';
import AdminDeleteModal from './components/admin-delete-modal.vue';
import AdminFormModal from './components/admin-form-modal.vue';
import AdminPasswordModal from './components/admin-password-modal.vue';
import AdminRoleModal from './components/admin-role-modal.vue';
import AdminSearchForm from './components/admin-search-form.vue';

const authStore = useAuthStore();
const { query, items, loading, errorText, pagination, load, search, reset } = usePaginatedList(fetchAdminList, {
  createQuery: createDefaultAdminQuery,
  toFilters: toAdminFilters
});
const { roleLoading, roles, roleNameMap, loadRoles } = useRoleOptions();
const { pendingId, toggle: toggleStatus } = useAdminStatus({ onSuccess: load });

const adminFormModalRef = useTemplateRef('adminFormModalRef');
const adminRoleModalRef = useTemplateRef('adminRoleModalRef');
const adminPasswordModalRef = useTemplateRef('adminPasswordModalRef');
const adminDeleteModalRef = useTemplateRef('adminDeleteModalRef');

const columns = computed(() =>
  createAdminColumns({
    roleNameMap,
    currentAdminId: authStore.userInfo.userId,
    pendingStatusId: pendingId,
    onEdit: row => adminFormModalRef.value?.openEdit(row),
    onRoleAssign: row => adminRoleModalRef.value?.open(row),
    onPassword: row => adminPasswordModalRef.value?.open(row),
    onDelete: row => adminDeleteModalRef.value?.open(row),
    onToggleStatus: toggleStatus
  })
);

/** 同时刷新管理员列表和角色选项，保证角色名称展示与最新数据一致。 */
async function refresh() {
  await Promise.all([load(), loadRoles()]);
}

useListActivation(refresh);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <AdminSearchForm v-model:query="query" :loading="loading" @search="search" @reset="reset" />
    </NCard>

    <NCard title="管理员管理" :bordered="false" class="card-wrapper">
      <template #header-extra>
        <NSpace :size="8">
          <NButton size="small" :loading="loading" @click="refresh">刷新</NButton>
          <NButton size="small" type="primary" @click="adminFormModalRef?.openCreate()">新增管理员</NButton>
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
        :scroll-x="1180"
        :row-key="row => row.id"
      />
      <AdminFormModal ref="adminFormModalRef" @success="load" />
      <AdminRoleModal ref="adminRoleModalRef" :roles="roles" :roles-loading="roleLoading" @success="load" />
      <AdminPasswordModal ref="adminPasswordModalRef" @success="load" />
      <AdminDeleteModal ref="adminDeleteModalRef" @success="load" />
    </NCard>
  </NSpace>
</template>
