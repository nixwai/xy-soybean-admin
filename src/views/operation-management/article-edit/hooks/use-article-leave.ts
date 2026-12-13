import { getCurrentScope, onScopeDispose, ref } from 'vue';
import type { ArticleSaveSource } from '@/views/operation-management/article-edit/typings';
import { useArticleDraftStore } from '../store/article-draft-store';

interface LeaveOptions {
  save: (source: ArticleSaveSource) => Promise<boolean>;
  waitForSave: () => Promise<void>;
  canSave: () => boolean;
}

/** 在离开前提供可重试的保存及明确放弃，刷新时使用浏览器原生提醒。 */
export function useArticleLeave({ save, waitForSave, canSave }: LeaveOptions) {
  const store = useArticleDraftStore();
  const show = ref(false);
  const leaving = ref(false);
  const trying = ref(false);
  let active = true;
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
    if (!active || store.isPublishBlocked || leaving.value) return false;
    const { session } = store;
    leaving.value = true;
    await waitForSave();
    if (!active || store.session !== session || store.isPublishBlocked) {
      leaving.value = false;
      return false;
    }
    if (!hasUnsavedState()) return true;
    if (!store.hasPendingUpload && !store.hasUnconfirmedPublish && canSave()) {
      trying.value = true;
      try {
        if (await save('leave')) {
          if (!active || store.session !== session) {
            leaving.value = false;
            return false;
          }
          if (!hasUnsavedState()) return true;
        }
      } finally {
        trying.value = false;
      }
    }
    if (!active || store.session !== session) {
      leaving.value = false;
      return false;
    }
    show.value = true;
    return new Promise<boolean>(done => {
      resolveLeave = done;
    });
  }

  async function saveAndLeave() {
    if (!active || !show.value || trying.value || store.hasUnconfirmedPublish || !canSave()) return false;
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

  function finishNavigation() {
    leaving.value = false;
  }

  /** 为未保存内容或未确认的发布触发浏览器离开提示。 */
  function beforeUnload(event: BeforeUnloadEvent) {
    if (!hasUnsavedState()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  if (getCurrentScope())
    onScopeDispose(() => {
      active = false;
      resolve(false);
    });

  return { show, leaving, trying, request, saveAndLeave, discard, cancel, finishNavigation, beforeUnload };
}
