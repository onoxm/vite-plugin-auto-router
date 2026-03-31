import { convertFunctionToArrow } from './convertFunctionToArrow'

export const formatFunction = <T extends Record<string, any>>(
  filePath: string,
  content: T,
  cachedFunctions: Map<string, string>
): Record<string, any> => {
  const result: Record<string, any> = {}
  for (const [key, value] of Object.entries(content)) {
    if (typeof value === 'function') {
      const functionKey = `${filePath}-${key}`
      result[key] = functionKey
      cachedFunctions.set(
        functionKey,
        `<start>${convertFunctionToArrow(value.toString())}</end>`
      )
    } else {
      result[key] = value
    }
  }
  return result
}
