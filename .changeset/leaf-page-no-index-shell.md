---
'@onoxm/vite-plugin-auto-router': patch
---

- **生成产物形态变化**：叶子页面不再多套一层 index 子路由外壳 —— 只有节点**确有子路由**时才拆成「节点外壳 + index 子路由」。此前 `pages/about.tsx` 生成 `{ path: '/about', children: [{ path: '', index: true, element }] }`（Vue 为 `{ path: '/about', children: [{ path: '', component }] }`），现在直接生成 `{ path: '/about', element }`；`pages/user/index.tsx` 同理。
  - 有真子路由的节点（如 `pages/user/index.tsx` + `pages/user/detail.tsx`）产物**不变**：页面配置照旧下推到 index 子路由，路径匹配结果也不变 —— 只是路由表少了一层无谓嵌套。
  - 若你有代码在逐字节比对生成结果、或依赖「每个页面节点下必有 index 子路由」做二次处理，需要同步调整。
