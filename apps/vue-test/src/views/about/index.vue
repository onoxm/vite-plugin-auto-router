<script lang="ts">
  import type { RouteConfig } from 'virtual:onoxm-auto-router/vue'
  export const routeConfig: RouteConfig = {
    path: '/about1'
  }
</script>

<script setup lang="ts">
  const title = 'about page'
</script>

<template>
  <div>this is {{ title }}</div>
</template>

<style lang="scss" scoped></style>
