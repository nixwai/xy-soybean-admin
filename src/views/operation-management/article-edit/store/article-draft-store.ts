import { computed, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import type {
  ArticleForm,
  ArticleSaveIssue,
  ArticleSubmitState
} from '@/views/operation-management/article-edit/typings';
import { analyzeArticleHtml, readStoredArticleImages } from '@/views/operation-management/utils/article-html';
import { toArticleForm } from '../utils/article-draft';
import { getDraftValidationIssue, getSubmitRequiredIssue } from '../utils/article-validation';

interface ArticleDraftDocumentState {
  draft: Api.Article.Draft | null;
  form: ArticleForm;
  baseline: ArticleForm;
  categoryName: string | null;
  rejectReason: string | null;
}

interface ArticleDraftSaveState {
  busy: boolean;
  issue: ArticleSaveIssue | null;
}

interface ArticleDraftImagesState {
  uploaded: ReadonlySet<string>;
  pending: number;
}

interface ArticleDraftState {
  session: number;
  document: ArticleDraftDocumentState;
  save: ArticleDraftSaveState;
  submit: ArticleSubmitState;
  images: ArticleDraftImagesState;
}

function createForm(): ArticleForm {
  return { title: '', summary: '', categoryId: null, coverUrl: null, bodyHtml: '' };
}

function createSubmitState(): ArticleSubmitState {
  return { stage: 'idle', busy: false };
}

function createState(session: number, draft: Api.Article.Draft | null = null): ArticleDraftState {
  const form = draft ? toArticleForm(draft) : createForm();
  return {
    session,
    document: {
      draft: draft ? { ...draft } : null,
      form,
      baseline: { ...form },
      categoryName: draft?.categoryName ?? null,
      rejectReason: draft?.rejectReason ?? null
    },
    save: { busy: false, issue: null },
    submit: createSubmitState(),
    images: { uploaded: new Set(draft ? readStoredArticleImages(form.bodyHtml) : []), pending: 0 }
  };
}

/** 保有当前草稿的唯一表单、修订及提交审核会话；消费方读取 getter、调用动作更新。 */
export const useArticleDraftStore = defineStore('article-edit-draft', () => {
  const state = shallowRef<ArticleDraftState>(createState(0));
  const draftDocument = computed(() => state.value.document);
  const draftForm = computed<Readonly<ArticleForm>>(() => draftDocument.value.form);
  const uploadedImages = computed(() => state.value.images.uploaded);
  const rawBodyHtml = computed(() => draftForm.value.bodyHtml);
  /** 仅在正文或已登记图片变化时重新分析富文本。 */
  const body = computed(() => analyzeArticleHtml(rawBodyHtml.value, uploadedImages.value));
  const draftIssue = computed(() => getDraftValidationIssue(draftForm.value, body.value));
  const submitIssue = computed(() => draftIssue.value ?? getSubmitRequiredIssue(draftForm.value, body.value));

  /** 冻结正在提交审核、待确认或已提交的草稿。 */
  const isFormLocked = computed(() => state.value.submit.busy || state.value.submit.stage !== 'idle');
  const isSaving = computed(() => state.value.save.busy);
  const saveIssue = computed(() => state.value.save.issue);
  const hasDraftConflict = computed(() => saveIssue.value?.kind === 'conflict');
  const hasPendingUpload = computed(() => state.value.images.pending > 0);
  /** 有在途写入或提交锁时不能替换当前草稿。 */
  const isDraftReloadBlocked = computed(() => isSaving.value || hasPendingUpload.value || isFormLocked.value);
  /** 以最后一次已确认的提交快照为基线，不以服务器归一化后的字段为准。 */
  const isDirty = computed(() => {
    const { form, baseline } = draftDocument.value;
    return (Object.keys(baseline) as (keyof ArticleForm)[]).some(key => form[key] !== baseline[key]);
  });

  /** 清空草稿并使旧保存和上传结果失效。 */
  function reset() {
    state.value = createState(state.value.session + 1);
  }

  /** 成功加载后原子替换表单和持久化基线。 */
  function openDraft(value: Api.Article.Draft) {
    state.value = createState(state.value.session + 1, value);
  }

  /** 在可编辑会话中更新用户字段。 */
  function setForm(patch: Partial<ArticleForm>) {
    const current = state.value;
    if (!current.document.draft || isFormLocked.value) return;
    state.value = { ...current, document: { ...current.document, form: { ...current.document.form, ...patch } } };
  }

  /** 同步分类选择和仅用于显示的名称。 */
  function selectCategory(categoryId: string | null, categoryName: string | null) {
    const current = state.value;
    if (!current.document.draft || isFormLocked.value) return;
    state.value = {
      ...current,
      document: { ...current.document, form: { ...current.document.form, categoryId }, categoryName }
    };
  }

  /** 更新提交审核确认和结果。 */
  function setSubmitState(patch: Partial<ArticleSubmitState>) {
    state.value = { ...state.value, submit: { ...state.value.submit, ...patch } };
  }

  /** 清理提交审核状态，保留当前表单。 */
  function resetSubmitState() {
    state.value = { ...state.value, submit: createSubmitState() };
  }

  /** 标记当前草稿的保存请求状态。 */
  function setSaving(value: boolean) {
    state.value = { ...state.value, save: { ...state.value.save, busy: value } };
  }

  /** 记录当前保存失败或清除错误。 */
  function setSaveIssue(value: ArticleSaveIssue | null) {
    state.value = { ...state.value, save: { ...state.value.save, issue: value } };
  }

  /** 草稿修订不一致时保留内存并要求显式加载服务器版。 */
  function markConflict() {
    setSaveIssue({
      kind: 'conflict',
      message: '服务器上的草稿已更新，未覆盖本页内容。请先复制本页内容，或确认加载服务器版。'
    });
  }

  /** 生成携带当前修订号的独立全表单快照。 */
  function snapshot(): Api.Article.DraftSaveRequest | null {
    const { draft, form } = draftDocument.value;
    return draft ? { id: draft.id, revision: draft.revision, ...form } : null;
  }

  /** 仅确认本次发送的快照，保留请求期间继续编辑的字段。 */
  function markSaved(sent: Api.Article.DraftSaveRequest, saved: Api.Article.Draft) {
    const current = state.value;
    const { form, categoryName } = current.document;
    state.value = {
      ...current,
      document: {
        ...current.document,
        draft: { ...saved },
        baseline: toArticleForm(sent),
        categoryName: form.categoryId === sent.categoryId ? saved.categoryName : categoryName,
        rejectReason: saved.rejectReason
      },
      save: { ...current.save, issue: null }
    };
  }

  function setPendingUploads(pending: number) {
    state.value = { ...state.value, images: { ...state.value.images, pending } };
  }

  /** 登记一次上传，返回只影响原编辑会话的幂等结束动作。 */
  function beginUpload() {
    const current = state.value.session;
    let finished = false;
    setPendingUploads(state.value.images.pending + 1);
    return () => {
      if (finished) return;
      finished = true;
      if (state.value.session === current) setPendingUploads(state.value.images.pending - 1);
    };
  }

  /** 只登记当前会话已确认的真实图片地址。 */
  function rememberImage(url: string, session: number) {
    const current = state.value;
    if (current.session !== session) return;
    state.value = { ...current, images: { ...current.images, uploaded: new Set([...current.images.uploaded, url]) } };
  }

  /** 查询当前草稿是否已登记图片。 */
  function isStoredImage(url: string) {
    return uploadedImages.value.has(url);
  }

  return {
    state,
    draft: computed(() => draftDocument.value.draft),
    form: draftForm,
    body,
    draftIssue,
    submitIssue,
    categoryName: computed(() => draftDocument.value.categoryName),
    rejectReason: computed(() => draftDocument.value.rejectReason),
    session: computed(() => state.value.session),
    isFormLocked,
    isSaving,
    saveIssue,
    hasDraftConflict,
    isDraftReloadBlocked,
    submitStage: computed(() => state.value.submit.stage),
    isSubmitting: computed(() => state.value.submit.busy),
    /** 提交在途或待确认覆盖时不可离开；结果未知时仍可确认离开。 */
    isSubmitBlocked: computed(
      () =>
        (state.value.submit.busy && state.value.submit.stage !== 'submitted') || state.value.submit.stage === 'conflict'
    ),
    hasUnconfirmedSubmit: computed(() => state.value.submit.stage === 'uncertain'),
    hasPendingUpload,
    isDirty,
    reset,
    openDraft,
    setForm,
    selectCategory,
    setSubmitState,
    resetSubmitState,
    setSaving,
    setSaveIssue,
    markConflict,
    snapshot,
    markSaved,
    beginUpload,
    rememberImage,
    isStoredImage
  };
});
