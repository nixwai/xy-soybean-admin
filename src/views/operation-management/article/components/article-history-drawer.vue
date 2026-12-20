<script setup lang="ts">
import { computed, h, onDeactivated, shallowRef } from 'vue';
import { NAlert, NButton, NDataTable, NDrawer, NDrawerContent, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { formatDateTime } from '@/utils/datetime';
import { useAuth } from '@/hooks/business/auth';
import { usePaginatedList } from '@/hooks/common/paginated-list';
import { useArticleReviewStateStore } from '@/views/operation-management/store/article-review-state-store';

const article = shallowRef<Api.Article.ArticleSummary | null>(null);
const props = defineProps<{ entryPending: boolean }>();
const emit = defineEmits<{
  editVersion: [articleId: string, versionId: string];
  preview: [query: Api.Article.ContentQuery];
  contextChanged: [];
}>();

const { hasAuth } = useAuth();
/** 从历史版本编辑仍需文章编辑权限。 */
const canEdit = hasAuth(PERMISSION_CODE.ARTICLE_EDIT);

const reviewState = useArticleReviewStateStore();
const { items, loading, errorText, pagination, load, clear, reset } = usePaginatedList(reviewState.loadVersions, {
  createQuery: () => (article.value ? { articleId: article.value.id } : null)
});

/** 每次打开都从第一页加载，包括重复打开同一篇文章。 */
function open(value: Api.Article.ArticleSummary) {
  const changed = article.value?.id !== value.id;
  article.value = value;
  clear();
  if (changed) emit('contextChanged');
  void reset();
}

defineExpose({ open });

function statusMeta(status: Api.Article.VersionStatus) {
  if (status === 'published') return { label: '已发布', type: 'success' as const };
  if (status === 'rejected') return { label: '已驳回', type: 'error' as const };
  return { label: '待审核', type: 'warning' as const };
}

function renderVersion(row: Api.Article.VersionSummary) {
  return h(NSpace, { size: 6, align: 'center', wrap: false }, () => [
    h(
      NButton,
      {
        text: true,
        type: 'primary',
        'aria-haspopup': 'dialog',
        onClick: () => emit('preview', { id: row.articleId, versionId: row.id })
      },
      () => `v${row.version}`
    ),
    row.id === article.value?.currentVersionId ? h(NTag, { size: 'small', type: 'success' }, () => '当前版本') : null
  ]);
}

const columns = computed<DataTableColumns<Api.Article.VersionSummary>>(() => {
  const versionColumns: DataTableColumns<Api.Article.VersionSummary> = [
    {
      title: '版本',
      key: 'version',
      width: 150,
      render: renderVersion
    },
    { title: '标题', key: 'title', minWidth: 140, ellipsis: { tooltip: true } },
    {
      title: '状态',
      key: 'status',
      width: 90,
      render: row => {
        const meta = statusMeta(row.status);
        return h(NTag, { size: 'small', type: meta.type }, () => meta.label);
      }
    },
    { title: '提交人', key: 'submittedByName', width: 100, ellipsis: { tooltip: true } },
    { title: '提交时间', key: 'submittedAt', width: 165, render: row => formatDateTime(row.submittedAt) },
    { title: '发布人', key: 'publishedByName', width: 100, render: row => row.publishedByName ?? '-' },
    { title: '发布时间', key: 'publishedAt', width: 165, render: row => formatDateTime(row.publishedAt) }
  ];

  if (!canEdit) return versionColumns;
  const editBlockReason = errorText.value ?? (article.value ? reviewState.editBlockReason(article.value.id) : null);
  return [
    ...versionColumns,
    {
      title: '操作',
      key: 'actions',
      width: 125,
      render: row =>
        h(
          NButton,
          {
            size: 'small',
            type: 'primary',
            secondary: true,
            disabled: props.entryPending || loading.value || Boolean(editBlockReason),
            title: editBlockReason ?? undefined,
            onClick: () => emit('editVersion', row.articleId, row.id)
          },
          () => '从此版本编辑'
        )
    }
  ];
});

function handleDrawerVisibility(show: boolean) {
  if (show || !article.value) return;
  article.value = null;
  clear();
  // 丢弃上次提交的文章编号；空查询不发起请求。
  void reset();
  emit('contextChanged');
}
onDeactivated(() => handleDrawerVisibility(false));
</script>

<template>
  <NDrawer :show="Boolean(article)" :width="920" @update:show="handleDrawerVisibility">
    <NDrawerContent title="历史版本" closable>
      <NSpace vertical :size="16">
        <NAlert v-if="errorText" type="error">
          {{ errorText }}
          <NButton text class="ml-8px" @click="load">重试加载</NButton>
        </NAlert>
        <NDataTable
          remote
          size="small"
          :columns="columns"
          :data="items"
          :loading="loading"
          :pagination="pagination"
          :row-key="row => row.id"
        />
      </NSpace>
    </NDrawerContent>
  </NDrawer>
</template>
