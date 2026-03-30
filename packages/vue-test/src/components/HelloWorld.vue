<script setup lang="ts">
  import { ref } from 'vue'

  const msg = ref('Hello World!')
</script>

<template v-slot:header>
  {{ msg }}
</template>

<style scoped>
  .read-the-docs {
    color: #888;
  }
</style>
