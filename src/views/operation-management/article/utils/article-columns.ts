import { h } from 'vue';
import { NButton, NSpace, NSwitch } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { formatDateTime } from '@/views/system-management/utils/datetime';

type ArticleColumnOptions = {
  canEdit: boolean;
  canChangeStatus: boolean;
  entryPending: boolean;
  updatingId: string | null;
  onEdit: (articleId: string) => void;
  onHistory: (row: Api.Article.ArticleSummary) => void;
  onStatus: (row: Api.Article.ArticleSummary) => Promise<void>;
};

function renderArticleStatus(row: Api.Article.ArticleSummary, options: ArticleColumnOptions) {
  return h(
    NSwitch,
    {
      value: row.isOnline,
      size: 'small',
      'aria-label': `文章「${row.title}」上下架`,
      disabled: !options.canChangeStatus || Boolean(options.updatingId),
      loading: options.updatingId === row.id,
      onUpdateValue: () => options.onStatus(row)
    },
    { checked: () => '上架', unchecked: () => '下架' }
  );
}

function renderArticleActions(row: Api.Article.ArticleSummary, options: ArticleColumnOptions) {
  return h(
    NSpace,
    { wrap: false, size: 8 },
    {
      default: () => [
        options.canEdit
          ? h(
              NButton,
              {
                size: 'small',
                secondary: true,
                disabled: options.entryPending,
                onClick: () => options.onEdit(row.id)
              },
              () => '编辑'
            )
          : null,
        h(NButton, { size: 'small', secondary: true, onClick: () => options.onHistory(row) }, () => '历史')
      ]
    }
  );
}

/** 文章表格按权限提供编辑、历史及上下架操作。 */
export function createArticleColumns(options: ArticleColumnOptions): DataTableColumns<Api.Article.ArticleSummary> {
  return [
    { title: '文章标题', key: 'title', minWidth: 200, ellipsis: { tooltip: true } },
    { title: '分类', key: 'categoryName', width: 120, ellipsis: { tooltip: true } },
    { title: '当前版本', key: 'version', width: 90, render: row => `v${row.version}` },
    {
      title: '状态',
      key: 'isOnline',
      width: 100,
      render: row => renderArticleStatus(row, options)
    },
    { title: '创建人', key: 'createdByName', width: 110, ellipsis: { tooltip: true } },
    { title: '创建时间', key: 'createdAt', width: 165, render: row => formatDateTime(row.createdAt) },
    { title: '发布人', key: 'publishedByName', width: 110, ellipsis: { tooltip: true } },
    { title: '发布时间', key: 'publishedAt', width: 165, render: row => formatDateTime(row.publishedAt) },
    {
      title: '操作',
      key: 'actions',
      width: 70 + (options.canEdit ? 64 : 0),
      fixed: 'right',
      render: row => renderArticleActions(row, options)
    }
  ];
}
