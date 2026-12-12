<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NDatePicker, NForm, NFormItem, NGi, NGrid, NInput, NSelect, NSpace } from 'naive-ui';
import type { ArticleBasicSearchModel, ArticleListSearchModel } from '@/views/operation-management/article/typings';
import ArticleCategorySelect from '@/views/operation-management/components/article-category-select.vue';
import {
  ARTICLE_STATUS_OPTIONS,
  ARTICLE_PUBLISHER_FILTER_MAX_LENGTH,
  ARTICLE_TITLE_FILTER_MAX_LENGTH
} from '../config/constants';

const props = defineProps<{ loading: boolean }>();
const query = defineModel<ArticleBasicSearchModel | ArticleListSearchModel>({ required: true });
const emit = defineEmits<{ search: []; reset: [] }>();
const advanced = computed(() => ('isOnline' in query.value ? query.value : null));
</script>

<template>
  <NForm :model="query" label-placement="left" :show-feedback="false" @submit.prevent="emit('search')">
    <NGrid :x-gap="12" :y-gap="12" responsive="screen" item-responsive>
      <NGi span="24 s:12 m:6">
        <NFormItem label="文章标题">
          <NInput
            v-model:value="query.title"
            :input-props="{ 'aria-label': '文章标题' }"
            :maxlength="ARTICLE_TITLE_FILTER_MAX_LENGTH"
            clearable
            placeholder="搜索文章标题"
          />
        </NFormItem>
      </NGi>
      <NGi span="24 s:12 m:6">
        <NFormItem label="分类">
          <ArticleCategorySelect v-model:value="query.categoryId" label="分类" placeholder="全部分类" />
        </NFormItem>
      </NGi>
      <template v-if="advanced">
        <NGi span="24 s:12 m:6">
          <NFormItem label="上下架状态">
            <NSelect
              v-model:value="advanced.isOnline"
              :options="ARTICLE_STATUS_OPTIONS"
              :input-props="{ 'aria-label': '上下架状态' }"
              clearable
              placeholder="全部状态"
            />
          </NFormItem>
        </NGi>
        <NGi span="24 s:12 m:6">
          <NFormItem label="创建人">
            <NInput
              v-model:value="advanced.createdByName"
              :input-props="{ 'aria-label': '创建人' }"
              :maxlength="ARTICLE_PUBLISHER_FILTER_MAX_LENGTH"
              clearable
              placeholder="搜索创建人"
            />
          </NFormItem>
        </NGi>
        <NGi span="24 s:12 m:6">
          <NFormItem label="发布人">
            <NInput
              v-model:value="advanced.publishedByName"
              :input-props="{ 'aria-label': '发布人' }"
              :maxlength="ARTICLE_PUBLISHER_FILTER_MAX_LENGTH"
              clearable
              placeholder="搜索发布人"
            />
          </NFormItem>
        </NGi>
        <NGi span="24 s:12 m:6">
          <NFormItem label="发布时间">
            <NDatePicker
              v-model:value="advanced.publishedRange"
              type="daterange"
              clearable
              class="w-full"
              start-placeholder="发布开始日期"
              end-placeholder="发布结束日期"
            />
          </NFormItem>
        </NGi>
      </template>
      <NGi span="24">
        <NFormItem>
          <NSpace justify="start" class="w-full">
            <NButton type="primary" attr-type="submit" :loading="props.loading">查询</NButton>
            <NButton :disabled="props.loading" @click="emit('reset')">重置</NButton>
          </NSpace>
        </NFormItem>
      </NGi>
    </NGrid>
  </NForm>
</template>
