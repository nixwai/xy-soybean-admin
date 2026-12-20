<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useElementSize } from '@vueuse/core';
import { NAlert, NButton, NSpin } from 'naive-ui';
import { useAuth } from '@/hooks/business/auth';
import { ARTICLE_EDIT_PERMISSIONS } from './config/article-permissions';
import { getArticleDraftId } from './utils/article-draft';
import { useArticleDraftStore } from './store/article-draft-store';
import { useArticleAutosave } from './hooks/use-article-autosave';
import { useArticleDraftLoad } from './hooks/use-article-draft-load';
import { useArticleDraftSave } from './hooks/use-article-draft-save';
import { useArticleLeave } from './hooks/use-article-leave';
import { useArticleReviewSubmit } from './hooks/use-article-review-submit';
import { useArticleReviewSubmitConfirmation } from './hooks/use-article-review-submit-confirmation';
import ArticleBasics from './components/article-basics.vue';
import ArticleBody from './components/article-body.vue';
import ArticleCover from './components/article-cover.vue';
import ArticleDraftConflict from './components/article-dialogs/article-draft-conflict.vue';
import ArticleLeaveDialog from './components/article-dialogs/article-leave-dialog.vue';
import ArticleSubmitConflictDialog from './components/article-dialogs/article-submit-conflict-dialog.vue';
import ArticleEditorHeader from './components/article-editor-header.vue';
import ArticlePreview from './components/article-preview.vue';
import ArticleStatus from './components/article-status.vue';

const store = useArticleDraftStore();
const route = useRoute();
const { hasAuth } = useAuth();

/** 用页头的实际高度为预览和正文工具栏留出空间。 */
const { height: headerHeight } = useElementSize(useTemplateRef('editorHeader'), undefined, { box: 'border-box' });

const canEdit = computed(() => hasAuth(ARTICLE_EDIT_PERMISSIONS, 'all'));

const { loading, errorText, open, reload } = useArticleDraftLoad();

const { canSave, save, waitForSave } = useArticleDraftSave();

const leave = useArticleLeave({
  save,
  waitForSave,
  canSave: () => canSave('leave')
});
const { show: showLeave, leaving, trying: savingToLeave, returnToList } = leave;

const submitter = useArticleReviewSubmit({
  save,
  onSubmitted: () => void returnToList()
});
const { message: submitMessage, retry, reloadLatestVersion, cancelConflict } = submitter;

const canSaveDraft = computed(() => canSave('manual'));
const canSubmitReview = computed(() => canSave('submit'));

const fieldsDisabled = computed(() => !canEdit.value || leaving.value || store.isFormLocked);
/** 页头显示的自动保存暂停状态，与表单是否有改动无关。 */
const autosavePaused = computed(() => leaving.value || !canSave('auto'));
const autosave = useArticleAutosave(() => {
  if (!leaving.value) void save('auto');
});

const { open: openSubmitConfirmation } = useArticleReviewSubmitConfirmation({
  disabled: computed(
    () => loading.value || !canEdit.value || leaving.value || store.isFormLocked || store.hasPendingUpload
  ),
  onConfirm: () => void submitter.submit()
});

const draftId = computed(() => getArticleDraftId(route.query.draftId));

/** 按路由草稿编号开启新的编辑会话。 */
async function loadRoute(id: string | null) {
  submitter.reset();
  autosave.stop();
  if (await open(id)) autosave.start();
}

/** 服务器版成功载入后才丢弃上一次提交审核上下文。 */
async function handleReload() {
  if (await reload()) submitter.reset();
}

