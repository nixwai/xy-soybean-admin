<script setup lang="ts">
import { computed } from 'vue';
import { NTag } from 'naive-ui';
import { isArticleImageUrl } from '../../utils/article-image-url';
import { useArticleDraftStore } from '../../store/article-draft-store';

const props = defineProps<{ safeHtml: string }>();
const store = useArticleDraftStore();
const cover = computed(() => (isArticleImageUrl(store.form.coverUrl) ? store.form.coverUrl : null));
</script>

<template>
  <aside class="article-preview" aria-labelledby="article-preview-heading">
    <div class="mb-16px flex items-center justify-center gap-10px">
      <h2 id="article-preview-heading" class="text-16px font-600">移动端预览</h2>
      <NTag size="small" type="success" :bordered="false" round>实时</NTag>
    </div>
    <div class="phone">
      <div class="phone-screen">
        <div class="phone-nav">文章详情</div>
        <div class="phone-scroll" tabindex="0" role="region" aria-label="预览文章内容">
          <article>
            <div v-if="store.categoryName" class="phone-category">{{ store.categoryName }}</div>
            <h3 class="phone-title">{{ store.form.title.trim() || '文章标题' }}</h3>
            <img v-if="cover" :src="cover" class="phone-cover" alt="文章封面" referrerpolicy="no-referrer" />
            <p v-if="store.form.summary" class="phone-summary">{{ store.form.summary }}</p>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div v-if="props.safeHtml" class="ck-content phone-body" v-html="props.safeHtml"></div>
            <p v-else class="phone-placeholder">正文将在这里显示</p>
          </article>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.article-preview {
  position: sticky;
  top: 16px;
  min-width: 0;
  padding: 20px 8px 24px;
}

.phone {
  position: relative;
  width: min(100%, 328px);
  height: min(650px, 72vh);
  min-height: 440px;
  margin: auto;
  padding: 8px;
  border: 1px solid #404850;
  border-radius: 38px;
  background: #20262c;
  box-shadow: 0 16px 32px rgb(22 30 40 / 20%);
}

.phone::before {
  position: absolute;
  z-index: 1;
  top: 16px;
  left: 50%;
  width: 76px;
  height: 18px;
  transform: translateX(-50%);
  border-radius: 999px;
  background: #11171d;
  content: '';
}

.phone-screen {
  display: flex;
  height: 100%;
  flex-direction: column;
  overflow: hidden;
  border-radius: 30px;
  background: #fff;
  color: #18252d;
  color-scheme: light;
}

.phone-nav {
  padding: 37px 12px 9px;
  border-bottom: 1px solid #e7ece8;
  font-size: 13px;
  font-weight: 600;
  text-align: center;
}

.phone-scroll {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 20px 17px;
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
}

.phone-scroll:focus-visible {
  outline: 2px solid #0b6b47;
  outline-offset: -3px;
}

.phone-category {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  background: #e5f6ee;
  color: #096447;
  font-size: 11px;
}

.phone-title {
  margin: 8px 0 14px;
  font-size: 23px;
  line-height: 1.32;
}

.phone-cover {
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 7px;
  object-fit: cover;
}

.phone-summary {
  margin: 13px 0;
  padding: 9px 11px;
  border-left: 3px solid #169460;
  background: #edf7f1;
  color: #3e5850;
  font-size: 13px;
  white-space: pre-wrap;
}

.phone-body,
.phone-placeholder {
  margin: 14px 0 0;
  font-size: 14px;
  line-height: 1.72;
}

.phone-placeholder {
  color: #60717a;
}

.phone-body :deep(img) {
  max-width: 100%;
  height: auto;
}

.phone-body :deep(figure) {
  margin: 12px 0;
  overflow: auto;
}

.phone-body :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.phone-body :deep(th),
.phone-body :deep(td) {
  padding: 4px;
  border: 1px solid #d6e0da;
}

.phone-body :deep(ol),
.phone-body :deep(ul) {
  padding-inline-start: 1.6em;
}

.phone-body :deep(ol) {
  list-style: decimal;
}

.phone-body :deep(ul) {
  list-style: disc;
}

.phone-body :deep(a[href]) {
  color: #096447;
  text-decoration: underline;
}
</style>
