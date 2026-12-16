import type { RoleQueryModel } from '@/views/system-management/role/typings';

/** 将角色筛选条件转换为后端分页查询参数。 */
export function toRoleFilters(query: RoleQueryModel) {
  return {
    code: query.code,
    name: query.name,
    isActive: query.statusFilter === null ? undefined : query.statusFilter === 'active',
    isSystem: query.typeFilter === null ? undefined : query.typeFilter === 'system'
  } satisfies Omit<ApiManagement.RoleListQuery, keyof ApiManagement.PageQuery>;
}
