import { getCurrentScope, onScopeDispose } from 'vue';
import { storeToRefs } from 'pinia';
import { fetchArticleDetail, fetchArticlePublish } from '@/service/api';
import type { ArticleSaveSource } from '@/views/operation-management/article-edit/typings';
import { getArticleRequestError } from '../utils/article-error';
import { useArticleDraftStore } from '../store/article-draft-store';

interface PublishOptions {
  save: (source: ArticleSaveSource) => Promise<boolean>;
  canPublish: () => boolean;
  invalidReason: () => string | null;
  onPublished: (result: Api.Article.PublishResponse) => void;
}

const uncertainText = '暂未收到发布结果。可以按相同修订和版本重试，不会再次保存草稿。';

function isPublishResponse(data: Api.Article.PublishResponse | null): data is Api.Article.PublishResponse {
  return Boolean(
    data &&
    typeof data.articleId === 'string' &&
    data.articleId &&
    typeof data.versionId === 'string' &&
    data.versionId &&
    Number.isSafeInteger(data.version) &&
    data.version > 0
  );
}

/** 冻结待发布内容，处理线上版本确认及结果不明时的原请求重试。 */
export function useArticlePublish({ save, canPublish, invalidReason, onPublished }: PublishOptions) {
  const store = useArticleDraftStore();
  const { publishStage: stage, isPublishing: busy, publishMessage: message, onlineVersion } = storeToRefs(store);
  let generation = 0;
  let pending: Api.Article.PublishRequest | null = null;
  let confirmedVersion: number | null = null;

  function reset() {
    generation += 1;
    store.resetPublishState();
    pending = null;
    confirmedVersion = null;
    store.setFormLocked(false);
  }

  async function loadOnlineVersion(request: Api.Article.PublishRequest, session: number, current: number) {
    store.setPublishState({ onlineVersion: null });
    const id = store.draft?.articleId;
    if (!id) {
      store.setPublishState({ message: '线上版本已变化，当前草稿没有可查询的文章编号。请返回列表核对。' });
      return false;
    }
    try {
      const { data, error } = await fetchArticleDetail({ id });
      if (store.session !== session || current !== generation) return false;
      if (
        !error &&
        data?.id === id &&
        typeof data.currentVersionId === 'string' &&
        data.currentVersionId &&
        data.currentVersionId !== request.expectedCurrentVersionId &&
        Number.isSafeInteger(data.version) &&
        data.version > (confirmedVersion ?? 0)
      ) {
        store.setPublishState({ onlineVersion: data });
        store.setPublishState({ message: '线上已有较新的版本。请确认是否以本次草稿发布新版本。' });
        return true;
      }
    } catch {
      if (store.session !== session || current !== generation) return false;
    }
    store.setPublishState({ message: '未能确认较新的线上版本，请重新获取后再决定是否发布。' });
    return false;
  }

  async function submit(request: Api.Article.PublishRequest, session: number, current: number) {
    let result: Awaited<ReturnType<typeof fetchArticlePublish>> | null = null;
    try {
      result = await fetchArticlePublish(request);
    } catch {
      // 未收到服务端确认时，保留原发布参数。
    }
    if (store.session !== session || current !== generation) return false;
    if (result && !result.error && isPublishResponse(result.data)) {
      pending = null;
      store.setPublishState({ stage: 'published' });
      store.setPublishState({ message: null });
      onPublished(result.data);
      return true;
    }
    const { code, isRejection, isPermission, message: reason } = getArticleRequestError(result?.error);
    if (code === 40901) {
      store.setPublishState({ stage: 'conflict' });
      await loadOnlineVersion(request, session, current);
    } else if (code === 40902) {
      reset();
      store.markConflict();
    } else if (stage.value === 'uncertain' && isPermission) {
      store.setPublishState({ message: '该次发布结果仍未确认。请恢复发布权限后重试原请求。' });
    } else if (isRejection) {
      reset();
      store.setPublishState({ message: reason ?? '未能发布文章，请检查权限或文章内容。' });
    } else {
      store.setPublishState({ stage: 'uncertain' });
      store.setPublishState({ message: uncertainText });
    }
    return false;
  }

  async function publish() {
    if (
      busy.value ||
      stage.value !== 'idle' ||
      !canPublish() ||
      !store.draft ||
      store.hasPendingUpload ||
      store.saveIssue?.kind === 'conflict'
    )
      return false;
    store.setPublishState({ message: invalidReason() });
    if (message.value) return false;
    const { session } = store;
    const current = generation;
    store.setFormLocked(true);
    store.setPublishState({ busy: true });
    try {
      if (!(await save('publish')) || store.session !== session || current !== generation) return false;
      if (!store.draft || store.isDirty || store.hasPendingUpload || !canPublish()) return false;
      const { id, revision, baseVersionId } = store.draft;
      pending = { id, revision, expectedCurrentVersionId: baseVersionId };
      return await submit(pending, session, current);
    } finally {
      if (store.session === session && current === generation) {
        store.setPublishState({ busy: false });
        if (stage.value === 'idle') store.setFormLocked(false);
      }
    }
  }

  async function retryAttempt(request: Api.Article.PublishRequest) {
    const { session } = store;
    const current = generation;
    store.setPublishState({ onlineVersion: null });
    store.setPublishState({ busy: true });
    try {
      return await submit(request, session, current);
    } finally {
      if (store.session === session && current === generation) store.setPublishState({ busy: false });
    }
  }

  function retry() {
    if (busy.value || stage.value !== 'uncertain' || !pending || !canPublish()) return Promise.resolve(false);
    return retryAttempt(pending);
  }

  function confirmOverwrite(versionId: string) {
    if (
      busy.value ||
      stage.value !== 'conflict' ||
      !canPublish() ||
      !pending ||
      onlineVersion.value?.currentVersionId !== versionId
    )
      return Promise.resolve(false);
    confirmedVersion = onlineVersion.value.version;
    pending = { ...pending, expectedCurrentVersionId: versionId };
    return retryAttempt(pending);
  }

  async function refreshOnlineVersion() {
    if (busy.value || stage.value !== 'conflict' || !pending || !canPublish()) return false;
    const { session } = store;
    const current = generation;
    store.setPublishState({ busy: true });
    try {
      return await loadOnlineVersion(pending, session, current);
    } finally {
      if (store.session === session && current === generation) store.setPublishState({ busy: false });
    }
  }

  function cancelConflict() {
    if (!busy.value && stage.value === 'conflict') reset();
  }

  if (getCurrentScope())
    onScopeDispose(() => {
      generation += 1;
    });

  return {
    stage,
    busy,
    message,
    onlineVersion,
    publish,
    retry,
    confirmOverwrite,
    refreshOnlineVersion,
    cancelConflict,
    reset
  };
}
