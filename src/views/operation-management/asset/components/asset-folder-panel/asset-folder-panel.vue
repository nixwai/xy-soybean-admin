<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue';
import { NButton, NCard, NDropdown, NEmpty, NSpace, NSpin, NSwitch, NTree } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { useAuth } from '@/hooks/business/auth';
import { useAssetFolderContextMenu } from './hooks/use-asset-folder-context-menu';
import { useAssetFolderTree } from './hooks/use-asset-folder-tree';
import AssetFolderSearch from './components/asset-folder-search.vue';
import FolderDeleteModal from './components/folder-delete-modal.vue';
import FolderFormModal from './components/folder-form-modal.vue';

defineOptions({
  name: 'AssetFolderPanel'
});

const { hasAuth } = useAuth();
/** 顶层新建入口仅要求新建权限；全部视图的进入已由 canViewAll 在范围切换处收口。 */
const canCreateTopLevel = computed(() => hasAuth(PERMISSION_CODE.ASSET_FOLDER_CREATE));
const hasAllAssetRead = computed(() => hasAuth(PERMISSION_CODE.ASSET_FOLDER_ALL));

const {
  canViewAll,
  changeScope,
  expandedKeys,
  loadTree,
  loading,
  personalOwnerNode,
  scopeAll,
  selectedKeys,
  treeData,
  query
} = useAssetFolderTree();
const { closeContextMenu, contextMenu, contextOptions, contextTarget, nodeProps } = useAssetFolderContextMenu();

const folderFormModalRef = useTemplateRef('folderFormModalRef');
const folderDeleteModalRef = useTemplateRef('folderDeleteModalRef');

/** 右键菜单动作分派，节点是否可操作由各动作流程判断。 */
function handleContextMenuSelect(key: string | number) {
  closeContextMenu();
  const target = contextTarget.value;
  if (!target) return;
  if (key === 'create') folderFormModalRef.value?.openCreate(target);
  else if (key === 'rename') folderFormModalRef.value?.openRename(target);
  else if (key === 'delete') folderDeleteModalRef.value?.open(target);
}

/** 顶层新建入口：全部视图手动指定拥有者，个人视图默认当前账号。 */
function handleCreateTopLevel() {
  if (scopeAll.value) folderFormModalRef.value?.openGlobalCreate();
  else folderFormModalRef.value?.openCreate(personalOwnerNode.value);
}

onMounted(() => void loadTree());
</script>

<template>
  <NCard class="w-320px shrink-0" :bordered="false" title="素材文件夹">
    <template #header-extra>
      <NSpace align="center" :size="6">
        <NSwitch
          v-if="hasAllAssetRead"
          :value="scopeAll"
          :disabled="!canViewAll"
          :rail-style="() => ({ minWidth: '72px' })"
          size="small"
          aria-label="素材查看范围"
          @update:value="changeScope"
        >
          <template #checked>全部</template>
          <template #unchecked>个人</template>
        </NSwitch>
        <NButton
          v-if="canCreateTopLevel"
          quaternary
          circle
          size="small"
          :title="scopeAll ? '为指定管理员新建文件夹' : '新建顶层文件夹'"
          :aria-label="scopeAll ? '为指定管理员新建文件夹' : '新建顶层文件夹'"
          @click="handleCreateTopLevel"
        >
          <template #icon>
            <icon-ic-round-plus class="text-icon" />
          </template>
        </NButton>
      </NSpace>
    </template>
    <NSpin :show="loading">
      <AssetFolderSearch v-model:query="query" style="margin-bottom: 10px" />
      <NTree
        v-if="treeData.length"
        v-model:selected-keys="selectedKeys"
        v-model:expanded-keys="expandedKeys"
        block-line
        selectable
        :data="treeData"
        :node-props="nodeProps"
        class="min-h-420px"
      />
      <NEmpty v-else description="暂无素材文件夹" class="py-40px" />
    </NSpin>
  </NCard>

  <NDropdown
    placement="bottom-start"
    trigger="manual"
    :show="contextMenu.show"
    :x="contextMenu.x"
    :y="contextMenu.y"
    :options="contextOptions"
    @select="handleContextMenuSelect"
    @clickoutside="closeContextMenu"
  />

  <FolderFormModal ref="folderFormModalRef" @success="loadTree" />
  <FolderDeleteModal ref="folderDeleteModalRef" @success="loadTree" />
</template>
