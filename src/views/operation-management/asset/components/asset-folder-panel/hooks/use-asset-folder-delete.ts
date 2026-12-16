import { h, nextTick, onBeforeUnmount, onDeactivated, ref } from 'vue';
import { NAlert, NButton, NCard, NSpace } from 'naive-ui';
import { fetchAssetFolderSoftDelete } from '@/service/api';
import type { AssetTreeOption } from '@/views/operation-management/asset/typings';

interface AssetFolderDeleteOptions {
  /** 删除成功后的刷新回调。 */
  onSuccess: () => void | Promise<void>;
}

/** 确认删除素材文件夹，失败时保留弹窗以供重试。 */
export function useAssetFolderDelete({ onSuccess }: AssetFolderDeleteOptions) {
  let dismiss: (() => void) | undefined;
  const submitting = ref(false);

  function open(row: AssetTreeOption) {
    if (dismiss || !window.$modal) return;
    const { key, label } = row;

    let dismissed = false;
    const modal = window.$modal.create({
      maskClosable: false,
      render: () =>
        h(
          NCard,
          {
            title: '删除文件夹',
            class: 'w-440px',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': '删除文件夹',
            closable: true,
            onClose: closeDialog
          },
          {
            default: () =>
              h(
                NAlert,
                { type: 'warning', bordered: false },
                () => `确定删除“${label ?? ''}”吗？目录下的直属图片也会一并删除，子文件夹需先删除。`
              ),
            footer: () =>
              h(NSpace, { justify: 'end' }, () => [
                h(NButton, { onClick: closeDialog }, () => '取消'),
                h(
                  NButton,
                  { type: 'error', loading: submitting.value, onClick: () => !dismissed && submit(key, closeDialog) },
                  () => '删除'
                )
              ])
          }
        ),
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
  }

  async function submit(id: string, close: () => void) {
    if (submitting.value) return;

    submitting.value = true;
    try {
      const { error } = await fetchAssetFolderSoftDelete({ id });
      if (error) return;

      window.$message?.success('文件夹已删除');
      close();
      await onSuccess();
    } finally {
      submitting.value = false;
    }
  }

  onDeactivated(() => dismiss?.());
  onBeforeUnmount(() => dismiss?.());
  return { open };
}
