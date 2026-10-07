// 子树级字段（path 改名、name）落在容器节点上；
// 原先写在 a/b/index.meta.ts 的 `type: 'wrap'` 由 __layout__.vue 的存在取代
export default {
  path: '[currentPath]a',
  name: 'b'
}
