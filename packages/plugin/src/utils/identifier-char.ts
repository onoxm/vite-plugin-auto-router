/**
 * JS 标识符字符集 —— 全仓库唯一维护点
 * @description 该字符集此前分散在 5 个文件、7 处、3 种写法里（charCode 比较、
 *              单字符正则 `test`、整词正则 `test`），规则任何一次调整都要同步多处。
 *              这里统一为 charCode 比较：不经过正则引擎，且空串 / 越界索引一律
 *              返回 false（正则写法在越界时会退化成匹配字符串 `'undefined'`）。
 */

/** 标识符的**起始**字符：`A-Z` `a-z` `_` `$`（数字不能作首字符） */
export function isIdentifierStartCharCode(code: number): boolean {
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95 /* _ */ ||
    code === 36 /* $ */
  )
}

/** 标识符的**后续**字符：起始字符 + `0-9` */
export function isIdentifierCharCode(code: number): boolean {
  return (code >= 48 && code <= 57) || isIdentifierStartCharCode(code)
}

/**
 * 判断字符串是否以标识符字符开头
 * @description 用于「token 是否为标识符」的判定：`scanWithState` 给出的 token
 *              要么是单个符号、要么是以标识符字符开头的整词，因此看首字符即可。
 *              空串返回 false（`charCodeAt` 越界为 `NaN`，比较结果均为 false）。
 */
export function isIdentifierChar(ch: string): boolean {
  return typeof ch === 'string' && isIdentifierCharCode(ch.charCodeAt(0))
}

/** 判断字符串是否以标识符字符结尾（供正则 `\b` 边界判定复用） */
export function endsWithIdentifierChar(s: string): boolean {
  return isIdentifierCharCode(s.charCodeAt(s.length - 1))
}

/** JSX 属性名在标识符字符之外还允许 `-`（kebab-case）与 `:`（命名空间） */
export function isJsxAttrNameCharCode(code: number): boolean {
  return (
    isIdentifierCharCode(code) || code === 45 /* - */ || code === 58 /* : */
  )
}

/** 整串校验：`name` 是否为合法的 JS 标识符（如 `foo`、`$el`、`_a1`） */
export function isValidIdentifier(name: string): boolean {
  if (name.length === 0) return false
  if (!isIdentifierStartCharCode(name.charCodeAt(0))) return false
  for (let i = 1; i < name.length; i++) {
    if (!isIdentifierCharCode(name.charCodeAt(i))) return false
  }
  return true
}
