<script setup lang="ts">
import { computed, onActivated, onDeactivated, ref, shallowRef, useTemplateRef } from 'vue';
import { NAlert, NCard, NDataTable, NImagePreview, NSpace } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { fetchArticleReviewList } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { createArticleReviewSearch } from '../config/constants';
import { toArticleReviewFilters } from '../utils/article-filters';
import { createArticleReviewColumns } from '../utils/review-columns';
import { useArticleReviewActions } from '../hooks/use-article-review-actions';
import ArticleReviewPreviewModal from './article-review-preview-modal.vue';
import ArticleReviewPublishDialog from './article-review-publish-dialog.vue';
import ArticleReviewRejectDialog from './article-review-reject-dialog.vue';
import ArticleReviewSearch from './article-review-search.vue';

const { hasAuth } = useAuth();
const reviewPreviewRef = useTemplateRef('reviewPreviewRef');
const { query, items, loading, errorText, pagination, load, search, reset } = usePaginatedList(fetchArticleReviewList, {
  createQuery: createArticleReviewSearch,
  toFilters: toArticleReviewFilters
});
const { actingId, publish, reject } = useArticleReviewActions(load);
const coverPreviewUrl = ref('');
const coverPreviewVisible = ref(false);
const publishTarget = shallowRef<Api.Article.ReviewItem | null>(null);
const rejectTarget = shallowRef<Api.Article.ReviewItem | null>(null);

const columns = computed(() =>
  createArticleReviewColumns({
    canPublish: hasAuth(PERMISSION_CODE.ARTICLE_PUBLISH),
    actingId: actingId.value,
    onPreviewCover: coverUrl => {
      coverPreviewUrl.value = coverUrl;
      coverPreviewVisible.value = true;
    },
    onPreview: row => reviewPreviewRef.value?.open(row),
    onPublish: row => {
      publishTarget.value = row;
    },
    onReject: row => {
      rejectTarget.value = row;
    }
  })
);

async function confirmPublish() {
  const target = publishTarget.value;
  if (!target) return;
  try {
    await publish(target);
  } finally {
    publishTarget.value = null;
  }
}

async function confirmReject(reason: string | undefined) {
  const target = rejectTarget.value;
  if (!target) return;
  try {
    await reject(target, reason);
  } finally {
    rejectTarget.value = null;
  }
}

onActivated(load);
onDeactivated(() => {
  coverPreviewVisible.value = false;
  publishTarget.value = null;
  rejectTarget.value = null;
  reviewPreviewRef.value?.close();
});
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <ArticleReviewSearch v-model="query" :loading="loading" @search="search" @reset="reset" />
    </NCard>
    <NCard title="文章待审核" :bordered="false" class="card-wrapper">
      <NAlert v-if="errorText" type="error">{{ errorText }}</NAlert>
      <NDataTable
        remote
        size="small"
        :columns="columns"
        :data="items"
        :loading="loading"
        :pagination="pagination"
        :row-key="row => row.versionId"
        :scroll-x="1340"
      />
      <NImagePreview v-model:show="coverPreviewVisible" :src="coverPreviewUrl" />
    </NCard>
    <ArticleReviewPreviewModal ref="reviewPreviewRef" />
    <ArticleReviewPublishDialog
      :show="Boolean(publishTarget)"
      :busy="Boolean(actingId)"
      :item="publishTarget"
      @confirm="confirmPublish"
      @cancel="publishTarget = null"
    />
    <ArticleReviewRejectDialog
      :show="Boolean(rejectTarget)"
      :busy="Boolean(actingId)"
      :item="rejectTarget"
      @confirm="confirmReject"
      @cancel="rejectTarget = null"
    />
  </NSpace>
</template>

<style scoped>
:deep(.article-title-button),
:deep(.article-cover-link) {
  display: block;
  min-height: 24px;
  overflow: hidden;
  text-decoration: underline;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.article-title-button) {
  max-width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0;
  text-align: start;
}

:deep(.article-title-button:focus-visible),
:deep(.article-cover-link:focus-visible) {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}
</style>
