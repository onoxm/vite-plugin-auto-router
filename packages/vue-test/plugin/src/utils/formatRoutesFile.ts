import path from 'node:path'
import { useTs } from './useTs'

const ROUTER_FILE_MAP = {
  react: {
    ts: 'src/router/autoRouter.tsx',
    js: 'src/router/autoRouter.jsx'
  },
  vue: {
    ts: 'src/router/autoRouter.ts',
    js: 'src/router/autoRouter.js'
  }
}

export const formatRoutesFile = (
  framework: 'react' | 'vue',
  projectRoot: string,
  routesFile?: string
) => {
  let innerRoutesFile = routesFile
  if (!innerRoutesFile) {
    innerRoutesFile = path.resolve(
      projectRoot,
      ROUTER_FILE_MAP[framework][useTs(projectRoot) ? 'ts' : 'js']
    )
  }
  return innerRoutesFile
}
