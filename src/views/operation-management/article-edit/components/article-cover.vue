<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { NText } from 'naive-ui';
import { useArticleDraftStore } from '../store/article-draft-store';
import { useArticleCoverUpload } from '../hooks/use-article-cover-upload';

const props = defineProps<{ disabled: boolean }>();
const store = useArticleDraftStore();
const coverFileInputRef = useTemplateRef<HTMLInputElement>('coverFileInputRef');
const dragging = ref(false);
const { uploading, errorText, disabled, uploadFiles } = useArticleCoverUpload(() => props.disabled);

/** 提交选中的封面，同一文件可再次选择。 */
function handlePicker(event: Event) {
  const picker = event.currentTarget as HTMLInputElement;
  void uploadFiles(picker.files);
  picker.value = '';
}

function handleDrop(event: DragEvent) {
  dragging.value = false;
  void uploadFiles(event.dataTransfer?.files ?? null);
}
</script>

<template>
  <NCard title="封面图片" size="medium" :segmented="{ content: true }">
    <template #header-extra><NText depth="3" class="text-12px">建议比例 16:9</NText></template>
    <div class="cover-layout">
      <div class="cover-thumb">
        <img v-if="store.displayCoverUrl" :src="store.displayCoverUrl" alt="当前封面" referrerpolicy="no-referrer" />
        <NText v-else depth="3">暂无封面</NText>
      </div>
      <div class="min-w-0 flex flex-1">
        <input
          ref="coverFileInputRef"
          type="file"
          accept="image/jpeg,image/png"
          hidden
          :disabled="disabled"
          @change="handlePicker"
        />
        <NButton
          dashed
          block
          size="large"
          class="cover-zone"
          :type="dragging ? 'primary' : 'default'"
          :disabled="disabled"
          :loading="uploading"
          aria-describedby="article-cover-hint"
          @dragover.prevent="dragging = !disabled"
          @dragleave="dragging = false"
          @drop.prevent.stop="handleDrop"
          @click="coverFileInputRef?.click()"
        >
          {{ uploading ? '正在上传封面…' : '点击上传或将图片拖到此处' }}
        </NButton>
      </div>
    </div>
    <div class="mt-8px flex items-center justify-between gap-12px">
      <NText v-if="errorText" type="error" class="text-12px" role="alert">{{ errorText }}</NText>
      <NText v-else id="article-cover-hint" depth="3" class="text-12px">单张 JPG / PNG，不超过 5 MiB</NText>
      <NButton
        v-if="store.displayCoverUrl"
        text
        size="tiny"
        type="error"
        :disabled="disabled"
        @click="store.setForm({ coverUrl: null })"
      >
        移除封面
      </NButton>
    </div>
  </NCard>
</template>

<style scoped>
.cover-layout {
  display: flex;
  gap: 16px;
}

.cover-thumb {
  position: relative;
  display: grid;
  width: clamp(100px, 50%, 268px);
  aspect-ratio: 16 / 9;
  place-items: center;
  overflow: hidden;
  border-radius: 8px;
  background: rgb(24 160 88 / 9%);
}

.cover-thumb img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

.cover-zone {
  height: auto;
}
</style>
