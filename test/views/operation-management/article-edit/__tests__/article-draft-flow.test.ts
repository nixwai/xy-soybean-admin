// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, reactive } from 'vue';
import { RouterView, createMemoryHistory, createRouter, isNavigationFailure } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import { PERMISSION_CODE } from '@/constants/permission';
import { createPageReloadGuards } from '@/store/modules/app/utils/reload-guards';
import { ARTICLE_TITLE_LIMIT } from '@/views/operation-management/article-edit/config/article-limits';
import { useArticleAutosave } from '@/views/operation-management/article-edit/hooks/use-article-autosave';
import { useArticleDraftLoad } from '@/views/operation-management/article-edit/hooks/use-article-draft-load';
import { useArticleDraftSave } from '@/views/operation-management/article-edit/hooks/use-article-draft-save';
import { useArticleLeave } from '@/views/operation-management/article-edit/hooks/use-article-leave';
import { useArticlePublish } from '@/views/operation-management/article-edit/hooks/use-article-publish';
import { useArticleDraftStore } from '@/views/operation-management/article-edit/store/article-draft-store';

const api = vi.hoisted(() => ({
  fetchArticleDraftDetail: vi.fn(),
  fetchArticleDraftSave: vi.fn(),
  fetchArticlePublish: vi.fn(),
  fetchArticleDetail: vi.fn()
}));
const { hasAuth } = vi.hoisted(() => ({ hasAuth: vi.fn() }));
vi.mock('@/service/api', () => api);
vi.mock('@/hooks/business/auth', () => ({ useAuth: () => ({ hasAuth }) }));
vi.mock('@/store/modules/tab', () => ({ useTabStore: () => ({ replaceTab: vi.fn() }) }));
vi.mock('@/store/modules/app', () => ({ useAppStore: () => ({ registerPageReloadGuard }) }));

let registerPageReloadGuard: ReturnType<typeof createPageReloadGuards>['register'];
let unmountEditor: (() => void) | undefined;

const overlongTitle = '长'.repeat(ARTICLE_TITLE_LIMIT + 1);
const initial: Api.Article.Draft = {
  id: 'draft-1',
  articleId: 'article-1',
  sourceVersionId: 'historical',
  baseVersionId: 'online-1',
  revision: 7,
  title: '原标题',
  summary: '原摘要',
  categoryId: 'category-1',
  categoryName: '生活方式',
  coverUrl: 'https://test.local/images/article/test.jpg',
  bodyHtml: '<p>初始正文</p>',
  createdAt: '2026-11-30T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z'
};

function ok<T>(data: T) {
  return { data, error: null };
}

function failure(code: number) {
  return { data: null, error: { response: { status: 200, data: { code, message: '请求未完成' } } } };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup() {
  const access = reactive({ edit: true, publish: true });
  hasAuth.mockImplementation((codes: readonly string[]) =>
    codes.includes(PERMISSION_CODE.ARTICLE_PUBLISH) ? access.publish : access.edit
  );
  const store = useArticleDraftStore();
  store.openDraft(initial);
  const here = useArticleDraftSave();
  const onPublished = vi.fn();
  const publisher = useArticlePublish({
    save: here.save,
    onPublished
  });
  return { store, access, ...here, publisher, onPublished };
}

async function mountLeave(options: Parameters<typeof useArticleLeave>[0]) {
  const reload = createPageReloadGuards();
  registerPageReloadGuard = reload.register;
  const navigationError = new Error('目标路由加载失败');
  let leave!: ReturnType<typeof useArticleLeave>;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/edit',
        component: {
          setup() {
            leave = useArticleLeave(options);
            return () => null;
          }
        }
      },
      { path: '/list', component: { render: () => null } },
      { path: '/broken', component: () => Promise.reject(navigationError) }
    ]
  });
  const { afterEach: routerAfterEach, onError } = router;
  const removeAfterEach = vi.fn<() => void>();
  const removeOnError = vi.fn<() => void>();
  vi.spyOn(router, 'afterEach').mockImplementation(callback =>
    removeAfterEach.mockImplementation(routerAfterEach(callback))
  );
  vi.spyOn(router, 'onError').mockImplementation(callback => removeOnError.mockImplementation(onError(callback)));
  await router.push('/edit?draftId=draft-1');
  const app = createApp({ render: () => h(RouterView) }).use(router);
  app.mount(document.createElement('div'));
  unmountEditor = () => {
    app.unmount();
    unmountEditor = undefined;
  };
  return {
    leave,
    router,
    reload: reload.check,
    navigationError,
    unmount: unmountEditor,
    removeAfterEach,
    removeOnError
  };
}

