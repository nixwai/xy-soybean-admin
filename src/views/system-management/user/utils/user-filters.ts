import type { UserQueryModel } from '@/views/system-management/user/typings';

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
