<script setup lang="ts">
import { ref } from 'vue';
import { NButton, NForm, NFormItem, NInput, NInputNumber, NModal, NSpace } from 'naive-ui';
import { useNaiveForm } from '@/hooks/common/form';
import {
  articleCategoryFormRules,
  ARTICLE_CATEGORY_SORT_RANGE,
  ARTICLE_CATEGORY_NAME_MAX_LENGTH
} from '../config/constants';
import { useArticleCategoryForm } from '../hooks/use-article-category-form';

const emit = defineEmits<{ saved: [] }>();
const show = ref(false);
const { formRef, validate, restoreValidation } = useNaiveForm();
const { model, isEdit, saving, reset, save } = useArticleCategoryForm();

// 同一份表单只运行一次提交校验，重开后的新表单不受旧校验阻塞。
let validatingModel: typeof model.value | null = null;

/** 按当前分类回填，或显示空白的新建表单。 */
function open(row?: Api.Article.Category) {
  if (saving.value) return;
  reset(row);
  void restoreValidation();
  show.value = true;
}

async function handleSave() {
  const currentModel = model.value;
  if (!show.value || saving.value || !formRef.value || validatingModel === currentModel) return;

  validatingModel = currentModel;
  try {
    await validate();
  } catch {
    return;
  } finally {
    if (validatingModel === currentModel) validatingModel = null;
  }
  if (!show.value || !(await save(currentModel))) return;

  window.$message?.success(isEdit.value ? '分类已更新' : '分类已创建');
  show.value = false;
  emit('saved');
}

defineExpose({ open });
</script>

<template>
  <NModal
    v-model:show="show"
    preset="card"
    :title="isEdit ? '编辑分类' : '新建分类'"
    class="w-480px"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    :closable="!saving"
  >
    <NForm ref="formRef" :model="model" :rules="articleCategoryFormRules" @submit.prevent="handleSave">
      <NFormItem label="分类名称" path="name" :label-props="{ for: 'article-category-name' }">
        <NInput
          v-model:value="model.name"
          :input-props="{ id: 'article-category-name', 'aria-required': true }"
          :maxlength="ARTICLE_CATEGORY_NAME_MAX_LENGTH"
          :disabled="saving"
          placeholder="请输入分类名称"
        />
      </NFormItem>
      <NFormItem label="排序" path="sortOrder" :label-props="{ for: 'article-category-order' }">
        <NInputNumber
          v-model:value="model.sortOrder"
          :input-props="{ id: 'article-category-order', 'aria-required': true }"
          :min="ARTICLE_CATEGORY_SORT_RANGE.min"
          :max="ARTICLE_CATEGORY_SORT_RANGE.max"
          :show-button="false"
          :precision="0"
          :disabled="saving"
          class="w-full"
        />
      </NFormItem>
      <NSpace justify="end">
        <NButton :disabled="saving" @click="show = false">取消</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving">保存</NButton>
      </NSpace>
    </NForm>
  </NModal>
</template>
