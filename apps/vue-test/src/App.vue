<script setup lang="ts">
  import { ref } from 'vue'
  import { RouterLink, RouterView } from 'vue-router'
  import HelloWorld from './components/HelloWorld.vue'

  const currentItem = ref('')

  const menuList = [
    {
      href: '/',
      name: 'Home',
      onclick: () => {
        currentItem.value = 'home'
      }
    },
    {
      href: '/about',
      name: 'About',
      onclick: () => {
        currentItem.value = 'about'
      }
    }
  ]
</script>

<template>
  <header>
    <div>
      <nav>
        <RouterLink
          v-for="{ href, name, onclick } in menuList"
          :key="name"
          :to="href"
          @click="onclick"
        >
          {{ name }}
        </RouterLink>
      </nav>
    </div>
  </header>

  <HelloWorld>
    <template #header="{ msg }">
      <div>{{ msg }}</div>
    </template>
  </HelloWorld>

  <RouterView />
</template>

<style scoped></style>
