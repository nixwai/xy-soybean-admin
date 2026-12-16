import { computed } from 'vue';
import { useAuthStore } from '@/store/modules/auth';

/** 提供基于后端权限编码的页面级和按钮级鉴权判断。 */
export function useAuth() {
  const authStore = useAuthStore();

  /** 是否为后端根管理员，根管理员拥有全部权限编码。 */
  const isRootAdmin = computed(() => authStore.isRootAdmin);

  /** 检查非空权限要求；默认命中任一项，已登录的根管理员满足有效的权限要求。 */
  function hasAuth(codes: string | readonly string[], mode: 'any' | 'all' = 'any') {
    if (!authStore.isLogin) return false;

    const codeList = typeof codes === 'string' ? [codes] : codes;
    if (!codeList.length) return false;

    const hasCode = (code: string) =>
      Boolean(code.trim()) && (authStore.isRootAdmin || authStore.userInfo.permissions.includes(code));
    return mode === 'all' ? codeList.every(hasCode) : codeList.some(hasCode);
  }

  return {
    isRootAdmin,
    hasAuth
  };
}
