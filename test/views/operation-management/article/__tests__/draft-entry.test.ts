// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';
import type { VNode } from 'vue';
import type { ModalOptions } from 'naive-ui';
import ts from 'typescript';
import { PERMISSION_CODE } from '@/constants/permission';
import { useArticleDraftEntry } from '@/views/operation-management/article/hooks/use-article-draft-entry';

const { createDraft, openDraft, resetDraft, push, hasAuth } = vi.hoisted(() => ({
  createDraft: vi.fn(),
  openDraft: vi.fn(),
  resetDraft: vi.fn(),
  push: vi.fn(),
  hasAuth: vi.fn()
}));
vi.mock('naive-ui', () => ({ NButton: 'button' }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth }) }));
vi.mock('@/service/api', () => ({
  fetchArticleDraftCreate: createDraft,
  fetchArticleDraftOpen: openDraft,
  fetchArticleDraftReset: resetDraft
}));

const draft = { id: 'd1', revision: 3 };
const mountedApps = new Set<ReturnType<typeof createApp>>();

function mountEntry() {
  let entry!: ReturnType<typeof useArticleDraftEntry>;
  const app = createApp({
    setup() {
      entry = useArticleDraftEntry();
      return () => null;
    }
  });
  app.mount(document.createElement('div'));
  mountedApps.add(app);
  return {
    ...entry,
    unmount: () => {
      if (mountedApps.delete(app)) app.unmount();
    }
  };
}

function setup(confirmed = false) {
  const confirmReplacement = vi.fn((options: ModalOptions) => {
    queueMicrotask(() => {
      const actions = options.action?.() as VNode[];
      actions[confirmed ? 2 : 1]?.props?.onClick();
    });
    return { key: 'replacement', destroy: () => options.onAfterLeave?.() };
  });
  window.$modal = { create: confirmReplacement, destroyAll: vi.fn() };
  return { ...mountEntry(), confirmReplacement };
}

