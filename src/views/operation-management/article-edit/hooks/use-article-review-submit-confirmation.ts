import { h, nextTick, onBeforeUnmount, onDeactivated, watch } from 'vue';
import type { Ref } from 'vue';
import { NButton } from 'naive-ui';
import { useArticleDraftStore } from '../store/article-draft-store';

interface ArticleSubmitConfirmationOptions {
  disabled: Readonly<Ref<boolean>>;
  onConfirm: () => void;
}

/** 显示提交审核确认，仅在具备权限且没有校验问题时执行提交。 */
export function useArticleReviewSubmitConfirmation({ disabled, onConfirm }: ArticleSubmitConfirmationOptions) {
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
      title: '确认提交审核？',
      maskClosable: false,
      content: () =>
        h(
          'p',
          store.submitIssue ??
            '将先保存本页修改，再生成待审核版本。提交后本页草稿将被消费并锁定，审核通过后才会发布上架。'
        ),
      action: () => [
        h(NButton, { onClick: closeDialog }, () => '再检查一下'),
        h(
          NButton,
          { type: 'primary', disabled: disabled.value || Boolean(store.submitIssue), onClick: confirm },
          () => '确认提交'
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
      if (dismissed || disabled.value || store.submitIssue) return;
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
