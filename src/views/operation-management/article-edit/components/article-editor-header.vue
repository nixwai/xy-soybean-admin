<script setup lang="ts">
import { NCard } from 'naive-ui';
</script>

<template>
  <NCard tag="header" :bordered="false" class="card-wrapper">
    <div class="flex flex-wrap items-start justify-between gap-x-20px gap-y-12px">
      <div class="min-w-0">
        <h1 class="mb-6px text-22px font-650"><slot name="title" /></h1>
        <slot name="status" />
      </div>
      <div class="flex flex-wrap items-center gap-8px">
        <slot name="actions" />
      </div>
    </div>
  </NCard>
</template>
