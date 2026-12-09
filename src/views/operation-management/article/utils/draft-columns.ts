import { h } from 'vue';
import { NButton, NPopconfirm, NSpace } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { formatDateTime } from '@/views/system-management/utils/datetime';

type DraftColumnOptions = {
  entryPending: boolean;
  deletingId: string | null;
  onResume: (id: string) => void;
  onDelete: (row: Api.Article.DraftSummary) => Promise<void>;
};

function renderDraftActions(row: Api.Article.DraftSummary, options: DraftColumnOptions) {
  const { entryPending, deletingId, onResume, onDelete } = options;
  return h(
    NSpace,
    { wrap: false, size: 8 },
    {
      default: () => [
        h(
          NButton,
          {
            size: 'small',
            type: 'primary',
            secondary: true,
            disabled: entryPending || deletingId === row.id,
            onClick: () => onResume(row.id)
          },
          () => '继续编辑'
        ),
        h(
          NPopconfirm,
          { onPositiveClick: () => onDelete(row) },
          {
            trigger: () =>
              h(
                NButton,
                {
                  size: 'small',
                  secondary: true,
                  type: 'error',
                  disabled: entryPending || Boolean(deletingId),
                  loading: deletingId === row.id
                },
                () => '删除'
              ),
            default: () => '删除后无法恢复，已发布版本不会受到影响。确认删除此草稿？'
          }
        )
      ]
    }
  );
}

/** 展示当前账号的草稿及继续编辑、永久删除操作。 */
export function createDraftColumns(options: DraftColumnOptions): DataTableColumns<Api.Article.DraftSummary> {
  const { entryPending, deletingId, onResume, onDelete } = options;
  return [
    {
      title: '草稿标题',
      key: 'title',
      minWidth: 200,
      ellipsis: { tooltip: true },
      render: row => row.title.trim() || '未命名草稿'
    },
    {
      title: '分类',
      key: 'categoryName',
      width: 150,
      ellipsis: { tooltip: true },
      render: row => row.categoryName ?? '-'
    },
    { title: '来源', key: 'articleId', width: 100, render: row => (row.articleId ? '已有文章' : '新文章') },
    { title: '创建时间', key: 'createdAt', width: 175, render: row => formatDateTime(row.createdAt) },
    { title: '最后保存', key: 'updatedAt', width: 175, render: row => formatDateTime(row.updatedAt) },
    {
      title: '操作',
      key: 'actions',
      width: 170,
      fixed: 'right',
      render: row => renderDraftActions(row, { entryPending, deletingId, onResume, onDelete })
    }
  ];
}
