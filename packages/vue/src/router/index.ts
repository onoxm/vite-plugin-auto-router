import { createRouter, createWebHistory } from 'vue-router'

export type { PageConfig } from './createRoutes'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      component: () => import('@/views/home/index.vue')
    },
    {
      path: '/about',
      component: () => import('@/views/about/index.vue')
    },
    {
      path: '/*',
      component: () => import('@/views/404.vue')
    }
  ]
})

export default router
