<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { NAlert, NSpin } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import { useAppStore } from '@/store/modules/app';
import { useAuth } from '@/hooks/business/auth';
import { getArticleDraftId } from './utils/article-draft';
import { analyzeArticleHtml } from './utils/article-html';
import { getDraftValidationIssue, getPublishValidationIssue } from './utils/article-validation';
import { useArticleDraftStore } from './store/article-draft-store';
import { useArticleAutosave } from './hooks/use-article-autosave';
import { useArticleDraftLoad } from './hooks/use-article-draft-load';
import { useArticleDraftSave } from './hooks/use-article-draft-save';
import { useArticleLeave } from './hooks/use-article-leave';
import { useArticlePublish } from './hooks/use-article-publish';
import ArticleBasics from './components/article-basics/article-basics.vue';
import ArticleBody from './components/article-body/article-body.vue';
import ArticleCover from './components/article-cover/article-cover.vue';
import ArticleDraftConflict from './components/article-dialogs/article-draft-conflict.vue';
import ArticleLeaveDialog from './components/article-dialogs/article-leave-dialog.vue';
import ArticlePublishConflictDialog from './components/article-dialogs/article-publish-conflict-dialog.vue';
import ArticlePublishDialog from './components/article-dialogs/article-publish-dialog.vue';
import ArticlePreview from './components/article-preview/article-preview.vue';
import ArticleStatus from './components/article-status/article-status.vue';

const store = useArticleDraftStore();
const route = useRoute();
const router = useRouter();
const { hasAuth } = useAuth();
const canEdit = computed(() => hasAuth(PERMISSION_CODE.ARTICLE_EDIT) && hasAuth(PERMISSION_CODE.ARTICLE_READ));
const canPublish = computed(() => canEdit.value && hasAuth(PERMISSION_CODE.ARTICLE_PUBLISH));
const articlePublishDialogRef = useTemplateRef('articlePublishDialogRef');
const navigationIssue = ref<string | null>(null);
const body = computed(() => analyzeArticleHtml(store.form.bodyHtml, store.uploadedImages));
const draftIssue = computed(() => getDraftValidationIssue(store.form, body.value));
const publishIssue = computed(() => getPublishValidationIssue(store.form, body.value));
const { loading, errorText, open, reload, stop: stopLoad } = useArticleDraftLoad(() => canEdit.value);
const { save, waitForSave } = useArticleDraftSave({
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
const allowSave = computed(
  () =>
    canEdit.value &&
    !!store.draft &&
    !loading.value &&
    !store.isFormLocked &&
    !store.hasPendingUpload &&
    store.saveIssue?.kind !== 'conflict' &&
    !draftIssue.value
);
const leave = useArticleLeave({
  save,
  waitForSave,
  canSave: () => allowSave.value
});
const { show: showLeave, leaving, trying: savingToLeave } = leave;
const fieldsDisabled = computed(() => !canEdit.value || loading.value || leaving.value || store.isFormLocked);
const autosavePaused = computed(() => fieldsDisabled.value || !allowSave.value || Boolean(store.saveIssue));
const autosave = useArticleAutosave(() => {
  if (!autosavePaused.value && store.isDirty) void save('auto');
});

const draftId = computed(() => getArticleDraftId(route.query.draftId));

async function loadRoute(id: string | null) {
  navigationIssue.value = null;
  publisher.reset();
  autosave.stop();
  if (await open(id)) autosave.start();
}

async function handleReload() {
  if (await reload()) publisher.reset();
}

async function returnToList() {
  navigationIssue.value = null;
  try {
    await router.push({ name: 'operation-management_article', query: { tab: 'articles' } });
  } catch {
    navigationIssue.value = '未能返回文章列表，请重试。';
  }
}

function confirmPublish() {
  if (!leaving.value) void publisher.publish();
}

onBeforeRouteLeave(() => stage.value === 'published' || leave.request());
onBeforeRouteUpdate(
  (to, from) => getArticleDraftId(to.query.draftId) === getArticleDraftId(from.query.draftId) || leave.request()
);
const removeAfterEach = router.afterEach(() => leave.finishNavigation());
const removeReloadGuard = useAppStore().registerPageReloadGuard(() => stage.value === 'published' || leave.request());
watch(draftId, id => {
  if (route.name === 'operation-management_article-edit') void loadRoute(id);
});
watch(canEdit, value => {
  if (!value) autosave.stop();
  else if (store.draft) autosave.start();
  else if (draftId.value) void loadRoute(draftId.value);
});
onMounted(() => {
  window.addEventListener('beforeunload', leave.beforeUnload);
  void loadRoute(draftId.value);
});
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', leave.beforeUnload);
  removeAfterEach();
  removeReloadGuard();
  autosave.stop();
  stopLoad();
  leave.cancel();
  store.reset();
});
</script>

<template>
  <div class="mx-auto w-full max-w-1360px">
    <div class="mb-16px flex flex-wrap items-center justify-between gap-x-20px gap-y-12px">
      <div class="min-w-0">
        <h1 class="mb-6px text-22px font-650">编辑文章</h1>
        <ArticleStatus v-if="store.draft" :working="publishing" :autosave-paused="autosavePaused" />
      </div>
      <div class="flex flex-shrink-0 flex-wrap items-center gap-8px">
        <NButton
          :disabled="leaving || (publishing && stage !== 'published') || stage === 'conflict'"
          @click="returnToList"
        >
          返回文章列表
        </NButton>
        <NButton
          v-if="store.draft"
          :loading="store.isSaving"
          :disabled="!allowSave || leaving || !store.isDirty"
          @click="save('manual')"
        >
          保存草稿
        </NButton>
        <NButton
          v-if="store.draft && canPublish && stage === 'idle'"
          type="primary"
          :disabled="
            fieldsDisabled || store.hasPendingUpload || store.saveIssue?.kind === 'conflict' || Boolean(draftIssue)
          "
          :loading="publishing"
          @click="articlePublishDialogRef?.open()"
        >
          发布文章
        </NButton>
      </div>
    </div>

    <NAlert v-if="navigationIssue" type="error" class="mb-12px">{{ navigationIssue }}</NAlert>
    <NAlert v-if="errorText" type="error" class="mb-12px">
      {{ errorText }}
      <NButton v-if="draftId && !store.draft && canEdit" size="small" class="ml-10px" @click="loadRoute(draftId)">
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

    <ArticlePublishDialog
      :key="store.session"
      ref="articlePublishDialogRef"
      :issue="publishIssue"
      :disabled="!canPublish || fieldsDisabled || store.hasPendingUpload"
      @confirm="confirmPublish"
    />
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
      :can-save="allowSave"
      :issue="store.saveIssue?.message ?? draftIssue"
      :publish-uncertain="stage === 'uncertain'"
      @save="leave.saveAndLeave"
      @discard="leave.discard"
      @cancel="leave.cancel"
    />
  </div>
</template>
