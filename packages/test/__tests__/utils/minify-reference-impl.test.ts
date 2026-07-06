import { describe, expect, it } from 'vitest'

function minifyFunctionSource(src: string): string {
  const trimmed = src.trim()

  const hasBlockBody = detectFunctionBlockBody(trimmed)
  if (!hasBlockBody) {
    return trimmed.replace(/\s+/g, ' ').trim()
  }

  const bodyStart = findFunctionBlockStart(trimmed)
  if (bodyStart < 0) {
    return trimmed.replace(/\s+/g, ' ').trim()
  }

  const header = trimmed.substring(0, bodyStart + 1)
  const bodyWithBrace = trimmed.substring(bodyStart + 1)
  const lastClose = bodyWithBrace.lastIndexOf('}')
  if (lastClose < 0) {
    return trimmed.replace(/\s+/g, ' ').trim()
  }
  const body = bodyWithBrace.substring(0, lastClose)
  const footer = bodyWithBrace.substring(lastClose)

  const bodyLines = body.split('\n')
  const processed: string[] = []
  const stack: Array<'obj' | 'fn' | 'ctrl'> = []

  for (let lineIdx = 0; lineIdx < bodyLines.length; lineIdx++) {
    const rawLine = bodyLines[lineIdx]
    const line = rawLine.trim()
    if (line === '') continue

    const lineResult = processLine(line, stack)
    processed.push(lineResult)
  }

  const bodyMinified = processed.join(' ').replace(/\s+/g, ' ').trim()
  const headerMinified = header.replace(/\s+/g, ' ').trim()
  const footerMinified = footer.replace(/\s+/g, ' ').trim()
  return `${headerMinified} ${bodyMinified} ${footerMinified}`
}

function processLine(
  line: string,
  stack: Array<'obj' | 'fn' | 'ctrl'>
): string {
  let inString = false
  let stringChar = ''
  let closedObjInThisLine = false
  let closedFnInThisLine = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]

    if (inString) {
      if (ch === stringChar && line[i - 1] !== '\\') inString = false
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inString = true
      stringChar = ch
      continue
    }

    if (ch === '{') {
      const beforeOpen = line.substring(0, i).trim()
      const kind = getBlockKind(line, beforeOpen)
      stack.push(kind)
    } else if (ch === '}') {
      const popped = stack.pop()
      if (popped === 'obj') closedObjInThisLine = true
      if (popped === 'fn') closedFnInThisLine = true
    }
  }

  if (line.endsWith(';') || line.endsWith(',') || line.endsWith('{')) {
    return line
  }

  if (line === '}') {
    if (closedFnInThisLine) return '};'
    if (closedObjInThisLine) return '};'
    return '}'
  }

  if (line.startsWith('}')) {
    if (/^}\s*(else|catch|finally|while|do)\b/.test(line)) {
      return line
    }
    if (closedObjInThisLine || closedFnInThisLine) {
      return line + ';'
    }
    return line
  }

  const topIsObj = stack.length > 0 && stack[stack.length - 1] === 'obj'
  if (topIsObj && looksLikeObjectProperty(line)) {
    return line
  }

  return line + ';'
}

