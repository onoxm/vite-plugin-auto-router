<script lang="ts">
  import type { RouteConfig } from 'virtual:onoxm-auto-router/vue'
  export const routeConfig: RouteConfig = {
    asIndex: true
  }
</script>

<script setup lang="ts">
  const title = 'content page'
</script>

<template>
  <div>this is {{ title }}</div>
</template>

<style lang="scss" scoped></style>
