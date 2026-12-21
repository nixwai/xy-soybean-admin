<script setup lang="ts">
import { onBeforeUnmount, onDeactivated, ref, shallowRef } from 'vue';
import { NAlert, NButton, NModal, NSpin } from 'naive-ui';
import { fetchArticleReviewDetail } from '@/service/api';
import ArticlePhonePreview from '@/views/operation-management/components/article-phone-preview.vue';
import { analyzeArticleHtml, readStoredArticleImages } from '@/views/operation-management/utils/article-html';

const target = shallowRef<string | null>(null);
const content = shallowRef<Pick<Api.Article.ReviewDetail, 'title' | 'summary' | 'bodyHtml'> | null>(null);
const loading = ref(false);
const failed = ref(false);

/** 仅当前审核版本可以接收正文；关闭及重开都会作废旧请求。 */
async function load(versionId: string) {
  target.value = versionId;
  content.value = null;
  loading.value = true;
  failed.value = false;
  try {
    const { data, error } = await fetchArticleReviewDetail({ versionId });
    if (target.value !== versionId) return;
    if (error || !data || data.versionId !== versionId) {
      failed.value = true;
      return;
    }
    const body = analyzeArticleHtml(data.bodyHtml, new Set(readStoredArticleImages(data.bodyHtml)));
    content.value = { title: data.title, summary: data.summary, bodyHtml: body.html };
  } catch {
    if (target.value === versionId) failed.value = true;
  } finally {
    if (target.value === versionId) loading.value = false;
  }
}

function open(item: Pick<Api.Article.ReviewItem, 'versionId'>) {
  void load(item.versionId);
}

function close() {
  target.value = null;
}

function clearClosedContent() {
  if (!target.value) content.value = null;
}

function handleVisibility(show: boolean) {
  if (!show) close();
}

onBeforeUnmount(close);
onDeactivated(close);
defineExpose({ open, close });
</script>

<template>
  <NModal
    :show="Boolean(target)"
    preset="card"
    title="待审核文章预览"
    aria-label="待审核文章预览"
    closable
    style="width: min(428px, calc(100% - 24px))"
    @update:show="handleVisibility"
    @after-leave="clearClosedContent"
  >
    <div v-if="loading" class="min-h-300px flex items-center justify-center" role="status">
      <NSpin size="small" />
      <span class="ml-8px">正在加载待审核文章…</span>
    </div>
    <NAlert v-else-if="failed" type="error">
      无法加载文章预览
      <NButton v-if="target" text class="ml-8px" @click="load(target)">重试加载</NButton>
    </NAlert>
    <ArticlePhonePreview v-else-if="content" v-bind="content" />
  </NModal>
</template>
