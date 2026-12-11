import type { ObjectDirective } from 'vue';
import { useAuth } from '@/hooks/business/auth';

/**
 * 按权限编码控制元素显隐，值为单个编码或编码数组，命中任一即显示，取值缺省或为空按无权限处理。
 *
 * 只在挂载时判定一次，权限变化后需要重新加载页面才会重算；判定发生在子树挂载之后，
 * 需要阻止子组件创建或发起请求时改用 `v-if` 配合 `hasAuth`。
 * 适用于工具栏、卡片头、页签等静态入口元素，节点会被复用的列表项内不使用。
 */
export const permission: ObjectDirective<HTMLElement, string | string[]> = {
  mounted(el, binding) {
    const codes = binding.value;

    if (codes?.length && useAuth().hasAuth(codes)) return;

    el.parentNode?.removeChild(el);
  }
};
