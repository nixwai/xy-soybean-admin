import { computed, reactive, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchAssetFolderTreeAll, fetchAssetFolderTree } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
import { useAuth } from '@/hooks/business/auth';
import { useAssetContextStore } from '@/views/operation-management/asset/store';
import type { AssetTreeQueryModel } from '@/views/operation-management/asset/typings';
import {
  buildAssetTree,
  buildPersonalAssetTree,
  createOwnerAssetNode,
  filterAssetTree,
  findAssetTreeNode
} from '../utils/asset-tree';

/** 管理素材文件夹树的数据源、节点选中，并把查看范围与选中结果同步到页面共享上下文。 */
export function useAssetFolderTree() {
  const { hasAuth } = useAuth();
  const authStore = useAuthStore();
  const assetContext = useAssetContextStore();
  /** 是否具备查看全部账号素材的权限。 */
  const canViewAll = computed(() => hasAuth(PERMISSION_CODE.ASSET_FOLDER_ALL));
  const loading = ref(false);
  const { scopeAll } = storeToRefs(assetContext);
  const selectedKeys = ref<string[]>([]);
  const expandedKeys = ref<string[]>([]);
  const owners = ref<ApiManagement.AssetFolderOwnerTree[]>([]);
  const query = reactive<AssetTreeQueryModel>({ keyword: '' });
  let loadedScope: boolean | undefined;
  let lastRequest = 0;
  /** 全部视图保留账号根节点，个人视图仅展示当前账号的顶层文件夹。 */
  const completeTreeData = computed(() =>
    scopeAll.value ? buildAssetTree(owners.value) : buildPersonalAssetTree(owners.value)
  );
  const treeData = computed(() => filterAssetTree(completeTreeData.value, query));
  /** 顶层新建目标：优先取个人树根账号，取数完成前以当前登录账号兜底，展示名按后端约定回退为 ID。 */
  const personalOwnerNode = computed(() =>
    createOwnerAssetNode(
      owners.value[0]?.owner ?? { id: authStore.userInfo.userId, username: authStore.userInfo.userId }
    )
  );

  /** 按当前查看范围读取文件夹树，并清理已失效的展开与选中状态。 */
  async function loadTree() {
    const request = ++lastRequest;
    const scope = scopeAll.value;
    loading.value = true;
    try {
      const { data, error } = scope ? await fetchAssetFolderTreeAll() : await fetchAssetFolderTree();
      if (request !== lastRequest || error || !data) return;

      owners.value = data.owners;
      if (scope !== loadedScope) {
        expandedKeys.value = scope ? owners.value.map(group => createOwnerAssetNode(group.owner).key) : [];
        loadedScope = scope;
      } else {
        expandedKeys.value = expandedKeys.value.filter(key => findAssetTreeNode(completeTreeData.value, key));
      }
      if (selectedKeys.value.length && !findAssetTreeNode(completeTreeData.value, selectedKeys.value[0])) {
        selectedKeys.value = [];
      }
    } finally {
      if (request === lastRequest) loading.value = false;
    }
  }

  /** 切换查看范围，同时清空选中并重新取数。 */
  async function changeScope(value: boolean) {
    if (!canViewAll.value || scopeAll.value === value) return;
    assetContext.setScopeAll(value);
    selectedKeys.value = [];
    await loadTree();
  }

  watch([selectedKeys, completeTreeData], ([keys, tree]) => {
    assetContext.setSelectedNode(findAssetTreeNode(tree, keys[0]));
  });

  return {
    query,
    canViewAll,
    changeScope,
    expandedKeys,
    loadTree,
    loading,
    personalOwnerNode,
    scopeAll,
    selectedKeys,
    treeData
  };
}
