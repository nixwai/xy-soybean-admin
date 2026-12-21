<script setup lang="ts">
import { NButton, NDatePicker, NForm, NFormItem, NGi, NGrid, NInput, NSpace } from 'naive-ui';
import type { ArticleReviewSearchModel } from '@/views/operation-management/article/typings';
import ArticleCategorySelect from '@/views/operation-management/components/article-category-select.vue';
import { ARTICLE_REVIEW_SUBMITTER_FILTER_MAX_LENGTH, ARTICLE_TITLE_FILTER_MAX_LENGTH } from '../config/constants';

const props = defineProps<{ loading: boolean }>();
const query = defineModel<ArticleReviewSearchModel>({ required: true });
const emit = defineEmits<{ search: []; reset: [] }>();
</script>

<template>
  <NForm :model="query" label-placement="left" :show-feedback="false" @submit.prevent="emit('search')">
    <NGrid :x-gap="12" :y-gap="12" responsive="screen" item-responsive>
      <NGi span="24 s:12 m:6">
        <NFormItem label="文章标题">
          <NInput
            v-model:value="query.title"
            :input-props="{ 'aria-label': '待审核文章标题' }"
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
      <NGi span="24 s:12 m:6">
        <NFormItem label="提交人">
          <NInput
            v-model:value="query.submittedByName"
            :input-props="{ 'aria-label': '提交人' }"
            :maxlength="ARTICLE_REVIEW_SUBMITTER_FILTER_MAX_LENGTH"
            clearable
            placeholder="搜索提交人"
          />
        </NFormItem>
      </NGi>
      <NGi span="24 s:12 m:6">
        <NFormItem label="提交时间">
          <NDatePicker
            v-model:value="query.submittedRange"
            type="daterange"
            clearable
            class="w-full"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
          />
        </NFormItem>
      </NGi>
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
