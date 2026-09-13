# ono-auto-router 路线图（未来计划）

> 记录已规划、尚未实现的功能。按 minor 版本分组，只写「做什么、为什么、怎么做、验收标准」与待决策项，不写排期。
> 现状基线见 `docs/project-summary.md`；待修问题见 `docs/plugin-optimization.md`。
> 最近更新：2026-09-13

## 基线（v0.10.0）

已经具备的能力，是下面两项计划的起点：

- 约定式路由：`pagesDir` 目录层级直接映射 URL 层级，`[id]` 自动转 `:id`
- 特殊页面：`home` → `/`、`__root__` → 全局根布局、`404` / `notfound` → 通配路由
- 页面级配置：`xxx.config.{ts,tsx,js,jsx}` 的 default export，字段继承自 `RouteObject`（React）/ `RouteRecordRaw`（Vue），另有 `type: 'single' | 'wrap'`
- `type: 'wrap'`：配置（loader / action / 守卫 / 错误边界）留在容器路由自身、**覆盖整棵子树**；默认的 `single` 会把它下推到 index 子路由，只在精确匹配该路径时生效。代价有两项：容器**必然占用一个 URL 段**，且容器由该目录的页面组件兼任 —— 这份配置整份上提到父节点，**`{ path: '', index: true }` 这一层随之不再生成**
- 输出：虚拟模块 `virtual:onoxm-auto-router/{react|vue}`，导出 `routes`（`RouteObject[]` / `RouteRecordRaw[]`）与 `defineConfig`
- HMR 基于 Vite `hotUpdate`，增量重建、零写盘

由此暴露的能力缺口，正是 0.11.x 与 0.12.x 的目标：

| 缺口                                   | 表现                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 目录层级 == URL 层级，分组能力缺失     | 想把不同业务域放进同一个目录共享布局/权限时，只能在 URL 上硬塞一层                                                        |
| 布局只能靠 `__root__` 或 `wrap` 父路由 | 前者全局唯一；后者要多占一个 URL 段，并且会把该目录的 **index 层一并吞掉** —— 缺少「不占 URL 段、又不牺牲页面配置的布局」 |
| 导航全靠手写字符串                     | `navigate('/order/detial')` 拼错只能运行时暴露，路径参数无约束                                                            |

---

# 0.11.x — 路由分组 `(group)` + 目录布局

## 目标

引入两个**互相正交**的原语：

| 原语                  | 回答的问题                           | 效果                       |
| --------------------- | ------------------------------------ | -------------------------- |
| 分组目录 `(group)`    | 这个目录要不要占用 URL 段？          | 不占，层级可嵌套           |
| 布局文件 `__layout__` | 这个目录要不要一个包裹子路由的外壳？ | 要；目录级布局组件，可嵌套 |

正交意味着四种组合都成立：都不要（现状）、只要分组、只要布局、两者都要。布局**不限于分组目录** —— `user/__layout__` 与 `(user)/__layout__` 分别对应「占 `/user` 段的布局」与「不占段的布局」。

本版本有明确的落地动机：**让 `__layout__` 逐步替代 `type: 'wrap'`**。但要先说清一件事 —— **两者并不等价**，`wrap` 存在一处结构性的能力缺失（见下节），这不是换个写法就能补上的，也正因为如此才值得引入 `__layout__`。

### `__layout__` 的定位：目录级布局组件

对齐 Next.js 的 `layout`：`__layout__.tsx` 是**所在目录的布局组件**，渲染该目录下的子内容（React 用 `<Outlet />`，Vue 用 `<RouterView />`），目录层级就是布局的嵌套层级 —— 子目录的布局天然嵌在外层布局里。

需要把「组件」与「配置」两件事拆开看：

|                        | 职责                                                          | 现状                                    |
| ---------------------- | ------------------------------------------------------------- | --------------------------------------- |
| `__layout__.tsx`       | 提供外壳组件，并**声明**「这个目录有外壳」                    | 新增，对齐 Next.js layout               |
| `__layout__.config.ts` | 配置（loader / action / 守卫 / 错误边界 / `handle` / `path`） | 沿用现有 `xxx.config.ts` 机制，同名配对 |

**本版本 `__layout__` 只承担 `type: 'wrap'` 这一件事**：把「要不要包裹子路由」的**声明方式**，从配置字段改为**文件是否存在**。配置文件本身照旧存在、字段照旧生效，唯一的变化是 `__layout__.config.ts` 里不再写 `type: 'wrap'`（写了应忽略或报错）。

