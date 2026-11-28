import { onScopeDispose, ref, watch } from 'vue';
import type { CascaderOption } from 'naive-ui';
import { fetchAssetFolderTree, fetchAssetFolderTreeAll } from '@/service/api';

type MoveSource = Pick<ApiManagement.AssetImage, 'id' | 'folderId'>;
/** 保留真实目录层级；当前位置有子目录时保留为仅展开节点。 */
function collectOptions(nodes: ApiManagement.AssetFolderTreeNode[], excludedId: string): CascaderOption[] {
  return nodes.flatMap(node => {
    const children = collectOptions(node.children, excludedId);
    const navigationOnly = node.id === excludedId;
    if (navigationOnly && !children.length) return [];
    return [
      {
        label: node.name,
        value: node.id,
        ...(children.length ? { children } : {}),
        ...(navigationOnly ? { navigationOnly: true } : {})
      }
    ];
  });
}

/** 全部视图按账号分组，账号节点本身不是文件夹。 */
function buildOptions(owners: ApiManagement.AssetFolderOwnerTree[], excludedId: string, scopeAll: boolean) {
  return owners.flatMap(({ owner, children }): CascaderOption[] => {
    const folders = collectOptions(children, excludedId);
    if (!scopeAll || !folders.length) return folders;
    return [{ label: owner.username, value: `owner:${owner.id}`, navigationOnly: true, children: folders }];
  });
}

/** 按文件夹完整路径匹配搜索词，不将仅供展开的节点作为结果。 */
export function filterAssetImageMoveOption(pattern: string, option: CascaderOption, path: CascaderOption[]) {
  if (option.navigationOnly) return false;
  const normalize = (text: string) =>
    text
      .trim()
      .replace(/\s*\/\s*/g, '/')
      .toLowerCase();
  return normalize(path.map(node => node.label).join('/')).includes(normalize(pattern));
}

/** 读取当前查看范围内的移动目标，忽略已失效的响应。 */
export function useAssetImageMoveOptions(getItem: () => MoveSource | null, getScopeAll: () => boolean) {
  const options = ref<CascaderOption[]>([]);
  const loading = ref(false);
  const loadError = ref(false);
  let requestId = 0;

  watch(
    [() => getItem()?.id, () => getItem()?.folderId, getScopeAll],
    () => {
      requestId += 1;
      options.value = [];
      loading.value = false;
      loadError.value = false;
    },
    { flush: 'sync' }
  );

  onScopeDispose(() => {
    requestId += 1;
  });

  async function load() {
    const item = getItem();
    if (!item || loading.value) return false;
    const id = ++requestId;
    const { folderId } = item;
    const scopeAll = getScopeAll();
    loading.value = true;
    loadError.value = false;
    try {
      const { data, error } = await (scopeAll ? fetchAssetFolderTreeAll() : fetchAssetFolderTree());
      if (id !== requestId) return false;
      if (error || !Array.isArray(data?.owners)) {
        loadError.value = true;
        return false;
      }
      options.value = buildOptions(data.owners, folderId, scopeAll);
      return true;
    } catch {
      if (id === requestId) loadError.value = true;
      return false;
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  return { options, loading, loadError, load };
}
