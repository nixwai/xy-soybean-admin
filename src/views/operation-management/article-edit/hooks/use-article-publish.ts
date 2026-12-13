import { computed, getCurrentScope, onScopeDispose } from 'vue';
import { storeToRefs } from 'pinia';
import { fetchArticleDetail, fetchArticlePublish } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import type { ArticleSaveSource } from '@/views/operation-management/article-edit/typings';
import { ARTICLE_PUBLISH_PERMISSIONS } from '../config/article-permissions';
import { getArticleRequestError } from '../utils/article-error';
import { useArticleDraftStore } from '../store/article-draft-store';

interface PublishOptions {
  save: (source: ArticleSaveSource) => Promise<boolean>;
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
export function useArticlePublish({ save, invalidReason, onPublished }: PublishOptions) {
  const { hasAuth } = useAuth();
  const canPublish = computed(() => hasAuth(ARTICLE_PUBLISH_PERMISSIONS, 'all'));
  const store = useArticleDraftStore();
  const { publishStage: stage, isPublishing: busy, publishMessage: message, onlineVersion } = storeToRefs(store);
  /** 当前发布上下文的标记，用于排除已作废的发布结果。 */
  let generation = 0;
  /** 尚未确认完成的发布请求；重试沿用这里的草稿修订号。 */
  let pending: Api.Article.PublishRequest | null = null;
  /** 最近一次确认覆盖的线上版本号，新候选必须比它更新。 */
  let confirmedVersion: number | null = null;

  /** 作废当前发布上下文并恢复初始状态。 */
  function reset() {
    generation += 1;
    store.resetPublishState();
    pending = null;
    confirmedVersion = null;
  }

  /** 获取更新的线上版本，供用户确认覆盖。 */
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
        store.setPublishState({
          onlineVersion: data,
          message: '线上已有较新的版本。请确认是否以本次草稿发布新版本。'
        });
        return true;
      }
    } catch {
      if (store.session !== session || current !== generation) return false;
    }
    store.setPublishState({ message: '未能确认较新的线上版本，请重新获取后再决定是否发布。' });
    return false;
  }

  async function submit(request: Api.Article.PublishRequest, session: number, current: number) {
    const { data, error } = await fetchArticlePublish(request);
    if (store.session !== session || current !== generation) return false;
    if (!error && isPublishResponse(data)) {
      pending = null;
      store.setPublishState({ stage: 'published', message: null });
      onPublished(data);
      return true;
    }
    const { code, isRejection, isPermission, message: reason } = getArticleRequestError(error);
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
      store.setPublishState({ stage: 'uncertain', message: uncertainText });
    }
    return false;
  }

  /** 提交当前草稿，并以已确认保存的修订号为发布依据。 */
  async function publish() {
    if (
      busy.value ||
      stage.value !== 'idle' ||
      !canPublish.value ||
      !store.draft ||
      store.hasPendingUpload ||
      store.saveIssue?.kind === 'conflict'
    )
      return false;
    store.setPublishState({ message: invalidReason() });
    if (message.value) return false;
    const { session } = store;
    const current = generation;
    store.setPublishState({ busy: true });
    try {
      if (!(await save('publish')) || store.session !== session || current !== generation) return false;
      if (!store.draft || store.isDirty || store.hasPendingUpload || !canPublish.value) return false;
      const { id, revision, baseVersionId } = store.draft;
      pending = { id, revision, expectedCurrentVersionId: baseVersionId };
      return await submit(pending, session, current);
    } finally {
      if (store.session === session && current === generation) store.setPublishState({ busy: false });
    }
  }

  async function retryAttempt(request: Api.Article.PublishRequest) {
    const { session } = store;
    const current = generation;
    store.setPublishState({ onlineVersion: null, busy: true });
    try {
      return await submit(request, session, current);
    } finally {
      if (store.session === session && current === generation) store.setPublishState({ busy: false });
    }
  }

  /** 重试尚未确认的同一次发布，不重新保存草稿。 */
  function retry() {
    if (busy.value || stage.value !== 'uncertain' || !pending || !canPublish.value) return Promise.resolve(false);
    return retryAttempt(pending);
  }

  /** 仅接受用户已看到的线上版本，并以该版本作为本次覆盖条件。 */
  function confirmOverwrite(versionId: string) {
    if (
      busy.value ||
      stage.value !== 'conflict' ||
      !canPublish.value ||
      !pending ||
      onlineVersion.value?.currentVersionId !== versionId
    )
      return Promise.resolve(false);
    confirmedVersion = onlineVersion.value.version;
    pending = { ...pending, expectedCurrentVersionId: versionId };
    return retryAttempt(pending);
  }

  async function refreshOnlineVersion() {
    if (busy.value || stage.value !== 'conflict' || !pending || !canPublish.value) return false;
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
