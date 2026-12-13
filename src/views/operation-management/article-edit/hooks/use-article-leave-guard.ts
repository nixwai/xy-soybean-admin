import { onBeforeUnmount, onMounted } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router';
import { useAppStore } from '@/store/modules/app';
import { getArticleDraftId } from '../utils/article-draft';

interface ArticleLeaveGuardOptions {
  request: () => Promise<boolean>;
  finishNavigation: () => void;
  beforeUnload: (event: BeforeUnloadEvent) => void;
  isPublished: () => boolean;
}

/** 在编辑页存续期间保护路由离开、换稿与刷新，避免未保存的修改丢失。 */
export function useArticleLeaveGuard({
  request,
  finishNavigation,
  beforeUnload,
  isPublished
}: ArticleLeaveGuardOptions) {
  const router = useRouter();
  const canLeave = () => isPublished() || request();

  onBeforeRouteLeave(canLeave);
  onBeforeRouteUpdate(
    (to, from) => getArticleDraftId(to.query.draftId) === getArticleDraftId(from.query.draftId) || request()
  );
  const removeAfterEach = router.afterEach(finishNavigation);
  // 导航抛错时不会触发 afterEach，仍需释放当前的离开状态。
  const removeOnError = router.onError(finishNavigation);
  const removeReloadGuard = useAppStore().registerPageReloadGuard(canLeave);

  onMounted(() => window.addEventListener('beforeunload', beforeUnload));
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', beforeUnload);
    removeAfterEach();
    removeOnError();
    removeReloadGuard();
  });
}
