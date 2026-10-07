// 子树级字段（path 改名、加载兜底）落在容器节点上；
// 原先写在 about/index.meta.jsx 的 `type: 'wrap'` 由 __layout__.jsx 的存在取代
export default {
  path: '/about1',
  hydrateFallbackElement: <div>about fallback fallback</div>
}
