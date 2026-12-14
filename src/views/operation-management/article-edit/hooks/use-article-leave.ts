import { onBeforeUnmount, onMounted, ref } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router';
import { useAppStore } from '@/store/modules/app';
import type { ArticleSaveSource } from '@/views/operation-management/article-edit/typings';
import { getArticleDraftId } from '../utils/article-draft';
import { useArticleDraftStore } from '../store/article-draft-store';

interface LeaveOptions {
  save: (source: ArticleSaveSource) => Promise<boolean>;
  waitForSave: () => Promise<void>;
  canSave: () => boolean;
}

/** 在离开前提供可重试的保存及明确放弃，刷新时使用浏览器原生提醒。 */
export function useArticleLeave({ save, waitForSave, canSave }: LeaveOptions) {
  const router = useRouter();
  const store = useArticleDraftStore();
  const show = ref(false);
  const leaving = ref(false);
  const trying = ref(false);
  /** 当前离开确认的结果回调。 */
  let resolveLeave: ((leave: boolean) => void) | null = null;

  function hasUnsavedState() {
    return (
      store.isDirty || store.isSaving || store.hasPendingUpload || store.isPublishBlocked || store.hasUnconfirmedPublish
    );
  }

  function resolve(allow: boolean) {
    const done = resolveLeave;
    resolveLeave = null;
    show.value = false;
    if (!allow) leaving.value = false;
    done?.(allow);
  }

  async function request() {
    if (store.isPublishBlocked || leaving.value) return false;
    const { session } = store;
    leaving.value = true;
    await waitForSave();
    if (store.session !== session || store.isPublishBlocked) {
      leaving.value = false;
      return false;
    }
    if (!hasUnsavedState()) return true;
    let saved = false;
    if (canSave()) {
      trying.value = true;
      try {
        saved = await save('leave');
      } finally {
        trying.value = false;
      }
    }
    if (store.session !== session) {
      leaving.value = false;
      return false;
    }
    if (saved && !hasUnsavedState()) return true;
    show.value = true;
    return new Promise<boolean>(done => {
      resolveLeave = done;
    });
  }

  async function saveAndLeave() {
    if (!show.value || trying.value || !canSave()) return false;
    const { session } = store;
    trying.value = true;
    try {
      if (!(await save('leave')) || store.session !== session || hasUnsavedState()) return false;
      resolve(true);
      return true;
    } finally {
      trying.value = false;
    }
  }

  function discard() {
    if (!trying.value && resolveLeave) resolve(true);
  }

  function cancel() {
    if (!trying.value && resolveLeave) resolve(false);
  }

  /** 返回已发布列表；导航异常时保留当前页供用户重试。 */
  async function returnToList() {
    try {
      await router.push({ name: 'operation-management_article', query: { tab: 'articles' } });
    } catch {
      window.$message?.error('未能返回文章列表，请重试。');
    }
  }

  function finishNavigation() {
    leaving.value = false;
  }

  /** 为未保存内容或未确认的发布触发浏览器离开提示。 */
  function beforeUnload(event: BeforeUnloadEvent) {
    if (!hasUnsavedState()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  const canLeave = () => store.publishStage === 'published' || request();
  onBeforeRouteLeave(canLeave);
  onBeforeRouteUpdate(
    (to, from) => getArticleDraftId(to.query.draftId) === getArticleDraftId(from.query.draftId) || request()
  );
  const removeAfterEach = router.afterEach(finishNavigation);
  // 导航抛错时也要解除页面的离开状态。
  const removeOnError = router.onError(finishNavigation);
  const removeReloadGuard = useAppStore().registerPageReloadGuard(canLeave);

  onMounted(() => window.addEventListener('beforeunload', beforeUnload));
  onBeforeUnmount(() => {
    resolve(false);
    window.removeEventListener('beforeunload', beforeUnload);
    removeAfterEach();
    removeOnError();
    removeReloadGuard();
  });

  return { show, leaving, trying, saveAndLeave, discard, cancel, returnToList };
}
