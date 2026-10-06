---
'@onoxm/vite-plugin-auto-router': minor
---

新增**路由分组 `(group)`**：目录名用括号包裹后，仅用于组织文件，**不占用 URL 段**。

- `order/(detail)/x` 与 `order/x` 得到**完全一致**的最终路径与树形 —— 建树、重复路径检测、`[currentPath]` 都只认剥掉分组段后的路径。分组可嵌套、可出现在任意层级。
- 分组对重复路径检测透明：`(a)/x` 与 `(b)/x` 都解析为 `/x`，会按既有规则抛出重复路径错误。
- **边角变化（本次唯一的既有行为改动）**：此前 `(marketing)/pricing.tsx` 会生成字面 URL 段 `/(marketing)/pricing`，现在不再产生该段。
- **分组内不能放 `404` / `notfound`**：`(marketing)/404.tsx` 会和顶层 `404.tsx` 一样解析到 404 路径，几乎总是误写，插件改为**直接报错**并定位到具体文件与分组名；普通子目录（如 `pages/user/404.tsx`）行为不变。
- 分组归属（`groupChain`）仅作内部元数据，供组内布局与预览使用（`log: 'tree'` 追加 `[group: a/b]`；`log: 'json'` 增加 `group` 字段），**不会**写进生成的 `routes` 数组对象字面量。
