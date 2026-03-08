export const hasDuplicateProperty = <T>(items: T[], propName: keyof T) => {
  const seenValues = new Set()
  return items.some(item => {
    if (seenValues.has(item[propName])) {
      return true // 发现重复值
    }
    seenValues.add(item[propName])
    return false
  })
}
