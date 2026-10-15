---
'@onoxm/vite-plugin-auto-router': patch
---

- 内部重构：路由树序列化归一 + 生成数据出口改造，**对外行为不变**。
  - **序列化收敛为单一实现点**：`preview.ts` 的 `log: 'tree' | 'json'` 与本地 devServer 各自实现了一份路由树序列化，含三个同名同责函数（`isIndexRoute` / `resolveComponentName` / `countRoutes`）与各自的树遍历 —— 0.11.x 正在改路径解析（分组段剥离、布局节点合成、`path` 改名），两份实现必然漂移。现抽 `core/route-snapshot.ts` 承载这三函数与「快照构建 `buildRouteSnapshot` + json 投影 `toRoutesJson`」，`preview.ts` 只留渲染（tree 与 json 消费同一份快照）。`log: 'json'` 的字段与书写顺序**逐字节不变**，由一条 inline snapshot 锁住（tree 侧展示用的字段如 `isRoot` 在投影时剔除、不进契约）。
  - **生成数据出口由「只回传源码」改为结构化返回值**：`generateRoutes` / `generateRoutesTemplate` 现回传 `GenerateRoutesOutput`（`code` / `routes` / `config` / `cachedRoutes` / `cachedConfigImports` / `cachedConfigs`）—— 此前这些数据随生成结束即丢弃，0.12.x 的 `preset` 元信息与 0.13.x 的浏览器快照都取不到。**走返回值而非新增回调**：`onCodeGenerated(code)` 的签名保持不变，既有调用方零改动。
  - **影响面**：上述两个函数、`GenerateRoutesOutput` 与 `onCodeGenerated` 都不在包的公开入口面（`exports` 仅映射 `.` / `./react` / `./vue` / `./virtual`），因此**外部使用者感知不到**。在此留档是因为该出口已成为 0.12.x `preset` 与 0.13.x 快照的**跨包契约**，它的形状变化需要留痕，避免 0.12.x 开工时无人知道它在 0.11.0 里刚变过。