describe('进入文章编辑', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    hasAuth.mockReturnValue(true);
    delete window.$modal;
  });
  afterEach(() => {
    mountedApps.forEach(app => app.unmount());
    mountedApps.clear();
  });

  it('创建期间忽略重复点击，成功后才用后端草稿 ID 跳转', async () => {
    const entry = setup();
    const request = Promise.withResolvers();
    createDraft.mockReturnValueOnce(request.promise);

    const first = entry.create();
    await entry.create();
    expect(createDraft).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    expect(entry.pending.value).toBe(true);

    request.resolve({ data: draft, error: null });
    await first;
    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'operation-management_article-edit',
      query: { draftId: 'd1' }
    });
    expect(entry.pending.value).toBe(false);
  });

  it('创建失败时不跳转并恢复操作', async () => {
    const entry = setup();
    createDraft.mockResolvedValueOnce({ error: new Error('失败'), data: null });

    await entry.create();

    expect(push).not.toHaveBeenCalled();
    expect(entry.pending.value).toBe(false);
  });

  it('编辑当前文章时复用后端返回的既有草稿，不替换内容', async () => {
    const entry = setup();
    openDraft.mockResolvedValueOnce({ data: { draft, replacementRequired: true }, error: null });

    await entry.open('a1');

    expect(openDraft).toHaveBeenCalledExactlyOnceWith({ articleId: 'a1' });
    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'operation-management_article-edit',
      query: { draftId: 'd1' }
    });
    expect(entry.confirmReplacement).not.toHaveBeenCalled();
    expect(resetDraft).not.toHaveBeenCalled();
  });

  it('从历史版本编辑需先打开，再在确认后按当前修订重置', async () => {
    const entry = setup(true);
    openDraft.mockResolvedValueOnce({ data: { draft, replacementRequired: true }, error: null });
    resetDraft.mockResolvedValueOnce({ data: { ...draft, revision: 4 }, error: null });

    await entry.open('a1', 'v1');

    expect(openDraft).toHaveBeenCalledExactlyOnceWith({ articleId: 'a1', sourceVersionId: 'v1' });
    expect(entry.confirmReplacement).toHaveBeenCalledTimes(1);
    expect(openDraft).toHaveBeenCalledBefore(entry.confirmReplacement);
    expect(entry.confirmReplacement).toHaveBeenCalledBefore(resetDraft);
    expect(resetDraft).toHaveBeenCalledExactlyOnceWith({ id: 'd1', revision: 3, sourceVersionId: 'v1' });
    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'operation-management_article-edit',
      query: { draftId: 'd1' }
    });
  });

  it('选择继续原草稿时不替换内容，替换冲突则保留当前界面', async () => {
    const cancelled = setup(false);
    openDraft.mockResolvedValue({ data: { draft, replacementRequired: true }, error: null });

    await cancelled.open('a1', 'v1');
    expect(resetDraft).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'operation-management_article-edit',
      query: { draftId: 'd1' }
    });

    push.mockClear();
    const confirmed = setup(true);
    resetDraft.mockResolvedValueOnce({ data: null, error: { response: { data: { code: 40902 } } } });
    await confirmed.open('a1', 'v1');
    expect(push).not.toHaveBeenCalled();
    expect(confirmed.pending.value).toBe(false);
  });

  it('继续编辑草稿只导航，不请求新建、打开或重置', async () => {
    const entry = setup();

    await entry.resume('d2');

    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'operation-management_article-edit',
      query: { draftId: 'd2' }
    });
    expect(createDraft).not.toHaveBeenCalled();
    expect(openDraft).not.toHaveBeenCalled();
    expect(resetDraft).not.toHaveBeenCalled();
  });
  it('文章列表卸载时，迟到的新建响应不能再跳转', async () => {
    const entry = setup();
    const request = Promise.withResolvers<{ data: typeof draft; error: null }>();
    createDraft.mockReturnValueOnce(request.promise);
    const creating = entry.create();
    entry.unmount();
    request.resolve({ data: draft, error: null });
    await creating;
    expect(push).not.toHaveBeenCalled();
  });

  it('无编辑权限时不执行草稿入口动作', async () => {
    hasAuth.mockReturnValue(false);
    const entry = setup();

    await entry.create();
    await entry.open('a1', 'v1');
    await entry.resume('d1');

    expect(hasAuth).toHaveBeenCalledWith(PERMISSION_CODE.ARTICLE_EDIT);
    expect(createDraft).not.toHaveBeenCalled();
    expect(openDraft).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('权限在打开请求期间失效，不再重置草稿或跳转', async () => {
    const confirmation = vi.fn();
    window.$modal = { create: confirmation, destroyAll: vi.fn() };
    const entry = mountEntry();
    const response = Promise.withResolvers<{
      data: { draft: typeof draft; replacementRequired: boolean };
      error: null;
    }>();
    openDraft.mockReturnValueOnce(response.promise);
    const opening = entry.open('a1', 'v1');
    hasAuth.mockReturnValue(false);
    response.resolve({ data: { draft, replacementRequired: true }, error: null });
    await opening;
    expect(confirmation).not.toHaveBeenCalled();
    expect(resetDraft).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('历史抽屉关闭或切换目标后，不再应用上一个进入动作的迟到结果', async () => {
    const entry = setup(true);
    const response = Promise.withResolvers<{
      data: { draft: typeof draft; replacementRequired: boolean };
      error: null;
    }>();
    openDraft.mockReturnValueOnce(response.promise);
    const opening = entry.open('a1', 'v1');
    entry.invalidate();
    response.resolve({ data: { draft, replacementRequired: true }, error: null });
    await opening;
    expect(entry.confirmReplacement).not.toHaveBeenCalled();
    expect(resetDraft).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(entry.pending.value).toBe(false);
  });

  it('替换请求在途时作废入口，迟到成功结果不触发跳转', async () => {
    const entry = setup(true);
    const response = Promise.withResolvers<{ data: typeof draft; error: null }>();
    openDraft.mockResolvedValueOnce({ data: { draft, replacementRequired: true }, error: null });
    resetDraft.mockReturnValueOnce(response.promise);

    const opening = entry.open('a1', 'v1');
    await vi.waitFor(() => expect(resetDraft).toHaveBeenCalledOnce());
    entry.invalidate();
    response.resolve({ data: { ...draft, revision: 4 }, error: null });

    await opening;
    expect(push).not.toHaveBeenCalled();
    expect(entry.pending.value).toBe(false);
  });

  it('打开和替换返回非法草稿信息时不导航，也不发送重置请求', async () => {
    const entry = setup(true);
    openDraft.mockResolvedValueOnce({
      data: { replacementRequired: true, draft: { id: 'd1', revision: -1 } },
      error: null
    });
    await entry.open('a1', 'v1');
    expect(entry.confirmReplacement).not.toHaveBeenCalled();
    expect(resetDraft).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    openDraft.mockResolvedValueOnce({ data: { replacementRequired: true, draft }, error: null });
    resetDraft.mockResolvedValueOnce({ data: { id: 'wrong-draft', revision: 4 }, error: null });
    await entry.open('a1', 'v1');
    expect(push).not.toHaveBeenCalled();
  });

  it('已验证草稿以类型谓词收窄，不再依赖非空断言', () => {
    const source = readFileSync('src/views/operation-management/article/hooks/use-article-draft-entry.ts', 'utf8');
    const ast = ts.createSourceFile('draft-entry.ts', source, ts.ScriptTarget.Latest, true);
    const guard = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'isDraftTarget');
    if (!guard || !ts.isFunctionDeclaration(guard)) throw new Error('缺少草稿目标校验');
    expect(Boolean(guard.type && ts.isTypePredicateNode(guard.type))).toBe(true);
    const assertions: ts.NonNullExpression[] = [];
    function visit(node: ts.Node) {
      if (ts.isNonNullExpression(node)) assertions.push(node);
      ts.forEachChild(node, visit);
    }
    visit(ast);
    expect(assertions).toEqual([]);
  });
});
