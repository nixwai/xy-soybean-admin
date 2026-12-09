import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue';
import type { PaginationProps } from 'naive-ui';
import { ARTICLE_PAGE_SIZE, ARTICLE_PAGE_SIZES } from '../config/article';

type PageResult<Row> = Promise<{ error: unknown; data: Api.Article.Page<Row> | null }>;

/** 管理文章相关的已提交筛选条件及远程分页状态。 */
export function useArticlePage<Row, Filters extends object>(
  fetchPage: (query: ApiManagement.PageQuery & Filters) => PageResult<Row>,
  initialFilters: Filters
) {
  const items = shallowRef<Row[]>([]);
  const loading = ref(false);
  const errorText = ref<string | null>(null);
  let active = true;
  const page = ref(1);
  const pageSize = ref(ARTICLE_PAGE_SIZE);
  const total = ref(0);
  let filters = initialFilters;
  let lastRequest = 0;

  async function load() {
    if (!active) return;
    const requestId = ++lastRequest;
    loading.value = true;
    errorText.value = null;
    try {
      const { error, data } = await fetchPage({ ...filters, page: page.value, pageSize: pageSize.value });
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

      // 删除当前页最后一条后，回到末个可用页面。
      const lastPage = Math.max(1, data.totalPages);
      if (page.value > lastPage) {
        page.value = lastPage;
        await load();
        return;
      }

      items.value = data.items;
      total.value = data.total;
    } catch {
      if (active && requestId === lastRequest) errorText.value = '未能加载列表，请重试。';
    } finally {
      if (requestId === lastRequest) loading.value = false;
    }
  }

  function search(nextFilters: Filters) {
    filters = { ...nextFilters };
    page.value = 1;
    return load();
  }

  function clear() {
    // 在抽屉目标变更时，废弃尚未返回的旧请求。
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
    pageSizes: ARTICLE_PAGE_SIZES,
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

  return { items, loading, errorText, pagination, load, search, clear, changePage, changePageSize };
}
