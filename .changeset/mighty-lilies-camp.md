---
'@onoxm/vite-plugin-auto-router': minor
---

- 新增**目录级布局 `__layout__`**：在目录里放一个 `__layout__.tsx`（Vue 为 `__layout__.vue`）即可把该目录变成布局容器，外壳与页面拆成两个文件。
  - 与 `type: 'wrap'` 的关键区别：`__layout__` **保留 index 层** —— 布局组件与 `__layout__.config.*` 的子树级字段落在容器节点，页面自身配置照常落在 index 子路由；`wrap` 会把页面的配置整份上提、吞掉 index 层。
  - URL 段继承所在目录（`user/__layout__` → `/user`）；在分组目录（如 `(marketing)/__layout__`）下不占 URL 段，React 生成**无 `path` 的 pathless layout route**，Vue 生成 **`path: ''` 的容器**。分组目录布局可在配置里写 `path: '/user'` 显式指定 URL 段（效果等价于 `user/__layout__`）。
  - pages 根目录的 `__layout__` 接替 `__root__` 成为根容器；与 `__root__` 并存会报错（`keepRoot: true` 时 `__root__` 保留为普通路由，不冲突）。顶层 `404` / `notfound` 嵌在根布局内。`__root__` 与 `keepRoot` 已标注 `@deprecated`，移除计划放到 0.12.0 之后。
  - 新增校验：同一目录出现多个布局文件报错；布局配置里出现 `type` 报错；分组目录布局配置里出现 `[currentPath]` 报错。
  - **`type: 'wrap'` 在 0.11.x–0.12.x 行为完全不变**（不告警、可继续使用），仅在类型上标注 `@deprecated`、README 中标注「不推荐用于新代码」并附迁移对照表；移除计划放到 0.12.0 之后。

- d523f08: 新增**路由分组 `(group)`**：目录名用括号包裹后，仅用于组织文件，**不占用 URL 段**。
  - `order/(detail)/x` 与 `order/x` 得到**完全一致**的最终路径与树形 —— 建树、重复路径检测、`[currentPath]` 都只认剥掉分组段后的路径。分组可嵌套、可出现在任意层级。
  - 分组对重复路径检测透明：`(a)/x` 与 `(b)/x` 都解析为 `/x`，会按既有规则抛出重复路径错误。
  - **边角变化（本次唯一的既有行为改动）**：此前 `(marketing)/pricing.tsx` 会生成字面 URL 段 `/(marketing)/pricing`，现在不再产生该段。
  - **分组内不能放 `404` / `notfound`**：`(marketing)/404.tsx` 会和顶层 `404.tsx` 一样解析到 404 路径，几乎总是误写，插件改为**直接报错**并定位到具体文件与分组名；普通子目录（如 `pages/user/404.tsx`）行为不变。
  - 分组归属（`groupChain`）仅作内部元数据，供组内布局与预览使用（`log: 'tree'` 追加 `[group: a/b]`；`log: 'json'` 增加 `group` 字段），**不会**写进生成的 `routes` 数组对象字面量。
