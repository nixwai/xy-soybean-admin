import { watch } from 'vue';
import { fetchArticleVersionList } from '@/service/api';
import { useArticlePage } from '../../hooks/use-article-page';

/** 在历史目标就绪或切换时加载版本，关闭目标则作废旧请求。 */
export function useArticleVersionList(articleId: () => string | undefined, fetchVersions = fetchArticleVersionList) {
  const query = useArticlePage(fetchVersions, { articleId: '' });
  watch(
    articleId,
    id => {
      query.clear();
      if (id) void query.search({ articleId: id });
    },
    { immediate: true }
  );
  return query;
}
