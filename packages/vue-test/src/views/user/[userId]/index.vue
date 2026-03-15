<script setup lang="ts">
  import { useRoute } from 'vue-router'

  const { params } = useRoute()
</script>

<template>
  <h2>this is user {{ params.userId }} page</h2>
</template>

<style lang="scss" scoped></style>
