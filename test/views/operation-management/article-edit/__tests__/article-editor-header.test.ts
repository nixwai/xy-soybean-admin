import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compile, createRenderer, nextTick, reactive } from 'vue';
import { parse } from 'vue/compiler-sfc';
import { permission } from '@/directives/permission';
import headerSource from '@/views/operation-management/article-edit/components/article-editor-header/article-editor-header.vue?raw';
import {
  ARTICLE_EDIT_PERMISSIONS,
  ARTICLE_PUBLISH_PERMISSIONS
} from '@/views/operation-management/article-edit/config/article-permissions';

const auth = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock('@/store/modules/auth', () => ({
  useAuthStore: () => ({ isLogin: true, isRootAdmin: false, userInfo: auth })
}));

const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new () => { window: Window } };
const { document } = new JSDOM().window;
// 使用真实 DOM 验证权限指令与页头节点切换，隔离后台组件和全局测试环境。
const renderer = createRenderer<Node, HTMLElement>({
  createElement: tag => document.createElement(tag),
  createText: text => document.createTextNode(text),
  createComment: text => document.createComment(text),
  setText: (node, text) => {
    node.nodeValue = text;
  },
  setElementText: (node, text) => {
    node.textContent = text;
  },
  parentNode: node => node.parentElement,
  nextSibling: node => node.nextSibling,
  insert: (node, parent, anchor) => {
    parent.insertBefore(node, anchor ?? null);
  },
  remove: node => {
    node.parentNode?.removeChild(node);
  },
  patchProp() {}
});

let unmount: (() => void) | undefined;
afterEach(() => unmount?.());

function mountHeader(permissions: readonly string[]) {
  auth.permissions = [...permissions];
  const props = reactive({
    hasDraft: true,
    showPublish: true,
    autosavePaused: false,
    backDisabled: false,
    saveDisabled: false,
    saving: false,
    publishDisabled: false,
    publishing: false
  });
  const { descriptor } = parse(headerSource);
  if (!descriptor.template) throw new Error('缺少文章编辑页头模板');
  const app = renderer.createApp({
    setup: () => ({ props, ARTICLE_EDIT_PERMISSIONS, ARTICLE_PUBLISH_PERMISSIONS, emit: vi.fn() }),
    render: compile(descriptor.template.content)
  });
  app.directive('permission', permission);
  app.component('NButton', { template: '<button><slot /></button>' });
  app.component('ArticleStatus', { template: '<div />' });
  const container = document.createElement('div');
  app.mount(container);
  unmount = () => app.unmount();

  const visibleActions = () =>
    [...container.querySelectorAll('button')]
      .filter(button => button.style.display !== 'none')
      .map(button => button.textContent?.trim());
  return { props, visibleActions };
}

describe('文章编辑页头权限', () => {
  it('无发布权限时换稿不影响渲染，草稿加载后只显示有权执行的操作', async () => {
    const { props, visibleActions } = mountHeader(ARTICLE_EDIT_PERMISSIONS);
    expect(visibleActions()).toEqual(['返回文章列表', '保存草稿']);
    props.hasDraft = false;
    await nextTick();
    expect(visibleActions()).toEqual(['返回文章列表']);
    props.hasDraft = true;
    await nextTick();
    expect(visibleActions()).toEqual(['返回文章列表', '保存草稿']);
  });

  it('具备全部权限时仍按业务状态显隐发布按钮', async () => {
    const { props, visibleActions } = mountHeader(ARTICLE_PUBLISH_PERMISSIONS);
    expect(visibleActions()).toContain('发布文章');
    props.showPublish = false;
    await nextTick();
    expect(visibleActions()).not.toContain('发布文章');
  });
});
