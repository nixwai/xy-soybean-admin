<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { NButton } from 'naive-ui';
import { IMAGE_UPLOAD_MAX_MIB, IMAGE_UPLOAD_TYPES } from '@/constants/image-upload';
import { ASSET_IMAGE_BATCH_MAX_FILES, ASSET_IMAGE_BATCH_MAX_MIB } from '../utils/asset-image-upload-files';
import { useAssetImageUpload } from '../hooks/use-asset-image-upload';

defineOptions({ name: 'AssetImageUpload' });

const props = defineProps<{
  folderId: string;
  canUpload: boolean;
}>();

const emit = defineEmits<{
  uploaded: [result: ApiManagement.AssetImageUploadResponse];
}>();

const { upload, uploading } = useAssetImageUpload();
const pickerRef = useTemplateRef<HTMLInputElement>('pickerRef');
const dragging = ref(false);

/** 校验并上传当前文件夹下的图片。 */
async function handleFiles(files: readonly File[]) {
  if (!props.canUpload || uploading.value) return;

  const result = await upload(props.folderId, files);
  if (!result) return;

  if (result.failed.length) {
    window.$message?.warning(`成功上传 ${result.successCount} 张，${result.failed.length} 张失败`);
  } else {
    window.$message?.success(`成功上传 ${result.successCount} 张图片`);
  }
  emit('uploaded', result);
}

/** 将一次选择作为同一批次提交，并允许重新选择相同文件。 */
function handlePicker(event: Event) {
  const picker = event.currentTarget as HTMLInputElement;
  void handleFiles(Array.from(picker.files ?? []));
  picker.value = '';
}

/** 接收拖拽到上传区域的文件。 */
function handleDrop(event: DragEvent) {
  dragging.value = false;
  const files = event.dataTransfer?.files ? [...event.dataTransfer.files] : [];
  void handleFiles(files);
}

function handleDragOver(event: DragEvent) {
  event.preventDefault();
  dragging.value = true;
}

function handleDragLeave() {
  dragging.value = false;
}
</script>

<template>
  <div
    class="upload-guide mb-16px"
    :class="{ 'upload-guide--dragging': dragging }"
    @dragenter.prevent="handleDragOver"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop.prevent="handleDrop"
  >
    <div class="upload-guide__icon">
      <icon-ic-round-upload class="text-24px" />
    </div>
    <div class="min-w-0 flex-1">
      <div class="font-600">将图片拖到这里上传</div>
      <div id="asset-image-upload-hint" class="mt-4px text-12px text-#999">
        支持 {{ IMAGE_UPLOAD_TYPES.label }}。单张不超过 {{ IMAGE_UPLOAD_MAX_MIB }} MiB，每批最多
        {{ ASSET_IMAGE_BATCH_MAX_FILES }} 张，总大小不超过 {{ ASSET_IMAGE_BATCH_MAX_MIB }} MiB。
      </div>
    </div>
    <div v-if="canUpload" class="ml-auto flex-none">
      <input
        ref="pickerRef"
        type="file"
        :accept="IMAGE_UPLOAD_TYPES.accept"
        multiple
        hidden
        :disabled="uploading"
        @change="handlePicker"
      />
      <NButton secondary :loading="uploading" aria-describedby="asset-image-upload-hint" @click="pickerRef?.click()">
        选择本地图片
      </NButton>
    </div>
  </div>
</template>

<style scoped>
.upload-guide {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 14px;
  min-height: 76px;
  padding: 16px 20px;
  border: 1px dashed var(--n-border-color);
  border-radius: 8px;
  background: rgba(24, 160, 88, 0.02);
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.upload-guide--dragging {
  border-color: var(--n-primary-color);
  background: rgba(24, 160, 88, 0.08);
}

.upload-guide__icon {
  display: grid;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  place-items: center;
  color: var(--n-primary-color);
  border-radius: 8px;
  background: rgba(24, 160, 88, 0.1);
}

@media (max-width: 1400px) {
  .upload-guide {
    gap: 12px;
    padding-right: 16px;
    padding-left: 16px;
  }
}
</style>
