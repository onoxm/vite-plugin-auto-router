<script lang="ts">
  import type { RouteConfig } from 'virtual:onoxm-auto-router/vue'

  export const routeConfig: RouteConfig = {
    name: 'home'
  }
</script>

<script setup lang="ts">
  import { Link, useNavigate } from '@onoxm/auto-router-preset-vue/navigation'

  const navigate = useNavigate()

  const goPricing = () => {
    navigate('/pricing')
  }
</script>

<template>
  <div>this is home</div>

  <!-- 字符串形态 -->
  <Link to="/about1">about</Link>

  <!-- 显式配置的 name：原样交给 vue-router -->
  <Link :to="{ name: 'home' }">home (explicit name)</Link>

  <!-- 原生具体路径：直接交给 vue-router，不做任何换算 -->
  <Link :to="{ path: '/user/42' }">user 42</Link>

  <!-- 派生名：运行时没有该 name，由插件元信息换算成具体路径 -->
  <Link :to="{ name: '/user/[userId]', params: { userId: '7' } }">
    user 7 (derived name)
  </Link>

  <button type="button" @click="goPricing">pricing</button>
</template>

<style lang="scss" scoped></style>
