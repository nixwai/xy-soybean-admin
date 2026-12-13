import { fetchArticleDraftSave } from '@/service/api';
import { useAuth } from '@/hooks/business/auth';
import type { ArticleSaveSource } from '@/views/operation-management/article-edit/typings';
import { ARTICLE_EDIT_PERMISSIONS } from '../config/article-permissions';
import { isArticleDraft } from '../utils/article-draft';
import { getArticleRequestError } from '../utils/article-error';
import { useArticleDraftStore } from '../store/article-draft-store';

interface SaveOptions {
  invalidReason: () => string | null;
}

const saveFailedText = '保存草稿失败，本页修改仍然保留，请重试。';

/** 串行保存全表单，并只确认该次请求对应的内容快照。 */
export function useArticleDraftSave({ invalidReason }: SaveOptions) {
  const { hasAuth } = useAuth();
  const canEdit = () => hasAuth(ARTICLE_EDIT_PERMISSIONS, 'all');
  const store = useArticleDraftStore();
  /** 当前在途保存；换稿后不等待旧会话的请求。 */
  let active: { session: number; result: Promise<boolean> } | null = null;

  function canAttemptSave(source: ArticleSaveSource) {
    if (!store.draft || !canEdit() || store.hasPendingUpload || store.saveIssue?.kind === 'conflict') return false;
    if (store.isFormLocked && source !== 'publish') return false;
    return source !== 'auto' || !store.saveIssue;
  }

  /** 判断当前来源是否允许保存，实际提交仍以排队结束后的状态为准。 */
  function canSave(source: ArticleSaveSource) {
    return canAttemptSave(source) && !invalidReason();
  }

  async function perform(payload: Api.Article.DraftSaveRequest, session: number) {
    try {
      const { data, error } = await fetchArticleDraftSave(payload);
      if (store.session !== session) return false;
      // 归一化后内容未变时，成功结果沿用原修订号。
      if (!error && data && isArticleDraft(data, payload.id) && data.revision >= payload.revision) {
        store.markSaved(payload, data);
        return true;
      }
      const { code, message } = getArticleRequestError(error);
      if (code === 40902) store.markConflict();
      else store.setSaveIssue({ kind: 'failure', message: message ?? saveFailedText });
    } catch {
      if (store.session === session) store.setSaveIssue({ kind: 'failure', message: saveFailedText });
    }
    return false;
  }

  async function save(source: ArticleSaveSource): Promise<boolean> {
    const { session } = store;
    if (!canAttemptSave(source)) return false;
    while (true) {
      const pending = active;
      if (pending?.session !== session) break;
      if (source === 'auto' || !(await pending.result)) return false;
      if (store.session !== session || !canAttemptSave(source)) return false;
    }

    if (invalidReason()) return false;
    if (!store.isDirty) return true;
    const payload = store.snapshot();
    if (!payload) return false;

    store.setSaving(true);
    const result = perform(payload, session).finally(() => {
      if (store.session === session) store.setSaving(false);
      if (active?.session === session) active = null;
    });
    active = { session, result };
    return result;
  }

  /** 等待当前草稿的在途保存，不发起新请求。 */
  async function waitForSave() {
    while (true) {
      const pending = active;
      if (pending?.session !== store.session) return;
      await pending.result;
    }
  }

  return { canSave, save, waitForSave };
}
