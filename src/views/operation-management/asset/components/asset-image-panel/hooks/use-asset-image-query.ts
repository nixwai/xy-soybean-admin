import { ref } from 'vue';
import { fetchAssetImageList, fetchAssetImageSearch } from '@/service/api';
import type { AssetImageQueryContext } from '@/views/operation-management/asset/typings';

/** 图片列表查询请求。 */
type AssetImageRequest = () => Promise<{ data: ApiManagement.AssetImagePageResponse | null }>;

const DEFAULT_PAGE_SIZE = 6;
const LOAD_ERROR_TEXT = '请稍后重试或调整搜索条件。';

/** 管理素材图片列表的分页查询状态，关键词非空时改用范围搜索。 */
export function useAssetImageQuery() {
  const loading = ref(false);
  const errorText = ref<string | null>(null);
  const items = ref<ApiManagement.AssetImage[]>([]);
  const page = ref(1);
  const pageSize = ref(DEFAULT_PAGE_SIZE);
  const total = ref(0);
  const selectedId = ref<string | null>(null);
  let requestToken = 0;

  /** 仅最新请求可更新查询状态；无数据响应保留旧列表，异常则清空。 */
  async function runFetch(fetcher: AssetImageRequest, targetPage: number, preserveSelection: boolean): Promise<void> {
    const token = ++requestToken;
    loading.value = true;
    errorText.value = null;
    page.value = targetPage;
    try {
      const { data } = await fetcher();
      if (token !== requestToken) return;
      if (!data) {
        errorText.value = LOAD_ERROR_TEXT;
        return;
      }
      items.value = data.items;
      total.value = data.total;
      if (!preserveSelection || !data.items.some(item => item.id === selectedId.value)) {
        selectedId.value = data.items[0]?.id ?? null;
      }
    } catch {
      if (token !== requestToken) return;
      items.value = [];
      total.value = 0;
      selectedId.value = null;
      errorText.value = LOAD_ERROR_TEXT;
    } finally {
      if (token === requestToken) loading.value = false;
    }
  }

  /** 清空查询结果，并让尚未返回的旧请求失效。 */
  function clear() {
    requestToken += 1;
    items.value = [];
    loading.value = false;
    errorText.value = null;
    page.value = 1;
    total.value = 0;
    selectedId.value = null;
  }

  /** 按查询上下文读取图片，可在刷新当前页时保留仍存在的选中项。 */
  async function load(
    context: AssetImageQueryContext,
    targetPage = page.value,
    preserveSelection = false
  ): Promise<void> {
    const keyword = context.keyword.trim();
    const folderId = context.node?.nodeType === 'folder' ? context.node.key : undefined;
    const ownerId = context.node?.nodeType === 'owner' ? context.node.ownerId : undefined;

    if (keyword) {
      return runFetch(
        () =>
          fetchAssetImageSearch({
            keyword,
            folderId,
            ownerId,
            all: context.scopeAll,
            page: targetPage,
            pageSize: pageSize.value
          }),
        targetPage,
        preserveSelection
      );
    }

    // 浏览态只有具体文件夹有直属数据，账号根节点和未选中状态直接清空列表。
    if (!folderId) {
      clear();
      return;
    }

    return runFetch(
      () => fetchAssetImageList({ folderId, page: targetPage, pageSize: pageSize.value }),
      targetPage,
      preserveSelection
    );
  }

  /** 标记当前选中的图片。 */
  function select(item: ApiManagement.AssetImage) {
    selectedId.value = item.id;
  }

  return {
    items,
    loading,
    errorText,
    page,
    pageSize,
    total,
    selectedId,
    load,
    clear,
    select
  };
}
