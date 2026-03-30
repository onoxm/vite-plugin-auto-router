export const formatPagesDir = (pagesDir: string) => {
  if (pagesDir.startsWith('/')) return pagesDir.slice(1)
  else if (pagesDir.endsWith('/')) return pagesDir.slice(0, -1)
  else if (pagesDir.startsWith('./')) return pagesDir.slice(2)
  return pagesDir
}
