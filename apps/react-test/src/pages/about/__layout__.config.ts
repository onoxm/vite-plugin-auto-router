// 子树级字段（path 改名、加载兜底）落在容器节点上；
// 原先写在 about/index.config.tsx 的 `type: 'wrap'` 由 __layout__.tsx 的存在取代
export default {
  path: '/about1',
  hydrateFallbackElement: 'about fallback fallback'
}