不过要留意：**「只承担这一件事」不等于「产物与 `wrap` 相同」**。`wrap` 在承担这件事时会**吞掉该目录的 index 层**，而 `__layout__` 保留它 —— 这是本功能除「换个声明方式」之外的另一半价值，见下节。

> 未来可能的方向（**不属于 0.11.x**）：把 `xxx.config.ts` 的字段逐步内联进 `__layout__` 文件本身，做成 Next.js 那种同文件导出配置。本版本**不做**这件事 —— 配置机制原样保留，迁移面越小越好。

### 命名定为 `__layout__`

| 候选             | 结论                                                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout`         | ✗ 今天 `layout.tsx` / `layout.vue` 是**普通页面**（React 看默认导出，Vue 看直接子 `.vue` 或嵌套 `index.vue`），重定义为布局会让已有同名页面**静默消失且不报错**                        |
| **`__layout__`** | ✅ 与 `__root__` 成对，构成「保留名」家族。`__root__` 用双下划线正是为了避开 `root` 这类常见词，`layout` 同理；现实中不会有人把页面命名成 `__layout__`，因此可安全默认启用、不需要开关 |

采用 `__layout__` 后只剩一条影响（可接受，但要写进 CHANGELOG）：今天 `__layout__.tsx` 会被当作路径 `/__layout__` 的页面，改后该路由消失。

⚠️ `(group)` 则是另一回事，它是**实打实的 URL 变更**：名为 `(group)` 的目录今天产生字面路径 `/(group)/x`，改为分组后该段消失。现实中几乎不可能有人这么命名，但不能默认「一定没事」，升级说明需要点明。

## `wrap` 与 `__layout__`：差在「该目录的 index 层」

### 先看清 `wrap` 在做什么

`type: 'wrap'` 常被理解成「能包裹子路由」，但默认的 `single` 同样会生成容器。真正的差别在**配置落在哪一层**（`route-tree.ts` 的 `processSingleRoute`）：

|              | `single`（默认）                                                                           | `wrap`                                                               |
| ------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 生成形态     | `{ path: '/user', children: [{ path: '', index: true, loader, element: <PagesUser /> }] }` | `{ path: '/user', element: <PagesUser />, loader, children: [...] }` |
| 配置归属     | 下推到 index 子路由                                                                        | 留在容器路由自身                                                     |
| 语义         | loader / action 只在**精确匹配 `/user`** 时触发                                            | loader / action / 守卫 / 错误边界**覆盖整棵子树**                    |
| index 子路由 | **存在**                                                                                   | **消失**                                                             |

前三行是 `wrap` 的设计意图 —— 把数据加载与守卫的作用域提到整棵子树，这本身完全成立。问题出在第四行：它是 `wrap` 的结构性代价，也是 `__layout__` 真正值得引入的理由。

### `wrap` 缺的那一层

`wrap` 的容器由该目录的页面组件兼任，父节点的 `element` 被页面占据，于是该目录的配置**整份上提到父节点** —— `{ path: '', index: true, ... }` 这一层不再生成，「精确匹配该路径时生效的那份配置」因此失去载体：

- 页面自身的 loader 被迫升格为子树级 loader，`/user/*` 下所有子路由都会跟着跑一遍
- `index: true` 这个字段本身无处可写
- 外壳与页面被绑成同一个组件，拆不开

### `__layout__` 补上这一层

`__layout__` 把容器独立成一个节点，让两层配置各归各位：

```tsx
// user/__layout__.tsx + user/index.tsx + user/settings.tsx
{
  path: 'user',
  element: <UserLayout />,        // ← __layout__.tsx
  ...layoutConfig,                // ← __layout__.config.ts：子树级，/user/* 全跑
  children: [
    { path: '', index: true, element: <PagesUserIndex />, ...indexConfig },  // ← index.tsx / index.config.ts：精确匹配级
    { path: 'settings', element: <PagesUserSettings /> }
  ]
}
```

**布局的 loader / 守卫作用于整棵子树，页面的 loader 只在精确访问 `/user` 时触发** —— `wrap` 只能二选一，`__layout__` 两层都有。这就是「功能不完全相等」的具体所在。

### 迁移对照

```
迁移前
  src/pages/user/index.tsx           # 页面兼外壳，渲染 <Outlet />
  src/pages/user/index.config.ts     # { type: 'wrap', loader, ... }  ← 配置被迫上提为子树级

迁移后
  src/pages/user/__layout__.tsx          # 外壳独立成文件
  src/pages/user/__layout__.config.ts    # 子树级配置写这里（去掉 type 字段）
  src/pages/user/index.tsx               # 页面回归纯页面
  src/pages/user/index.config.ts         # 精确匹配级的页面配置写这里（可选）
```

迁移动作：把外壳组件从 `index.tsx` 移到 `__layout__.tsx`，把原本「因为 `wrap` 而被迫上提」的配置移到 `__layout__.config.ts` 并删掉 `type` 字段；页面自己的配置留在 `index.config.ts`。

这也是 `__layout__.config.ts` **必须存在**的原因 —— 布局层需要一个安放子树级配置的地方。

### 能力对照

| 能力                 | `wrap`                           | `__layout__`                           |
| -------------------- | -------------------------------- | -------------------------------------- |
| 子树级 loader / 守卫 | 支持（配置在父节点）             | 支持（`__layout__.config.ts`）         |
| 精确匹配级的页面配置 | **无载体**（index 层被吞掉）     | `index.config.ts` 落在 index 子路由    |
| 外壳与页面是否可拆   | **不可拆**（同一组件）           | 可拆（`__layout__.tsx` / `index.tsx`） |
| 外壳是否占 URL 段    | **必然占一段**                   | 占段（`user/`）或**不占**（`(user)/`） |
| 无页面文件时的纯外壳 | **做不到**（配置只能挂在页面上） | 可以（只放 `__layout__.tsx`）          |

**`wrap` 的每一项能力 `__layout__` 都能覆盖，且额外补上 index 层、组件拆分、不占段与纯外壳** —— 这是它值得作为替代方案的依据。但要注意：**两者的产物结构并不相同**（`__layout__` 多一层 index 子路由），迁移不是逐字段映射。

### `path` 改名能力照旧保留

`xxx.config.ts` 的 `path` 是**路由改名**字段，不是「额外加一层段」：`a.tsx` 默认得到 `/a`，配置 `path: '/b'` 后该路由变成 `/b`；也支持 `[currentPath]` 占位符（`'[currentPath]/v2'` 把 `/user` 改成 `/user/v2`）。README 已按此文档化。

既然 `__layout__` 只替换 `type`，这个字段必须**原样保留**在 `__layout__.config.ts` 上 —— 否则迁移就不是等价替换，依赖 `path` 改名的 `wrap` 项目会断。

这条链路已经现成，但要看清它的**触发位置**：`replacePaths` 是整条管道的**最后一步**（`react-core/router/autoRouter/getRoutes.ts`、`plugin/core/generator.ts:154`、`vue-core/router/autoRouter/createRoutes.ts` 都是 `replacePaths(formatRoutes(...))` 的形态），排在**建树与重复检测之后**。由此得到三条必须守住的约束：

1. **改名不参与建树**：`buildTreeStructure` 按目录名推导的 path 找父子关系（`route-tree.ts:63`），`replacePath` 只在最后改写节点自身的 path。父子关系建立在**原名**上，改名不会重排树。
2. **子路由自动跟随**：建树后子节点存的是相对段（`route-tree.ts:96` 的 `currentRoute.path = pathParts[pathParts.length - 1]`），父节点改名后子路径自然变成 `/b/...`，无需额外处理 —— 这也解释了为什么 `wrap` 今天能靠 `path` 改名而不碰子路由。
3. **改名引发的冲突检测不到**：重复检测跑在改名之前（`hasDuplicateProperty` 比对的是目录名推导的 path）。若两条路由通过 `path` 改成同一个值，插件不会报错，只能等 React Router / vue-router 在运行时报。这是**既有行为**，0.11.x 不改，但要在 README 点明，避免用户在 `(a)/x` + `(b)/x` + `path` 组合下踩坑。

对**分组目录**的布局要单独说一句：它没有目录名派生的 path，此时配置里的 `path` 等于**显式指定一个 URL 段**（`(user)/__layout__.config.ts` 写 `path: '/user'`，效果等价于 `user/__layout__`）。这是个有用的逃生口；但 `[currentPath]` 占位符在无派生路径时会退化成空串，建议**直接报错**而不是静默拼接。

### 弃用节奏（逐步替换）

- 0.11.x **不动** `type: 'wrap'`：继续可用、不告警、行为不变，老项目零改动
- 同版本 README 把 `wrap` 标注为「不推荐用于新代码」，并附迁移对照表
- `__layout__.config.ts` 里写 `type` 应被忽略或直接报错 —— 「要不要外壳」已由 `__layout__.tsx` 是否存在决定，配置不再表达这件事；也避免用户误以为能 `type: 'single'` 把布局变回普通页面
- **不在 0.11.x 移除 `wrap`**：0.10.0 刚删掉 6 个选项，短期内再删会让人不敢升级。移除时机放到 1.0 之后，按届时的使用情况评估
- 能力对照用**测试**锁死。**不要**断言两者的路由结构相同 —— 它们本来就不该相同（`__layout__` 多一层 index 子路由）。应断言的是：布局配置落在容器节点、页面配置落在 index 子路由、外壳与页面分属两个组件，且 `wrap` 的五项能力在 `__layout__` 下都有对应产物

## 语法约定（提案）

```
src/pages/
├── __root__.tsx                  # 全局根布局（现有能力，不变）
├── (marketing)/                  # 分组目录：不占 URL 段
│   ├── __layout__.tsx            # 组合用法：不占 URL 段的布局
│   ├── pricing.tsx               # → /pricing
│   └── (legal)/                  # 嵌套分组
│       ├── __layout__.tsx        # 内层布局，嵌在外层布局里
│       └── terms.tsx             # → /terms
├── user/                         # 普通目录：占 URL 段
│   ├── __layout__.tsx            # 布局路由，path = /user
│   ├── __layout__.config.ts      # 子树级 loader / 守卫 / handle
│   ├── index.tsx                 # → /user（可选；有它才会生成 index 子路由）
│   ├── index.config.ts           # 仅精确匹配 /user 时生效的配置（可选）
│   └── settings.tsx              # → /user/settings
└── 404.tsx
```

React 生成的树形：

```tsx
children: [
  // 普通目录的布局：自带 URL 段
  {
    path: 'user',
    element: <UserLayout />,
    loader: userLoader,
    children: [
      { index: true, element: <UserIndex />, ...indexConfig },   // 页面自身配置落在这一层
      { path: 'settings', ... }
    ]
  },

  // 分组目录的布局：不占 URL 段
  {
    // 无 path → React Router 的 pathless layout route
    element: <MarketingLayout />,
    children: [
      { path: 'pricing', ... },
      {
        element: <LegalLayout />,        // 嵌套分组
        children: [{ path: 'terms', ... }]
      }
    ]
  }
]
```

Vue 侧：**不占段**的布局对应 `{ path: '', component: MarketingLayout, children: [...] }`（子路由 path 需为相对路径，现有 root children 的处理逻辑——404 子路由去掉前导斜杠——可复用）；**占段**的布局是 `{ path: 'user', component: UserLayout, children: [{ path: '', component: UserIndex }, ...] }` —— 注意 vue-router 没有 `index` 概念，精确匹配 `/user` 靠的是空 `path` 的默认子路由，**index 层的保留在 Vue 侧是另一种写法**。两者都**必须实机跑通 vue-test** 再定稿。

## 与现有能力的边界

| 能力           | URL 段                             | 数量限制         | 作用范围                              | 备注                         |
| -------------- | ---------------------------------- | ---------------- | ------------------------------------- | ---------------------------- |
| `__root__`     | 无                                 | 全局唯一         | 所有路由                              | 现有                         |
| `type: 'wrap'` | **有**                             | 不限             | 自身子路由，**吞掉该目录的 index 层** | 现有，拟由 `__layout__` 替代 |
| `(group)`      | 无                                 | 不限、可嵌套     | 组内路由                              | 新增                         |
| `__layout__`   | **继承所在目录**（分组目录下则无） | 每个目录至多一个 | 所在目录的子路由，**保留 index 层**   | 新增，支持配置文件           |

## 实现要点（对应现有代码）

- **路径剥离**：`route-paths.ts` 的 `getRawPathFromConfig` 剥掉 `pagesDir` 前缀后，需过滤掉 `(...)` 目录段（`/order/(detail)/x` → `/order/x`）。顺手一起修掉 `plugin-optimization.md` P1-6 的目录名互为前缀问题，改走 `path.relative`。
- **分组链解析**：从原始路径中识别 `(name)` 段，产出「分组链」挂在路由对象上（如 `groupChain: string[]`）。布局文件本身不产生分组段，只继承所在目录的分组链。
- **布局识别与配置配对**（替代 `wrap` 的关键）：
  - 把 `__layout__` 当作特殊页面参与扫描（沿用现有判定：React 看默认导出，Vue 看 `.vue` / 嵌套 `index.vue`），但**不生成自己的路由条目**，而转为所在目录的容器节点
  - 配置文件走现有配对机制自动生效：`__layout__.config.ts` ↔ `__layout__.tsx`（`__layout__` 是非 index 文件名，`formatPageModule` / `getCompPathFromConfig` 的同名配对天然可用）
  - **产物构造：不要映射到 `wrap` 分支。** `wrap` 分支会把页面的 `extraProps` 整份上提到父节点 —— 那正是 index 层消失的原因。正确做法是**走 `single` 逻辑生成（页面配置照常下推成 index 子路由），再给父节点补上布局的 `element` 与布局配置**。这是与 `wrap` 最本质的实现差异，也是本功能全部价值的来源
  - 两层配置的归属必须分死：`__layout__.config.ts` 的字段（子树级）落在**容器节点**，`xxx.config.ts` 的字段（精确匹配级）沿 `single` 落在 **index 子路由**。两者可以同时存在、互不覆盖
  - 布局组件需进入 `generateReactImportList` / `generateReactComponentList` 的 import 生成范围（否则生成的 JSX 会引用未导入的组件）；它不在 `cachedRoutes` 的常规路径里，需要单独通道
- **`path` 改名复用（无需新代码）**：`createBaseRoutes` 已把配置里的 `path` 抽成 `replacePath`（`routes-builder.ts:132` 的 `const { path: replacePath, ...rest } = page`），由 `replacePaths`（`route-transforms.ts`）在管道末段应用。布局节点只需照常带上 `replacePath` 即可，`[currentPath]` 占位符一并继承。注意别在布局分支里把 `path` 下推成 index 子路由 —— 改名必须落在容器节点自身，否则子路由的相对路径拼接会错。
- **建树**：`route-tree.ts` 的 `buildTreeStructure` 按 `path.split('/')` 找父路由，而分组节点没有 `path`、进不了 path 索引：
  - A：建树时用「虚拟 path」（`/(marketing)/pricing`）参与索引，输出阶段由 `processSingleRoute` 剥掉 `(...)` 段
  - B：先按分组链预分组，每组内部走现有建树逻辑，最后把布局节点插到组根
  - **倾向 A**，改动集中在建树/输出两处。两个易踩点：① 分组没有页面文件、不会自然出现在扁平数组里，必须**额外合成**分组节点，否则 `routeMap.get('/(marketing)')` 取不到父节点、子路由会被误挂到顶层；② `hasDuplicateProperty(routes, 'path')` 若比对虚拟 path，会**漏掉** `(a)/x` 与 `(b)/x` 的冲突 —— 重复检测必须放在剥离分组段之后、用最终 path 做
  - **普通目录（占段）的 `__layout__` 不走虚拟 path** —— 建树沿用现有逻辑，产物是 `single` 形状加上父节点的 `element` 与布局配置，改动面小 —— 建议**先只做这一半**：它就能支撑 `wrap` 迁移，风险最小；分组那一半随后加
- **`routes-builder.ts`**：`normalizePath` / `replaceBracketsWithColon` 之后新增分组段过滤；`isRoot` 判定不受影响。
- **模板与类型**：`templates.ts` / `src/virtual.d.ts` 若需新增字段需同步；`preview.ts` 的 `log: 'tree'` 输出要能显示布局与分组节点。
- **HMR**：目录新增/删除/重命名走现有 `hotUpdate` 增量路径；`configImportOwners` 按文件记录，不受目录重命名影响。
- **校验与报错**（给出可读信息）：
  - 同一目录出现多个布局文件（如 `__layout__.tsx` 与 `__layout__.vue` 并存）
  - 布局配置文件里出现 `type` 字段 → 忽略或报错（「要不要外壳」已由 `__layout__.tsx` 是否存在决定，配置不再表达这件事）
  - **分组布局**的配置文件里出现 `[currentPath]` 占位符 → 报错（无目录名派生的 path，占位符会退化成空串）
  - **顶层 `pagesDir` 根目录出现 `__layout__`** → 与 `__root__` 职责重叠，建议报错
  - `(order)/x` 与 `order/x` 同时存在 → 最终 path 冲突，生成期就报错，不要把 React Router 的重复 path 错误抛给用户
  - 分组内的 `404` / `notfound` 语义需明确（建议：仅顶层有意义，组内按普通页面处理并告警）
  - `keepRoot: true` 时分组 / 布局与 root 的交互

## 验收标准

- 单测覆盖：分组路径剥离、嵌套分组、分组 + 布局、**普通目录布局（占段）**、**布局 + `path` 改名（含 `[currentPath]`）**、分组 + `type: 'wrap'`、无布局的分组、分组内叶子与深层子路由混合、上述各类冲突报错
- **分层归属测试**（原「金标等价测试」已废弃 —— 两者结构本就不该相同）：断言布局配置落在容器节点、页面配置落在 index 子路由、外壳与页面是两个组件，且 `wrap` 的五项能力在 `__layout__` 下均有对应产物
- fixture：`apps/react-test` 与 `apps/vue-test` 各加一组 `(group)` + 布局示例；建议再各挑一个现有 `wrap` 页面**实迁一次**，作为迁移参考实现
- 现有 32 个测试文件全绿（core 11 / parser 9 / utils 8 / vite-plugin 4），`apps/*` 4 个示例行为不变
- README 中英双语各补一节，`wrap` 段加弃用提示与迁移对照表

## 待决策

已定：

- 命名为 `__layout__`；定位是**目录级布局组件**（对齐 Next.js layout），目录层级即布局嵌套层级
- 布局**不限于**分组目录（这是替代 `wrap` 的前提）
- **替代 `wrap` 的理由是能力缺口而非命名**：`wrap` 会把该目录的 index 层一并吞掉 —— 页面配置失去载体、外壳与页面无法拆开、容器必然占用 URL 段、没有页面文件就无处声明。`__layout__` 补齐这四项。因此两者的产物结构**并不相同**，迁移不是逐字段映射
- **本版本 `__layout__` 只承担 `type: 'wrap'` 一件事** —— 把「要不要外壳」的声明从配置字段改为文件存在性；`xxx.config.ts` 机制保留，`__layout__.config.ts` 照旧存在、字段照旧可用。但它**承担得比 `wrap` 完整**：`wrap` 会吞掉该目录的 index 层，`__layout__` 保留它，因此**不是等价替换**
- **配置文件里的 `path` 保留改名能力**（含 `[currentPath]`），与 `wrap` 完全一致；分组布局下 `path` 转为「显式指定 URL 段」
- **0.11.x 保留 `type: 'wrap'`**：继续可用、不告警、行为不变，只做弃用标注；移除放到 1.0 之后按使用情况评估
- 把 `xxx.config.ts` 的字段内联进 `__layout__` 文件是**未来方向**，本版本不做

仍需决定：

1. **根目录是否允许 `__layout__`**：它与 `__root__` 职责重叠。倾向禁止 + 报错。
2. **是否提供开关**：采用 `__layout__` 后基本不需要。倾向不提供 —— 0.10.0 刚删了 6 个选项，不该再加回来。
3. **`404` 与布局的交互**：顶层 `404` 现在嵌套在 `__root__` 下；若同层还有 `__layout__`，是嵌进布局还是与布局平级？
4. **Vue 空 path 父路由的嵌套表现**：需实机验证后再定稿语法细节。

---

# 0.12.x — 类型安全导航（独立大功能，单独发版）

## 目标

像 TanStack Router 那样，让「已定义的路由」在书写导航时直接出现在补全里，拼错的路径编译期报错。做法是插件在生成路由表的同时产出一份路由类型清单，并对外提供增强版的 `Link` 与 `useNavigate`。

```tsx
import { Link, useNavigate } from '@onoxm/vite-plugin-auto-router/react/navigation'

<Link to="/order/detail">          {/* 补全里能直接看到全部已定义路由 */}
<Link to="/order/detial">          {/* ✗ 编译期报错 */}
<Link to="/order/detail/42">       {/* 动态段由模板字面量类型约束 */}

