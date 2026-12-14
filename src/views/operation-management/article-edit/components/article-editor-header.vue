<template>
  <div class="mb-16px flex flex-wrap items-center justify-between gap-x-20px gap-y-12px">
    <div class="min-w-0">
      <h1 class="mb-6px text-22px font-650"><slot name="title" /></h1>
      <slot name="status" />
    </div>
    <div class="flex flex-shrink-0 flex-wrap items-center gap-8px">
      <slot name="actions" />
    </div>
  </div>
</template>
