import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  loader: ({ params }) => {
    return { params }
  }
})
