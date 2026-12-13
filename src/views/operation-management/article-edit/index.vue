<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NAlert, NSpin } from 'naive-ui';
import { useAuth } from '@/hooks/business/auth';
import { ARTICLE_EDIT_PERMISSIONS, ARTICLE_PUBLISH_PERMISSIONS } from './config/article-permissions';
import { getArticleDraftId } from './utils/article-draft';
import { analyzeArticleHtml } from './utils/article-html';
import { getDraftValidationIssue, getPublishRequiredIssue } from './utils/article-validation';
import { useArticleDraftStore } from './store/article-draft-store';
import { useArticleAutosave } from './hooks/use-article-autosave';
import { useArticleDraftLoad } from './hooks/use-article-draft-load';
import { useArticleDraftSave } from './hooks/use-article-draft-save';
import { useArticleLeave } from './hooks/use-article-leave';
import { useArticleLeaveGuard } from './hooks/use-article-leave-guard';
import { useArticlePublish } from './hooks/use-article-publish';
import { useArticlePublishConfirmation } from './hooks/use-article-publish-confirmation';
import ArticleBasics from './components/article-basics.vue';
import ArticleBody from './components/article-body.vue';
import ArticleCover from './components/article-cover.vue';
import ArticleDraftConflict from './components/article-dialogs/article-draft-conflict.vue';
import ArticleLeaveDialog from './components/article-dialogs/article-leave-dialog.vue';
import ArticlePublishConflictDialog from './components/article-dialogs/article-publish-conflict-dialog.vue';
import ArticleEditorHeader from './components/article-editor-header.vue';
import ArticlePreview from './components/article-preview.vue';

const store = useArticleDraftStore();
const route = useRoute();
const router = useRouter();
const { hasAuth } = useAuth();
/** 编辑和发布资格同时用于请求前检查与控件禁用。 */
const canEdit = computed(() => hasAuth(ARTICLE_EDIT_PERMISSIONS, 'all'));
const canPublish = computed(() => hasAuth(ARTICLE_PUBLISH_PERMISSIONS, 'all'));
const navigationIssue = ref<string | null>(null);
const bodyHtml = computed(() => store.form.bodyHtml);
/** 只在正文或已登记图片变化时重新分析富文本。 */
const body = computed(() => analyzeArticleHtml(bodyHtml.value, store.uploadedImages));
const draftIssue = computed(() => getDraftValidationIssue(store.form, body.value));
const publishIssue = computed(() => draftIssue.value ?? getPublishRequiredIssue(store.form, body.value));
const { loading, errorText, open, reload } = useArticleDraftLoad(() => canEdit.value);
const { canSave, save, waitForSave } = useArticleDraftSave({
  canEdit: () => canEdit.value && !loading.value,
  invalidReason: () => draftIssue.value
});
const publisher = useArticlePublish({
  save,
  canPublish: () => canPublish.value && !loading.value,
  invalidReason: () => publishIssue.value,
  onPublished: () => {
    window.$message?.success('文章发布成功');
    void returnToList();
  }
});
const { stage, busy: publishing, message: publishMessage, onlineVersion } = publisher;
const canSaveDraft = computed(() => canSave('manual'));
const leave = useArticleLeave({
  save,
  waitForSave,
  canSave: () => canSave('leave')
});
const { show: showLeave, leaving, trying: savingToLeave } = leave;
const fieldsDisabled = computed(() => !canEdit.value || loading.value || leaving.value || store.isFormLocked);
/** 页头显示的自动保存暂停状态，与表单是否有改动无关。 */
const autosavePaused = computed(() => leaving.value || !canSave('auto'));
const autosave = useArticleAutosave(() => {
  if (!leaving.value) void save('auto');
});

const { open: openPublishConfirmation, close: closePublishConfirmation } = useArticlePublishConfirmation({
  disabled: computed(() => !canPublish.value || fieldsDisabled.value || store.hasPendingUpload),
  issue: publishIssue,
  onConfirm: confirmPublish
});

const draftId = computed(() => getArticleDraftId(route.query.draftId));

/** 按路由草稿编号开启新的编辑会话。 */
async function loadRoute(id: string | null) {
  navigationIssue.value = null;
  publisher.reset();
  autosave.stop();
  if (await open(id)) autosave.start();
}

/** 服务器版成功载入后才丢弃上一次发布的上下文。 */
async function handleReload() {
  if (await reload()) publisher.reset();
}

/** 返回已发布列表；导航异常时保留当前页供用户重试。 */
async function returnToList() {
  navigationIssue.value = null;
  try {
    await router.push({ name: 'operation-management_article', query: { tab: 'articles' } });
  } catch {
    navigationIssue.value = '未能返回文章列表，请重试。';
  }
}

