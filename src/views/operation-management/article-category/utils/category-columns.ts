import { h } from 'vue';
import { NButton, NPopconfirm, NSpace } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { formatDateTime } from '@/views/system-management/utils/datetime';

type CategoryColumnOptions = {
  canUpdate: boolean;
  canDelete: boolean;
  deletingId: string | null;
  onEdit: (row: Api.Article.Category) => void;
  onDelete: (id: string) => Promise<void>;
};

function renderCategoryActions(row: Api.Article.Category, options: CategoryColumnOptions) {
  const { canUpdate, canDelete, deletingId, onEdit, onDelete } = options;
  return h(
    NSpace,
    { wrap: false, size: 8 },
    {
      default: () => [
        canUpdate
          ? h(
              NButton,
              { size: 'small', secondary: true, disabled: deletingId === row.id, onClick: () => onEdit(row) },
              () => '编辑'
            )
          : null,
        canDelete
          ? h(
              NPopconfirm,
              { onPositiveClick: () => onDelete(row.id) },
              {
                trigger: () =>
                  h(
                    NButton,
                    {
                      size: 'small',
                      secondary: true,
                      type: 'error',
                      loading: deletingId === row.id,
                      disabled: Boolean(deletingId)
                    },
                    () => '删除'
                  ),
                default: () => `确认删除分类「${row.name}」？`
              }
            )
          : null
      ]
    }
  );
}

/** 准备文章分类列表和已获授权的操作。 */
export function createCategoryColumns(options: CategoryColumnOptions): DataTableColumns<Api.Article.Category> {
  const { canUpdate, canDelete, deletingId, onEdit, onDelete } = options;
  const columns: DataTableColumns<Api.Article.Category> = [
    { title: '分类名称', key: 'name', minWidth: 180, ellipsis: { tooltip: true } },
    { title: '排序', key: 'sortOrder', width: 90 },
    { title: '创建人', key: 'createdByName', width: 140, ellipsis: { tooltip: true } },
    { title: '创建时间', key: 'createdAt', width: 175, render: row => formatDateTime(row.createdAt) },
    { title: '更新时间', key: 'updatedAt', width: 175, render: row => formatDateTime(row.updatedAt) }
  ];

  if (!canUpdate && !canDelete) return columns;

  return [
    ...columns,
    {
      title: '操作',
      key: 'actions',
      width: 140,
      fixed: 'right',
      render: row => renderCategoryActions(row, { canUpdate, canDelete, deletingId, onEdit, onDelete })
    }
  ];
}
