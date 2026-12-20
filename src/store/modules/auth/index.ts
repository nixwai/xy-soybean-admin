import { computed, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { defineStore } from 'pinia';
import { useLoading } from '@sa/hooks';
import { localStg } from '@/utils/storage';
import { fetchAdminMe, fetchAuthAdminLogin, fetchAuthLogout } from '@/service/api';
import { $t } from '@/locales';
import { useRouterPush } from '@/hooks/common/router';
import { SetupStoreId } from '@/enum';
import { useRouteStore } from '../route';
import { useTabStore } from '../tab';
import { clearAuthStorage, getToken } from './shared';

export const useAuthStore = defineStore(SetupStoreId.Auth, () => {
  const route = useRoute();
  const authStore = useAuthStore();
  const routeStore = useRouteStore();
  const tabStore = useTabStore();
  const { toLogin, redirectFromLogin } = useRouterPush(false);
  const { loading: loginLoading, startLoading, endLoading } = useLoading();

  const token = ref('');

  const userInfo: Api.Auth.UserInfo = reactive({
    userId: '',
    userName: '',
    roles: [],
    buttons: [],
    permissions: [],
    menus: [],
    isRoot: false
  });

  /** 是否为后端根管理员，根管理员拥有全部管理接口权限。 */
  const isRootAdmin = computed(() => userInfo.isRoot);

  /** is super role in static route */
  const isStaticSuper = computed(() => {
    const { VITE_AUTH_ROUTE_MODE } = import.meta.env;

    return VITE_AUTH_ROUTE_MODE === 'static' && userInfo.isRoot;
  });

  /** Is login */
  const isLogin = computed(() => Boolean(token.value));

  /** 结束当前鉴权会话，清理身份关联的页签与路由缓存。 */
  async function resetStore() {
    const refreshToken = localStg.get('refreshToken');
    if (refreshToken) {
      fetchAuthLogout(refreshToken).catch(() => undefined);
    }

    recordUserId();

    // 仅持久化同身份允许恢复的页签，内存视图在会话结束时立即失效。
    if (userInfo.userId) tabStore.cacheTabs();
    tabStore.resetTabs();
    clearAuthStorage();
    authStore.$reset();

    try {
      await routeStore.resetStore();
      if (!route.meta.constant) await toLogin();
    } catch {
      window.$message?.error('未能返回登录页，请重试。');
    }
  }

  /** Record the user ID of the previous login session Used to compare with the current user ID on next login */
  function recordUserId() {
    if (!userInfo.userId) {
      return;
    }

    // Store current user ID locally for next login comparison
    localStg.set('lastLoginUserId', userInfo.userId);
  }

  /** 身份变化时清除上个会话的页签、持久记录与授权路由。 */
  async function checkTabClear(): Promise<boolean> {
    if (!userInfo.userId) {
      return false;
    }

    const lastLoginUserId = localStg.get('lastLoginUserId');

    // Clear all tabs if current user is different from previous user
    if (!lastLoginUserId || lastLoginUserId !== userInfo.userId) {
      localStg.remove('globalTabs');
      tabStore.resetTabs();
      await routeStore.resetStore();

      localStg.remove('lastLoginUserId');
      return true;
    }

    localStg.remove('lastLoginUserId');
    return false;
  }

  /**
   * 登录并完成当前身份的页面初始化。
   *
   * @param userName User name
   * @param password Password
   * @param [redirect=true] Whether to redirect after login. Default is `true`
   */
  async function login(userName: string, password: string, redirect = true) {
    startLoading();

    try {
      const { data: loginToken, error } = await fetchAuthAdminLogin(userName, password);

      if (error) {
        await resetStore();
        return;
      }

      recordUserId();
      const pass = await loginByToken(loginToken);
      if (!pass) return;

      const isClear = await checkTabClear();
      await redirectFromLogin(isClear ? false : redirect);

      window.$notification?.success({
        title: $t('page.login.common.loginSuccess'),
        content: $t('page.login.common.welcomeBack', { userName: userInfo.userName }),
        duration: 4500
      });
    } catch {
      window.$message?.error('登录未完成，请重试。');
    } finally {
      endLoading();
    }
  }

  async function loginByToken(loginToken: Api.Auth.LoginToken) {
    // 1. stored in the localStorage, the later requests need it in headers
    localStg.set('token', loginToken.accessToken);
    localStg.set('refreshToken', loginToken.refreshToken);

    // 2. get user info
    const pass = await getUserInfo();

    if (pass) {
      token.value = loginToken.accessToken;

      return true;
    }

    return false;
  }

  async function getUserInfo() {
    const { data: info, error } = await fetchAdminMe();

    if (!error) {
      // update store
      Object.assign(userInfo, { userId: info.id, ...info });

      return true;
    }

    return false;
  }

  async function initUserInfo() {
    const maybeToken = getToken();

    if (maybeToken) {
      token.value = maybeToken;
      const pass = await getUserInfo();

      if (!pass) {
        await resetStore();
      }
    }
  }

  return {
    token,
    userInfo,
    isRootAdmin,
    isStaticSuper,
    isLogin,
    loginLoading,
    resetStore,
    login,
    initUserInfo
  };
});
