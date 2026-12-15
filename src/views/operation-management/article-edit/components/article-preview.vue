<script setup lang="ts">
import ArticlePhonePreview from '@/views/operation-management/components/article-phone-preview.vue';
import { useArticleDraftStore } from '../store/article-draft-store';

const store = useArticleDraftStore();
</script>

<template>
  <aside class="article-preview" aria-label="文章实时预览">
    <ArticlePhonePreview :title="store.form.title" :summary="store.form.summary" :body-html="store.body.html" />
  </aside>
</template>

<style scoped>
.article-preview {
  min-width: 0;
  padding: 20px 8px 24px;
}
</style>