/** 离开处理期间不接受新的发布确认。 */
function confirmPublish() {
  if (!leaving.value) void publisher.publish();
}

useArticleLeaveGuard({
  request: leave.request,
  finishNavigation: leave.finishNavigation,
  beforeUnload: leave.beforeUnload,
  isPublished: () => stage.value === 'published'
});
watch(() => store.session, closePublishConfirmation, { flush: 'sync' });
watch(draftId, id => {
  if (route.name === 'operation-management_article-edit') void loadRoute(id);
});
watch(canEdit, value => {
  if (!value) autosave.stop();
  else if (store.draft) autosave.start();
  else if (draftId.value) void loadRoute(draftId.value);
});
onMounted(() => void loadRoute(draftId.value));
onBeforeUnmount(() => {
  autosave.stop();
  store.reset();
});
</script>

<template>
  <div class="mx-auto w-full max-w-1360px">
    <ArticleEditorHeader
      :has-draft="Boolean(store.draft)"
      :autosave-paused="autosavePaused"
      :back-disabled="leaving || store.isPublishBlocked"
      :save-disabled="!canSaveDraft || leaving || !store.isDirty"
      :saving="store.isSaving"
      :show-publish="stage === 'idle'"
      :publish-disabled="!canPublish || !canSaveDraft || leaving"
      :publishing="publishing"
      @back="returnToList"
      @save="save('manual')"
      @publish="openPublishConfirmation"
    />

    <NAlert v-if="navigationIssue" type="error" class="mb-12px">{{ navigationIssue }}</NAlert>
    <NAlert v-if="errorText" type="error" class="mb-12px">
      {{ errorText }}
      <NButton
        v-show="draftId && !store.draft"
        v-permission.all="ARTICLE_EDIT_PERMISSIONS"
        size="small"
        class="ml-10px"
        @click="loadRoute(draftId)"
      >
        重试加载
      </NButton>
    </NAlert>
    <NAlert v-if="store.draft && !canEdit" type="warning" class="mb-12px">
      当前账号无法编辑草稿，自动保存已停止。
    </NAlert>
    <NSpin v-if="!store.draft && loading" class="my-48px block" aria-label="正在加载文章草稿" />
    <template v-if="store.draft">
      <div v-if="store.saveIssue || draftIssue || publishMessage || stage === 'published'" class="mb-12px grid gap-8px">
        <ArticleDraftConflict
          :loading="loading"
          :disabled="fieldsDisabled || store.hasPendingUpload || store.isSaving"
          @reload="handleReload"
        />
        <NAlert v-if="draftIssue && !store.hasPendingUpload" type="warning">{{ draftIssue }}</NAlert>
        <NAlert v-if="stage === 'uncertain'" type="warning" title="发布结果尚未确认">
          {{ publishMessage }}
          <NButton
            v-permission.all="ARTICLE_PUBLISH_PERMISSIONS"
            class="ml-10px"
            size="small"
            secondary
            type="warning"
            :loading="publishing"
            :disabled="!canPublish || leaving"
            @click="publisher.retry()"
          >
            重试同一次发布
          </NButton>
        </NAlert>
        <NAlert v-else-if="stage === 'idle' && publishMessage" type="error">{{ publishMessage }}</NAlert>
        <NAlert v-else-if="stage === 'published'" type="success">文章已发布，可以返回文章列表。</NAlert>
      </div>
      <div :key="store.session" class="grid grid-cols-[minmax(0,1fr)_minmax(300px,34%)] items-start gap-24px">
        <section class="min-w-0 grid grid-cols-[minmax(0,1fr)] gap-12px" aria-label="编辑内容">
          <ArticleBasics :disabled="fieldsDisabled" />
          <ArticleCover :disabled="fieldsDisabled" />
          <ArticleBody
            :disabled="fieldsDisabled"
            :initial-html="body.html"
            :visible-characters="body.visibleCharacters"
          />
        </section>
        <ArticlePreview :safe-html="body.html" />
      </div>
    </template>

    <ArticlePublishConflictDialog
      :show="stage === 'conflict'"
      :busy="publishing"
      :can-publish="canPublish"
      :message="publishMessage"
      :version="onlineVersion"
      @confirm="publisher.confirmOverwrite"
      @refresh="publisher.refreshOnlineVersion"
      @cancel="publisher.cancelConflict"
    />
    <ArticleLeaveDialog
      :show="showLeave"
      :saving="savingToLeave"
      :can-save="canSave('leave')"
      :issue="store.saveIssue?.message ?? draftIssue"
      :publish-uncertain="stage === 'uncertain'"
      @save="leave.saveAndLeave"
      @discard="leave.discard"
      @cancel="leave.cancel"
    />
  </div>
</template>
