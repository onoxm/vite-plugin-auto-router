// 布局配置：子树级字段（path 改名）落在容器节点上
// 原先写在 a/index.config.ts 的 `type: 'wrap'` 由 __layout__.tsx 的存在取代，
// 它的不同点是保留 /ab 的 index 层（页面配置有落点）
export default {
  path: '[currentPath]b'
}
