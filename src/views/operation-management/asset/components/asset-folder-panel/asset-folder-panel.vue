<script setup lang="ts">
import { onDeactivated, useTemplateRef } from 'vue';
import { NButton, NCard, NDropdown, NEmpty, NSpace, NSpin, NSwitch, NTree } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { useListActivation } from '@/hooks/common/list-activation';
import { useAssetFolderContextMenu } from './hooks/use-asset-folder-context-menu';
import { useAssetFolderDelete } from './hooks/use-asset-folder-delete';
import { useAssetFolderTree } from './hooks/use-asset-folder-tree';
import AssetFolderSearch from './components/asset-folder-search.vue';
import FolderFormModal from './components/folder-form-modal.vue';

defineOptions({
  name: 'AssetFolderPanel'
});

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
const { open: openFolderDelete } = useAssetFolderDelete({ onSuccess: loadTree });

/** 分派右键菜单动作，删除仅接受文件夹节点。 */
function handleContextMenuSelect(key: string | number) {
  closeContextMenu();
  const target = contextTarget.value;
  if (!target) return;
  if (key === 'create') folderFormModalRef.value?.openCreate(target);
  else if (key === 'rename') folderFormModalRef.value?.openRename(target);
  else if (key === 'delete' && target.nodeType === 'folder') openFolderDelete(target);
}

/** 顶层新建入口：全部视图手动指定拥有者，个人视图默认当前账号。 */
function handleCreateTopLevel() {
  if (scopeAll.value) folderFormModalRef.value?.openGlobalCreate();
  else folderFormModalRef.value?.openCreate(personalOwnerNode.value);
}

useListActivation(loadTree);
onDeactivated(closeContextMenu);
</script>

<template>
  <NCard class="w-320px shrink-0" :bordered="false" title="素材文件夹">
    <template #header-extra>
      <NSpace align="center" :size="6">
        <NSwitch
          v-permission="PERMISSION_CODE.ASSET_FOLDER_ALL"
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
        <!-- 顶层新建入口仅要求新建权限；全部视图的进入已由 canViewAll 在范围切换处收口。 -->
        <NButton
          v-permission="PERMISSION_CODE.ASSET_FOLDER_CREATE"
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
</template>
