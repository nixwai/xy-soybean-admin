import { ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import { fetchArticleCategoryOptions } from '@/service/api';

/** 分类选项接口的单页条数，循环翻页直到后端返回没有下一页。 */
const PAGE_SIZE = 100;

type ArticleCategorySelectOption = { label: string; value: string };

/** 供文章列表筛选和文章编辑共用的分类选项。 */
export const useArticleCategoryStore = defineStore('article-category-store', () => {
  const options = shallowRef<ArticleCategorySelectOption[]>([]);
  const loading = ref(false);
  const errorText = ref<string | null>(null);
  let generation = 0;
  let nextPage = 1;

  /** 逐页加载分类选项；失败后保留已加载的选项，从失败页重试。 */
  async function loadOptions() {
    if (loading.value) return;

    generation += 1;
    const current = generation;
    loading.value = true;

    try {
      while (true) {
        const { error, data } = await fetchArticleCategoryOptions({ page: nextPage, pageSize: PAGE_SIZE });

        if (generation !== current) return;

        if (error) {
          const { response } = error;
          const message = response?.data?.message || response?.data?.msg;
          errorText.value =
            typeof message === 'string' && message.trim() ? message : '未能获取文章分类，请检查网络或稍后重试。';
          return;
        }

        if (
          !data ||
          !Array.isArray(data.items) ||
          typeof data.hasNextPage !== 'boolean' ||
          (data.hasNextPage && !data.items.length) ||
          data.items.some(item => !item || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string')
        ) {
          errorText.value = '文章分类数据不完整，请重试。';
          return;
        }

        const previous = nextPage === 1 ? [] : options.value;
        const merged = [...previous, ...data.items.map(({ id, name }) => ({ label: name, value: id }))];
        options.value = [...new Map(merged.map(option => [option.value, option])).values()];
        nextPage = data.hasNextPage ? nextPage + 1 : 1;
        if (!data.hasNextPage) {
          errorText.value = null;
          return;
        }
      }
    } catch {
      if (generation === current) errorText.value = '未能加载分类选项，请重试。';
    } finally {
      if (generation === current) loading.value = false;
    }
  }

  /** 离开页面时清空选项，并让在途请求的结果失效。 */
  function reset() {
    generation += 1;
    nextPage = 1;
    options.value = [];
    loading.value = false;
    errorText.value = null;
  }

  return { options, loading, errorText, loadOptions, reset };
});