function dispatchBeforeUnload() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

const published = ok({ articleId: 'article-1', versionId: 'published-1', version: 3 });

function online(id: string, version: number) {
  return ok({
    id: 'article-1',
    title: '线上标题',
    coverUrl: 'https://example.com/cover.png',
    currentVersionId: id,
    version,
    publishedAt: initial.updatedAt
  });
}

describe('文章草稿保存和发布', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.resetAllMocks();
    hasAuth.mockReturnValue(true);
  });
  afterEach(() => {
    unmountEditor?.();
    vi.useRealTimers();
  });

  it('正文分析独立缓存，校验随表单和已登记图片更新', () => {
    const { store } = setup();
    const initialBody = store.body;
    expect(initialBody.visibleCharacters).toBe(4);
    expect(store.draftIssue).toBeNull();
    expect(store.publishIssue).toBeNull();

    store.setForm({ title: '', summary: '仅修改摘要' });
    expect(store.body).toBe(initialBody);
    expect(store.draftIssue).toBeNull();
    expect(store.publishIssue).toBe('请填写文章标题');
    store.setSaving(true);
    expect(store.body).toBe(initialBody);
    store.setSaving(false);

    const url = 'https://test.local/images/article/new.jpg';
    expect(store.isStoredImage(url)).toBe(false);
    store.setForm({ bodyHtml: `<p>正文</p><img src="${url}">` });
    const unregisteredBody = store.body;
    expect(unregisteredBody).not.toBe(initialBody);
    expect(unregisteredBody.html).not.toContain(url);
    expect(store.draftIssue).toContain('未上传或无效的图片');
    expect(store.publishIssue).toBe(store.draftIssue);

    store.rememberImage(url, store.session);
    expect(store.isStoredImage(url)).toBe(true);
    expect(store.body).not.toBe(unregisteredBody);
    expect(store.body.html).toContain(url);
    expect(store.draftIssue).toBeNull();
    expect(store.publishIssue).toBe('请填写文章标题');
  });

  it('预览直接使用新草稿中的编号标记，仅保留列表项支持的样式类', () => {
    const { store } = setup();
    const bodyHtml =
      '<ol start="4"><li class="ck-list-marker-bold ck-list-marker-italic unrelated"><strong><i>列表项</i></strong></li></ol><p class="ck-list-marker-bold">正文</p>';
    const expected =
      '<ol start="4"><li class="ck-list-marker-bold ck-list-marker-italic"><strong><i>列表项</i></strong></li></ol><p>正文</p>';
    store.setForm({ bodyHtml });
    expect(store.body.html).toBe(expected);

    store.openDraft({ ...initial, bodyHtml: expected });
    expect(store.body.html).toBe(expected);
    expect(store.isDirty).toBe(false);
  });

  it('在途保存只确认提交的快照；下一次保存串行携带新版 revision 和全表单', async () => {
    const { store, save } = setup();
    const response = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftSave.mockReturnValueOnce(response.promise);
    store.setForm({ title: '第一次' });
    const first = save('manual');
    store.setForm({ title: '更新的标题', summary: '更新的摘要' });
    store.selectCategory('category-2', '新的分类');
    const second = save('manual');
    expect(api.fetchArticleDraftSave).toHaveBeenCalledExactlyOnceWith({
      id: initial.id,
      revision: 7,
      title: '第一次',
      summary: initial.summary,
      categoryId: initial.categoryId,
      coverUrl: initial.coverUrl,
      bodyHtml: initial.bodyHtml
    });
    const next = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftSave.mockReturnValueOnce(next.promise);
    response.resolve(ok({ ...initial, title: '第一次', revision: 8 }));
    expect(await first).toBe(true);
    expect(store.isDirty).toBe(true);
    expect(store.categoryName).toBe('新的分类');
    expect(api.fetchArticleDraftSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        revision: 8,
        title: '更新的标题',
        summary: '更新的摘要',
        categoryId: 'category-2'
      })
    );
    next.resolve(
      ok({
        ...initial,
        revision: 9,
        categoryId: 'category-2',
        categoryName: '新分类',
        updatedAt: '2026-12-02T08:00:00.000Z'
      })
    );
    expect(await second).toBe(true);
    expect(store.isDirty).toBe(false);
    expect(store.categoryName).toBe('新分类');
    expect(store.draft?.updatedAt).toBe('2026-12-02T08:00:00.000Z');
  });

  it('打开新草稿后清理旧流程状态，旧上传不能登记图片或结束新上传', () => {
    const { store } = setup();
    const oldUrl = 'https://test.local/images/article/previous.jpg';
    const newUrl = 'https://test.local/images/article/current.jpg';
    const previousSession = store.session;
    const finishPrevious = store.beginUpload();
    store.rememberImage(oldUrl, previousSession);
    store.setSaving(true);
    store.markConflict();
    store.setPublishState({ stage: 'conflict', busy: true });

    store.openDraft({ ...initial, id: 'draft-2', bodyHtml: `<p>新草稿</p><img src="${newUrl}">` });
    expect(store.session).not.toBe(previousSession);
    expect(store.isDirty).toBe(false);
    expect(store.isDraftReloadBlocked).toBe(false);
    expect(store.saveIssue).toBeNull();
    expect(store.publishStage).toBe('idle');
    expect(store.isStoredImage(newUrl)).toBe(true);

    const finishCurrent = store.beginUpload();
    store.rememberImage(oldUrl, previousSession);
    finishPrevious();
    expect(store.isStoredImage(oldUrl)).toBe(false);
    expect(store.hasPendingUpload).toBe(true);
    finishCurrent();
    expect(store.hasPendingUpload).toBe(false);
  });

  it('仅有会被归一化的改动时，同修订号也确认本次保存并保留保存时间', async () => {
    const { store, save } = setup();
    const localTitle = `${initial.title} `;
    store.setForm({ title: localTitle });
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok(initial));

    expect(await save('manual')).toBe(true);
    expect(store.draft?.revision).toBe(initial.revision);
    expect(store.draft?.updatedAt).toBe(initial.updatedAt);
    expect(store.form.title).toBe(localTitle);
    expect(store.isDirty).toBe(false);
    expect(store.saveIssue).toBeNull();
  });

  it.each([
    { ...initial, revision: initial.revision - 1 },
    { ...initial, id: 'other-draft', revision: initial.revision + 1 }
  ])('不接受倒退的修订号或其他草稿的保存响应', async draft => {
    const { store, save } = setup();
    store.setForm({ title: '仍未确认保存' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok(draft));

    expect(await save('manual')).toBe(false);
    expect(store.draft).toEqual(initial);
    expect(store.isDirty).toBe(true);
  });

  it.each([
    { busy: true, stage: 'idle', blocked: true },
    { busy: false, stage: 'conflict', blocked: true },
    { busy: false, stage: 'uncertain', blocked: false },
    { busy: true, stage: 'published', blocked: false }
  ] as const)('发布状态 $stage（忙碌 $busy）冻结表单，离开阻断为 $blocked', ({ busy, stage, blocked }) => {
    const { store } = setup();
    store.setPublishState({ busy, stage });
    store.setForm({ title: '不应应用' });
    store.selectCategory(null, null);

    expect(store.isFormLocked).toBe(true);
    expect(store.isPublishBlocked).toBe(blocked);
    expect(store.form.title).toBe(initial.title);
    expect(store.form.categoryId).toBe(initial.categoryId);
    store.resetPublishState();
    expect(store.isFormLocked).toBe(false);
  });

  it('只在 30 秒脏检查时自动保存，停止后不再发请求', async () => {
    vi.useFakeTimers();
    const { store, save } = setup();
    const timer = useArticleAutosave(() => save('auto'));
    timer.start();
    timer.start();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
    store.setForm({ title: '待自动保存' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok({ ...initial, revision: 8 }));
    await vi.advanceTimersByTimeAsync(29_999);
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(1);
    timer.stop();
    store.setForm({ title: '停止自动保存后' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(1);
  });

  it('只有符合草稿权限、校验及上传条件时才具备保存资格', () => {
    const { store, access, canSave } = setup();
    expect(canSave('manual')).toBe(true);
    access.edit = false;
    expect(canSave('leave')).toBe(false);
    access.edit = true;
    store.setForm({ title: overlongTitle });
    expect(canSave('manual')).toBe(false);
    store.setForm({ title: initial.title });
    const finish = store.beginUpload();
    expect(canSave('manual')).toBe(false);
    finish();
    expect(canSave('manual')).toBe(true);
    store.reset();
    expect(canSave('manual')).toBe(false);
  });

  it('按保存来源处理可重试错误、发布锁与修订冲突', () => {
    const { store, canSave } = setup();
    store.setSaveIssue({ kind: 'failure', message: '保存失败' });
    expect(canSave('auto')).toBe(false);
    expect(canSave('manual')).toBe(true);
    expect(canSave('leave')).toBe(true);
    store.setPublishState({ busy: true });
    expect(canSave('manual')).toBe(false);
    expect(canSave('leave')).toBe(false);
    expect(canSave('publish')).toBe(true);
    store.resetPublishState();
    store.markConflict();
    expect(canSave('auto')).toBe(false);
    expect(canSave('manual')).toBe(false);
    expect(canSave('leave')).toBe(false);
    expect(canSave('publish')).toBe(false);
  });

  it('串行等待后重新检查内容，校验条件改变时不提交后续保存', async () => {
    const { store, save, canSave } = setup();
    const response = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftSave.mockReturnValueOnce(response.promise);
    store.setForm({ title: '本次保存' });
    const first = save('manual');
    store.setForm({ title: '等待期间修改' });
    const second = save('manual');
    expect(canSave('manual')).toBe(true);

    store.setForm({ title: overlongTitle });
    response.resolve(ok({ ...initial, title: '本次保存', revision: 8 }));
    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(store.isDirty).toBe(true);
    expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(1);
  });

  it('权限失效、校验不通过或上传未结束都不发保存及发布请求', async () => {
    const { store, access, save, publisher } = setup();
    store.setForm({ title: '改动' });
    access.edit = false;
    access.publish = false;
    expect(await save('auto')).toBe(false);
    expect(await publisher.publish()).toBe(false);
    access.edit = true;
    access.publish = true;
    store.setForm({ title: overlongTitle });
    expect(await save('manual')).toBe(false);
    expect(await publisher.publish()).toBe(false);
    store.setForm({ title: initial.title });
    const finish = store.beginUpload();
    expect(await save('auto')).toBe(false);
    expect(await save('manual')).toBe(false);
    expect(await publisher.publish()).toBe(false);
    finish();
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
    expect(api.fetchArticlePublish).not.toHaveBeenCalled();
  });

  it('无草稿加载和冲突重载都不会提交保存，加载成功后正常保存', async () => {
    const { store, save, publisher } = setup();
    const loader = useArticleDraftLoad();
    const first = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftDetail.mockReturnValueOnce(first.promise);
    const opening = loader.open(initial.id);
    expect(loader.loading.value).toBe(true);
    expect(store.draft).toBeNull();
    expect(await save('auto')).toBe(false);
    first.resolve(ok(initial));
    expect(await opening).toBe(true);

    store.setForm({ title: '本地修改' });
    store.markConflict();
    const second = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftDetail.mockReturnValueOnce(second.promise);
    const reloading = loader.reload();
    expect(loader.loading.value).toBe(true);
    expect(store.form.title).toBe('本地修改');
    expect(await save('manual')).toBe(false);
    expect(await save('auto')).toBe(false);
    expect(await save('leave')).toBe(false);
    expect(await save('publish')).toBe(false);
    expect(await publisher.publish()).toBe(false);
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
    expect(api.fetchArticlePublish).not.toHaveBeenCalled();

    second.resolve(ok({ ...initial, revision: 8 }));
    expect(await reloading).toBe(true);
    store.setForm({ title: '重载后修改' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok({ ...initial, revision: 9, title: '重载后修改' }));
    expect(await save('manual')).toBe(true);
    expect(api.fetchArticleDraftSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ revision: 8, title: '重载后修改' })
    );
  });

  it('保存期间撤权时不继续提交发布', async () => {
    const { store, access, publisher } = setup();
    store.setForm({ title: '准备发布' });
    expect(publisher).not.toHaveProperty('canPublish');
    const saving = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftSave.mockReturnValueOnce(saving.promise);
    const publishing = publisher.publish();
    expect(hasAuth).toHaveBeenCalledWith(
      [PERMISSION_CODE.ARTICLE_READ, PERMISSION_CODE.ARTICLE_EDIT, PERMISSION_CODE.ARTICLE_PUBLISH],
      'all'
    );
    expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(1);
    access.publish = false;
    saving.resolve(ok({ ...initial, title: '准备发布', revision: 8 }));
    expect(await publishing).toBe(false);
    expect(api.fetchArticlePublish).not.toHaveBeenCalled();
  });

  it('在途保存即使表单暂时回到旧基线，刷新也必须提示', async () => {
    const { store, save, waitForSave } = setup();
    const response = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftSave.mockReturnValueOnce(response.promise);
    store.setForm({ title: '已提交在途的标题' });
    const saving = save('manual');
    store.setForm({ title: initial.title });
    expect(store.isDirty).toBe(false);
    await mountLeave({ save, waitForSave, canSave: () => true });
    expect(dispatchBeforeUnload()).toBe(true);
    response.resolve(ok({ ...initial, title: '已提交在途的标题', revision: 8 }));
    await saving;
    expect(store.isDirty).toBe(true);
  });

  it('发布在途阻止刷新，避免用户误认为发布尚未开始', async () => {
    const { store, save, waitForSave } = setup();
    store.setPublishState({ busy: true });
    await mountLeave({ save, waitForSave, canSave: () => false });
    expect(dispatchBeforeUnload()).toBe(true);
  });

  it('离开有改动的页面先自动保存，成功后直接放行而不弹确认', async () => {
    const { store, save, waitForSave } = setup();
    const { leave, router } = await mountLeave({ save, waitForSave, canSave: () => true });
    store.setForm({ title: '离开前的最新标题' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok({ ...initial, title: '离开前的最新标题', revision: 8 }));
    expect(await router.push('/list')).toBeUndefined();
    expect(leave.show.value).toBe(false);
    expect(store.isDirty).toBe(false);
    expect(api.fetchArticleDraftSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ title: '离开前的最新标题', revision: 7 })
    );
  });

  it('保存失败保留内存和修订号；离开可再次尝试保存或明确放弃', async () => {
    const { store, save, waitForSave } = setup();
    const { leave, router } = await mountLeave({ save, waitForSave, canSave: () => true });
    store.setForm({ title: '本地未保存' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(failure(500));
    const navigation = router.push('/edit?draftId=draft-2');
    await vi.waitFor(() => expect(leave.show.value).toBe(true));
    expect(store.form.title).toBe('本地未保存');
    expect(store.draft?.revision).toBe(7);
    expect(store.saveIssue?.kind).toBe('failure');
    expect(dispatchBeforeUnload()).toBe(true);
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok({ ...initial, revision: 8 }));
    expect(await leave.saveAndLeave()).toBe(true);
    expect(await navigation).toBeUndefined();
    expect(leave.leaving.value).toBe(false);
    store.setForm({ title: '另一未保存修改' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(failure(500));
    const discard = router.push('/list');
    await vi.waitFor(() => expect(leave.show.value).toBe(true));
    leave.discard();
    expect(await discard).toBeUndefined();
    expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(3);
  });

  it('同一草稿仅更新查询时不拦截，发布后仍拦截有未保存状态的换稿', async () => {
    const { store, save, waitForSave } = setup();
    const { leave, router, reload } = await mountLeave({ save, waitForSave, canSave: () => false });
    store.setForm({ title: '本地修改' });
    expect(await router.push('/edit?draftId=draft-1&other=1')).toBeUndefined();
    expect(leave.show.value).toBe(false);

    const refreshing = reload();
    await vi.waitFor(() => expect(leave.show.value).toBe(true));
    leave.cancel();
    expect(await refreshing).toBe(false);

    store.setPublishState({ stage: 'published' });
    expect(await reload()).toBe(true);
    const switching = router.push('/edit?draftId=draft-2');
    await vi.waitFor(() => expect(leave.show.value).toBe(true));
    leave.cancel();
    expect(isNavigationFailure(await switching)).toBe(true);
    expect(await router.push('/list')).toBeUndefined();
  });

  it('导航抛错释放离开状态，卸载清理刷新保护并结清等待中的确认', async () => {
    const { store, save, waitForSave } = setup();
    const { leave, router, reload, navigationError, unmount, removeAfterEach, removeOnError } = await mountLeave({
      save,
      waitForSave,
      canSave: () => false
    });
    await expect(router.push('/broken')).rejects.toBe(navigationError);
    expect(leave.leaving.value).toBe(false);

    store.setForm({ title: '本地修改' });
    const refreshing = reload();
    await vi.waitFor(() => expect(leave.show.value).toBe(true));
    expect(dispatchBeforeUnload()).toBe(true);
    unmount();
    expect(removeAfterEach).toHaveBeenCalledOnce();
    expect(removeOnError).toHaveBeenCalledOnce();
    expect(await refreshing).toBe(false);
    expect(await reload()).toBe(true);
    expect(dispatchBeforeUnload()).toBe(false);
  });

  it('40902 阻止重试旧修订和自动重载，新服务器草稿只有成功加载后才替换内存', async () => {
    const { store, save } = setup();
    store.setForm({ bodyHtml: '<p>本地正文</p>' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(failure(40902));
    expect(await save('manual')).toBe(false);
    expect(store.saveIssue?.kind).toBe('conflict');
    expect(store.draft?.revision).toBe(7);
    expect(await save('auto')).toBe(false);
    expect(await save('manual')).toBe(false);
    expect(api.fetchArticleDraftDetail).not.toHaveBeenCalled();
    const loader = useArticleDraftLoad();
    api.fetchArticleDraftDetail.mockResolvedValueOnce(failure(500));
    expect(await loader.reload()).toBe(false);
    expect(store.form.bodyHtml).toBe('<p>本地正文</p>');
    api.fetchArticleDraftDetail.mockResolvedValueOnce(ok({ ...initial, revision: 12, bodyHtml: '<p>服务器正文</p>' }));
    expect(await loader.reload()).toBe(true);
    expect(store.form.bodyHtml).toBe('<p>服务器正文</p>');
    expect(store.draft?.revision).toBe(12);
    expect(store.saveIssue).toBeNull();
  });

  it('加载需同时具备读取和编辑权限，权限失效时不应用迟到草稿', async () => {
    const store = useArticleDraftStore();
    const loader = useArticleDraftLoad();
    hasAuth.mockReturnValue(false);
    expect(await loader.open(initial.id)).toBe(false);
    expect(hasAuth).toHaveBeenCalledWith([PERMISSION_CODE.ARTICLE_READ, PERMISSION_CODE.ARTICLE_EDIT], 'all');
    expect(api.fetchArticleDraftDetail).not.toHaveBeenCalled();

    hasAuth.mockReturnValue(true);
    const response = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftDetail.mockReturnValueOnce(response.promise);
    const loading = loader.open(initial.id);
    expect(api.fetchArticleDraftDetail).toHaveBeenCalledExactlyOnceWith({ id: initial.id });
    hasAuth.mockReturnValue(false);
    response.resolve(ok(initial));

    expect(await loading).toBe(false);
    expect(store.draft).toBeNull();
    expect(loader.loading.value).toBe(false);
  });

  it('刷新按 query 草稿加载，旧页面响应不能恢复旧草稿', async () => {
    const { store, save } = setup();
    const loader = useArticleDraftLoad();
    const old = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    store.setForm({ title: '上一个页面' });
    api.fetchArticleDraftSave.mockReturnValueOnce(old.promise);
    const saving = save('manual');
    api.fetchArticleDraftDetail.mockResolvedValueOnce(ok({ ...initial, id: 'draft-other', title: '另一个草稿' }));
    expect(await loader.open('draft-other')).toBe(true);
    expect(api.fetchArticleDraftDetail).toHaveBeenCalledWith({ id: 'draft-other' });
    old.resolve(ok({ ...initial, revision: 8 }));
    expect(await saving).toBe(false);
    expect(store.draft?.id).toBe('draft-other');
    expect(store.form.title).toBe('另一个草稿');
  });

  it('发布冲突上下文由发布 hook 持有，store 只保留跨流程发布状态', () => {
    const { store, publisher } = setup();
    expect(store).not.toHaveProperty('publishMessage');
    expect(store).not.toHaveProperty('onlineVersion');
    expect(store).toHaveProperty('publishStage');
    expect(store).toHaveProperty('isPublishing');
    expect(publisher).not.toHaveProperty('stage');
    expect(publisher).not.toHaveProperty('busy');
    expect(publisher).toHaveProperty('message');
    expect(publisher).toHaveProperty('onlineVersion');
  });

  it('发布等待全量保存并锁定编辑，阻止二次提交，使用新修订和 baseVersionId', async () => {
    const { store, publisher, onPublished } = setup();
    store.setForm({ title: '准备发布' });
    const saving = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftSave.mockReturnValueOnce(saving.promise);
    api.fetchArticlePublish.mockResolvedValueOnce(published);
    const publishing = publisher.publish();
    expect(store.isFormLocked).toBe(true);
    store.setForm({ title: '锁定后不应更新' });
    expect(store.form.title).toBe('准备发布');
    expect(await publisher.publish()).toBe(false);
    expect(api.fetchArticlePublish).not.toHaveBeenCalled();
    saving.resolve(ok({ ...initial, title: '准备发布', revision: 8 }));
    expect(await publishing).toBe(true);
    expect(api.fetchArticlePublish).toHaveBeenCalledExactlyOnceWith({
      id: initial.id,
      revision: 8,
      expectedCurrentVersionId: 'online-1'
    });
    expect(onPublished).toHaveBeenCalledExactlyOnceWith(published.data);
  });

  it('每次 40901 拉取线上版本并要求确认其确切 id，重复冲突不静默覆盖', async () => {
    const { store, publisher } = setup();
    api.fetchArticlePublish
      .mockResolvedValueOnce(failure(40901))
      .mockResolvedValueOnce(failure(40901))
      .mockResolvedValueOnce(published);
    api.fetchArticleDetail.mockResolvedValueOnce(online('online-2', 2)).mockResolvedValueOnce(online('online-3', 3));
    expect(await publisher.publish()).toBe(false);
    expect(api.fetchArticleDetail).toHaveBeenCalledWith({ id: 'article-1' });
    expect(store.publishStage).toBe('conflict');
    expect(publisher.message.value).toContain('线上已有较新的版本');
    expect(publisher.onlineVersion.value?.currentVersionId).toBe('online-2');
    expect(await publisher.confirmOverwrite('wrong')).toBe(false);
    expect(await publisher.confirmOverwrite('online-2')).toBe(false);
    expect(api.fetchArticlePublish).toHaveBeenLastCalledWith({
      id: initial.id,
      revision: 7,
      expectedCurrentVersionId: 'online-2'
    });
    expect(publisher.onlineVersion.value?.currentVersionId).toBe('online-3');
    expect(await publisher.confirmOverwrite('online-2')).toBe(false);
    expect(await publisher.confirmOverwrite('online-3')).toBe(true);
    expect(api.fetchArticlePublish).toHaveBeenLastCalledWith({
      id: initial.id,
      revision: 7,
      expectedCurrentVersionId: 'online-3'
    });
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
  });

  it('版本详情缺失或没有较新 id 时禁止覆盖，必须重新取得详情', async () => {
    const { publisher } = setup();
    api.fetchArticlePublish.mockResolvedValueOnce(failure(40901));
    api.fetchArticleDetail
      .mockResolvedValueOnce(failure(500))
      .mockResolvedValueOnce(online('online-1', 1))
      .mockResolvedValueOnce(online('online-2', 2));
    await publisher.publish();
    expect(publisher.onlineVersion.value).toBeNull();
    expect(await publisher.confirmOverwrite('online-2')).toBe(false);
    expect(await publisher.refreshOnlineVersion()).toBe(false);
    expect(publisher.onlineVersion.value).toBeNull();
    expect(await publisher.refreshOnlineVersion()).toBe(true);
    expect(publisher.onlineVersion.value?.currentVersionId).toBe('online-2');
    expect(api.fetchArticlePublish).toHaveBeenCalledTimes(1);
  });

  it('发布响应丢失以相同 revision/expected 重试，重试过程中不会重新保存', async () => {
    const { store, publisher, save } = setup();
    store.setForm({ title: '待发布' });
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok({ ...initial, revision: 8 }));
    api.fetchArticlePublish
      .mockResolvedValueOnce({ data: null, error: new Error('连接中断') })
      .mockResolvedValueOnce(published);
    expect(await publisher.publish()).toBe(false);
    expect(store.publishStage).toBe('uncertain');
    expect(store.isFormLocked).toBe(true);
    expect(await save('auto')).toBe(false);
    expect(await publisher.publish()).toBe(false);
    expect(await publisher.retry()).toBe(true);
    expect(api.fetchArticlePublish.mock.calls[0]).toEqual(api.fetchArticlePublish.mock.calls[1]);
    expect(api.fetchArticleDraftSave).toHaveBeenCalledTimes(1);
  });
  it('首次发布结果不明时，暂时失去权限仍保留原请求和编辑锁', async () => {
    const { store, publisher, save } = setup();
    api.fetchArticlePublish
      .mockResolvedValueOnce({ data: null, error: new Error('断网') })
      .mockResolvedValueOnce(failure(403))
      .mockResolvedValueOnce(published);
    expect(await publisher.publish()).toBe(false);
    expect(await publisher.retry()).toBe(false);
    expect(store.publishStage).toBe('uncertain');
    expect(store.isFormLocked).toBe(true);
    expect(await save('manual')).toBe(false);
    expect(await publisher.retry()).toBe(true);
    expect(api.fetchArticlePublish.mock.calls).toEqual(
      Array.from({ length: 3 }, () => [{ id: initial.id, revision: 7, expectedCurrentVersionId: 'online-1' }])
    );
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
  });

  it('新文章首次发布携带 null 预期版本，服务端草稿冲突不会解锁自动保存', async () => {
    const { store, publisher, save } = setup();
    store.openDraft({ ...initial, articleId: null, sourceVersionId: null, baseVersionId: null });
    api.fetchArticlePublish.mockResolvedValueOnce(failure(40902));
    expect(await publisher.publish()).toBe(false);
    expect(api.fetchArticlePublish).toHaveBeenCalledExactlyOnceWith({
      id: initial.id,
      revision: 7,
      expectedCurrentVersionId: null
    });
    expect(store.saveIssue?.kind).toBe('conflict');
    expect(await save('auto')).toBe(false);
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
  });

  it('重新载入期间切换编辑会话，迟到的草稿不能覆盖新表单', async () => {
    const { store } = setup();
    const loader = useArticleDraftLoad();
    const response = deferred<ReturnType<typeof ok<Api.Article.Draft>>>();
    api.fetchArticleDraftDetail.mockReturnValueOnce(response.promise);
    const loading = loader.reload();
    store.openDraft({ ...initial, id: 'new-context', title: '新上下文' });
    response.resolve(ok({ ...initial, title: '旧响应' }));
    expect(await loading).toBe(false);
    expect(store.form.title).toBe('新上下文');
    expect(store.draft?.id).toBe('new-context');
  });

  it('发布操作已作废时，晚到的成功不能改写状态或触发导航', async () => {
    const { store, publisher, onPublished } = setup();
    const response = deferred<typeof published>();
    api.fetchArticlePublish.mockReturnValueOnce(response.promise);
    const publishing = publisher.publish();
    await vi.waitFor(() => expect(api.fetchArticlePublish).toHaveBeenCalled());
    publisher.reset();
    response.resolve(published);
    expect(await publishing).toBe(false);
    expect(store.publishStage).toBe('idle');
    expect(onPublished).not.toHaveBeenCalled();
  });

  it('离开等待保存期间切换会话，不再放行旧页面的请求', async () => {
    const { store } = setup();
    const pending = deferred<void>();
    const { leave, router } = await mountLeave({
      save: vi.fn(),
      waitForSave: () => pending.promise,
      canSave: () => true
    });
    const leaving = router.push('/list');
    await vi.waitFor(() => expect(leave.leaving.value).toBe(true));
    store.openDraft({ ...initial, id: 'new-context' });
    pending.resolve();
    expect(isNavigationFailure(await leaving)).toBe(true);
    expect(leave.leaving.value).toBe(false);
  });

  it('离开保护直接读取当前发布会话，确认发布结果前不得自动保存死稿', async () => {
    const { store, save, waitForSave, canSave } = setup();
    const { leave, router } = await mountLeave({ save, waitForSave, canSave: () => canSave('leave') });
    store.setPublishState({ stage: 'conflict', busy: false });
    expect(isNavigationFailure(await router.push('/list'))).toBe(true);
    store.setPublishState({ stage: 'uncertain' });
    const pending = router.push('/list');
    await vi.waitFor(() => expect(leave.show.value).toBe(true));
    expect(await leave.saveAndLeave()).toBe(false);
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
    leave.cancel();
    expect(isNavigationFailure(await pending)).toBe(true);
  });

  it('上传期间不保存离开，上传结束后可从同一个确认弹窗保存', async () => {
    const { store, save, waitForSave, canSave } = setup();
    const { leave, router } = await mountLeave({ save, waitForSave, canSave: () => canSave('leave') });
    store.setForm({ title: '等待图片的草稿' });
    const finishUpload = store.beginUpload();
    const pending = router.push('/list');
    await vi.waitFor(() => expect(leave.show.value).toBe(true));
    expect(await leave.saveAndLeave()).toBe(false);
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();

    finishUpload();
    api.fetchArticleDraftSave.mockResolvedValueOnce(ok({ ...initial, title: '等待图片的草稿', revision: 8 }));
    expect(await leave.saveAndLeave()).toBe(true);
    expect(await pending).toBeUndefined();
    expect(api.fetchArticleDraftSave).toHaveBeenCalledOnce();
  });

  it('非法封面地址阻止保存，不清除表单原值', async () => {
    const { store, save } = setup();
    const invalidUrl = 'https://test.local/images/article/test.jpg?unexpected=1';
    store.setForm({ coverUrl: invalidUrl });

    expect(await save('manual')).toBe(false);
    expect(api.fetchArticleDraftSave).not.toHaveBeenCalled();
    expect(store.form.coverUrl).toBe(invalidUrl);
  });

  it('表单只包含可编辑字段且可空字段保持 null', () => {
    const { store } = setup();
    expect(store.form).not.toHaveProperty('categoryName');
    expect(store.categoryName).toBe(initial.categoryName);
    store.selectCategory(null, null);
    expect(store.form.categoryId).toBeNull();
    expect(store.categoryName).toBeNull();
    expect(store.isDirty).toBe(true);
  });
});
