import { getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue';
import type { SelectOption } from 'naive-ui';
import { fetchArticleCategoryOptions } from '@/service/api';

/** 按文章读取权限加载分页分类，供各列表共用同一组选项。 */
export function useArticleCategoryOptions() {
  const options = shallowRef<SelectOption[]>([]);
  const loading = ref(false);
  const pageSize = 100;
  const errorText = ref<string | null>(null);
  let active = true;
  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
      loading.value = false;
    });

  async function loadOptions() {
    if (!active || loading.value) return;
    loading.value = true;
    errorText.value = null;
    try {
      let allOptions: SelectOption[] = [];
      for (let page = 1; ; page += 1) {
        const { error, data } = await fetchArticleCategoryOptions({ page, pageSize });
        if (!active) return;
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
      if (active) errorText.value = '未能加载分类选项，请重试。';
    } finally {
      loading.value = false;
    }
  }

  return { options, loading, errorText, loadOptions };
}
