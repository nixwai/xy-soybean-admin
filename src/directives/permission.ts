import type { ObjectDirective } from 'vue';
import { useAuth } from '@/hooks/business/auth';

/**
 * 按权限编码控制元素显隐。值为单个编码或编码数组，默认命中任一项即显示，
 * 使用 `.all` 时必须全部命中；缺省或取值为空时不显示。
 *
 * 只在挂载时判定一次，权限变化后需要重新加载页面才会重算；判定发生在子树挂载之后，
 * 需要阻止子组件创建或发起请求时改用 `v-if` 配合 `hasAuth`。
 * 适用于工具栏、卡片头、页签等入口。与业务显隐并用时使用 `v-show`，
 * 避免 Vue 替换已移除的节点；节点会被复用的列表项内不使用。
 */
export const permission: ObjectDirective<HTMLElement, string | readonly string[] | undefined, 'all'> = {
  mounted(el, binding) {
    const codes = binding.value;

    if (codes && useAuth().hasAuth(codes, binding.modifiers.all ? 'all' : 'any')) return;

    el.parentNode?.removeChild(el);
  }
};
