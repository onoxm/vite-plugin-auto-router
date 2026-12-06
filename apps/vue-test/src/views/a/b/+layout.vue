<script lang="ts">
  export const routeConfig = {
    path: '[currentPath]a',
    name: 'b'
  }
</script>

<script setup lang="ts"></script>

<template>
  <div>this is a/b layout</div>

  <router-view></router-view>
</template>

<style scoped></style>
