<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue';
import { NButton, NCard, NDataTable, NSpace } from 'naive-ui';
import type { PaginationProps } from 'naive-ui';
import { PAGE_SIZE_OPTIONS } from '../config/constants';
import { usePermissionCatalog } from '../hooks/use-permission-catalog';
import { createRoleColumns } from './utils/role-columns';
import { useRoleDelete } from './hooks/use-role-delete';
import { useRoleQuery } from './hooks/use-role-query';
import { useRoleStatus } from './hooks/use-role-status';
import RoleFormModal from './components/role-form-modal.vue';
import RolePermissionModal from './components/role-permission-modal.vue';
import RoleSearchForm from './components/role-search-form.vue';

const { loading, items, total, page, pageSize, query, load, search, reset, changePage, changePageSize } =
  useRoleQuery();
const { permissionLoading, permissionGroups, loadPermissionCatalog } = usePermissionCatalog();
const { pendingId, toggle: toggleStatus } = useRoleStatus({ onSuccess: load });
const { remove: deleteRole } = useRoleDelete({ onSuccess: load });
const roleFormModalRef = useTemplateRef('roleFormModalRef');
const rolePermissionModalRef = useTemplateRef('rolePermissionModalRef');

/** 打开权限分配弹窗，并以当前可分配权限目录作为调整范围。 */
function handlePermissionAssign(row: ApiManagement.Role) {
  rolePermissionModalRef.value?.open(row);
}

const columns = computed(() =>
  createRoleColumns({
    pendingStatusId: pendingId,
    onEdit: row => roleFormModalRef.value?.openEdit(row),
    onPermissionAssign: handlePermissionAssign,
    onDelete: deleteRole,
    onToggleStatus: toggleStatus
  })
);

const pagination = computed<PaginationProps>(() => ({
  page: page.value,
  pageSize: pageSize.value,
  itemCount: total.value,
  pageSizes: PAGE_SIZE_OPTIONS,
  showSizePicker: true,
  prefix: ({ itemCount }) => `共 ${itemCount} 条`,
  onChange: changePage,
  onUpdatePageSize: changePageSize
}));

/** 同时刷新角色列表和可分配权限目录。 */
async function refresh() {
  await Promise.all([load(), loadPermissionCatalog(true)]);
}

onMounted(refresh);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <RoleSearchForm v-model:query="query" :loading="loading" @search="search" @reset="reset" />
    </NCard>

    <NCard title="角色管理" :bordered="false" class="card-wrapper">
      <template #header-extra>
        <NSpace :size="8">
          <NButton size="small" :loading="loading" @click="refresh">刷新</NButton>
          <NButton size="small" type="primary" @click="roleFormModalRef?.openCreate()">新增角色</NButton>
        </NSpace>
      </template>
      <NDataTable
        remote
        size="small"
        :columns="columns"
        :data="items"
        :loading="loading"
        :pagination="pagination"
        :scroll-x="1120"
        :row-key="row => row.id"
      />
      <RoleFormModal ref="roleFormModalRef" @success="load" />
      <RolePermissionModal
        ref="rolePermissionModalRef"
        :groups="permissionGroups"
        :loading="permissionLoading"
        @success="load"
      />
    </NCard>
  </NSpace>
</template>
