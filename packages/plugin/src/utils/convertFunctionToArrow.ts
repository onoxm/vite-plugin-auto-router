export function convertFunctionToArrow(str: string): string {
  // 跳过开头的空白字符
  let index = skipWhitespace(str, 0)

  // 检查并跳过 async 关键字
  let hasAsync = false
  if (
    index + 5 <= str.length &&
    str.slice(index, index + 5).toLowerCase() === 'async'
  ) {
    hasAsync = true
    index = skipWhitespace(str, index + 5)
  }

  // 检查是否已经是箭头函数
  if (index < str.length && str[index] === '(') {
    const parenEnd = findMatchingParen(str, index)
    if (parenEnd !== -1) {
      // 检查括号后是否有 =>
      let afterParenIndex = skipWhitespace(str, parenEnd + 1)
      if (
        afterParenIndex + 1 < str.length &&
        str[afterParenIndex] === '=' &&
        str[afterParenIndex + 1] === '>'
      ) {
        return str
      }
    }
  }

  // 找到第一个左括号
  const firstParen = str.indexOf('(')
  if (firstParen === -1) return str

  // 找到匹配的右括号
  const lastParen = findMatchingParen(str, firstParen)
  if (lastParen === -1) return str

  const params = str.slice(firstParen, lastParen + 1)
  const body = str.slice(lastParen + 1)

  return (hasAsync ? 'async ' : '') + params + ' => ' + body
}

// 跳过空白字符
function skipWhitespace(str: string, startIndex: number): number {
  while (startIndex < str.length && /\s/.test(str[startIndex])) {
    startIndex++
  }
  return startIndex
}

// 找到匹配的括号结束位置
function findMatchingParen(str: string, startIndex: number): number {
  let parenCount = 0
  let inString = false
  let stringChar = ''

  for (let i = startIndex; i < str.length; i++) {
    const char = str[i]

    // 处理字符串
    if (char === '"' || char === "'" || char === '`') {
      if (!inString) {
        inString = true
        stringChar = char
      } else if (char === stringChar) {
        inString = false
      }
      continue
    }

    if (inString) continue

    // 处理括号
    if (char === '(') {
      parenCount++
    } else if (char === ')') {
      parenCount--
      if (parenCount === 0) {
        return i
      }
    }
  }

  return -1
}
