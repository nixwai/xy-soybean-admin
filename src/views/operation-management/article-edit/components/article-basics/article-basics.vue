<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { NText } from 'naive-ui';
import { useArticleCategoryStore } from '@/views/operation-management/store/article-category-store';
import { ARTICLE_SUMMARY_LIMIT, ARTICLE_TITLE_LIMIT } from '../../config/article-limits';
import { countArticleCharacters } from '../../utils/article-validation';
import { useArticleDraftStore } from '../../store/article-draft-store';

const props = defineProps<{ disabled: boolean }>();
const store = useArticleDraftStore();
const categoryStore = useArticleCategoryStore();

const titleLength = computed(() => countArticleCharacters(store.form.title));
const summaryLength = computed(() => countArticleCharacters(store.form.summary));
const options = computed(() => {
  const { categoryId } = store.form;
  const { categoryName } = store;
  const list = categoryStore.options;
  if (categoryId && !list.some(item => item.value === categoryId)) {
    return [{ label: categoryName || '原分类', value: categoryId }, ...list];
  }
  return list;
});

function selectCategory(value: string | null) {
  const categoryName = options.value.find(option => option.value === value)?.label ?? null;
  store.selectCategory(value, categoryName);
}

onMounted(categoryStore.loadOptions);
onBeforeUnmount(categoryStore.reset);
</script>

<template>
  <NCard title="基础信息" size="medium" :segmented="{ content: true }">
    <NForm label-placement="top" :disabled="props.disabled">
      <NFormItem label="文章标题" label-for="article-title" required>
        <div class="w-full">
          <NInput
            :value="store.form.title"
            :input-props="{ id: 'article-title', 'aria-describedby': 'article-title-limit', 'aria-required': 'true' }"
            :status="titleLength > ARTICLE_TITLE_LIMIT ? 'error' : undefined"
            placeholder="请输入文章标题"
            @update:value="store.setForm({ title: $event })"
          />
          <NText id="article-title-limit" depth="3" class="mt-6px block text-12px">
            {{ titleLength }} / {{ ARTICLE_TITLE_LIMIT }} 字
          </NText>
        </div>
      </NFormItem>
      <NFormItem label="摘要" label-for="article-summary">
        <div class="w-full">
          <NInput
            :value="store.form.summary"
            type="textarea"
            :rows="3"
            :input-props="{ id: 'article-summary', 'aria-describedby': 'article-summary-limit' }"
            :status="summaryLength > ARTICLE_SUMMARY_LIMIT ? 'error' : undefined"
            placeholder="简要介绍文章内容"
            @update:value="store.setForm({ summary: $event })"
          />
          <NText id="article-summary-limit" depth="3" class="mt-6px block text-12px">
            {{ summaryLength }} / {{ ARTICLE_SUMMARY_LIMIT }} 字
          </NText>
        </div>
      </NFormItem>
      <NFormItem label="内容分类" required :show-feedback="false">
        <div class="w-full">
          <NSelect
            :value="store.form.categoryId"
            aria-label="内容分类"
            :options="options"
            :loading="categoryStore.loading"
            placeholder="选择分类或输入名称搜索"
            filterable
            clearable
            @update:value="selectCategory"
          />
          <div v-if="categoryStore.errorText" class="mt-6px flex items-center gap-8px">
            <NText type="error" role="status">{{ categoryStore.errorText }}</NText>
            <NButton size="tiny" text :disabled="props.disabled" @click="categoryStore.loadOptions">重试加载</NButton>
          </div>
        </div>
      </NFormItem>
    </NForm>
  </NCard>
</template>
