import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue';
import type { Ref } from 'vue';
import type { PaginationProps } from 'naive-ui';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

type PageResult<Row> = Promise<{ error: unknown; data: ApiManagement.PageResponse<Row> | null }>;

type PageFilters<Params> = Omit<Params, keyof ApiManagement.PageQuery>;

type QueryKeys<Model> = Model extends object ? keyof Model : never;

/** 直接使用查询模型时，不允许附带接口未声明的字段。 */
type DirectQuery<Model, Filters> = Filters & Record<Exclude<QueryKeys<Model>, keyof Filters>, never>;

type PaginatedListOptions<Model, Params> = {
  /** 创建初始或重置后的查询模型；返回 null 时不请求。 */
  createQuery: () => Model;
} & (
  | { toFilters: (model: NonNullable<Model>) => PageFilters<Params> }
  | ([NonNullable<Model>] extends [DirectQuery<Model, PageFilters<Params>>] ? { toFilters?: never } : never)
);

/** 管理远程列表的查询模型，翻页和刷新沿用已提交的筛选条件。 */
export function usePaginatedList<Row, Params extends ApiManagement.PageQuery, Model extends object | null>(
  fetchPage: (query: Params) => PageResult<Row>,
  { createQuery, toFilters }: PaginatedListOptions<Model, Params>
) {
  const query = ref(createQuery()) as Ref<Model>;
  const items = shallowRef<Row[]>([]);
  const loading = ref(false);
  const errorText = ref<string | null>(null);
  let active = true;
  const page = ref(1);
  const pageSize = ref(DEFAULT_PAGE_SIZE);
  const total = ref(0);
  let submittedFilters = readFilters();
  let lastRequest = 0;

  function readFilters() {
    const model = query.value;
    if (model === null) return null;

    return { ...(toFilters ? toFilters(model) : model) };
  }

  async function load() {
    if (!active) return;
    const requestId = ++lastRequest;
    errorText.value = null;
    try {
      const filters = submittedFilters;
      if (filters === null) return;

      loading.value = true;
      const params = { ...filters, pageSize: pageSize.value };
      let requestedPage = page.value;
      while (true) {
        const { error, data } = await fetchPage({ ...params, page: requestedPage } as Params);
        if (!active || requestId !== lastRequest) return;
        if (
          error ||
          !data ||
          !Array.isArray(data.items) ||
          !Number.isSafeInteger(data.total) ||
          data.total < 0 ||
          !Number.isSafeInteger(data.totalPages) ||
          data.totalPages < 0
        ) {
          errorText.value = '未能加载列表，请重试。';
          return;
        }

        items.value = data.items;
        total.value = data.total;
        // 列表缩短时，沿用本次查询条件回到最后一个可用页。
        const lastPage = Math.max(1, data.totalPages);
        if (requestedPage <= lastPage) return;
        requestedPage = lastPage;
        page.value = lastPage;
      }
    } catch {
      if (active && requestId === lastRequest) errorText.value = '未能加载列表，请重试。';
    } finally {
      if (requestId === lastRequest) loading.value = false;
    }
  }

  function search() {
    submittedFilters = readFilters();
    page.value = 1;
    return load();
  }

  function reset() {
    query.value = createQuery();
    return search();
  }

  function clear() {
    // 清空结果时也作废尚未返回的请求，避免旧数据重新填充。
    lastRequest += 1;
    items.value = [];
    loading.value = false;
    page.value = 1;
    total.value = 0;
    errorText.value = null;
  }

  function changePage(value: number) {
    page.value = value;
    return load();
  }

  function changePageSize(value: number) {
    pageSize.value = value;
    page.value = 1;
    return load();
  }

  const pagination = computed<PaginationProps>(() => ({
    page: page.value,
    pageSize: pageSize.value,
    itemCount: total.value,
    pageSizes: PAGE_SIZE_OPTIONS,
    showSizePicker: true,
    prefix: () => `共 ${total.value} 条`,
    onChange: changePage,
    onUpdatePageSize: changePageSize
  }));

  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
      lastRequest += 1;
      loading.value = false;
    });

  return { query, items, loading, errorText, pagination, load, search, reset, clear, changePage, changePageSize };
}