const navigate = useNavigate()
navigate('/user/profile')          {/* 参数同样收窄 */}
```

定位是**独立大功能**：不进 0.11.x 的 minor，单独发版；与原生 `react-router` API 并存，用户可只迁移部分页面。

## 设计目标

- 新增子入口（名字待定，候选：`./react/navigation`、`./vue/navigation`、`./typed-router`），导出：
  - `Link`：对 react-router `Link` 的薄封装，`to` 收窄为已定义路径联合
  - `useNavigate`：对 react-router `useNavigate` 的薄封装，形参类型同上
  - 可选：`useParams`（按当前路由推导参数类型）、`navigate`（router 实例版）
  - Vue 侧：`useRouter` / `RouterLink` 的增强形态（见下文「Vue 侧差异」）
- 生成产物：一份**按项目生成到磁盘**的类型文件，向包内注册表注入具体路由联合。**不能用虚拟模块承载类型**，原因见「实现要点」首条
- 运行时行为与原生完全一致，仅类型层面收窄；不强制迁移

## 两种方案

|             | 方案 A（低侵入，建议先做）                                             | 方案 B（TanStack 式，改动大）                   |
| ----------- | ---------------------------------------------------------------------- | ----------------------------------------------- |
| `to` 的形态 | 字面路径，动态段用 `${string}` 模板类型                                | `$param` 风格 + 独立的 `params` 属性            |
| 类型产物    | `type RoutePath = '/' \| '/order/list' \| \`/order/detail/${string}\`` | 路由 ID + 参数映射类型联合                      |
| 用户习惯    | 与 react-router 一致                                                   | 需学习新语法                                    |
| 实现成本    | 生成期多产出一份字面量联合即可                                         | 需改生成器产出路由元信息 + 重写 Link props 类型 |

