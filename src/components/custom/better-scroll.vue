<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useElementSize } from '@vueuse/core';
import BScroll from '@better-scroll/core';
import type { Options } from '@better-scroll/core';

defineOptions({ name: 'BetterScroll' });

interface Props {
  /**
   * BetterScroll options
   *
   * @link https://better-scroll.github.io/docs/zh-CN/guide/base-scroll-options.html
   */
  options: Options;
}

const props = defineProps<Props>();

const bsWrapperRef = useTemplateRef<HTMLElement>('bsWrapperRef');
const bsContentRef = useTemplateRef<HTMLElement>('bsContentRef');
const { width: wrapWidth } = useElementSize(bsWrapperRef);
const { width, height } = useElementSize(bsContentRef);

const instance = ref<BScroll>();
const isScrollY = computed(() => Boolean(props.options.scrollY));

function initBetterScroll() {
  if (!bsWrapperRef.value) return;
  instance.value = new BScroll(bsWrapperRef.value, props.options);
}

// refresh BS when scroll element size changed
watch([() => wrapWidth.value, () => width.value, () => height.value], () => {
  instance.value?.refresh();
});

onMounted(() => {
  initBetterScroll();
});

defineExpose({ instance });
</script>

<template>
  <div ref="bsWrapperRef" class="h-full text-left">
    <div ref="bsContentRef" class="inline-block" :class="{ 'h-full': !isScrollY }">
      <slot></slot>
    </div>
  </div>
</template>

<style scoped></style>
