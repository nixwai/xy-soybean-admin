<script setup lang="ts">
import { computed, h, onDeactivated, shallowRef } from 'vue';
import { NAlert, NButton, NDataTable, NDrawer, NDrawerContent, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { formatDateTime } from '@/utils/datetime';
import { fetchArticleVersionList } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import { usePaginatedList } from '@/hooks/common/paginated-list';

const article = shallowRef<Api.Article.ArticleSummary | null>(null);
const props = defineProps<{ entryPending: boolean }>();
const emit = defineEmits<{ editVersion: [articleId: string, versionId: string]; contextChanged: [] }>();

const { hasAuth } = useAuth();
/** 版本入口的编辑权限在组件创建时判定一次。 */
const canEdit = hasAuth(PERMISSION_CODE.ARTICLE_EDIT);

const { items, loading, errorText, pagination, load, clear, reset } = usePaginatedList(fetchArticleVersionList, {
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

function renderVersion(row: Api.Article.VersionSummary) {
  return h(NSpace, { size: 6, align: 'center', wrap: false }, () => [
    canEdit
      ? h(
          NButton,
          {
            text: true,
            type: 'primary',
            disabled: props.entryPending,
            onClick: () => emit('editVersion', row.articleId, row.id)
          },
          () => `v${row.version}`
        )
      : `v${row.version}`,
    row.id === article.value?.currentVersionId ? h(NTag, { size: 'small', type: 'success' }, () => '当前版本') : null
  ]);
}

const columns = computed<DataTableColumns<Api.Article.VersionSummary>>(() => {
  const versionColumns: DataTableColumns<Api.Article.VersionSummary> = [
    {
      title: '版本',
      key: 'version',
      width: 120,
      render: renderVersion
    },
    { title: '标题', key: 'title', minWidth: 140, ellipsis: { tooltip: true } },
    { title: '发布人', key: 'publishedByName', width: 100, ellipsis: { tooltip: true } },
    { title: '发布时间', key: 'publishedAt', width: 165, render: row => formatDateTime(row.publishedAt) }
  ];

  if (!canEdit) return versionColumns;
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
            disabled: props.entryPending,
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
  <NDrawer :show="Boolean(article)" :width="800" @update:show="handleDrawerVisibility">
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