建议 0.12.0 落地方案 A，把方案 B 留作后续可选增强（或作为额外的 `params` 重载并存）。

## 实现要点

- **类型载体（本功能最难的一环）**：`src/virtual.d.ts` 是随包发布的**静态**环境声明，其中 `declare module 'virtual:onoxm-auto-router/react'` 是写死的文本，**不可能包含具体项目的路由联合类型**。所以「虚拟模块顺便导出 `RoutePath`」这条路走不通 —— 具体类型必须来自一份**按项目生成到磁盘的 `.d.ts`**。
  - 这并不违背既有架构：README 的「不写盘」承诺限定于**路由代码**（「路由代码**始终**在内存中提供，不会写入磁盘」），而类型层面插件**本来就在写** `vite-env.d.ts`（`ensure-virtual-types.ts`，不存在时主动创建）。把类型生成挂到同一套注入机制上是既有设计的自然延伸。
  - 推荐用**接口合并**而非裸全局类型，这样用户尚未生成时也不会出现 `Cannot find name`：

    ```ts
    // 包内（静态，随包发布）—— 安全兜底
    export interface RouteRegistry {
      paths: string
    }

    // 项目内（生成到磁盘，由 vite-env.d.ts 引用）—— 自动收窄
    declare module '@onoxm/vite-plugin-auto-router/registry' {
      interface RouteRegistry {
        paths: '/' | '/pricing' | `/order/detail/${string}`
      }
    }
    ```

    增强版 `Link` 的 `to` 取 `RouteRegistry['paths']`：未生成时退化为 `string`（不报错、只是没补全），生成后自动收窄。接口合并让「未生成」与「已生成」两种状态都不需要额外配置。

  - 生成时机与 `ensure-virtual-types.ts` 一致（`configResolved` 内同步写），并需在 README 提示把生成文件纳入版本控制（「首次使用必读」一节已有同类说明可复用）。

