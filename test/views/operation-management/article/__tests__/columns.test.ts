import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { isVNode } from 'vue';
import type { VNode } from 'vue';
import { NSwitch } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import ts from 'typescript';
import { createCategoryColumns } from '@/views/operation-management/article-category/utils/category-columns';
import { createArticleColumns } from '@/views/operation-management/article/utils/article-columns';
import { createDraftColumns } from '@/views/operation-management/article/utils/draft-columns';

vi.mock('naive-ui', () => ({
  NButton: 'button',
  NSpace: { name: 'Space' },
  NPopconfirm: { name: 'Confirm' },
  NSwitch: { name: 'StateSwitch' }
}));

const row: Api.Article.ArticleSummary = {
  id: '1',
  title: '文章',
  coverUrl: 'https://example.com/cover.png',
  categoryId: '1',
  categoryName: '分类',
  currentVersionId: '1',
  version: 1,
  isOnline: true,
  createdBy: '1',
  createdByName: '运营',
  createdAt: '2026-12-04T01:00:00.000Z',
  publishedBy: '1',
  publishedByName: '运营',
  publishedAt: '2026-12-04T01:00:00.000Z'
};

function renderStatus(canChangeStatus: boolean, updatingId: string | null = null) {
  const onStatus = vi.fn().mockResolvedValue(undefined);
  const columns = createArticleColumns({
    canEdit: true,
    canChangeStatus,
    entryPending: false,
    updatingId,
    onPreviewCover: vi.fn(),
    onEdit: vi.fn(),
    onHistory: vi.fn(),
    onStatus
  });
  const column = columns.find(item => 'key' in item && item.key === 'isOnline');
  if (!column || !('render' in column) || !column.render) throw new Error('缺少文章状态列');
  const vnode = column.render(row, 0);
  if (!isVNode(vnode)) throw new Error('文章状态未渲染为交互控件');
  return { vnode, onStatus };
}

describe('文章列表状态开关', () => {
  it('使用受控开关呈现后端状态，只提交操作不修改行对象', async () => {
    const { vnode, onStatus } = renderStatus(true);
    expect(vnode.type).toBe(NSwitch);
    expect(vnode.props).toMatchObject({ value: true, disabled: false, loading: false });
    await vnode.props?.onUpdateValue(false);
    expect(onStatus).toHaveBeenCalledExactlyOnceWith(row);
    expect(row.isOnline).toBe(true);
  });

  it('缺少操作权限或请求在途时禁用开关', () => {
    expect(renderStatus(false).vnode.props?.disabled).toBe(true);
    expect(renderStatus(true, '1').vnode.props).toMatchObject({ disabled: true, loading: true });
  });

  it('历史抽屉切换上下文时作废进入动作，页面模板必须接上失效事件', () => {
    const page = readFileSync(
      new URL('../../../../../src/views/operation-management/article/index.vue', import.meta.url),
      'utf8'
    );
    expect(page).toContain('@context-changed="invalidate"');
  });
});

