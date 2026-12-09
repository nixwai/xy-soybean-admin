import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { useNaiveForm } from '@/hooks/common/form';

/** 管理分类表单实例和异步校验，避免旧弹窗的校验触发新目标提交。 */
export function useArticleCategoryFormUi() {
  const { formRef, validate, restoreValidation } = useNaiveForm();
  let generation = 0;
  const validating = ref(false);

  function invalidateForm() {
    generation += 1;
    validating.value = false;
  }

  function prepareForm() {
    invalidateForm();
    void restoreValidation();
  }

  async function validateForm() {
    if (!formRef.value || validating.value) return false;
    const current = generation;
    validating.value = true;
    try {
      await validate();
      return current === generation;
    } catch {
      return false;
    } finally {
      if (current === generation) validating.value = false;
    }
  }

  if (getCurrentScope()) onScopeDispose(invalidateForm);
  return { validating, formRef, prepareForm, invalidateForm, validateForm };
}
