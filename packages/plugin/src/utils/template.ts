import * as templates from '../templates-compiled/index.js'

/**
 * 模板数据类型
 */
type TemplateData = Record<string, unknown>

/**
 * 简单的模板解析器
 * 支持：
 * - <% code %> - 执行 JavaScript 代码
 * - <%= expr %> - 输出表达式结果
 * - <%- expr %> - 输出原始表达式结果（不转义）
 */
export const render = (template: string, data: TemplateData = {}): string => {
  const keys = Object.keys(data)
  const values = Object.values(data)

  // 构建函数体
  let funcBody = "let __result = '';\n"

  let lastIndex = 0
  let match: RegExpExecArray | null

  // 匹配 <% ... %> 和 <%= ... %> 等
  const regex = /<%(?!%)(?:(=|-)?\s*)?([\s\S]*?)\s*%>/g

  while ((match = regex.exec(template)) !== null) {
    const [, type, code] = match

    // 添加前面的文本
    if (match.index > lastIndex) {
      const text = template.slice(lastIndex, match.index)
      funcBody += `__result += ${JSON.stringify(text)};\n`
    }

    if (type === '=') {
      // 输出表达式结果
      funcBody += `__result += (${code});\n`
    } else if (type === '-') {
      // 输出原始结果
      funcBody += `__result += (${code});\n`
    } else {
      // 执行代码
      funcBody += `${code}\n`
    }

    lastIndex = regex.lastIndex
  }

  // 添加剩余文本
  if (lastIndex < template.length) {
    const text = template.slice(lastIndex)
    funcBody += `__result += ${JSON.stringify(text)};\n`
  }

  funcBody += 'return __result;'

  // 创建并执行函数
  try {
    const func = new Function(...keys, funcBody)
    return func(...values)
  } catch (error) {
    throw new Error(
      `Template render error: ${(error as Error).message}\nTemplate:\n${template}`
    )
  }
}

/**
 * 模板键类型（从 templates 模块导出中提取）
 */
type TemplateKey = keyof typeof templates

/**
 * 渲染模板
 * @param templatePath - 模板相对路径，例如 'react/hmr/defineConfig.ejs'
 * @param data - 模板数据
 * @returns 渲染后的字符串
 */
export const renderTemplate = (
  templatePath: string,
  data: TemplateData = {}
): string => {
  // 把路径转换成 export 名称
  const templateKey = templatePath
    .replace(/\.ejs$/, '')
    .replace(/\//g, '_')
    .replace(/[^a-zA-Z0-9_]/g, '') as TemplateKey

  const template = templates[templateKey]

  if (!template) {
    throw new Error(
      `Template not found: ${templatePath} (looking for key: ${templateKey})`
    )
  }

  return render(template, data)
}