function functionLengths(file: string) {
  const source = readFileSync(
    new URL(`../../../../../src/views/operation-management/${file}`, import.meta.url),
    'utf8'
  );
  const script = source.match(/<script setup[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? source;
  const ast = ts.createSourceFile(file, script, ts.ScriptTarget.Latest, true);
  const lengths: { name: string; lines: number }[] = [];
  function visit(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node)) {
      const start = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line;
      const end = ast.getLineAndCharacterOfPosition(node.getEnd()).line;
      const name = 'name' in node ? (node.name?.getText(ast) ?? 'callback') : 'callback';
      lengths.push({ name, lines: end - start + 1 });
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return lengths;
}

function actionChildren<Row>(columns: DataTableColumns<Row>, value: Row) {
  const column = columns.find(item => 'key' in item && item.key === 'actions');
  if (!column || !('render' in column) || !column.render) throw new Error('缺少操作列');
  const vnode = column.render(value, 0);
  if (!isVNode(vnode)) throw new Error('操作列未生成节点');
  return (vnode.children as { default: () => (VNode | null)[] }).default().filter(isVNode);
}

describe('文章渲染与净化职责边界', () => {
  it.each([
    'article/utils/article-columns.ts',
    'article/utils/draft-columns.ts',
    'article-category/utils/category-columns.ts',
    'article/components/article-history-drawer.vue',
    'article-edit/config/article-editor.ts',
    'article-edit/hooks/use-article-editor-images.ts',
    'article-edit/utils/article-html.ts'
  ])('%s 的实际函数及回调均少于 50 行', file => {
    const lengths = functionLengths(file);
    expect(lengths.length).toBeGreaterThan(0);
    expect(lengths.filter(item => item.lines >= 50)).toEqual([]);
  });

  it('文章编辑按权限隐藏，历史操作保留并显式携带目标', () => {
    const onEdit = vi.fn();
    const onHistory = vi.fn();
    const options = {
      canEdit: false,
      canChangeStatus: false,
      entryPending: true,
      updatingId: null,
      onPreviewCover: vi.fn(),
      onEdit,
      onHistory,
      onStatus: vi.fn()
    };
    const historyOnly = actionChildren(createArticleColumns(options), row);
    expect(historyOnly).toHaveLength(1);
    historyOnly[0]!.props?.onClick();
    expect(onHistory).toHaveBeenCalledExactlyOnceWith(row);
    const actions = actionChildren(createArticleColumns({ ...options, canEdit: true }), row);
    expect(actions).toHaveLength(2);
    expect(actions[0]!.props?.disabled).toBe(true);
    actions[0]!.props?.onClick();
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(row.id);
  });

  it('草稿删除确认保留修订目标和加载状态，继续编辑携带草稿编号', async () => {
    const value: Api.Article.DraftSummary = {
      id: 'd1',
      articleId: 'a1',
      sourceVersionId: 'v1',
      baseVersionId: 'v1',
      revision: 3,
      title: '草稿',
      categoryId: 'c1',
      categoryName: '分类',
      createdAt: row.createdAt,
      updatedAt: row.createdAt
    };
    const onResume = vi.fn();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const actions = actionChildren(
      createDraftColumns({ entryPending: false, deletingId: value.id, onResume, onDelete }),
      value
    );
    expect(actions[0]!.props?.disabled).toBe(true);
    actions[0]!.props?.onClick();
    expect(onResume).toHaveBeenCalledExactlyOnceWith(value.id);
    const confirmation = actions[1]!;
    const trigger = (confirmation.children as { trigger: () => VNode }).trigger();
    expect(trigger.props).toMatchObject({ disabled: true, loading: true });
    await confirmation.props?.onPositiveClick();
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(value);
  });

  it('分类操作权限独立控制，删除目标仍为分类编号', async () => {
    const value: Api.Article.Category = {
      id: 'c1',
      name: '分类',
      sortOrder: 0,
      createdBy: '1',
      createdByName: '运营',
      createdAt: row.createdAt,
      updatedAt: row.createdAt
    };
    const options = {
      canUpdate: false,
      canDelete: false,
      deletingId: null,
      onEdit: vi.fn(),
      onDelete: vi.fn().mockResolvedValue(undefined)
    };
    expect(createCategoryColumns(options).some(item => 'key' in item && item.key === 'actions')).toBe(false);
    const actions = actionChildren(createCategoryColumns({ ...options, canDelete: true }), value);
    expect(actions).toHaveLength(1);
    await actions[0]!.props?.onPositiveClick();
    expect(options.onDelete).toHaveBeenCalledExactlyOnceWith(value.id);
    const editable = actionChildren(createCategoryColumns({ ...options, canUpdate: true }), value);
    editable[0]!.props?.onClick();
    expect(options.onEdit).toHaveBeenCalledExactlyOnceWith(value);
  });
});
