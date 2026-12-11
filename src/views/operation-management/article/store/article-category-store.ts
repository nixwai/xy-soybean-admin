import { ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import type { SelectOption } from 'naive-ui';
import { fetchArticleCategoryOptions } from '@/service/api';

/** 分类选项接口的单页条数，循环翻页直到后端返回没有下一页。 */
const PAGE_SIZE = 100;

/**
 * 文章管理页共享的分类选项。
 *
 * 文章列表与草稿两个面板的搜索区读取同一组选项，集中在此避免页面层层透传；
 * 页面挂载时加载、卸载时重置，在途请求由 generation 计数判定过期后丢弃。
 */
export const useArticleCategoryStore = defineStore('article-category-store', () => {
  const options = shallowRef<SelectOption[]>([]);
  const loading = ref(false);
  const errorText = ref<string | null>(null);
  let generation = 0;

  /** 拉取全部分类选项；加载中重复调用直接复用当前请求。 */
  async function loadOptions() {
    if (loading.value) return;

    generation += 1;
    const current = generation;
    loading.value = true;
    errorText.value = null;

    try {
      let allOptions: SelectOption[] = [];

      for (let page = 1; ; page += 1) {
        const { error, data } = await fetchArticleCategoryOptions({ page, pageSize: PAGE_SIZE });

        if (generation !== current) return;

        if (
          error ||
          !data ||
          !Array.isArray(data.items) ||
          typeof data.hasNextPage !== 'boolean' ||
          (data.hasNextPage && !data.items.length) ||
          data.items.some(item => !item || typeof item.id !== 'string' || typeof item.name !== 'string')
        ) {
          errorText.value = '未能加载分类选项，请重试。';
          return;
        }

        allOptions = [...allOptions, ...data.items.map(({ id, name }) => ({ label: name, value: id }))];

        if (!data.hasNextPage) break;
      }

      options.value = allOptions;
    } catch {
      if (generation === current) errorText.value = '未能加载分类选项，请重试。';
    } finally {
      if (generation === current) loading.value = false;
    }
  }

  /** 离开页面时清空选项，并让在途请求的结果失效。 */
  function reset() {
    generation += 1;
    options.value = [];
    loading.value = false;
    errorText.value = null;
  }

  return { options, loading, errorText, loadOptions, reset };
});
