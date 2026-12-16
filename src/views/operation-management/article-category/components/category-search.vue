<script setup lang="ts">
import { NButton, NDatePicker, NForm, NFormItem, NGi, NGrid, NInput, NSpace } from 'naive-ui';
import type { ArticleCategorySearchModel } from '@/views/operation-management/article-category/typings';
import { ARTICLE_CATEGORY_CREATOR_FILTER_MAX_LENGTH, ARTICLE_CATEGORY_NAME_MAX_LENGTH } from '../config/constants';

const { loading } = defineProps<{ loading: boolean }>();
const query = defineModel<ArticleCategorySearchModel>({ required: true });
const emit = defineEmits<{ search: []; reset: [] }>();
</script>

<template>
  <NForm :model="query" label-placement="left" :show-feedback="false" @submit.prevent="emit('search')">
    <NGrid :x-gap="12" :y-gap="12" responsive="screen" item-responsive>
      <NGi span="24 s:12 m:6">
        <NFormItem label="分类名称" :label-props="{ for: 'category-filter-name' }">
          <NInput
            v-model:value="query.name"
            :input-props="{ id: 'category-filter-name' }"
            :maxlength="ARTICLE_CATEGORY_NAME_MAX_LENGTH"
            clearable
            placeholder="搜索分类"
          />
        </NFormItem>
      </NGi>
      <NGi span="24 s:12 m:6">
        <NFormItem label="创建人" :label-props="{ for: 'category-filter-creator' }">
          <NInput
            v-model:value="query.createdByName"
            :input-props="{ id: 'category-filter-creator' }"
            :maxlength="ARTICLE_CATEGORY_CREATOR_FILTER_MAX_LENGTH"
            clearable
            placeholder="搜索创建人"
          />
        </NFormItem>
      </NGi>
      <NGi span="24 s:12 m:6">
        <NFormItem label="创建时间">
          <NDatePicker
            v-model:value="query.createdRange"
            type="daterange"
            clearable
            class="w-full"
            start-placeholder="创建开始日期"
            end-placeholder="创建结束日期"
          />
        </NFormItem>
      </NGi>
      <NGi span="24">
        <NFormItem>
          <NSpace justify="start" class="w-full">
            <NButton type="primary" attr-type="submit" :loading="loading">查询</NButton>
            <NButton :disabled="loading" @click="emit('reset')">重置</NButton>
          </NSpace>
        </NFormItem>
      </NGi>
    </NGrid>
  </NForm>
</template>
