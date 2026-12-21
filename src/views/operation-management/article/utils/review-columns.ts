import { h } from 'vue';
import { NButton, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { formatDateTime } from '@/utils/datetime';

type ArticleReviewColumnOptions = {
  canPublish: boolean;
  actingId: string | null;
  onPreviewCover: (coverUrl: string) => void;
  onPreview: (row: Api.Article.ReviewItem) => void;
  onPublish: (row: Api.Article.ReviewItem) => void;
  onReject: (row: Api.Article.ReviewItem) => void;
};

function renderCover(coverUrl: string, onPreview: (coverUrl: string) => void) {
  if (!/^https?:\/\//i.test(coverUrl)) return coverUrl;
  return h(
    'a',
    {
      class: 'article-cover-link',
      href: coverUrl,
      title: coverUrl,
      onClick: (event: MouseEvent) => {
        event.preventDefault();
        onPreview(coverUrl);
      }
    },
    coverUrl
  );
}

function renderActions(row: Api.Article.ReviewItem, options: ArticleReviewColumnOptions) {
  const buttons = [h(NButton, { size: 'small', secondary: true, onClick: () => options.onPreview(row) }, () => '预览')];
  if (options.canPublish) {
    buttons.push(
      h(
        NButton,
        {
          size: 'small',
          secondary: true,
          type: 'primary',
          disabled: Boolean(options.actingId),
          onClick: () => options.onPublish(row)
        },
        () => '发布'
      ),
      h(
        NButton,
        {
          size: 'small',
          secondary: true,
          type: 'error',
          disabled: Boolean(options.actingId),
          onClick: () => options.onReject(row)
        },
        () => '驳回'
      )
    );
  }
  return h(NSpace, { wrap: false, size: 8 }, { default: () => buttons });
}

/** 生成待审核文章列表的展示列和审核操作列。 */
export function createArticleReviewColumns(
  options: ArticleReviewColumnOptions
): DataTableColumns<Api.Article.ReviewItem> {
  return [
    {
      title: '文章标题',
      key: 'title',
      minWidth: 200,
      render: row =>
        h(
          'button',
          {
            type: 'button',
            class: 'article-title-button',
            title: row.title,
            'aria-haspopup': 'dialog',
            onClick: () => options.onPreview(row)
          },
          row.title
        )
    },
    {
      title: '封面',
      key: 'coverUrl',
      width: 220,
      render: row => renderCover(row.coverUrl, options.onPreviewCover)
    },
    { title: '分类', key: 'categoryName', width: 120, ellipsis: { tooltip: true } },
    { title: '待审核版本', key: 'version', width: 110, render: row => `v${row.version}` },
    {
      title: '类型',
      key: 'isNewArticle',
      width: 90,
      render: row =>
        h(NTag, { size: 'small', type: row.isNewArticle ? 'info' : 'default' }, () =>
          row.isNewArticle ? '新文章' : '更新'
        )
    },
    { title: '提交人', key: 'submittedByName', width: 110, ellipsis: { tooltip: true } },
    { title: '提交时间', key: 'submittedAt', width: 165, render: row => formatDateTime(row.submittedAt) },
    {
      title: '当前线上版本',
      key: 'currentVersion',
      width: 110,
      render: row => (row.currentVersionId ? `v${row.currentVersion}` : '-')
    },
    {
      title: '操作',
      key: 'actions',
      width: options.canPublish ? 200 : 90,
      fixed: 'right',
      render: row => renderActions(row, options)
    }
  ];
}
