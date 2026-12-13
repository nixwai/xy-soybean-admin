import { h, nextTick, onBeforeUnmount, onDeactivated, watch } from 'vue';
import type { Ref } from 'vue';
import { NButton } from 'naive-ui';
import { useArticleDraftStore } from '../store/article-draft-store';

interface ArticlePublishConfirmationOptions {
  disabled: Readonly<Ref<boolean>>;
  issue: Readonly<Ref<string | null>>;
  onConfirm: () => void;
}

/** 显示发布确认，仅在具备权限且没有校验问题时执行发布。 */
export function useArticlePublishConfirmation({ disabled, issue, onConfirm }: ArticlePublishConfirmationOptions) {
  const store = useArticleDraftStore();
  let dismiss: (() => void) | undefined;

  function close() {
    dismiss?.();
  }

  function open() {
    if (disabled.value || dismiss || !window.$modal) return;
    let dismissed = false;
    const modal = window.$modal.create({
      preset: 'dialog',
      title: '确认发布文章？',
      maskClosable: false,
      content: () => h('p', issue.value ?? '将先保存本页修改，再把草稿发布为文章的最新版本。'),
      action: () => [
        h(NButton, { onClick: closeDialog }, () => '再检查一下'),
        h(
          NButton,
          { type: 'primary', disabled: disabled.value || Boolean(issue.value), onClick: confirm },
          () => '确认发布'
        )
      ],
      onUpdateShow(visible) {
        if (!visible) dismissed = true;
      },
      onBeforeLeave() {
        dismissed = true;
      },
      onAfterLeave() {
        dismiss = undefined;
      }
    });
    dismiss = closeDialog;

    function closeDialog() {
      if (dismissed) return;
      dismissed = true;
      void nextTick(modal.destroy);
    }

    function confirm() {
      if (dismissed || disabled.value || issue.value) return;
      closeDialog();
      onConfirm();
    }
  }

  // 会话切换时立即作废旧确认操作，不等待弹窗退场。
  watch(() => store.session, close, { flush: 'sync' });
  onDeactivated(close);
  onBeforeUnmount(close);
  return { open };
}
