import type { AdminQueryModel } from '@/views/system-management/admin/typings';

/** 将管理员筛选条件转换为后端分页查询参数。 */
export function toAdminFilters(query: AdminQueryModel) {
  return {
    id: query.id,
    username: query.username,
    isActive: !query.statusFilter ? undefined : query.statusFilter === 'active',
    isRoot: !query.typeFilter ? undefined : query.typeFilter === 'root'
  } satisfies Omit<ApiManagement.AdminListQuery, keyof ApiManagement.PageQuery>;
}
