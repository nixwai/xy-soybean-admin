<script setup lang="ts">
import { NButton, NButtonGroup } from 'naive-ui';
import { PERMISSION_CODE } from '@/constants/permission';
import type { ArticleViewTab } from '@/views/operation-management/article/typings';

const emit = defineEmits<{ change: [tab: ArticleViewTab] }>();
/** 当前视图页签，由页面入口双向绑定。 */
const activeTab = defineModel<ArticleViewTab>({ required: true });

/** 切换页签：值未变化时不重复派发事件。 */
function selectTab(tab: ArticleViewTab) {
  if (activeTab.value === tab) return;

  activeTab.value = tab;
  emit('change', tab);
}
</script>

<template>
  <NButtonGroup>
    <NButton :type="activeTab === 'articles' ? 'primary' : 'default'" secondary @click="selectTab('articles')">
      文章列表
    </NButton>
    <NButton
      v-permission="PERMISSION_CODE.ARTICLE_EDIT"
      :type="activeTab === 'drafts' ? 'primary' : 'default'"
      secondary
      @click="selectTab('drafts')"
    >
      我的草稿
    </NButton>
  </NButtonGroup>
</template>
