<script setup lang="ts">
  import { useRoute } from 'vue-router'

  // 显式传入路由名：不带参数时 `params` 是全部路由的并集，无法直接取 `userId`
  const { params } = useRoute('/user/[userId]')
</script>

<template>
  <h2>this is user {{ params.userId }} page</h2>
</template>

<style lang="scss" scoped></style>
