import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue';
import { fetchArticleCategoryOptions } from '@/service/api';
import { getArticleRequestError } from '../utils/article-error';

const pageSize = 30;

/** 远程筛选并分页累积可选文章分类。 */
export function useArticleCategoryOptions() {
  const items = shallowRef<Api.Article.CategoryOption[]>([]);
  const loading = ref(false);
  const errorText = ref<string | null>(null);
  const total = ref(0);
  const page = ref(0);
  const hasMore = computed(() => items.value.length < total.value);
  let name = '';
  let generation = 0;
  let active = true;

  async function loadMore() {
    if (!active || loading.value || (page.value > 0 && !hasMore.value)) return;
    const nextPage = page.value + 1;
    const current = generation;
    loading.value = true;
    errorText.value = null;
    try {
      const { data, error } = await fetchArticleCategoryOptions({ page: nextPage, pageSize, name });
      if (!active || generation !== current) return;
      if (
        error ||
        !data ||
        !Array.isArray(data.items) ||
        !Number.isSafeInteger(data.total) ||
        data.total < 0 ||
        data.items.some(item => !item || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string')
      ) {
        errorText.value = getArticleRequestError(error).message ?? '未能加载分类';
        return;
      }
      const merged = [...items.value, ...data.items];
      items.value = [...new Map(merged.map(item => [item.id, item])).values()];
      total.value = data.items.length ? data.total : items.value.length;
      page.value = nextPage;
    } catch {
      if (generation === current) errorText.value = '未能加载分类';
    } finally {
      if (generation === current) loading.value = false;
    }
  }

  function search(keyword: string) {
    if (!active) return Promise.resolve();
    generation += 1;
    name = keyword.trim();
    items.value = [];
    total.value = 0;
    page.value = 0;
    loading.value = false;
    return loadMore();
  }

  function stop() {
    active = false;
    generation += 1;
    loading.value = false;
  }

  if (getCurrentScope()) onScopeDispose(stop);

  return { items, loading, errorText, hasMore, loadMore, search, stop };
}
