export const utilsTemplate = ( useTs: boolean) => {
  return `
const hasDuplicateProperty = ${useTs ? '<T, K extends keyof T>(items: T[], propName: K)' : '(items, propName)'} => {
  const seenValues = new Set()
  return items.some(item => {
    if (seenValues.has(item[propName])) {
      return true
    }
    seenValues.add(item[propName])
    return false
  })
}

const replaceBracketsWithColon = ${useTs ? '(str: string)' : '(str)'} => {
  return str.replace(/\\[([^\\]]+)\\]/g, ':$1').replace('.tsx', '')
}`
}
