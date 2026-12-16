import { reactive, ref } from 'vue';
import { getLocalDayRangeBounds } from '@/utils/datetime';
import { fetchAuditList } from '@/service/api';
import { AUDIT_MAX_PAGE_SIZE, AUDIT_PAGE_SIZE, createDefaultAuditQuery } from '../config/constants';
import type { AuditQueryModel } from '../typings';

/** 将审计日志筛选条件转换为后端游标查询参数。 */
export function buildAuditListParams(query: AuditQueryModel): Omit<ApiManagement.AuditQuery, 'limit' | 'cursor'> {
  const [createdFrom, createdTo] = getLocalDayRangeBounds(query.createdRange);

  return {
    actorAdminId: query.actorAdminId,
    targetId: query.targetId,
    action: query.actionFilter,
    resourceType: query.resourceTypeFilter,
    succeeded: !query.resultFilter ? undefined : query.resultFilter === 'succeeded',
    createdFrom,
    createdTo
  };
}

/** 审计日志游标分页查询，负责筛选条件、游标和列表数据。 */
export function useAuditQuery() {
  const loading = ref(false);
  const items = ref<ApiManagement.AuditLog[]>([]);
  const nextCursor = ref<string | null>(null);
  const hasMore = ref(false);
  const query = reactive(createDefaultAuditQuery());

  let submittedFilters = buildAuditListParams(query);
  let loadedFilters = submittedFilters;
  let lastRequest = 0;

  async function requestPage(mode: 'append' | 'replace' | 'refresh') {
    const request = ++lastRequest;
    const filters = submittedFilters;
    const preserveDepth = mode === 'refresh' && filters === loadedFilters;
    const limit = preserveDepth
      ? Math.min(AUDIT_MAX_PAGE_SIZE, Math.max(AUDIT_PAGE_SIZE, items.value.length))
      : AUDIT_PAGE_SIZE;
    const cursor = mode === 'append' ? (nextCursor.value ?? undefined) : undefined;
    loading.value = true;
    try {
      const { data, error } = await fetchAuditList({ ...filters, limit, cursor });
      if (request !== lastRequest || error || !data) return;

      // 超出接口单次上限时，仅在新旧结果相接的情况下保留已加载的旧日志及其后续游标。
      if (preserveDepth && data.hasMore && items.value.length > limit) {
        const lastId = data.items.at(-1)?.id;
        const overlap = items.value.findIndex(item => item.id === lastId);
        if (overlap >= 0 && overlap < items.value.length - 1) {
          items.value = [...data.items, ...items.value.slice(overlap + 1)];
          return;
        }
      }

      loadedFilters = filters;
      items.value = mode === 'append' ? [...items.value, ...data.items] : data.items;
      nextCursor.value = data.nextCursor;
      hasMore.value = data.hasMore;
    } finally {
      if (request === lastRequest) loading.value = false;
    }
  }

  /** 首次加载或按游标加载下一批记录。 */
  function load(shouldReset = false) {
    return requestPage(shouldReset || submittedFilters !== loadedFilters ? 'replace' : 'append');
  }

  /** 按已提交的筛选刷新，尽量保留已加载的记录数量。 */
  function refresh() {
    return requestPage('refresh');
  }

  /** 提交新的审计筛选条件并从第一页查询。 */
  function search() {
    submittedFilters = buildAuditListParams(query);
    return load(true);
  }

  /** 清空审计筛选条件并从第一页查询。 */
  function reset() {
    Object.assign(query, createDefaultAuditQuery());
    return search();
  }

  return { loading, items, nextCursor, hasMore, query, load, refresh, search, reset };
}
