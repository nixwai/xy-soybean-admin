import { onActivated, onDeactivated, onMounted } from 'vue';

/** 首次挂载加载一次，缓存恢复时只调用刷新，不重新初始化页面状态。 */
export function useListActivation(refresh: () => unknown, initialLoad = refresh) {
  let deactivated = false;

  onMounted(initialLoad);
  onDeactivated(() => {
    deactivated = true;
  });
  onActivated(() => {
    if (!deactivated) return;
    deactivated = false;
    return refresh();
  });
}
