<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NForm, NFormItem, NInput, NInputNumber, NModal, NSpace } from 'naive-ui';
import { articleCategoryFormRules, ARTICLE_CATEGORY_SORT_RANGE, ARTICLE_TEXT_MAX_LENGTH } from '../../config/article';
import { useArticleCategoryForm } from '../hooks/use-article-category-form';
import { useArticleCategoryFormUi } from '../hooks/use-article-category-form-ui';

const emit = defineEmits<{ saved: [] }>();
const show = ref(false);
const { validating, formRef, prepareForm, invalidateForm, validateForm } = useArticleCategoryFormUi();
const { model, isEdit, saving, reset, save } = useArticleCategoryForm();
const busy = computed(() => saving.value || validating.value);

/** 按当前分类回填，或显示空白的新建表单。 */
function open(row?: Api.Article.Category) {
  if (busy.value) return;
  reset(row);
  prepareForm();
  show.value = true;
}

async function handleSave() {
  if (saving.value) return;
  const valid = await validateForm();
  if (!valid || !show.value || !(await save())) return;

  window.$message?.success(isEdit.value ? '分类已更新' : '分类已创建');
  show.value = false;
  emit('saved');
}

watch(
  show,
  value => {
    if (!value) invalidateForm();
  },
  { flush: 'sync' }
);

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
          :maxlength="ARTICLE_TEXT_MAX_LENGTH"
          :disabled="busy"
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
        <NButton type="primary" attr-type="submit" :loading="busy">保存</NButton>
      </NSpace>
    </NForm>
  </NModal>
</template>