watch(draftId, id => void loadRoute(id));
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
  <NSpin :show="loading" :aria-busy="loading" class="mx-auto w-full max-w-1360px" description="正在加载文章草稿">
    <!-- 加载时同时阻止指针与键盘操作，不卸载原表单。 -->
    <div
      :inert.prop="loading"
      :class="{ 'min-h-192px': loading }"
      :style="{ '--article-editor-header-height': `${headerHeight}px` }"
    >
      <ArticleEditorHeader ref="editorHeader" class="article-editor-header sticky z-10 mb-16px">
        <template #title>编辑文章</template>
        <template #status>
          <ArticleStatus v-if="store.draft" :autosave-paused="autosavePaused" />
        </template>
        <template #actions>
          <NButton :disabled="leaving || store.isSubmitBlocked" @click="returnToList">返回文章列表</NButton>
          <NButton
            v-show="store.draft"
            v-permission.all="ARTICLE_EDIT_PERMISSIONS"
            :loading="store.isSaving"
            :disabled="!canSaveDraft || leaving || !store.isDirty"
            @click="save('manual')"
          >
            保存草稿
          </NButton>
          <NButton
            v-show="store.draft && store.submitStage === 'idle'"
            v-permission.all="ARTICLE_EDIT_PERMISSIONS"
            type="primary"
            :disabled="!canSubmitReview || leaving"
            :loading="store.isSubmitting"
            @click="openSubmitConfirmation"
          >
            提交审核
          </NButton>
        </template>
      </ArticleEditorHeader>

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

      <template v-if="store.draft">
        <div class="mb-12px grid gap-8px">
          <NAlert v-if="!canEdit" type="warning">当前账号无法编辑草稿，自动保存已停止。</NAlert>
          <NAlert v-if="store.rejectReason" type="warning" title="审核驳回原因" :show-icon="false">
            {{ store.rejectReason }}
          </NAlert>
          <ArticleDraftConflict
            v-if="store.saveIssue"
            :disabled="!canEdit || leaving || store.isDraftReloadBlocked"
            @reload="handleReload"
          />
          <NAlert v-if="store.draftIssue && !store.hasPendingUpload" type="warning">{{ store.draftIssue }}</NAlert>
          <NAlert v-if="store.submitStage === 'uncertain'" type="warning" title="提交审核结果尚未确认">
            {{ submitMessage }}
            <NButton
              v-permission.all="ARTICLE_EDIT_PERMISSIONS"
              class="ml-10px"
              size="small"
              secondary
              type="warning"
              :loading="store.isSubmitting"
              :disabled="!canEdit || leaving"
              @click="retry"
            >
              重试同一次提交
            </NButton>
          </NAlert>
          <NAlert v-else-if="store.submitStage === 'idle' && submitMessage" type="error">{{ submitMessage }}</NAlert>
          <NAlert v-else-if="store.submitStage === 'submitted'" type="success">
            文章已提交审核，可以返回文章列表。
          </NAlert>
        </div>
        <div :key="store.session" class="grid grid-cols-[minmax(0,1fr)_minmax(300px,34%)] items-start gap-24px">
          <section class="min-w-0 grid grid-cols-[minmax(0,1fr)] gap-12px" aria-label="编辑内容">
            <ArticleBasics :disabled="fieldsDisabled" />
            <ArticleCover :disabled="fieldsDisabled" />
            <ArticleBody :disabled="fieldsDisabled" />
          </section>
          <ArticlePreview class="article-editor-preview sticky" />
        </div>
      </template>

      <ArticleSubmitConflictDialog
        :show="store.submitStage === 'conflict'"
        :busy="store.isSubmitting"
        :message="submitMessage"
        :disabled="!canEdit || leaving"
        @reload="reloadLatestVersion"
        @cancel="cancelConflict"
      />
      <ArticleLeaveDialog
        :show="showLeave"
        :saving="savingToLeave"
        :can-save="canSave('leave')"
        @save="leave.saveAndLeave"
        @discard="leave.discard"
        @cancel="leave.cancel"
      />
    </div>
  </NSpin>
</template>

<style scoped>
.article-editor-header {
  top: var(--soy-content-sticky-top, 0px);
}

.article-editor-preview {
  top: calc(var(--soy-content-sticky-top, 0px) + var(--article-editor-header-height));
}
</style>
