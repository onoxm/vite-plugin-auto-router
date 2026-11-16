import { describe, expect, it } from 'vitest'
import { findVueScriptBlocks } from '../../../plugin/src/parser/vue-sfc'

describe('findVueScriptBlocks', () => {
  it('收集普通 script 与 script setup', () => {
    const src = `<template><div /></template>
<script>
export default {}
</script>
<script setup lang="ts">
const a = 1
</script>
<style>.a { color: red }</style>`

    const blocks = findVueScriptBlocks(src)
    expect(blocks).toHaveLength(2)
    expect(blocks[0].content).toContain('export default {}')
    expect(blocks[1].content).toContain('const a = 1')
    expect(blocks[1].content).not.toContain('<script')
    expect(src.slice(blocks[1].start, blocks[1].end)).toBe('\nconst a = 1\n')
  })

  it('跳过 <template> 内的 <script> 字面文本', () => {
    const src = `<template>
  <pre><script>wrong()</script></pre>
</template>
<script>right()</script>`

    const blocks = findVueScriptBlocks(src)
    expect(blocks).toHaveLength(1)
    expect(blocks[0].content).toBe('right()')
  })

  it('跳过 HTML 注释里的 script', () => {
    const src = `<!-- <script>wrong()</script> -->
<script>right()</script>`

    const blocks = findVueScriptBlocks(src)
    expect(blocks).toHaveLength(1)
    expect(blocks[0].content).toBe('right()')
  })

  it('属性值里的 > 不当作标签结束', () => {
    const src = `<script setup generic="T extends Record<string, unknown>">
const a = 1
</script>`

    const blocks = findVueScriptBlocks(src)
    expect(blocks).toHaveLength(1)
    expect(blocks[0].content).toBe('\nconst a = 1\n')
  })

  it('支持嵌套 template 与丢弃 style', () => {
    const src = `<template>
  <template v-if="ok"><div /></template>
  <style>.inline { color: red }</style>
</template>
<script>ok()</script>`

    const blocks = findVueScriptBlocks(src)
    expect(blocks).toHaveLength(1)
    expect(blocks[0].content).toBe('ok()')
  })

  it('没有 script 块返回空数组', () => {
    expect(findVueScriptBlocks('<template><div /></template>')).toEqual([])
  })

  it('未闭合的 script 不返回块', () => {
    expect(findVueScriptBlocks('<script>const a = 1')).toEqual([])
  })
})
