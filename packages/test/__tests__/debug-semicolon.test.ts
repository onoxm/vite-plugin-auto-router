import { describe, expect, it } from 'vitest'

/**
 * 最终版：区分表达式型块中的 "对象字面量" 和 "函数体"
 *
 * 栈类型：
 *   'obj'  - 对象字面量：内部是属性行，不要加 ;
 *   'fn'   - 函数/箭头函数体：内部是语句行，需要加 ;
 *   'ctrl' - 控制流块：内部是语句行，需要加 ;
 */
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

  // 判断是否需要加分号
  // 1. 已有分号 / 逗号 / { 结尾 → 不加
  if (line.endsWith(';') || line.endsWith(',') || line.endsWith('{')) {
    return line
  }

  // 2. 整行就是 } → 看闭合的是否是表达式型块
  if (line === '}') {
    if (closedFnInThisLine) return '};'
    if (closedObjInThisLine) return '};' // 对象字面量闭合也需要 ; (const x = {}; const y = 1)
    return '}'
  }

  // 3. 以 } 开头（如 "} else {"、"} catch(e) {"、"} finally {"）
  if (line.startsWith('}')) {
    if (/^}\s*(else|catch|finally|while|do)\b/.test(line)) {
      return line
    }
    if (closedObjInThisLine || closedFnInThisLine) {
      return line + ';'
    }
    return line
  }

  // 4. 在对象字面量内部（栈顶是 'obj'）且看起来像属性 → 不加 ;
  const topIsObj = stack.length > 0 && stack[stack.length - 1] === 'obj'
  if (topIsObj && looksLikeObjectProperty(line)) {
    return line
  }

  // 5. 其他情况：加 ;
  return line + ';'
}

/**
 * 判断一行是否是对象字面量的属性：key: value 形式
 * 不是语句关键字（const/let/var/return/if/...）开头，且包含 :
 */
function looksLikeObjectProperty(line: string): boolean {
  if (
    /^(const|let|var|return|if|for|while|function|class|switch|try|throw|new|typeof|yield|void|delete|async|await|export|import|with|do|break|continue|case|default)\b/.test(
      line
    )
  ) {
    return false
  }
  // key: value 形式：开头是可选的引号/方括号 + 标识符 + :
  // 例如: a: 1, "b": 2, 'c': 3, [d]: 4, keyA
  // 排除包含 => 的（箭头函数）
  if (line.includes('=>')) return false
  // 必须包含冒号，或者是简单标识符（简写属性）
  if (line.includes(':')) {
    // 确保冒号不是在字符串内（简单检查：冒号不在引号内）
    // 检查 : 前面是否是 key（标识符/字符串）
    const colonIdx = line.indexOf(':')
    const beforeColon = line.substring(0, colonIdx).trim()
    // 简写属性 / 字符串key / 计算key
    if (/^[\w$]+$/.test(beforeColon)) return true // key:
    if (/^["'][\s\S]*["']$/.test(beforeColon)) return true // "key": / 'key':
    if (/^\[.+\]$/.test(beforeColon)) return true // [key]:
    return false
  }
  // 简写属性（单纯的 key）：只是标识符，没有 = 没有 () 没有 空格分隔的多个 token
  const tokens = line.trim().split(/\s+/)
  return tokens.length === 1 && /^[\w$]+$/.test(tokens[0])
}

function getBlockKind(
  fullLine: string,
  beforeOpen: string
): 'obj' | 'fn' | 'ctrl' {
  // 1. } else { / } catch / } finally / } while
  if (/^}\s*(else|catch|finally|while|do)\b/.test(fullLine)) {
    return 'ctrl'
  }

  // 2. 行首关键字：if / for / while / switch / try / do
  const firstKeyword = fullLine.match(/^\s*(if|for|while|switch|try|do)\b/)
  if (firstKeyword) return 'ctrl'

  // 3. else / catch / finally
  if (/^\s*(else|catch|finally)\b/.test(fullLine)) return 'ctrl'

  // 4. 箭头函数： => { 前面是 =>
  if (/=>\s*$/.test(beforeOpen)) return 'fn'

  // 5. function 表达式/声明
  if (/function\s*\*?\s*(\([^)]*\)\s*)?$/.test(beforeOpen)) return 'fn'
  if (/^\s*function\b/.test(fullLine)) return 'fn'

  // 6. class 声明
  if (/^\s*class\b/.test(fullLine)) return 'ctrl'

  // 7. 对象字面量：前面是 = , ( [ { :
  //    例如: const x = { ... }, foo({ ... }), [ { ... } ], { a: 1, b: { ... } }
  if (/[=,[({:]\s*$/.test(beforeOpen)) {
    // 排除 return { ... }: return 后的 { 是对象字面量
    // 但排除 if/for/while/switch/catch 的括号
    // if/for/while/switch 已经在 firstKeyword 中处理
    // catch 后面的 { 是控制流，但 catch 通常是 "} catch(e) {" 形式，在规则1处理
    return 'obj'
  }

  // 8. 前面有关键字：如 return { ... }, new Foo { ... }
  const ctrlMatch = beforeOpen.match(
    /\b(if|for|while|switch|catch|typeof|instanceof|new|return|yield|void|delete)\b\s*[(\s]/
  )
  if (ctrlMatch) {
    const kw = ctrlMatch[1]
    if (['if', 'for', 'while', 'switch', 'catch'].includes(kw)) return 'ctrl'
    // return / new / yield 等后面的 { ... } 是对象字面量
    return 'obj'
  }

  // 9. 默认：对象字面量（更保守）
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
    console.log('[1]:', result)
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
    console.log('[2]:', result)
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
    console.log('[3]:', result)
    expect(result).toContain('} return ok()')
    expect(result).not.toContain('}; return')
  })

  it('[4] 单行形式的嵌套箭头函数', () => {
    const src = `async function () {
  const abc = () => { myAction(); }
  return abc();
}`
    const result = minifyFunctionSource(src)
    console.log('[4]:', result)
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
    console.log('[5]:', result)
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
    console.log('[6]:', result)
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
    console.log('[7]:', result)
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
    console.log('[8]:', result)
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
    console.log('[9]:', result)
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
    console.log('[10]:', result)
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
    console.log('[11]:', result)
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
    console.log('[12]:', result)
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
    console.log('[13]:', result)
    // name: 'test' — 对象属性 → 不加 ;
    // handler: () => { doSomething() } — 箭头函数 → doSomething() 加 ;
    // other: 1 — 对象属性 → 不加 ;
    expect(result).toContain("name: 'test',")
    expect(result).toContain('handler: () => { doSomething(); },')
    expect(result).toContain('other: 1 }')
    expect(result).not.toContain("name: 'test';")
    expect(result).not.toContain('other: 1;')
  })
})