- **生成期**：`generator.ts` 在产出 `routes` 的同时产出最终路径列表，交给上一步的 d.ts 生成。这份清单必须是**管道最末端的产物**：已剥掉 `(group)` 段、**已应用 `path` 改名（`replacePath`）**、已去重、已排除 404 通配。复用 0.11.x 定稿后的同一套解析逻辑，**不要另写一份**。
  - ⚠️ **别漏掉 `path` 改名**：改名发生在 `replacePaths`，是整条管道的最后一步。若类型清单取自改名之前的中间结果，`user/index.config.ts` 里写了 `path: '/users/v2'` 的项目，补全里会显示 `/user` 而真实路由是 `/users/v2` —— 类型安全反而**引导用户写错的路径**。类型清单必须与运行时路由同源。
- **封装实现**：运行时子入口是极薄的转发 + 路径拼装工具（`buildPath(to, params)`），不引入额外依赖，也不增加核心包体积（走 `exports` 子路径单独引入）。
- **保留原生 API**：以下形态必须能透传，用泛型 + 重载处理——
  - 外部链接（`https://...`、`tel:` 等）与非路由字符串
  - 对象形式 `{ pathname, search, hash }`
  - `navigate(-1)` 数字参数、`navigate(to, { replace, state })` 选项
  - `<Link relative="path" />` 等剩余 props 原样透传
