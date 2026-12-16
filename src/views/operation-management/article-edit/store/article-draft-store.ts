import { computed, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import type {
  ArticleForm,
  ArticlePublishState,
  ArticleSaveIssue
} from '@/views/operation-management/article-edit/typings';
import { analyzeArticleHtml, readStoredArticleImages } from '@/views/operation-management/utils/article-html';
import { isArticleImageUrl } from '@/views/operation-management/utils/article-image-url';
import { getDraftValidationIssue, getPublishRequiredIssue } from '../utils/article-validation';

interface ArticleDraftState {
  draft: Api.Article.Draft | null;
  form: ArticleForm;
  baseline: ArticleForm;
  categoryName: string | null;
  uploadedImages: ReadonlySet<string>;
  session: number;
  pendingUploads: number;
  isSaving: boolean;
  saveIssue: ArticleSaveIssue | null;
  publish: ArticlePublishState;
}

function createForm(): ArticleForm {
  return { title: '', summary: '', categoryId: null, coverUrl: null, bodyHtml: '' };
}

function createPublishState(): ArticlePublishState {
  return { stage: 'idle', busy: false, message: null, onlineVersion: null };
}

function createState(session: number): ArticleDraftState {
  return {
    draft: null,
    form: createForm(),
    baseline: createForm(),
    categoryName: null,
    uploadedImages: new Set(),
    session,
    pendingUploads: 0,
    isSaving: false,
    saveIssue: null,
    publish: createPublishState()
  };
}

/** 保有当前草稿的唯一表单、修订及发布会话；消费方读取 getter、调用动作更新。 */
export const useArticleDraftStore = defineStore('article-edit-draft', () => {
  const state = shallowRef<ArticleDraftState>(createState(0));
  const draftForm = computed<Readonly<ArticleForm>>(() => state.value.form);
  const uploadedImages = computed(() => state.value.uploadedImages);
  const rawBodyHtml = computed(() => draftForm.value.bodyHtml);
  /** 仅在正文或已登记图片变化时重新分析富文本。 */
  const body = computed(() => analyzeArticleHtml(rawBodyHtml.value, uploadedImages.value));
  const draftIssue = computed(() => getDraftValidationIssue(draftForm.value, body.value));
  const publishIssue = computed(() => draftIssue.value ?? getPublishRequiredIssue(draftForm.value, body.value));

  /** 冻结正在发布、待确认或已发布的草稿。 */
  const isFormLocked = computed(() => state.value.publish.busy || state.value.publish.stage !== 'idle');
  const isSaving = computed(() => state.value.isSaving);
  const saveIssue = computed(() => state.value.saveIssue);
  const hasDraftConflict = computed(() => saveIssue.value?.kind === 'conflict');
  const hasPendingUpload = computed(() => state.value.pendingUploads > 0);
  /** 有在途写入或发布锁时不能替换当前草稿。 */
  const isDraftReloadBlocked = computed(() => isSaving.value || hasPendingUpload.value || isFormLocked.value);
  /** 以最后一次已确认的提交快照为基线，不以服务器归一化后的字段为准。 */
  const isDirty = computed(() => {
    const { form, baseline } = state.value;
    return (Object.keys(baseline) as (keyof ArticleForm)[]).some(key => form[key] !== baseline[key]);
  });

  function update(patch: Partial<ArticleDraftState>) {
    state.value = { ...state.value, ...patch };
  }

  /** 清空草稿并使旧保存和上传结果失效。 */
  function reset() {
    state.value = createState(state.value.session + 1);
  }

  /** 成功加载后原子替换表单和持久化基线。 */
  function openDraft(value: Api.Article.Draft) {
    const { title, summary, categoryId, coverUrl, bodyHtml, categoryName } = value;
    const form = { title, summary, categoryId, coverUrl, bodyHtml };
    state.value = {
      ...createState(state.value.session + 1),
      draft: { ...value },
      form,
      baseline: { ...form },
      categoryName,
      uploadedImages: new Set(readStoredArticleImages(bodyHtml))
    };
  }

  /** 在可编辑会话中更新用户字段。 */
  function setForm(patch: Partial<ArticleForm>) {
    if (state.value.draft && !isFormLocked.value) update({ form: { ...state.value.form, ...patch } });
  }

  /** 同步分类选择和仅用于显示的名称。 */
  function selectCategory(categoryId: string | null, categoryName: string | null) {
    if (state.value.draft && !isFormLocked.value) {
      update({ form: { ...state.value.form, categoryId }, categoryName });
    }
  }

  /** 更新发布确认和结果，保留未改变的发布上下文。 */
  function setPublishState(patch: Partial<ArticlePublishState>) {
    update({ publish: { ...state.value.publish, ...patch } });
  }

  /** 清理发布状态，保留当前表单。 */
  function resetPublishState() {
    update({ publish: createPublishState() });
  }

  /** 标记当前草稿的保存请求状态。 */
  function setSaving(value: boolean) {
    update({ isSaving: value });
  }

  /** 记录当前保存失败或清除错误。 */
  function setSaveIssue(value: ArticleSaveIssue | null) {
    update({ saveIssue: value });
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
    const { draft, form } = state.value;
    return draft ? { id: draft.id, revision: draft.revision, ...form } : null;
  }

  /** 仅确认本次发送的快照，保留请求期间继续编辑的字段。 */
  function markSaved(sent: Api.Article.DraftSaveRequest, saved: Api.Article.Draft) {
    const { title, summary, categoryId, coverUrl, bodyHtml } = sent;
    update({
      baseline: { title, summary, categoryId, coverUrl, bodyHtml },
      draft: { ...saved },
      saveIssue: null,
      categoryName: state.value.form.categoryId === sent.categoryId ? saved.categoryName : state.value.categoryName
    });
  }

  /** 登记一次上传，返回只影响原编辑会话的幂等结束动作。 */
  function beginUpload() {
    const current = state.value.session;
    let finished = false;
    update({ pendingUploads: state.value.pendingUploads + 1 });
    return () => {
      if (finished) return;
      finished = true;
      if (state.value.session === current) update({ pendingUploads: state.value.pendingUploads - 1 });
    };
  }

  /** 只登记当前会话已确认的真实图片地址。 */
  function rememberImage(url: string, current: number) {
    if (state.value.session === current) update({ uploadedImages: new Set([...state.value.uploadedImages, url]) });
  }

  return {
    state,
    draft: computed(() => state.value.draft),
    form: draftForm,
    body,
    draftIssue,
    publishIssue,
    categoryName: computed(() => state.value.categoryName),
    /** 封面展示地址；非法原值保留在表单中供校验。 */
    displayCoverUrl: computed(() => {
      const { coverUrl } = state.value.form;
      return isArticleImageUrl(coverUrl) ? coverUrl : null;
    }),
    uploadedImages,
    session: computed(() => state.value.session),
    isFormLocked,
    isSaving,
    saveIssue,
    hasDraftConflict,
    isDraftReloadBlocked,
    publishStage: computed(() => state.value.publish.stage),
    isPublishing: computed(() => state.value.publish.busy),
    publishMessage: computed(() => state.value.publish.message),
    onlineVersion: computed(() => state.value.publish.onlineVersion),
    /** 发布在途或待确认覆盖时不可离开；结果未知时仍可确认离开。 */
    isPublishBlocked: computed(
      () =>
        (state.value.publish.busy && state.value.publish.stage !== 'published') ||
        state.value.publish.stage === 'conflict'
    ),
    hasUnconfirmedPublish: computed(() => state.value.publish.stage === 'uncertain'),
    hasPendingUpload,
    lastSavedAt: computed(() => state.value.draft?.updatedAt ?? null),
    isDirty,
    reset,
    openDraft,
    setForm,
    selectCategory,
    setPublishState,
    resetPublishState,
    setSaving,
    setSaveIssue,
    markConflict,
    snapshot,
    markSaved,
    beginUpload,
    rememberImage
  };
});
