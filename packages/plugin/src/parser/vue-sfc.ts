/**
 * Vue SFC 的 `<script>` 块定位
 * @description 内联 `routeConfig` 只能从 `<script>` 里读：`<template>` / `<style>`
 *              里可能出现同名文本（`<template>` 里甚至能出现 `routeConfig` 字样），
 *              整文件词法扫描会把它们当成代码。这里只做**标签边界扫描**，不编译 SFC：
 *              - 跳过 HTML 注释 `<!-- -->`
 *              - 标签属性的引号内不把 `>` 当标签结束
 *              - `<template>` / `<style>` 整块跳过（支持同名嵌套），其内部的
 *                `<script>` 字面文本不参与定位
 *              - `<script>` 内容止于第一个 `</script>`，与 HTML 解析一致
 */

export interface VueScriptBlock {
  /** 块内源码（不含 `<script>` / `</script>` 标签） */
  content: string
  /** 块内源码在原始文件中的起始偏移 */
  start: number
  /** 块内源码在原始文件中的结束偏移（`</script>` 起始处） */
  end: number
}

/** 读取 ASCII 标签名，返回名字与结束位置 */
function readTagName(
  src: string,
  pos: number
): { name: string; end: number } | null {
  let i = pos
  while (i < src.length) {
    const code = src.charCodeAt(i)
    const isLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
    const isDigit = code >= 48 && code <= 57
    const isNameChar = isLetter || isDigit || code === 45 || code === 58
    if (i === pos ? !isLetter : !isNameChar) break
    i++
  }
  if (i === pos) return null
  return { name: src.slice(pos, i), end: i }
}

function skipHtmlComment(src: string, pos: number): number {
  const end = src.indexOf('-->', pos + 4)
  return end < 0 ? src.length : end + 3
}

/** 从标签起始的 `<` 找到标签结束的 `>`（属性引号内的 `>` 不算），返回 `>` 的位置 */
function findTagEnd(src: string, pos: number): number {
  let i = pos + 1
  let quote: string | null = null
  while (i < src.length) {
    const ch = src[i]
    if (quote) {
      if (ch === quote) quote = null
      i++
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      i++
      continue
    }
    if (ch === '>') return i
    i++
  }
  return -1
}

/**
 * 从 `from` 起找 `</tag>`；`tag` 支持同名嵌套计数（`<template>` 可嵌套）
 * @returns 闭合标签的起止位置；找不到返回 null
 */
function findClosingTag(
  src: string,
  from: number,
  tag: string
): { start: number; end: number } | null {
  let depth = 1
  let i = from

  while (i < src.length) {
    const lt = src.indexOf('<', i)
    if (lt < 0) return null
    i = lt

    if (src.startsWith('<!--', lt)) {
      i = skipHtmlComment(src, lt)
      continue
    }

    const isClosing = src[i + 1] === '/'
    const name = readTagName(src, isClosing ? i + 2 : i + 1)
    if (!name) {
      i = lt + 1
      continue
    }

    const tagEnd = findTagEnd(src, i)
    if (tagEnd < 0) return null

    if (name.name.toLowerCase() === tag) {
      if (isClosing) {
        depth--
        if (depth === 0) return { start: i, end: tagEnd + 1 }
      } else {
        // 自闭合标签不计深度
        if (src[tagEnd - 1] !== '/') depth++
      }
    }

    i = tagEnd + 1
  }

  return null
}

/**
 * 收集 SFC 里所有 `<script>` 块（含 `<script setup>` / `lang="ts"`）
 * @returns 按出现顺序排列的块；没有 script 块时返回空数组
 */
export function findVueScriptBlocks(src: string): VueScriptBlock[] {
  const blocks: VueScriptBlock[] = []
  let i = 0

  while (i < src.length) {
    const lt = src.indexOf('<', i)
    if (lt < 0) break

    if (src.startsWith('<!--', lt)) {
      i = skipHtmlComment(src, lt)
      continue
    }

    if (src[lt + 1] === '/' || src[lt + 1] === '!' || src[lt + 1] === '?') {
      i = lt + 1
      continue
    }

    const name = readTagName(src, lt + 1)
    if (!name) {
      i = lt + 1
      continue
    }

    const tagEnd = findTagEnd(src, lt)
    if (tagEnd < 0) break

    const tag = name.name.toLowerCase()

    if (tag === 'script') {
      const close = findClosingTag(src, tagEnd + 1, tag)
      if (!close) break
      blocks.push({
        content: src.slice(tagEnd + 1, close.start),
        start: tagEnd + 1,
        end: close.start
      })
      i = close.end
      continue
    }

    if (tag === 'template' || tag === 'style') {
      const close = findClosingTag(src, tagEnd + 1, tag)
      i = close ? close.end : src.length
      continue
    }

    i = tagEnd + 1
  }

  return blocks
}
