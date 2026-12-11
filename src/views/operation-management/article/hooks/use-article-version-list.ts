import { watch } from 'vue';
import { fetchArticleVersionList } from '@/service/api';
import { usePaginatedList } from '@/hooks/common/paginated-list';

/** 在历史目标就绪或切换时加载版本，关闭目标则作废旧请求。 */
export function useArticleVersionList(articleId: () => string | undefined, fetchVersions = fetchArticleVersionList) {
  const list = usePaginatedList(fetchVersions, {
    createQuery: () => {
      const id = articleId();
      return id ? { articleId: id } : null;
    }
  });

  watch(articleId, () => {
    list.clear();
    void list.reset();
  });
  void list.load();

  return list;
}
