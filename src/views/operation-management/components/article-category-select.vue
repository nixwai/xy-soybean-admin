<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue';
import { NButton, NInputGroup, NSelect, NTooltip } from 'naive-ui';
import { useArticleCategoryStore } from '../store/article-category-store';

const props = defineProps<{
  value: string | null;
  label: string;
  placeholder: string;
  disabled?: boolean;
  selectedLabel?: string | null;
}>();
const emit = defineEmits<{ 'update:value': [value: string | null, label: string | null] }>();
const categoryStore = useArticleCategoryStore();
const categorySelectRef = useTemplateRef('categorySelectRef');
const categoryRetryTooltipRef = useTemplateRef('categoryRetryTooltipRef');
const categoryRetryButtonRef = useTemplateRef('categoryRetryButtonRef');

/** 草稿的原分类尚未加载或已删除时，仍显示保存的名称。 */
const options = computed(() => {
  const { value, selectedLabel } = props;
  const list = categoryStore.options;
  if (value && selectedLabel !== undefined && !list.some(option => option.value === value)) {
    return [{ value, label: selectedLabel || '原分类' }, ...list];
  }
  return list;
});

function updateCategory(value: string | null) {
  const label = options.value.find(option => option.value === value)?.label ?? null;
  emit('update:value', value, label);
}

// 按钮消失时只恢复它仍持有的焦点，不打断用户在其他控件上的操作。
watch(
  () => categoryStore.errorText,
  error => {
    if (!error && categoryRetryButtonRef.value?.$el === document.activeElement) categorySelectRef.value?.focus();
  }
);
</script>

<template>
  <div class="w-full">
    <NInputGroup>
      <NSelect
        ref="categorySelectRef"
        :value="props.value"
        :options="options"
        :loading="categoryStore.loading"
        :disabled="props.disabled"
        :placeholder="props.placeholder"
        :input-props="{ 'aria-label': props.label }"
        class="min-w-0 flex-1"
        filterable
        clearable
        @update:value="updateCategory"
      />
      <NTooltip v-if="categoryStore.errorText" ref="categoryRetryTooltipRef" trigger="hover">
        <template #trigger>
          <NButton
            ref="categoryRetryButtonRef"
            attr-type="button"
            type="error"
            ghost
            :disabled="props.disabled"
            :loading="categoryStore.loading"
            aria-label="重试加载文章分类"
            :aria-description="categoryStore.errorText"
            :aria-disabled="categoryStore.loading || undefined"
            class="shrink-0"
            @focus="categoryRetryTooltipRef?.setShow(true)"
            @blur="categoryRetryTooltipRef?.setShow(false)"
            @keydown.esc.stop="categoryRetryTooltipRef?.setShow(false)"
            @click="categoryStore.loadOptions"
          >
            <template #icon>
              <icon-mdi-refresh aria-hidden="true" />
            </template>
          </NButton>
        </template>
        {{ categoryStore.errorText }}
      </NTooltip>
    </NInputGroup>
    <span class="sr-only" role="status">{{ categoryStore.errorText }}</span>
  </div>
</template>
