<script setup lang="ts">
import { NButton, NButtonGroup } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import type { ArticleViewTab } from '@/views/operation-management/article/typings';

/** 当前视图页签，由页面入口双向绑定。 */
const activeTab = defineModel<ArticleViewTab>({ required: true });
</script>

<template>
  <NButtonGroup>
    <NButton :type="activeTab === 'articles' ? 'primary' : 'default'" secondary @click="activeTab = 'articles'">
      文章列表
    </NButton>
    <NButton :type="activeTab === 'review' ? 'primary' : 'default'" secondary @click="activeTab = 'review'">
      待审核
    </NButton>
    <NButton
      v-permission="PERMISSION_CODE.ARTICLE_EDIT"
      :type="activeTab === 'drafts' ? 'primary' : 'default'"
      secondary
      @click="activeTab = 'drafts'"
    >
      草稿
    </NButton>
  </NButtonGroup>
</template>