- **打包**：`vite.config.ts` 多入口新增 `react/navigation`（或 `typed-router`）等；`package.json` 的 `exports` 增加对应子路径与 `types` 条件；`react-router` / `vue-router` 已在 peer 中，但**版本范围要收紧**（类型强耦合，建议限定到实际验证过的 major）。
- **HMR**：路由变化不影响运行时行为，只影响类型文件；需明确「什么时候重新生成」——`configResolved` 只在 dev/build 启动时跑一次，编辑器里新增页面后 `tsc --watch` 未必刷新，否则用户会遇到「路由明明存在却标红」。

## Vue 侧差异

vue-router 的 `RouterLink` 是全局注册组件，无法用「导出替换」的方式增强。可选的落地方向：

- 导出增强 `useRouter`（收窄 `push` / `replace` / `resolve` 的形参类型），并复用与 React 侧同源的注册表类型供用户约束
- 或提供组合式 `useNavigate()` 形态，与 React 侧 API 对齐
- 组件层面通过类型声明增强（`declare module 'vue-router'`）为 `RouterLink` 的 `to` 收窄，但需评估与用户自身模块增强的冲突

这一块需要单独评估，不阻塞 React 侧先发。

## 验收标准

- **类型测试进 CI**：引入类型断言工具（`tsd` / `expect-type` 或 `vue-tsc` 用例），覆盖「合法路径通过 / 非法路径报错 / 动态段参数模板 / 外部链接与对象形式透传」
- 单测覆盖类型清单生成正确性（含分组、动态段、`home` → `/`、404 排除、去重、**`path` 改名后的最终路径**）
- **生成类型不陈旧**：dev 期间新增页面后，编辑器里的补全能在可接受延迟内跟上
- `apps/react-test` 至少一个页面改用增强版 `Link` / `useNavigate` 作为参考实现
- README 中英双语 + 迁移指南（说明可与原生并存、如何逐步迁移）

