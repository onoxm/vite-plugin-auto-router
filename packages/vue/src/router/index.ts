import { createRouter, createWebHistory } from 'vue-router'
import { createRoutes } from './createRoutes'

export type { PageConfig } from './createRoutes'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: createRoutes()
})

export default router
