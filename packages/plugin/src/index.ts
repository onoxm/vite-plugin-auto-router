import type { Plugin } from 'vite'

export default function onoVitePluginAutoRoutes(options = {}): Plugin {
  // const { pagesDir = 'src/pages', routesFile = 'src/router/autoRoutes.js' } =
  //   options

  return {
    name: 'ono-vite-plugin-auto-routes',
    generateBundle(code, id) {
      console.log(code, id)
    }
  }
}
