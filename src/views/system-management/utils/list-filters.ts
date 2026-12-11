import type { AdminQueryModel } from '@/views/system-management/admin/typings';
import type { RoleQueryModel } from '@/views/system-management/role/typings';
import type { UserQueryModel } from '@/views/system-management/user/typings';

/** 将管理员筛选条件转换为后端分页查询参数。 */
export function toAdminFilters(query: AdminQueryModel) {
  return {
    id: query.id,
    username: query.username,
    isActive: !query.statusFilter ? undefined : query.statusFilter === 'active',
    isRoot: !query.typeFilter ? undefined : query.typeFilter === 'root'
  } satisfies Omit<ApiManagement.AdminListQuery, keyof ApiManagement.PageQuery>;
}

/** 将角色筛选条件转换为后端分页查询参数。 */
export function toRoleFilters(query: RoleQueryModel) {
  return {
    code: query.code,
    name: query.name,
    isActive: query.statusFilter === null ? undefined : query.statusFilter === 'active',
    isSystem: query.typeFilter === null ? undefined : query.typeFilter === 'system'
  } satisfies Omit<ApiManagement.RoleListQuery, keyof ApiManagement.PageQuery>;
}

/** 将页面筛选模型转换为后端查询参数，可选筛选字段直接传递。 */
export function toUserFilters(query: UserQueryModel) {
  return {
    id: query.id,
    openId: query.openId,
    unionId: query.unionId,
    nickname: query.nickname,
    isActive: query.statusFilter === null ? undefined : query.statusFilter === 'active'
  } satisfies Omit<ApiManagement.UserListQuery, keyof ApiManagement.PageQuery>;
}
