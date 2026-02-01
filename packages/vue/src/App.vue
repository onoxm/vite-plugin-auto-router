<script setup lang="ts">
  import { ref } from 'vue'
  import { RouterLink, RouterView } from 'vue-router'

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

  // console.log(createRoutes())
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

  <RouterView />
</template>

<style scoped></style>
