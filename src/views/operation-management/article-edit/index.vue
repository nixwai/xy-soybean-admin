<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useElementSize } from '@vueuse/core';
import { NAlert, NSpin } from 'naive-ui';
import { useAuth } from '@/hooks/business/auth';
import { ARTICLE_EDIT_PERMISSIONS, ARTICLE_PUBLISH_PERMISSIONS } from './config/article-permissions';
import { getArticleDraftId } from './utils/article-draft';
import { useArticleDraftStore } from './store/article-draft-store';
import { useArticleAutosave } from './hooks/use-article-autosave';
import { useArticleDraftLoad } from './hooks/use-article-draft-load';
import { useArticleDraftSave } from './hooks/use-article-draft-save';
import { useArticleLeave } from './hooks/use-article-leave';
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
import ArticleStatus from './components/article-status.vue';

const store = useArticleDraftStore();
const route = useRoute();
const { hasAuth } = useAuth();

/** 用页头的实际高度为预览和正文工具栏留出空间。 */
const { height: headerHeight } = useElementSize(useTemplateRef('editorHeader'), undefined, { box: 'border-box' });

const canEdit = computed(() => hasAuth(ARTICLE_EDIT_PERMISSIONS, 'all'));
const canPublish = computed(() => hasAuth(ARTICLE_PUBLISH_PERMISSIONS, 'all'));

const { loading, errorText, open, reload } = useArticleDraftLoad();

const { canSave, save, waitForSave } = useArticleDraftSave();

const leave = useArticleLeave({
  save,
  waitForSave,
  canSave: () => canSave('leave')
});
const { show: showLeave, leaving, trying: savingToLeave, returnToList } = leave;

const publisher = useArticlePublish({
  save,
  onPublished: () => returnToList()
});
const { stage, busy: publishing, message: publishMessage, onlineVersion } = publisher;

const canSaveDraft = computed(() => canSave('manual'));

const fieldsDisabled = computed(() => !canEdit.value || leaving.value || store.isFormLocked);
/** 页头显示的自动保存暂停状态，与表单是否有改动无关。 */
const autosavePaused = computed(() => leaving.value || !canSave('auto'));
const autosave = useArticleAutosave(() => {
  if (!leaving.value) void save('auto');
});

const { open: openPublishConfirmation } = useArticlePublishConfirmation({
  disabled: computed(
    () => loading.value || !canPublish.value || leaving.value || store.isFormLocked || store.hasPendingUpload
  ),
  onConfirm: () => void publisher.publish()
});

const draftId = computed(() => getArticleDraftId(route.query.draftId));

/** 按路由草稿编号开启新的编辑会话。 */
async function loadRoute(id: string | null) {
  publisher.reset();
  autosave.stop();
  if (await open(id)) autosave.start();
}

/** 服务器版成功载入后才丢弃上一次发布的上下文。 */
async function handleReload() {
  if (await reload()) publisher.reset();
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
          <ArticleStatus v-if="store.draft" :working="publishing" :autosave-paused="autosavePaused" />
        </template>
        <template #actions>
          <NButton :disabled="leaving || store.isPublishBlocked" @click="returnToList">返回文章列表</NButton>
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
            v-show="store.draft && stage === 'idle'"
            v-permission.all="ARTICLE_PUBLISH_PERMISSIONS"
            type="primary"
            :disabled="!canPublish || !canSaveDraft || leaving"
            :loading="publishing"
            @click="openPublishConfirmation"
          >
            发布文章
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
          <ArticleDraftConflict
            v-if="store.saveIssue"
            :disabled="!canEdit || leaving || store.isDraftReloadBlocked"
            @reload="handleReload"
          />
          <NAlert v-if="store.draftIssue && !store.hasPendingUpload" type="warning">{{ store.draftIssue }}</NAlert>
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
        <div
          :key="store.session"
          class="article-editor-layout grid grid-cols-[minmax(0,1fr)_minmax(300px,34%)] items-start gap-24px"
        >
          <section class="min-w-0 grid grid-cols-[minmax(0,1fr)] gap-12px" aria-label="编辑内容">
            <ArticleBasics :disabled="fieldsDisabled" />
            <ArticleCover :disabled="fieldsDisabled" />
            <ArticleBody :disabled="fieldsDisabled" />
          </section>
          <ArticlePreview class="article-editor-preview sticky" />
        </div>
      </template>

      <ArticlePublishConflictDialog
        :show="stage === 'conflict'"
        :busy="publishing"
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

.article-editor-layout :deep(.ck-content :is(h1, h2, h3, h4)) {
  font-weight: 600;
}

.article-editor-layout :deep(.ck-content h1) {
  font-size: 1.75em;
}

.article-editor-layout :deep(.ck-content h2) {
  font-size: 1.5em;
}

.article-editor-layout :deep(.ck-content h3) {
  font-size: 1.25em;
}

.article-editor-layout :deep(.ck-content h4) {
  font-size: 1.125em;
}
</style>
