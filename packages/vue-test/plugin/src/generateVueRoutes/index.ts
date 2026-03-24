import fs from 'node:fs'
import path from 'node:path'

export const generateVueRoutes = (
  pagesDir: string,
  projectRoot: string,
  routesPath: string,
  lazy: boolean,
  useTs: boolean
) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  if (!fs.existsSync(resolvedPagesDir)) {
    throw new Error(`Pages directory not found: ${resolvedPagesDir}`)
  }
}
