export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
  hmr?: boolean
}

function onoVitePluginAutoRoutesVue(_options?: OnoVitePluginOptions) {
  throw new Error('Vue support coming soon! For now, use framework: "react" or the react subpath import.')
}

export default onoVitePluginAutoRoutesVue
