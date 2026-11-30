<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import { NAlert, NButton, NCascader, NModal, NSpace, NSpin } from 'naive-ui';
import type { CascaderOption, CascaderProps } from 'naive-ui';
import { useAssetContextStore } from '@/views/operation-management/asset/store';
import { useAssetImageMove } from '../hooks/use-asset-image-move';
import { filterAssetImageMoveOption, useAssetImageMoveOptions } from '../hooks/use-asset-image-move-options';

const assetContext = useAssetContextStore();
const emit = defineEmits<{ success: [id: string] }>();
const item = shallowRef<ApiManagement.AssetImage | null>(null);
const visible = ref(false);
const targetFolderId = ref<string | null>(null);
const { options, loading, loadError, load } = useAssetImageMoveOptions(
  () => item.value,
  () => assetContext.scopeAll
);
const { submitting, submit } = useAssetImageMove(id => {
  close();
  emit('success', id);
});

function close() {
  visible.value = false;
  item.value = null;
  targetFolderId.value = null;
}

/** 立即打开弹窗，目标文件夹由弹窗内的选择器异步加载。 */
function open(target: ApiManagement.AssetImage) {
  if (submitting.value) return;
  item.value = target;
  targetFolderId.value = null;
  visible.value = true;
  void load();
}

/** 保留账号和当前位置的展开能力，但不为其显示选择框。 */
const renderOptionPrefix: CascaderProps['renderPrefix'] = ({ option, node }) => (option.navigationOnly ? null : node);

function selectFolder(value: string | number | null, option: CascaderOption | null) {
  if (value === null || (typeof value === 'string' && option && !option.navigationOnly)) {
    targetFolderId.value = value;
  }
}

defineExpose({ open, close });
</script>

<template>
  <NModal
    :show="visible"
    preset="card"
    title="修改图片位置"
    class="w-440px"
    :mask-closable="false"
    @update:show="show => !show && close()"
  >
    <NAlert v-if="loadError" type="error" title="目标文件夹加载失败">
      <NButton text type="primary" @click="load">重试</NButton>
    </NAlert>
    <NSpin v-else :show="loading" size="small">
      <NCascader
        :value="targetFolderId"
        :options="options"
        :filter="filterAssetImageMoveOption"
        :render-prefix="renderOptionPrefix"
        :disabled="loading || submitting"
        :placeholder="loading ? '正在加载目标文件夹…' : '请选择或搜索目标文件夹'"
        check-strategy="all"
        filterable
        clearable
        show-path
        aria-label="目标文件夹"
        @update:value="selectFolder"
      />
    </NSpin>
    <template #footer>
      <NSpace justify="end">
        <NButton @click="close">取消</NButton>
        <NButton
          type="primary"
          :loading="submitting"
          :disabled="loading || loadError || !targetFolderId"
          @click="item && submit(item, targetFolderId)"
        >
          确定
        </NButton>
      </NSpace>
    </template>
  </NModal>
</template>
