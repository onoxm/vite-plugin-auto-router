<script setup lang="ts">
  import { useParams } from '@onoxm/auto-router-preset-vue/navigation'

  // 泛型传路径模式：不带泛型时 `params` 是全部路由参数的并集，取具体键会报错
  const { userId } = useParams<'/user/[userId]'>()
</script>

<template>
  <h2>this is user {{ userId }} page</h2>
</template>

<style lang="scss" scoped></style>