function looksLikeObjectProperty(line: string): boolean {
  if (
    /^(const|let|var|return|if|for|while|function|class|switch|try|throw|new|typeof|yield|void|delete|async|await|export|import|with|do|break|continue|case|default)\b/.test(
      line
    )
  ) {
    return false
  }
  if (line.includes('=>')) return false
  if (line.includes(':')) {
    const colonIdx = line.indexOf(':')
    const beforeColon = line.substring(0, colonIdx).trim()
    if (/^[\w$]+$/.test(beforeColon)) return true
    if (/^["'][\s\S]*["']$/.test(beforeColon)) return true
    if (/^\[.+\]$/.test(beforeColon)) return true
    return false
  }
  const tokens = line.trim().split(/\s+/)
  return tokens.length === 1 && /^[\w$]+$/.test(tokens[0])
}

function getBlockKind(
  fullLine: string,
  beforeOpen: string
): 'obj' | 'fn' | 'ctrl' {
  if (/^}\s*(else|catch|finally|while|do)\b/.test(fullLine)) {
    return 'ctrl'
  }

  const firstKeyword = fullLine.match(/^\s*(if|for|while|switch|try|do)\b/)
  if (firstKeyword) return 'ctrl'

  if (/^\s*(else|catch|finally)\b/.test(fullLine)) return 'ctrl'

  if (/=>\s*$/.test(beforeOpen)) return 'fn'

  if (/function\s*\*?\s*(\([^)]*\)\s*)?$/.test(beforeOpen)) return 'fn'
  if (/^\s*function\b/.test(fullLine)) return 'fn'

  if (/^\s*class\b/.test(fullLine)) return 'ctrl'

  if (/[=,[({:]\s*$/.test(beforeOpen)) {
    return 'obj'
  }

  const ctrlMatch = beforeOpen.match(
    /\b(if|for|while|switch|catch|typeof|instanceof|new|return|yield|void|delete)\b\s*[(\s]/
  )
  if (ctrlMatch) {
    const kw = ctrlMatch[1]
    if (['if', 'for', 'while', 'switch', 'catch'].includes(kw)) return 'ctrl'
    return 'obj'
  }

  return 'obj'
}

function detectFunctionBlockBody(src: string): boolean {
  const trimmed = src.trim()
  if (!trimmed.endsWith('}')) return false
  let depth = 0
  for (let i = trimmed.length - 1; i >= 0; i--) {
    const ch = trimmed[i]
    if (ch === '}') depth++
    else if (ch === '{') {
      depth--
      if (depth === 0) {
        const before = trimmed.substring(0, i).trim()
        if (before.endsWith('=>')) return true
        if (before.endsWith(')')) {
          if (/^(async\s+)?function\b/.test(trimmed)) return true
          if (/=>\s*$/.test(before)) return true
        }
        return false
      }
    }
  }
  return false
}

function findFunctionBlockStart(src: string): number {
  let depth = 0
  for (let i = src.length - 1; i >= 0; i--) {
    const ch = src[i]
    if (ch === '}') depth++
    else if (ch === '{') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

describe('最终版 minifyFunctionSource 测试', () => {
  it('[1] 嵌套箭头函数：内层块结束 } 后应补分号', () => {
    const src = `async function () {
  const abc = () => {
    myAction()
  }
  return abc();
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('() => { myAction(); };')
  })

  it('[2] 多层嵌套箭头函数', () => {
    const src = `async function () {
  const a = () => {
    const b = () => {
      doSomething()
    }
    return b()
  }
  return a()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('{ doSomething(); };')
    expect(result).toContain('return b(); };')
  })

  it('[3] if 块结束不需要分号（控制流块）', () => {
    const src = `async function () {
  if (true) {
    doSomething()
  }
  return ok()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('} return ok()')
    expect(result).not.toContain('}; return')
  })

  it('[4] 单行形式的嵌套箭头函数', () => {
    const src = `async function () {
  const abc = () => { myAction(); }
  return abc();
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('() => { myAction(); };')
  })

  it('[5] 对象字面量：内部属性不加 ;', () => {
    const src = `function() {
  const obj = {
    a: 1,
    b: 2
  }
  return obj
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('a: 1,')
    expect(result).toContain('b: 2 }')
    expect(result).not.toContain('b: 2;')
  })

  it('[6] for 循环块不需要分号', () => {
    const src = `function() {
  for (let i = 0; i < 10; i++) {
    doSomething(i)
  }
  return done()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('} return done()')
    expect(result).not.toContain('}; return')
  })

  it('[7] 复杂混合场景：箭头函数 + if + for', () => {
    const src = `async function () {
  const handler = () => {
    if (x) {
      foo()
    } else {
      bar()
    }
    for (let i = 0; i < 5; i++) {
      baz(i)
    }
    return ok()
  }
  return handler()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('return ok(); };')
    expect(result).toContain('return handler()')
  })

  it('[8] 简单单行语句，不需要特殊处理', () => {
    const src = `function() {
  const x = 1
  const y = x + 2
  return y
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('const x = 1;')
    expect(result).toContain('const y = x + 2;')
    expect(result).toContain('return y;')
  })

  it('[9] 嵌套匿名函数表达式', () => {
    const src = `function() {
  const fn = function() {
    return 42
  }
  return fn()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('return 42; };')
  })

  it('[10] try/catch 块不需要分号', () => {
    const src = `function() {
  try {
    risky()
  } catch (e) {
    handle(e)
  }
  return done()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('} return done()')
    expect(result).not.toContain('}; return')
  })

  it('[11] switch 语句不需要分号', () => {
    const src = `function() {
  switch (x) {
    case 1:
      foo()
      break
    default:
      bar()
  }
  return ok()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('} return ok()')
  })

  it('[12] while / do-while 循环', () => {
    const src = `function() {
  while (x < 10) {
    x++
  }
  do {
    y++
  } while (y < 10)
  return done()
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain('x++; }')
    expect(result).toContain('return done()')
  })

  it('[13] 对象字面量 + 箭头函数混合：对象里有方法', () => {
    const src = `function() {
  const obj = {
    name: 'test',
    handler: () => {
      doSomething()
    },
    other: 1
  }
  return obj
}`
    const result = minifyFunctionSource(src)
    expect(result).toContain("name: 'test',")
    expect(result).toContain('handler: () => { doSomething(); },')
    expect(result).toContain('other: 1 }')
    expect(result).not.toContain("name: 'test';")
    expect(result).not.toContain('other: 1;')
  })
})
