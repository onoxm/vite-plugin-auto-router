export const INDEX_TS_SUFFIX = 'index.ts'
export const INDEX_JS_SUFFIX = 'index.js'
export const INDEX_TSX_SUFFIX = 'index.tsx'
export const INDEX_JSX_SUFFIX = 'index.jsx'
export const INDEX_VUE_SUFFIX = 'index.vue'

export const normalizeReactIndexPath = (
  filePath: string,
  isTs: boolean
): string => {
  const sourceSuffix = isTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX
  const targetSuffix = isTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
  return filePath.includes(sourceSuffix)
    ? filePath.replace(sourceSuffix, targetSuffix)
    : filePath
}

export const normalizeVueIndexPath = (
  filePath: string,
  isTs: boolean
): string => {
  return filePath.replace(
    INDEX_VUE_SUFFIX,
    isTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
  )
}