## 风险与依赖

- **强依赖类型声明链修复**：`plugin-optimization.md` P0-1（dts `include` 漏 `core` / `parser` / `utils`，导致消费端符号退化为 `any`）必须先修，否则类型安全功能在消费端形同虚设。
- **测试成本**：类型测试需要引入新的工具链与断言写法，是本次的主要额外开销。
- **生成类型可能陈旧**：类型文件只在 dev/build 启动时写一次，长驻编辑器 + 文件监听之间的时序需要设计，否则「路由存在却报错」的体感很差。
- **已有同类实现可对比**：React Router 7 的 framework mode 自带 `+types` 代码生成与 `Link to` 补全（Next.js 也有 typed routes）。用户会直接横向比较，文档里需要讲清差异：本方案不要求 framework mode、单插件跨 React/Vue 统一、且可与原生 API 并存。
- **与 React Router 7 类型体系的耦合**：`Link` / `useNavigate` 的类型签名版本间可能变动，peer 范围与升级策略需要明确。

---

# 版本关系与前置项

- 0.11.x 是 0.10.x 的增量，采用 `__layout__` 后**不改变任何现存行为**（`wrap` 原样保留），属向后兼容的 minor。只需在 CHANGELOG 点明两条边角变化：「`__layout__` 从普通页面变为保留名」「`(group)` 目录不再产生字面 URL 段」
- `wrap` 的移除**不在 0.11.x**，放到 1.0 之后按使用情况评估
- 0.12.x 依赖 0.11.x 定稿的最终路径计算逻辑（分组段剥离 + `path` 改名），类型清单必须复用同一套解析，避免两处逻辑漂移
- `path` 改名链路（`replacePath` → `replacePaths`）在两版本间保持不变：0.11.x 让布局复用它，0.12.x 让类型清单读到它的**结果**，两处都不应各自实现一遍改名
- 两项都建议在动工前先完成 `plugin-optimization.md` 中的 **P0-1（类型声明链）** 与 **P0-2（`peerDependencies` 未声明）**
- 0.12.x 是独立大功能，单独发版，不与 0.11.x 合并为一次 minor

# 备忘

- 相关文档：`docs/project-summary.md`（现状摘要）、`docs/plugin-optimization.md`（待修问题清单）
- 新增功能需同步：`src/virtual.d.ts` 类型声明、`templates.ts` 的 `PageConfig`（如涉及）、README 中英双语、`packages/test` 用例、`apps/*` 示例
- 0.12.x 额外需同步：新子入口的 `exports` 与 `types` 条件、生成的注册表类型文件（及其在 `.gitignore` / 版本控制中的定位）、`vite.config.ts` 多入口配置
- `docs/project-summary.md` 已有若干失实之处（测试文件数、`peerDependencies` 声明、HMR 防抖值），建议在本轮动工前先校订，避免后续文档越积越偏
