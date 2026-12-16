import { ref, shallowRef } from 'vue';
import { fetchPermissionAssignableList, fetchPermissionList } from '@/service/api';

/** 加载完整或可分配权限目录；null 表示还没有成功获取目录。 */
export function usePermissionCatalog(scope: 'all' | 'assignable' = 'all') {
  const fetchCatalog = scope === 'assignable' ? fetchPermissionAssignableList : fetchPermissionList;
  const permissionLoading = ref(false);
  const permissionGroups = shallowRef<ApiManagement.PermissionGroup[] | null>(null);
  const permissionErrorText = ref<string | null>(null);
  let requestId = 0;

  async function loadPermissionCatalog() {
    const current = ++requestId;
    permissionLoading.value = true;
    permissionErrorText.value = null;
    try {
      const { data, error } = await fetchCatalog();
      if (current !== requestId) return;
      if (error || !Array.isArray(data?.groups)) {
        permissionErrorText.value = '未能加载权限目录，请刷新重试。';
        return;
      }
      permissionGroups.value = data.groups;
    } catch {
      if (current === requestId) permissionErrorText.value = '未能加载权限目录，请刷新重试。';
    } finally {
      if (current === requestId) permissionLoading.value = false;
    }
  }

  return { permissionLoading, permissionGroups, permissionErrorText, loadPermissionCatalog };
}
