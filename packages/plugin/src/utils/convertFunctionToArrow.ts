export function convertFunctionToArrow(str: string): string {
  // 找到第一个非空字符
  let firstNonEmptyIndex = 0
  while (
    firstNonEmptyIndex < str.length &&
    /\s/.test(str[firstNonEmptyIndex])
  ) {
    firstNonEmptyIndex++
  }

  // 如果第一个非空字符是'('，直接返回
  if (firstNonEmptyIndex < str.length && str[firstNonEmptyIndex] === '(') {
    return str
  }

  // 否则继续处理
  const firstParenIndex = str.indexOf('(')
  if (firstParenIndex === -1) return str

  const lastParenIndex = str.indexOf(')', firstParenIndex)
  if (lastParenIndex === -1) return str

  const middle = str.slice(firstParenIndex, lastParenIndex + 1)
  const after = str.slice(lastParenIndex + 1)

  return middle + ' => ' + after
}