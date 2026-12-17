<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { NImage, NText } from 'naive-ui';
import type { ImageInst } from 'naive-ui';
import { COVER_IMAGE_UPLOAD_TYPES, IMAGE_UPLOAD_MAX_MIB } from '@/constants/image-upload';
import { isArticleImageUrl } from '@/views/operation-management/utils/article-image-url';
import { useArticleDraftStore } from '../store/article-draft-store';
import { useArticleCoverUpload } from '../hooks/use-article-cover-upload';

const props = defineProps<{ disabled: boolean }>();
const store = useArticleDraftStore();
const displayCoverUrl = computed(() => {
  const { coverUrl } = store.form;
  return isArticleImageUrl(coverUrl) ? coverUrl : null;
});
const coverImageRef = useTemplateRef<ImageInst>('coverImageRef');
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
        <template v-if="displayCoverUrl">
          <NImage
            :key="displayCoverUrl"
            ref="coverImageRef"
            class="cover-image"
            :src="displayCoverUrl"
            width="100%"
            height="100%"
            object-fit="cover"
            aria-hidden="true"
            :img-props="{ alt: '', referrerpolicy: 'no-referrer' }"
            :previewed-img-props="{ alt: '当前封面', referrerpolicy: 'no-referrer' }"
          />
          <button
            type="button"
            class="cover-preview-trigger"
            aria-label="放大预览封面图片"
            @click="coverImageRef?.showPreview()"
          ></button>
        </template>
        <NText v-else depth="3">暂无封面</NText>
      </div>
      <div class="min-w-0 flex flex-1">
        <input
          ref="coverFileInputRef"
          type="file"
          :accept="COVER_IMAGE_UPLOAD_TYPES.accept"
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
      <NText v-else id="article-cover-hint" depth="3" class="text-12px">
        支持 {{ COVER_IMAGE_UPLOAD_TYPES.label }}，单张不超过 {{ IMAGE_UPLOAD_MAX_MIB }} MiB
      </NText>
      <NButton
        v-if="displayCoverUrl"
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

.cover-image,
.cover-preview-trigger {
  position: absolute;
  inset: 0;
}

.cover-preview-trigger {
  background: transparent;
  cursor: zoom-in;
}

.cover-preview-trigger:focus-visible {
  outline: 2px solid white;
  outline-offset: -4px;
  box-shadow: inset 0 0 0 2px black;
}

.cover-zone {
  height: auto;
}
</style>
