<script setup lang="ts">
  import { useRoute } from 'vue-router'

  const { query } = useRoute()

  console.log(query)
</script>

<template>
  <h2>this is user {{ query.userId }} page</h2>
</template>

<style lang="scss" scoped></style>
