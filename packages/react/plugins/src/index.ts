import path from 'node:path'
import type { Plugin } from 'vite'

export default function onoVitePluginAutoRoutes({
  framework,
  pagesDir,
  routesFile
}: {
  framework: 'react' | 'vue'
  pagesDir: string
  routesFile: string
}): Plugin {
  console.log(framework)
  console.log(pagesDir)
  console.log(path.resolve(pagesDir))
  console.log(routesFile)

  return {
    name: 'ono-vite-plugin-auto-routes',
    transform(code, id) {
        // console.log(code, id)
      return code
    }
  }
}
