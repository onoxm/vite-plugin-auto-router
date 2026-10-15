# ono-auto-router 路线图（未来计划）

> 记录已规划、尚未实现的功能。按 minor 版本分组，只写「做什么、为什么、怎么做、验收标准」与待决策项，不写排期。
> 现状基线见 `docs/project-summary.md`；待修问题见 `docs/plugin-optimization.md`。
> 最近更新：2026-10-03

## 基线（v0.10.0）

已经具备的能力，是下面两项计划的起点：

- 约定式路由：`pagesDir` 目录层级直接映射 URL 层级，`[id]` 自动转 `:id`
- 特殊页面：`home` → `/`、`__root__` → 全局根布局、`404` / `notfound` → 通配路由
- 页面级配置：`xxx.config.{ts,tsx,js,jsx}` 的 default export，字段继承自 `RouteObject`（React）/ `RouteRecordRaw`（Vue），另有 `type: 'single' | 'wrap'`
- `type: 'wrap'`：配置（loader / action / 守卫 / 错误边界）留在容器路由自身、**覆盖整棵子树**；默认的 `single` 会把它下推到 index 子路由，只在精确匹配该路径时生效。代价有两项：容器**必然占用一个 URL 段**，且容器由该目录的页面组件兼任 —— 这份配置整份上提到父节点，**`{ path: '', index: true }` 这一层随之不再生成**
- 输出：虚拟模块 `virtual:onoxm-auto-router/{react|vue}`，导出 `routes`（`RouteObject[]` / `RouteRecordRaw[]`）与 `defineConfig`
- HMR 基于 Vite `hotUpdate`，增量重建、零写盘

由此暴露的能力缺口，正是 0.11.x ~ 0.13.x 的目标：

| 缺口                                   | 表现                                                                                                                                                                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 目录层级 == URL 层级，分组能力缺失     | 想把不同业务域放进同一个目录共享布局/权限时，只能在 URL 上硬塞一层                                                                                                                                                                                         |
| 布局只能靠 `__root__` 或 `wrap` 父路由 | 前者全局唯一；后者要多占一个 URL 段，并且会把该目录的 **index 层一并吞掉** —— 缺少「不占 URL 段、又不牺牲页面配置的布局」                                                                                                                                  |
| 导航无类型安全                         | `navigate('/order/detial')` 拼错只能运行时暴露、路径参数无约束。Vue 侧 vue-router 有官方的「类型化路由」机制，但缺一个生成 `RouteNamedMap` 的人；React 侧上游则完全没有这条路。两侧的落地方式不同（见 0.12.x），但**承载者都是可选增强包**，主包零新增依赖 |
| 产物完全不可见                         | 「零写盘」意味着路由树、分组剥离、布局嵌套、`path` 改名后的最终路径全都只能靠推断 —— 而 0.11.x 恰好集中改动这些                                                                                                                                            |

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

这条链路已经现成，但要看清它的**触发位置**：`replacePaths` 是整条管道的**最后一步**（`packages/plugin/src/core/generator.ts` 是 `replacePaths(formatRoutes(...))` 的形态；⚠️ 2026-10-03 校订：原文此处另列的 `react-core/router/autoRouter/getRoutes.ts` 与 `vue-core/router/autoRouter/createRoutes.ts` 已随 `react-core` / `vue-core` 两个无插件参考实现包一起被删除，仓库中不再存在），排在**建树与重复检测之后**。由此得到三条必须守住的约束：

1. **改名不参与建树**：`buildTreeStructure` 按目录名推导的 path 找父子关系（`route-tree.ts:63`），`replacePath` 只在最后改写节点自身的 path。父子关系建立在**原名**上，改名不会重排树。
2. **子路由自动跟随**：建树后子节点存的是相对段（`route-tree.ts:96` 的 `currentRoute.path = pathParts[pathParts.length - 1]`），父节点改名后子路径自然变成 `/b/...`，无需额外处理 —— 这也解释了为什么 `wrap` 今天能靠 `path` 改名而不碰子路由。
3. **改名引发的冲突检测不到**：重复检测跑在改名之前（`assertNoDuplicatePaths` 比对的是目录名推导的 path）。若两条路由通过 `path` 改成同一个值，插件不会报错，只能等 React Router / vue-router 在运行时报。这是**既有行为**，0.11.x 不改，但要在 README 点明，避免用户在 `(a)/x` + `(b)/x` + `path` 组合下踩坑。

对**分组目录**的布局要单独说一句：它没有目录名派生的 path，此时配置里的 `path` 等于**显式指定一个 URL 段**（`(user)/__layout__.config.ts` 写 `path: '/user'`，效果等价于 `user/__layout__`）。这是个有用的逃生口；但 `[currentPath]` 占位符在无派生路径时会退化成空串，建议**直接报错**而不是静默拼接。

### 弃用节奏（逐步替换）

- 0.11.x **不动** `type: 'wrap'`：继续可用、不告警、行为不变，老项目零改动
- 同版本 README 把 `wrap` 标注为「不推荐用于新代码」，并附迁移对照表
- `__layout__.config.ts` 里写 `type` 应被忽略或直接报错 —— 「要不要外壳」已由 `__layout__.tsx` 是否存在决定，配置不再表达这件事；也避免用户误以为能 `type: 'single'` 把布局变回普通页面
- **不在 0.11.x 移除 `wrap`**：0.10.0 刚删掉 6 个选项，短期内再删会让人不敢升级。移除时机放到 0.12.0 之后，按届时的使用情况评估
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

- **路径剥离**：`route-paths.ts` 的 `getRawPathFromConfig` 剥掉 `pagesDir` 前缀后，需过滤掉 `(...)` 目录段（`/order/(detail)/x` → `/order/x`）。目录名互为前缀的问题已在 `plugin-optimization.md` **P1-7** 修复（`route-paths.ts` 改按路径段边界剥离），此处无需再改。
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
  - **倾向 A**，改动集中在建树/输出两处。两个易踩点：① 分组没有页面文件、不会自然出现在扁平数组里，必须**额外合成**分组节点，否则 `routeMap.get('/(marketing)')` 取不到父节点、子路由会被误挂到顶层；② `assertNoDuplicatePaths` 若比对虚拟 path，会**漏掉** `(a)/x` 与 `(b)/x` 的冲突 —— 重复检测必须放在剥离分组段之后、用最终 path 做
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

### 顺带事项：归一「路由树序列化」（**已完成，2026-10-15**）

`core/preview.ts` 的 `log: 'tree' | 'json'` 与 `E:\desktop\devServer\` 的 `transform.ts` **各自实现了一份路由树序列化**，且有三个同名同责函数（`isIndexRoute` / `resolveComponentName` / `countRoutes`）。

本版本正在改路径解析（分组段剥离、布局节点合成、`path` 改名），两份实现必然漂移。建议在本版本内顺手归一：把序列化提取成共享模块，合并数据结构（`ExplorerData` 基本是 `RoutesJsonOutput` 的超集），让终端输出与浏览器端点吃同一份结果。

改动量很小（合并结构 + 删掉重复函数），但它是 0.13.x 能低成本接入的前提 —— 否则届时要先重新对齐一批已变动过的内部 API。详见本文末 0.13.x 一节。

**落地结果（2026-10-15）**：序列化归一到新模块 `core/route-snapshot.ts`，成为 `countRoutes` / `isIndexRoute` / `resolveComponentName` 与「快照构建 `buildRouteSnapshot` + json 投影 `toRoutesJson`」的**唯一实现点**；`preview.ts` 的 tree 与 json 改为消费**同一份快照**（json 先投影成契约子集，输出**逐字节不变**）。**跨版本数据出口一并改造完**：`generateRoutes` / `generateRoutesTemplate` 现回传 `GenerateRoutesOutput`（`code` / `routes` / `config` / `cachedRoutes` / `cachedConfigImports` / `cachedConfigs`），0.12.x 的 `preset` 与 0.13.x 的浏览器快照共用同一出口。`ExplorerData` 的超集字段（`virtualCode`、每节点 `sourcePreview` / `pageConfig` / `depth` / `isRoot`）待到 0.13.x 落地时在 `RouteSnapshot` 上扩展即可 —— 数据层已就位，无需再对齐内部 API。记录见 `plugin-optimization.md` 的 **P9**。

### 产物形态收尾：叶子页面不再多套 index 子路由外壳（**已完成，2026-10-16**）

`processSingleRoute`（`packages/plugin/src/core/route-tree.ts`）过去**无条件**把每个带配置的页面节点拆成「节点外壳 + index 子路由」，于是没有子路由的页面也生成 `{ path: '/about', children: [{ path: '', index: true, element }] }`。这层外壳在产物里是**永久**的 —— 拆完之后外壳节点已不再持有组件，`removeEmptyChildren` 判定「无组件且 children 非空」正是它要保留的形状，不会把它折回去 —— 纯属多一层嵌套。

现改为**只在节点确有子路由时才拆**（`children?.length`）：叶子页面直接把页面配置留在节点自身（`{ path: '/about', element }`，Vue 为 `{ path: '/about', component }`），有真子节点的节点产物**逐字节不变**。这一步之所以能删掉，是因为三条依赖都不靠它：`applyLayouts` 跑在拆分**之前**的扁平阶段、直接从节点读 `componentKey` 塞进容器 index 子路由；`buildTreeStructure` 只按 `path` 前缀挂载、只看父节点是否存在；`wrapGroupLayouts` / `hoistIntoGroup` 只搬位置、从不加子节点。（`handleRootRoute` 里的首页本就写成内联形态 `{ ...homeRoute, index: true }`，从不走拆分 —— 改动后内部才自洽。）

**验收**：① 三场景（叶子 / 有真子节点 / 不占段分组容器成员）× React、Vue 两侧各有产物断言（`routes.test.ts` 新增「路由产物形态」一节）；② 新增**建树阶段不变式**跨夹具校验 —— 带组件字段且 `children` 非空的节点，除 `isLayout` / `type: 'wrap'` / `isRoot` 三类豁免外**必须**含 index 子节点。该不变式必须钉在 `processSingleRoute` 的产物上，不能钉在最终产物：`isLayout` / `type` 在下发模板前就被剥掉，届时无法区分「该拆没拆」与「本就是豁免形状」。漏拆是**静默**失败 —— 页面会被当布局渲染在子路由前缀上（Vue 侧还要求页面自带 `<router-view/>`），不会报错。另配一条对照用例：手动摘掉豁免标记后识别器立刻判违规，证明断言有判别力。

**记录**：`docs/plugin-optimization.md` 的 **P10**。

## 验收标准

- 单测覆盖：分组路径剥离、嵌套分组、分组 + 布局、**普通目录布局（占段）**、**布局 + `path` 改名（含 `[currentPath]`）**、分组 + `type: 'wrap'`、无布局的分组、分组内叶子与深层子路由混合、上述各类冲突报错
- **分层归属测试**（原「金标等价测试」已废弃 —— 两者结构本就不该相同）：断言布局配置落在容器节点、页面配置落在 index 子路由（**叶子页面则落在节点自身**）、外壳与页面是两个组件，且 `wrap` 的五项能力在 `__layout__` 下均有对应产物
- fixture：`apps/react-test` 与 `apps/vue-test` 各加一组 `(group)` + 布局示例；建议再各挑一个现有 `wrap` 页面**实迁一次**，作为迁移参考实现
- 现有 44 个测试文件全绿（core 15 / parser 10 / utils 13 / vite-plugin 5 / scripts 1），`apps/*` 4 个示例行为不变
- README 中英双语各补一节，`wrap` 段加弃用提示与迁移对照表

## 待决策

已定：

- 命名为 `__layout__`；定位是**目录级布局组件**（对齐 Next.js layout），目录层级即布局嵌套层级
- 布局**不限于**分组目录（这是替代 `wrap` 的前提）
- **替代 `wrap` 的理由是能力缺口而非命名**：`wrap` 会把该目录的 index 层一并吞掉 —— 页面配置失去载体、外壳与页面无法拆开、容器必然占用 URL 段、没有页面文件就无处声明。`__layout__` 补齐这四项。因此两者的产物结构**并不相同**，迁移不是逐字段映射
- **本版本 `__layout__` 只承担 `type: 'wrap'` 一件事** —— 把「要不要外壳」的声明从配置字段改为文件存在性；`xxx.config.ts` 机制保留，`__layout__.config.ts` 照旧存在、字段照旧可用。但它**承担得比 `wrap` 完整**：`wrap` 会吞掉该目录的 index 层，`__layout__` 保留它，因此**不是等价替换**
- **配置文件里的 `path` 保留改名能力**（含 `[currentPath]`），与 `wrap` 完全一致；分组布局下 `path` 转为「显式指定 URL 段」
- **0.11.x 保留 `type: 'wrap'`**：继续可用、不告警、行为不变，只做弃用标注；移除放到 0.12.0 之后按使用情况评估
- 把 `xxx.config.ts` 的字段内联进 `__layout__` 文件是**未来方向**，本版本不做

仍需决定：

1. **根目录是否允许 `__layout__`**：它与 `__root__` 职责重叠。倾向禁止 + 报错。
2. **是否提供开关**：采用 `__layout__` 后基本不需要。倾向不提供 —— 0.10.0 刚删了 6 个选项，不该再加回来。
3. **`404` 与布局的交互**：顶层 `404` 现在嵌套在 `__root__` 下；若同层还有 `__layout__`，是嵌进布局还是与布局平级？
4. **Vue 空 path 父路由的嵌套表现**：需实机验证后再定稿语法细节。

---

# 0.12.x — 类型安全导航（独立大功能，单独发版）

## 目标

让「已定义的路由」在书写导航时直接出现在补全里，拼错的**路径**与**参数名**都编译期报错。

**目标形态对齐 vue-router 的 `RouteLocationRaw`** —— 不是发明一套新写法，而是采用 vue-router 既有的那个联合：字符串、路径对象、命名对象三种形态并存，两种对象形态都带 `params` / `query` / `hash`。

```ts
type RouteLocationRaw =
  | string // ① 字符串形态
  | { path: string; params?; query?; hash? } // ② 路径对象
  | { name: string; params?; query?; hash? } // ③ 命名对象（name 取值规则见「`to` 的三种形态」）
```

```tsx
import { Link, useNavigate } from '@onoxm/auto-router-preset-react'

// ① 字符串形态：补全里能直接看到全部已定义路由
<Link to="/order/list" />
<Link to="/order/detial" /> {/* ✗ 路径拼错，编译期报错 */}
<Link to="/order/detail/42" /> {/* 动态段由模板字面量类型约束 */}

// ② 路径对象：path 有补全，params 的键由 path 推导 —— 参数级校验
<Link to={{ path: '/order/detail/[id]', params: { id: '42' } }} />
<Link to={{ path: '/order/detail/[id]', params: { idd: '42' } }} /> {/* ✗ 参数名错 */}
<Link to={{ path: '/order/detail/[id]' }} /> {/* ✗ 缺必需参数 */}

const navigate = useNavigate()
navigate('/user/profile')
navigate({ path: '/user/[id]', params: { id } })
navigate(-1) {/* 数字重载保留 */}
```

定位是**独立大功能**：不进 0.11.x 的 minor，单独发版。与原生 API 并存 —— 原生字符串与 `{ pathname, search, hash }` 一律照旧透传，用户可只迁移部分页面，且「只加类型、不改写法」这条底线不变（TanStack 的 `$param` + 独立 `params` 仍是已排除路线）。

## 设计目标

核心是**一份元信息、两侧不同落地** —— 两侧的 `to` 形态完全一致，但实现代价极不对称，根因在上游：

|                | Vue 侧                                                                                    | React 侧                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 上游有无增强点 | **有** —— `TypesConfig.RouteNamedMap`（`RouteMap` 由它推导，进而决定 `RouteLocationRaw`） | **无** —— `To` 是 type alias（`string \| Partial<Path>`），类型别名不参与接口合并                     |
| 落地方式       | **生成一份 `.d.ts` 做模块增强**，原生 `RouterLink` / `useRouter` **自动**收窄             | 必须**自带封装** `Link` / `useNavigate`，自己声明 `to` 的类型                                         |
| 需要运行时逻辑 | **不需要** —— vue-router 原生就吃这三种形态                                               | **需要** —— vue-router 式对象形态（`{ path, params }`）不是 react-router 的原生形态，得先解析成字符串 |
| 需要新增入口   | **不需要运行时入口**（但需要一个可选增强包来产类型声明）                                  | 需要（`@onoxm/auto-router-preset-react`；主包只多一个类型出口）                                       |

因此：

- **Vue 侧**：产出 `RouteNamedMap` 声明，对接 vue-router 官方的实验性「类型化路由」。用户继续 `import { RouterLink } from 'vue-router'`，三形态与补全自动到位。详见「Vue 侧差异」
- **React 侧**：由**可选增强包 `@onoxm/auto-router-preset-react`** 导出（**不是主包新增 `exports` 子路径，也不是把组件放进主包**）：
  - `Link`：`to` 收窄为三形态联合；运行时把对象形态经 `resolveTarget` 编译成字符串后交给 react-router 原组件
  - `useNavigate`：同上，并保留 `(delta: number)` 重载
  - 可选：`useParams`（按当前路由推导参数类型）
- **共同产物**：**按项目生成到磁盘的两份文件**，内容同源（都是「路由元信息」：最终路径模式 + 参数映射 + 路由名），但形态不同、消费方不同：
  - `.onoxm/routes.d.ts` —— **类型**，只给 TS 看，经 `vite-env.d.ts` 的 `/// <reference path>` 引入
  - `.onoxm/routes.meta.js` —— **运行时数据**，供增强包的 `resolveTarget` 解析对象形态
  - **两份都不能用虚拟模块承载**，原因见「实现要点」首条与「运行时数据也要一条通道」
- **承载者：主包 + 两个可选增强包**（本节最靠前的结构决定，其余各条都建立在它之上）：
  - `@onoxm/auto-router-preset-react` —— 导出 `preset()` 与增强版 `Link` / `useNavigate`；运行时**真的要** `import react-router`
  - `@onoxm/auto-router-preset-vue` —— 只导出 `preset()`；**无运行时代码、无消费者入口**，产物只有 `.d.ts`
  - 主包（`@onoxm/vite-plugin-auto-router`）只多一个**类型专属**子路径 `./preset` 用来导出契约类型，**零新增运行时依赖、不认识增强包**。⚠️ 该出口本身是**暂住的**：契约形状可能随 1.0 前的包拆分迁移，不要在 README 里当作稳定公开 API
  - **依赖方向是反的**：增强包 `import type` 主包契约，主包对增强包零引用。因此「主包硬依赖子包」那条排除理由**不适用**，详见「发布形态」节的新增小节
  - **为什么不做成主包子路径**：增强包必须写 `import { Link } from 'react-router'` 的真实代码，而主包全仓对 `react-router` **只有 `import type` 与生成字符串**（`src/virtual.d.ts`、`core/templates.ts` 的 `routeTypeSource`）。所以主包能一份 JS 共用 `.`/`./react`/`./vue`，增强包不能 —— 合并成一个包会让**每个 Vue 用户的依赖树上出现「未满足的可选 peer」**
- **触发方式**：`preset` 由用户显式传给主插件，**不传就不生成任何类型产物**。这比「无条件在 `configResolved` 里写盘」干净 —— 不需要类型增强的项目不该凭空长出 `.onoxm/`
- **为什么 React 侧必须是独立入口、不能进主包根入口**：它在运行时要 `import react-router`，而后者在主包是**可选 `peerDependencies`**。静态重导出不可条件化，一旦放进 `.` 或 `./react`，没装 react-router 的使用者会在加载该入口时直接崩 —— 与 UnoCSS 把可选 peer 藏在 `unocss/astro` 子路径后面是同一个机制，详见「发布形态」节。**本版本把这个机制再推进一层：可选 peer 藏在独立包后面，而不是独立子路径后面**

## `to` 的三种形态与类型安全的分层

三形态的**补全来源是同一份类型产物**（路由元信息），所以「两种形态都有提示」并不意味着成本翻倍。

| 形态       | 写法                                                  | 能得到什么                                        | 参数级安全                |
| ---------- | ----------------------------------------------------- | ------------------------------------------------- | ------------------------- |
| ① 字符串   | `to="/order/detail/42"`                               | 路径补全 + 动态段用 `` `${string}` `` 模板约束    | ✗ 只能到「前缀对 + 有值」 |
| ② 路径对象 | `to={{ path: '/order/detail/[id]', params: { id } }}` | `path` 补全 + `params` 的**键与类型由 path 推导** | **✓**                     |
| ③ 命名对象 | `to={{ name: '…', params: { id } }}`                  | 同上，且与 `path` 改名解耦                        | **✓**                     |

**为什么必须有两种对象形态**：字符串形态下「参数级类型安全」有硬上限 —— 动态段只能靠模板字面量约束到 `` `/order/detail/${string}` ``，而大多数路由的参数没有固定取值域，给不出真实约束。要参数级收窄，就必须有一个能**单独承载 `params` 的结构** —— 这正是 vue-router 为什么把对象形态与 `params` 一起设计。

**字符串形态也不必消灭**：它最省事，也是既有习惯。两者并存，用户按需在「便捷」与「严格」之间选，**都不改原生用法**。

### ③ 命名形态的前提：本插件现在没有「路由名」

vue-router 的命名形态依赖 `RouteNamedMap` 的 key（即路由名），而本插件生成的路由对象**只有 `path` 与组件，没有 name / id**（已核实 `core/` 下的生成逻辑）。所以命名形态需要先定义**路由名的生成规则**：

- **A. 直接用最终路径当 name**（`{ name: '/order/detail/[id]' }`）—— unplugin-vue-router 就是这么做的；不引入新概念，`RouteNamedMap` 的 key 与 path 一一对应
- **B. 由路径派生可读名**（`order-detail-id`）—— 更好读，但要引入命名规则与去重冲突处理
- **C. 开放配置覆盖**（页面 `config.ts` 可写 `name`）—— 最灵活，也是对 A / B 的逃生口

**已定：A 起步 + C 作为覆盖；B 不做主规则**（保留为将来可选的 alias）。即：

> **路由名默认 = 该路由的最终路径模式**（`'/order/detail/[id]'`，即 0.11.x 剥掉 `(group)` 段、应用 `path` 改名**之后**的结果）；页面 `config.ts` 可写 `name` 覆盖；两者解析后**重复即生成期报错**，不留到运行时。

⚠️ **一个必须写进 README 的代价**：默认规则下 **name 与路径改名并不解耦** —— `config.ts` 里写 `path: '/users/v2'` 之后 name 也变成 `/users/v2`（因为它就是从最终路径派生的）。要真正解耦必须**显式写 `name`**：此时 `path` 怎么改，`{ name: 'orderDetail' }` 都仍指向同一路由。这是纯路径字符串形态给不了的能力，也是 C 存在的意义 —— 但它是**可选项，不是默认行为**。

命名形态的价值因此要讲准：**不是「A 自带解耦」，而是「显式 name 提供解耦」**。对外表述按这一句，别把解耦写成默认收益。

### 联合越紧，越要留逃生口

`to` 的联合越紧，越会把合法的非路由字符串拒掉：外部链接（`https://...`、`tel:`、`mailto:`）、模板拼接出的路径、来自后端的动态路径。联合里必须保留逃生口，而这会削弱拼写检查的严格度 —— 这个边界要在 0.12.0 定稿时写进 README，见「实现要点 · 保留原生 API」。

> 需要参数级安全、又不想用对象形态的使用者，官方路径是 React Router framework mode 的 `href('/products/:id', { id })`。本功能**不替代也不阻止**它。

## 实现要点

- **类型载体（本功能最难的一环）**：虚拟模块承载不了具体路由类型，必须**按项目生成一份 `.d.ts` 到磁盘**。根因是**插件运行在构建进程里，而 TS 类型检查是另一个进程** —— 前者能算出真实路由（`virtual:` 模块因此可用），后者不执行任何插件代码，只读文件系统与 `tsconfig`。本仓库自己就有这个二分的现成证据：`src/virtual.d.ts` 之所以必须随包发布，正因为连「虚拟模块存在」这件事都要靠静态文本告知 TS；而路由联合是**项目特定**的，静态文本不可能包含它。
  - **不能靠语言服务插件（tsserver plugin）绕过落盘**：它确实能在编辑器里动态注入类型，但 `tsc` / `vue-tsc`（CI 里的类型检查）**不加载语言服务插件**，用户还得额外装包、改 `tsconfig`。落盘是唯一同时覆盖「编辑器补全」与「CI 检查」的载体。
  - **生成件必须是「模块」形态** ⚠️：文件里要有顶层 `import`（vue-router 官方示例首行即 `import type { RouteRecordInfo } from 'vue-router'`）或一句 `export {}`。若生成的是无 `import` / `export` 的脚本，`declare module 'vue-router'` 会退化成**环境模块声明**而不是**模块增强** —— 整个 vue-router 的类型会被这份声明**遮蔽**，症状是「所有 vue-router 类型凭空消失」。这是本功能最容易踩、也最难诊断的坑，生成器要显式保证。
  - 这并不违背既有架构：README 的「不写盘」承诺限定于**路由代码**（「路由代码**始终**在内存中提供，不会写入磁盘」），而类型层面插件**本来就在写** `vite-env.d.ts`（`ensure-virtual-types.ts`，不存在时主动创建）。类型生成复用同一套注入机制，但**由 `preset` 是否传入决定跑不跑** —— 不是无条件执行。
  - **Vue 侧不需要自建注册表** —— vue-router 已经提供增强点，生成件直接写 `declare module 'vue-router' { interface TypesConfig { RouteNamedMap: ... } }`（官方文档化的写法，见「Vue 侧差异」）。**两侧方案不对称的根源就在这里**，也是 Vue 侧几乎零成本的原因。
  - **React 侧没有这类增强点**（`To` 是 type alias），因此自建一个可合并的注册表接口，保证「尚未生成」时也不会 `Cannot find name`：

    ```ts
    // 增强包内（静态，随包发布）—— 安全兜底，与增强版 Link 同包
    export interface RouteRegistry {
      paths: string
      patterns: Record<string, Record<string, string>>
      names: string
    }

    // 项目内（生成到磁盘，由 vite-env.d.ts 引用）—— 自动收窄
    declare module '@onoxm/auto-router-preset-react' {
      interface RouteRegistry {
        paths: '/' | '/pricing' | `/order/detail/${string}`
        patterns: { '/order/detail/[id]': { id: string } }
        names: '/' | '/pricing' | '/order/detail/[id]'
      }
    }
    ```

    增强版 `Link` 的 `to` 取 `RouteRegistry`：未生成时退化为宽类型（不报错、只是没补全），生成后自动收窄。接口合并让「未生成」与「已生成」两种状态都不需要额外配置。

    兜底接口放在增强包里（**不在主包**）：主包不认识增强包，自然也不该替它提供兜底类型；而增强版 `Link` 需要「未生成时也不报错」，所以兜底必须与 `Link` 同包。

  - 生成时机**由 `preset` 是否传入决定**（在 `configResolved` 内同步写），不传就完全不产生 `.onoxm/`；并需在 README 提示把生成文件纳入版本控制（「首次使用必读」一节已有同类说明可复用）。
  - **引用方式别依赖 `tsconfig.include`**：靠 `include` 扫到生成目录，等于重演 P0-1 的类型链断裂（漏一个目录就静默失效）。改走 `vite-env.d.ts` 里加一行 `/// <reference path="..." />` —— 该文件一定在项目 `include` 范围内，且这条通道 `ensure-virtual-types.ts` 已经在用。

- **生成期**：`generator.ts` 在产出 `routes` 的同时产出**路由元信息**，交给类型文件生成。三形态都靠它，内容有三份：
  - `paths`：最终路径联合（含动态段的模板字面量形式），供字符串形态与对象形态的 `path` 补全
  - `patterns`：**路径模式 → 参数映射**（`{ '/order/detail/[id]': { id: string } }`），对象形态的 `params` 校验靠它 —— 这是「参数级安全」的全部来源
  - `names`：路由名（取值规则见「命名形态」），供 Vue 的 `RouteNamedMap` key 与 React 的 `{ name }` 形态
  - ⚠️ **这份元信息必须是管道最末端的产物**：已剥掉 `(group)` 段、**已应用 `path` 改名（`replacePath`）**、已去重、已排除 404 通配。若取自改名之前的中间结果，`user/index.config.ts` 里写了 `path: '/users/v2'` 的项目，补全里会显示 `/user` 而真实路由是 `/users/v2` —— 类型安全反而**引导用户写错的路径**。类型清单必须与运行时路由同源，并复用 0.11.x 定稿后的同一套解析逻辑，**不要另写一份**。
  - ⚠️ **路径模式的语法要选一种并对齐**：插件对外是 `[id]`（`replaceBracketsWithColon` 转成 react-router 的 `:id`），vue-router 内部用 `:id`。建议**对外一律 `[id]`**（与目录名、README 一致），生成给 vue-router 的 `RouteRecordInfo.path` 时再转 `:id`，避免用户看到两套语法。
- **为什么 React 侧必须自带封装（不能用模块增强替代）**：曾考虑「不导出新组件，直接 `declare module 'react-router'` 给 `to` 收窄」，核实 react-router 7.18.2 后**不可行** —— 与 Vue 侧刚好相反（vue-router 留了 `TypesConfig` 这个空 interface 作增强点）：
  - `To` 是 **type alias**（`type To = string | Partial<Path>`）—— **类型别名不参与接口合并**，所以 `to` 的字符串分支根本收不窄
  - `Path.pathname` 虽是 interface 属性，但同名不同类型的合并会直接报错
  - `NavigateFunction` 是 interface，且官方**文档化了增强用法**（`useNavigate` 的 JSDoc 里有示例），但那是为了改**返回类型**（`void` 与 `Promise<void>` 的取舍）；接口合并的语义是**追加重载**，新增的 `(to: RoutePath, ...)` 会排在原有 `(to: To, ...)` 之后，而后者接受任意字符串 —— 结论仍是收不窄
  - 所以**增强版 `Link` / `useNavigate` 是必需的，不是可选糖**：只有自己声明 `to` 的类型才可能收窄。**这条不对称由上游设计决定，不是本插件的取舍** —— 对接 react-router 时不能假设它像 vue-router 一样可增强
- **封装实现（React 侧）**：类型层收窄 + 一层薄运行时的 `resolveTarget(to)`：
  - 字符串与原生 `{ pathname, search, hash }` —— **原样透传**，零转换
  - 插件式对象（`{ path, params }` / `{ name, params }`）—— 先解析成字符串再交给 react-router：按 `patterns` 把 `[id]` 段替换为 `params` 值（需 URL 编码），再拼 `query` / `hash`；`{ name }` 形态则经 `names → path` 映射找到模式后同样解析
  - 这**推翻**了本方案早期的「不需要 `buildPath`」判断 —— 那是「只做字符串形态」时的结论；一旦接受对象形态，就必然有一层解析。好在这层逻辑只活在增强包里（按需加载），且可复用主包 `core/route-paths.ts` 的既有路径处理工具，不引入新依赖
  - ⚠️ **解析器必须与生成期共用同一份 `patterns`**，否则会出现「类型说合法、运行时拼错」—— 这是本功能最隐蔽的失败模式（编译期通过、运行时 404）
- **保留原生 API（这不是「顺手做」的兼容项，而是收窄正确性的前提）**：以下形态必须能透传，用泛型 + 重载处理——
  - 外部链接（`https://...`、`tel:` 等）与非路由字符串 —— 联合类型里必须留逃生口，否则「用法不变」这句话就不成立；但逃生口也会削弱拼写检查的严格度，这个边界要在 0.12.0 定稿时写进 README
  - 原生对象形式 `{ pathname, search, hash }` —— `to` 的原始类型是 `string | Partial<Path>`，**只收窄字符串会让原生对象形式失去检查甚至报错**；插件式对象与它是并列的两个分支，必须共存（字段名不同，`pathname` 与 `path` 不冲突）
  - `navigate(-1)` 数字参数、`navigate(to, { replace, state })` 选项 —— `NavigateFunction` 是**带重载的函数**（`(to: To, options?: NavigateOptions)` 与 `(delta: number)`，已核实），重写签名时漏掉数字重载会让 `navigate(-1)` 直接断
  - `<Link relative="path" />`、`replace` / `state` / `preventScrollReset` 等剩余 props 原样透传
- **运行时数据也要一条通道（别只想到类型）**：`resolveTarget` 在**运行时**需要真实的 `patterns` / `names` 数据，而 `.d.ts` 只给 TS 看。所以生成物有两份形态且必须同源：**类型**走 `.onoxm/*.d.ts`（`RouteRegistry` 接口），**运行时数据**走 `.onoxm/*.meta.js`，由增强包静态 `import`。⚠️ **不要走虚拟模块**：虚拟模块只在 dev 存在，`vite build` 之后增强包的 import 会解析不到；而磁盘文件是稳定契约，也顺带让增强包保持预构建、不必为每个用户重编译。若两者不同源，就是下一条失败模式的另一种触发方式。
- **打包**：主包 `exports` **只增加一个类型专属子路径** `./preset`（`types` 条件 + 无 JS）；React 增强包 `@onoxm/auto-router-preset-react` 自己出 `exports`、自己声明 `react-router` 为 peer；Vue 增强包同理只需 `vue-router`（**不要照搬主包的 peer 列表** —— 这是本方案最容易被复制粘贴搞反的地方）；`vite.config.ts` 无需新增多入口。**版本强耦合在增强包与主包之间**，不是主包与框架之间：增强包的 `peerDependencies` 建议把主包锁到同 minor（`~0.12.0`），因为它消费的是主包的元信息形状。
- **HMR**：路由变化不影响运行时行为，只影响类型与元信息文件；需明确「什么时候重新生成」——`configResolved` 只在 dev/build 启动时跑一次，编辑器里新增页面后 `tsc --watch` 未必刷新，否则用户会遇到「路由明明存在却标红」。

## `preset` 契约（2026-10-03 定稿）

这一节定的是**主包与增强包之间过界的数据形状** —— 三个包唯一的共享面。原则：**主包只递数据、只写文件，其余全部由增强包决定**。名字与形状均已定；⚠️ 唯一带「暂住」性质的是主包这个 `./preset` 出口本身（见「设计目标 · 承载者」），将来可升为独立契约包。

### 主包 `./preset` 子路径导出的内容（仅类型，无 JS）

```ts
// ① 元信息 —— 管道最末端的产物
export interface RouteMeta {
  /** 最终路径联合：字面量 + 动态段的模板字面量形式，供字符串形态与 `to.path` 补全 */
  paths: string
  /** 路径模式 → 参数映射；键用对外语法 `[id]`。参数级安全的唯一来源 */
  patterns: Record<string, Record<string, string>>
  /** 路由名联合：默认取最终路径模式，`config.ts` 显式 `name` 覆盖（见「命名形态」） */
  names: string
}

// ② 生成期交出去的东西
export interface PresetEmitContext {
  projectRoot: string
  /** 生成件落盘目录（绝对路径），如 `<root>/.onoxm` */
  outDir: string
}

// ③ 返回值：不写盘，只描述要写什么
export interface PresetEmitResult {
  /** 待写文件；内容必须自包含 —— 运行时元数据要内联进 JS，不能反过来 import 主包内部模块 */
  files: Array<{ path: string; content: string }>
  /** 追加进 `vite-env.d.ts` 的 `/// <reference path>` 行（**不含** reference 语法，由主包拼装） */
  references: string[]
}

// ④ 增强包实现这一个接口
export interface Preset {
  emit(meta: RouteMeta, ctx: PresetEmitContext): PresetEmitResult
}
```

主包只依赖 `Preset` 这一个接口。增强包导出的 `preset()` 只要返回结构匹配的值即可，**不需要与主包共享实现**：

```ts
// @onoxm/auto-router-preset-react
export function preset(): Preset // 返回值满足主包 @onoxm/vite-plugin-auto-router/preset 的 Preset
```

### 两侧的增强点名字不对称（已定，不是可选项）

有一件事容易讲错：**「生成件往哪个 interface 里填」的名字来源，两侧完全不同**。

|                | Vue 侧                                                                       | React 侧                                                                             |
| -------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 增强点谁提供   | **上游 vue-router**（空 interface，官方文档化的填法）                        | **我们自己**（上游没有：`To` 是 type alias，`NavigateFunction` 只能追加重载）        |
| 名字           | `TypesConfig`                                                                | `RouteRegistry`                                                                      |
| 我们能改名吗   | **不能** —— 换个名字模块增强就不生效                                         | 能（但已定用 `RouteRegistry`）                                                       |
| 生成件形态     | `declare module 'vue-router' { interface TypesConfig { RouteNamedMap: … } }` | `declare module '@onoxm/auto-router-preset-react' { interface RouteRegistry { … } }` |
| 内部结构       | `RouteNamedMap`：每条路由一个 `RouteRecordInfo` 五元组                       | 三个字段 `paths` / `patterns` / `names`                                              |
| 未生成时的行为 | 退化为 vue-router 的宽类型                                                   | 退化为包内兜底接口的宽类型                                                           |

**所以这不是「两个候选名字挑一个」** —— 它们是**两侧各自的名字**，缺一不可；`TypesConfig` 属于上游，我们无权选。对外要讲清的是这条**不对称**：Vue 侧是「填上游留好的坑」，React 侧是「自己挖一个坑再填」。

⚠️ 一个实现细节：两侧生成件的 `declare module` 目标不同（`'vue-router'` 与增强包名），可以并存；但**绝不能把两侧合成一个 `declare module`** —— 目标模块一旦写错，就是「整个 vue-router 类型被遮蔽」那个最难诊断的坑。

### 四条设计决定（都写了理由，便于复查）

1. **主包不 import 任何框架类型**：`RouteMeta` 全是可序列化的普通数据（`string` / `Record`）—— 这正是「一份元信息、两侧共用」在类型层的落地。框架相关的一切（`RouteRecordInfo` / React 组件）只出现在增强包的 `emit()` 里
2. **由主包写盘，不由增强包自己写** ⚠️：若让增强包自己 `fs.writeFile`，写盘就散落在多处，且 `outDir` 与「改不改用户 `vite-env.d.ts`」的控制权会落到增强包手里 —— 主包必须能统一控制「我们改了用户哪些文件」
3. **`references` 无条件返回**：文件生成出来了、类型却没有被引入，等于静默不可用（本路线图反复警惕的失败模式）。用户要「完全不碰源码树」时用既有的 `injectTypes: false`，**该开关同时覆盖 preset 的 reference 注入** —— 一条开关管两条通道
4. **`emit` 是纯函数**：同一份 `(meta, ctx)` → 同一份 `files`，便于单测；增强包不持有状态，也不读磁盘

### 调用时机：一个必须先解决的时序问题

`configResolved` **是同步的**，而元信息来自 `generateRoutes`（异步）→ **写盘与「生成期元信息」之间存在竞态**，不能既保证同步写盘又保证元信息已就绪。两条路：

- **A（倾向）**：`configResolved` 里写一份**初值**，只含已就绪的安全内容（`references` 与空元信息骨架）；首次生成完成后立刻补写一次。代价：首帧的 `.d.ts` 可能是空的，编辑器补全短暂缺失
- **B**：把写盘挂到首次生成完成之后（异步），启动期的类型产物会迟到。与 `ensure-virtual-types.ts` 现有「启动即可见」的承诺冲突

倾向 **A**。要守住两条：

- **两次写都是纯覆盖**，不做「追加」—— 生成件是主包拥有的产物，覆盖语义清晰
- ⚠️ **不要在 `onCodeGenerated` 里再写一次**（那是第三条写入路径）。生成期元信息与文件写入必须是同一份数据的两个视图，由同一次生成产出

### 与 `injectTypes` 的关系

| `injectTypes`  | 虚拟模块 types 引用 | `preset.references` |
| -------------- | ------------------- | ------------------- |
| `true`（默认） | 写                  | 写                  |
| `false`        | 不写                | **不写**            |

「不碰用户源码树」必须是一条覆盖全部注入通道的开关，不能只关掉其中一条。

### `preset` 选项本身

```ts
export interface OnoVitePluginOptionsBase {
  // …既有字段
  /** 传入即启用类型增强：由它决定生成什么文件、如何被 TS 引用 */
  preset?: Preset
}
```

未传时主包行为与今天**完全一致**（既有断言全绿）；`preset()` 本身是无状态的，可以安全地作为模块级单例调用。

### 配套：`config.ts` 新增 `name` 字段

路由名的覆盖入口（见「命名形态」，已定为 A + C）：

- `PageConfigBase` 需要接受 `name?: string`。注意它通常会**被透传进路由对象**，而 react-router / vue-router 的原生 `name` 字段语义不同（vue-router 用它做命名路由），要确认透传是期望行为 —— **这条待验证**
- 参与**重复检测**：解析后的最终 name 重复要在**生成期报错**（比对对象是「显式 name ∪ 路径派生 name」的全集，不能只比对显式的那部分）
- 未被显式覆盖时，name = 最终路径模式（0.11.x 的分组剥离与 `path` 改名**之后**的值）
- `name` 进入元信息的 `names` 联合，同时作为 Vue 侧 `RouteNamedMap` 的 key

---

## Vue 侧差异：走官方增强点，不需要增强组件

直觉上 React 侧更容易（组件可自由导出替换），Vue 侧因为 `RouterLink` 是全局注册组件而更难。核实 vue-router 4.6 的类型定义后，结论**恰好相反**：Vue 侧不但不分外难，而且**几乎不需要写代码**。

vue-router 4.4+ 自带**实验性**的「类型化路由」，机制正是本功能想做的事：

```ts
// 官方文档给出的写法
import type { RouteRecordInfo } from 'vue-router'

declare module 'vue-router' {
  interface TypesConfig {
    RouteNamedMap: {
      '/': RouteRecordInfo<
        '/',
        '/',
        Record<never, never>,
        Record<never, never>,
        never
      >
      '/order/detail/[id]': RouteRecordInfo<
        '/order/detail/[id]',
        '/order/detail/:id',
        { id: string | number }, // paramsRaw
        { id: string }, // params
        never // childrenNames
      >
    }
  }
}
```

`RouteMap` 是 type alias，但它从 `TypesConfig` 推导（`TypesConfig extends Record<'RouteNamedMap', infer M> ? M : RouteMapGeneric`），而 **`TypesConfig` 是空 interface** —— 于是「接口合并」这条能走通。收窄链条随即自动生效：

```
TypesConfig.RouteNamedMap → RouteMap → RouteLocationRaw
  → RouterLink 的 to / useRouter().push() / router.resolve()
```

**这意味着 Vue 侧三个形态全部白拿**：`RouteLocationAsString`、`RouteLocationAsPath`、`RouteLocationAsRelative`（带 `name` + `paramsRaw`）本来就是 `RouteLocationRaw` 的分支，收窄后自动获得补全与参数级校验 —— 用户继续 `import { RouterLink } from 'vue-router'`，**不改写法、不需要新组件、不需要子入口、零运行时**。

需要落实的三点：

- 生成件要为每条路由产出一个 `RouteRecordInfo<name, path, paramsRaw, params, childrenNames>` 五元组，其中 `path` 用 vue-router 的 `:id` 语法（转换规则见「实现要点 · 生成期」）
- **`TypesConfig` 标着 `@internal` 与 "ONLY FOR INTERNAL USAGE"**，且官方把类型化路由标为**实验性（4.4.0+）** —— 版本变动可能破坏生成件。对策：把 `vue-router` 的 peer 范围收紧到实际验证过的 minor，生成件里带版本提示；**必须实测 `apps/vue-test` 后再定稿**
- 官方文档自己给了 TIP：「这种方式繁琐且容易出错，强烈推荐用 unplugin-vue-router 自动生成」—— **本插件正是那个「生成方」**。一个约定式路由插件天然就是 `RouteNamedMap` 的生产者，这让 Vue 侧方案顺理成章，而不是绕路。**只是这个「生成方」的落点是增强包 `@onoxm/auto-router-preset-vue`，不是主包**
- **Vue 增强包与 React 增强包同形**：都实现同一个 `preset` 契约、都只做「接收元信息 → 编译成生成件 → 交回文件与 reference 行」，区别只在产物（Vue 只有 `.d.ts`，React 还有 `.meta.js` 与运行时组件）。这样主包只需认识**一个**结构，两侧差异全部落在增强包内部

**仍未解决的**：模板补全依赖 Volar / `vue-tsc` 的类型检查（`<script setup>` 与模板都要在 TS 管辖内），纯 JS 项目（如 `apps/vue-js-test`）拿不到提示。这条要在 README 写清适用条件。

**与 React 侧的对照**：两侧 `to` 形态完全一致，但 Vue 侧靠「官方增强点 + 生成声明」，React 侧靠「自带封装 + 运行时解析」—— 这就是「一份元信息、两侧落地不对称」的来源。React 侧是主要工作量所在，**不必等 Vue 侧**。

## 验收标准

- **类型测试进 CI**：引入类型断言工具（`tsd` / `expect-type` 或 `vue-tsc` 用例），覆盖
  - 三形态的正反例：字符串（合法路径通过 / 拼错报错）、路径对象（`params` 键名错、缺必需参数都要报错）、命名对象
  - 原生形态透传：外部链接、`{ pathname, search, hash }`、`navigate(-1)`
- **运行时与类型同源**：`resolveTarget` 的单测覆盖参数替换、URL 编码、`query` / `hash` 拼接、`{ name }` → 模式查找；断言它读的 `patterns` 与生成件取自同一份元信息
- 单测覆盖元信息生成正确性（含分组、动态段、`home` → `/`、404 排除、去重、**`path` 改名后的最终路径**、**路由名生成与去重**）
- **路由名规则的正反例**：默认取最终路径模式；`config.ts` 显式 `name` 覆盖生效；「显式 name」与其他路由的「派生 name」**撞车时生成期报错**（不能只在两组显式 name 之间检测）；`path` 改名后派生 name 跟着变、而显式 name **不变** —— 这条正是「显式 name 才解耦」的断言
- **生成类型不陈旧**：dev 期间新增页面后，编辑器里的补全能在可接受延迟内跟上
- `apps/react-test` 至少一个页面改用增强包导出的 `Link` / `useNavigate`；`apps/vue-test` 用生成的 `RouteNamedMap` 验证 `RouterLink` 补全与参数校验（**含 `vue-tsc` 通过**）
- **包边界可验证**：`apps/vue-test` 只装 `@onoxm/auto-router-preset-vue`、**不装 `react-router`**，且安装与构建期都不出现「未满足的可选 peer」相关噪声；`apps/react-test` 反之。这一条是拆包的收益证明，不通过就说明包边界白拆了
- 主包在**不传 `preset`** 时的行为完全不变：不产生 `.onoxm/`、不改 `vite-env.d.ts`（现有断言应全绿）
- README 中英双语 + 迁移指南（说明可与原生并存、如何逐步迁移、逃生口的边界）

## 风险与依赖

- **强依赖类型声明链修复**：`plugin-optimization.md` P0-1（dts `include` 漏 `core` / `parser` / `utils`，导致消费端符号退化为 `any`）必须先修，否则类型安全功能在消费端形同虚设。
- **Vue 侧挂在上游的实验性接口上**：`TypesConfig` 标着 `@internal`，类型化路由官方标为实验性（4.4.0+）。生成件的稳定性取决于 vue-router 的版本策略 —— 收紧 peer 范围、生成件带版本提示、并在 CI 里用 `apps/vue-test` 锁住实际行为。
- **Vue 侧依赖 Volar / `vue-tsc`**：模板补全只在 TS 管辖的项目里生效，纯 JS 项目拿不到。这是能力边界而非缺陷，需在 README 讲明。
- **`resolveTarget` 与 `patterns` 漂移**：React 侧的运行时解析与生成期的类型产物必须同源。一旦漂移，症状是「编译期通过、运行时 404」—— 最隐蔽的失败模式。对策：解析器与生成期共用同一份元信息，并加「给定元信息 → 解析结果」的单测。
- **测试成本**：类型测试需要引入新的工具链与断言写法，是本次的主要额外开销。
- **生成类型可能陈旧**：类型文件只在 dev/build 启动时写一次，长驻编辑器 + 文件监听之间的时序需要设计，否则「路由存在却报错」的体感很差。
- **与官方能力的确切差异（已核实，对外说明必须写准）**：两侧的官方现状完全不同，这是最容易讲错的一节。
  - **Vue 侧 —— 官方已有这个能力**：vue-router 4.4+ 的「类型化路由」（实验性）。本插件不是发明者，而是 **`RouteNamedMap` 的生成方** —— 对接官方机制、不另造机制。对外必须这样表述，否则会被认为在重复造轮子。
  - **React 侧 —— 官方没有**。React Router 7 的 framework mode 确有类型安全，但**不是**对 `Link to` 的路径字符串做校验：它的类型安全来自 `+types` 代码生成与 `href('/products/:id', { id })` 这个**「函数 + 参数对象」**写法。**`Link to="/typo"` 官方并不报错** —— 本地 `react-router@7.18.2` 的 `.d.ts` 印证了这点：`To` 是 type alias（`string | Partial<Path>`），无法收窄。
  - RR7 给出的类型安全答案是**改用法**（`href()` + 参数对象），与本功能「保持既有写法、只加类型」的定位不同 —— 这恰好是 React 侧存在的理由，也是必须写进 README 的对比。
  - 对外讲清三条：① 校验对象是 `Link to` / `useNavigate` 的**路径与 `params`**（RR7 不做）；② 不要求 framework mode（library / data mode 即可）；③ 同一份元信息同时供 React 与 Vue。
  - 最接近的对照物是 **Next.js 的 typed routes**（它确实校验路径字符串）；TanStack Router 则是「补全体验接近、但用法需改写」。
- **与 React Router 7 类型体系的耦合**：`Link` / `useNavigate` 的类型签名版本间可能变动 → 收紧 `react-router` 的 peer 范围，责任落在 **React 增强包**上。
- **契约类型暂住在主包（C1 的代价）**：`preset` 的接口与 `RouteMeta` 形状定义在主包的类型出口里，而主包的 `core/` 类型**正在变动**（0.11.x 就在改路径解析）。风险是「内部类型换个地方漂移」。对策：该出口标注为**暂住**、不写进稳定 API 承诺；两个增强包对主包锁同 minor；若 0.13.x 出现第三个消费方，按 C3 抽独立契约包。
- **增强包与主包的版本耦合**：增强包消费的是主包产出的元信息**形状**，不是稳定公开 API。主包 minor 内改一次元信息字段，两个增强包可能同时失配 —— 症状是「类型生成成功但补全全错」或运行时 `resolveTarget` 解错。对策：锁同 minor + 在生成件里写版本提示 + 用 `apps/*` 各锁一条端到端断言。
- **`preset` 未传时的静默降级**：这是本方案唯一残留的「静默」风险 —— 用户装了增强包但忘了把 `preset` 传给插件，`Link` 会退化成宽类型（补全没了但不报错）。对策：增强包在模块加载时无法感知，但**主插件可以在检测到「项目装了增强包、却没有传 `preset`」时打一行提示**（类似 P5 的口径：失败要可观测）。这条要在 0.12.0 定稿时决定是否实现。
- **`generationParams` 是模块级变量**（`createPlugin.ts` 的 `let generationParams`）：多个插件实例会互相覆盖。`preset` 是新入口，**不要挂到那个状态上**，要从 `createPlugin` 的闭包走。

## 待决策

已定：

- **路由名的生成规则（原第 1 条，2026-10-03 拍板）**：**A 起步 + C 作为覆盖**，B 不做主规则。即默认取**最终路径模式**为 name，`config.ts` 可写 `name` 覆盖，解析后重复即生成期报错。⚠️ 配套结论：**默认规则下 name 与路径改名不解耦**，解耦只由「显式写 `name`」提供 —— README 必须按这句写，不能讲成 A 自带解耦。这条同时决定 Vue 侧 `RouteNamedMap` 的 key

仍需决定：

1. **React 侧是否也支持 `{ name }` 命名形态**：Vue 侧因 `RouteNamedMap` 天然带 name，不做反而两侧不一致；React 侧实现它需要 `names → path` 映射与 `resolveTarget` 分支（**落在增强包里**）。倾向**做** —— 它正是「显式 name 换取改名解耦」在 React 侧的落点
2. **逃生口的强度**：`to` 的联合里是否保留 `string` 宽分支。保留 → 外部链接、模板拼接都能过，但字符串形态的拼写检查会退化（只对字面量收窄）；收紧 → 拼写检查最强，但会拒掉合法用法。倾向**保留**（「只加类型、不改写法」优先），并在 README 写明代价
3. **`useParams` 是否纳入 0.12.0**：它是 React 侧少数能做到「按当前路由推导参数类型」的入口，但需与页面配置、路由元信息打通，可作为 0.12.x 内的后续增量

已定（命名，2026-10-03）：

- **包名**：`@onoxm/auto-router-preset-react` / `-vue`（目录 `packages/preset-{react,vue}`）
- **契约侧名字**：`preset()` / `RouteMeta` / `Preset` / `PresetEmitResult` / `PresetEmitContext`；映射字段收在 `RouteMeta.patterns` 里，**不导出** `PatternMap` 之类单名；`paths` 保持 `string`，不引入 `RoutePath` 别名（别名只会给「未生成时退化为宽类型」多绕一层）
- **两侧增强点名字**：Vue 侧 `TypesConfig`（**上游 vue-router 定的，我们无权选**）、React 侧 `RouteRegistry`（我们自己的）。二者**不是候选关系**，见「`preset` 契约 · 两侧的增强点名字不对称」
- **产物路径**：`.onoxm/routes.d.ts`（类型）+ `.onoxm/routes.meta.js`（运行时数据），放项目根下的隐藏目录，由 `vite-env.d.ts` 里一行 reference 引入；需在 README 提示纳入版本控制。备选 `node_modules/.onoxm/`（免提交但会被安装清掉，行为不可预期）**不采用**

---

# 0.13.x — 开发期可观测性：路由浏览器（`/_onoxm/routes`）

## 来源与定位

已有独立实现（当前放在本地 `E:\desktop\devServer\`，约 1050 行有效代码、零外部依赖）：在 dev 下注册一个只读端点 `/_onoxm/routes`，用浏览器查看完整的路由结构。

**定位是「开发期可观测性」，不是面向运行时的功能** —— 不进任何 bundle、不影响产物、可独立发版。已确认纳入计划，但**不早于 0.13.x**。

它与 0.11.x / 0.12.x 没有代码依赖，但排在后面有代价，见下文「与既有 `log: 'json'` 的关系」。

## 目标

- dev 下访问 `/_onoxm/routes`，看到完整路由树，含：
  - 每层的组件名与来源文件路径
  - 每个节点的最终 `path`（**`(group)` 剥离与 `path` 改名之后**的结果）
  - 页面配置内容、生成的虚拟模块源码
  - 布局 / 分组节点的标识（现有实现已内置「布局路由提示」：自身无组件的父路由标记为 layout，详情面板指向 index 子路由的组件）
- 与 `log: 'tree'` 的输出保持同源，不出现两套结论

## 为什么值得做

插件的卖点是「约定式路由 + 零写盘」，代价是**产物完全不可见**。目录层级、`(group)` 剥离、`__layout__` 的 index 层、`path` 改名、`wrap` 的配置上提 —— 这些都没有物化产物可查，只能靠读代码推断，而 0.11.x 恰好集中改动这些。

这个价值已经被印证过一次：现有实现里的「布局路由提示」逻辑，正是 `wrap` 与 `__layout__` 差异的所在。有它之后，这类差异可以直接在浏览器里看清，不必反复读 `route-tree.ts` 与 README 去推断。

## 与既有 `log: 'json'` 的关系

`core/preview.ts` 已有 `log: 'tree' | 'json'`，与 devServer 的数据结构是同一棵树，且两者**各自实现了一份序列化**、有三个同名同责函数（`isIndexRoute` / `resolveComponentName` / `countRoutes`）：

|      | `RoutesJsonOutput`（现有）                                          | `ExplorerData`（devServer）                                                                |
| ---- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 共有 | framework / routesFile / routeCount / componentCount / 树 / imports | 同左（`routesPath` ≈ `routesFile`）                                                        |
| 独有 | —                                                                   | `virtualCode`、`generatedAt`、每节点的 `sourcePreview` / `pageConfig` / `depth` / `isRoot` |

**`ExplorerData` 基本是 `RoutesJsonOutput` 的超集。** 这既是合并的主要成本，也是「必须先归一数据层」的理由 —— 两份实现只要并存，就会随 0.11.x 的路径解析改动漂移。

分工：`log: 'json'` 面向终端与 CI（无浏览器场景）；`/_onoxm/routes` 面向浏览器（看树、点详情、看源码）。两者共用同一份序列化结果。

## 实现要点

- **数据层归一（前置条件）**：**已完成（2026-10-15）**—— 见 0.11.x 的「顺带事项」。序列化已收敛到 `core/route-snapshot.ts`（快照 + 投影），本功能只剩「中间件 + 模板」；届时在 `RouteSnapshot` 上补超集字段（见上表「独有」列）即可。
- **数据通道**：**已完成（2026-10-15）**—— `generateRoutes` / `generateRoutesTemplate` 现回传 `GenerateRoutesOutput`（`code` / `routes` / `config` / `cachedRoutes` / `cachedConfigImports` / `cachedConfigs`），不再是 `void` + 只回传 `code` 的回调。
- **集成点**：`vite-plugin/createPlugin.ts` 的 `configureServer`（现只有 `devServer = server`，供 HMR 用）。快照的暂存挂到 `onCodeGenerated` 最自然。
- **目录与依赖**：`types.ts` / `transform.ts` 用的是 `../core/...`、`../utils/...`，预期落在 `packages/plugin/src/devServer/`。纯字符串 HTML + 内联 CSS/JS、无 CDN，符合插件「零运行时 dependencies」的设计。

## 落地时必须处理的三件事

1. **删掉 `route-explorer.ts`（949 行）** —— 全目录零引用，是拆分前的遗留实现（`index.ts` 注释仍写着 `from './route-explorer'`），不要跟着拷进来。按有效代码算约 1050 行。
2. **端点只注册在 dev**（`configureServer` 本身就只在 dev 触发 ✓），但 `vite dev --host` 时同网段可访问，会把完整的虚拟模块代码（含源码路径、页面配置内容）暴露在 HTTP 上 —— README 需提示。
3. **讲清 586 行内联 CSS/JS 的维护定位**：无构建、无类型检查、无测试。dev-only 所以可接受，但要明确它是「一次性写就的模板」，不随主包类型体系演进。

## 验收标准

- `/_onoxm/routes` 在 `apps/react-test` 与 `apps/vue-test` 下均可打开，树结构与 `log: 'tree'` 一致
- **0.11.x 的三项能力在页面上肉眼可验**：`(group)` 段已剥离、`__layout__` 的 index 层存在、`path` 改名后的最终路径正确 —— 这是它纳入计划的核心理由，应作为验收项而非附带
- 数据层归一后 `log: 'json'` 输出不变（既有断言全绿）—— **已于 2026-10-15 达成**（新增一条整串 inline snapshot 锁 + 快照/投影字段对照例）
- README 中英双语各补一节：dev-only、`--host` 暴露提示、与 `log: 'json'` 的分工

## 发布形态：同包内的功能增量入口

**结论：「同包 + 独立入口 + 懒加载」** —— 既不是常驻主入口，也不是新 npm 包。

先把「子包」这个词的三种含义分开，避免混谈：

| 形态                 | 含义                                                   | 本功能适用？           |
| -------------------- | ------------------------------------------------------ | ---------------------- |
| 内置常驻             | 代码进主入口，随插件必然加载                           | ✗ 不访问端点也会被加载 |
| **同包功能增量入口** | 同一个 npm 包，独立构建产物 / 可选子路径，按需加载     | ✅ **本方案**          |
| 独立可复用包         | 另一个 npm 包，有独立的 `exports` / `peerDependencies` | ✗ 见下                 |

### 为什么不是新包：它两端都没有可发布的接口

一个包边界只有在**两端各有一个真实接口**时才划算。把两个候选放一起看就清楚了：

|            | 0.12.x 类型增强                                                          | 本功能（路由浏览器）                                                             |
| ---------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 用户侧接口 | 有 —— 用户 `import { Link } from '@onoxm/auto-router-preset-react'`      | **无** —— 用户只是打开一个 URL，不 import 任何东西                               |
| 数据侧接口 | 有 —— `preset` 契约 + **磁盘上生成的元信息文件**（与版本无关的文件契约） | **无** —— 数据来自插件实例闭包里的 `cachedRoutes` / `GeneratorConfig` 等内部对象 |

**结论因此反过来**：0.12.x 两侧都有真实接口，所以它**跨包**（两个可选增强包）；0.13.x 两侧都没有，所以它**留在同包**。两者判据一致，结论不同 —— 差别在接口，不在包大小。

结论直接落下来：

1. **0.13.x 不跨包**，理由见本节——它的用户侧与数据侧都不是独立接口；而 **0.12.x 跨了**，因为它两侧都有真实接口（见下节）。
2. 本功能若真跨包会卡在数据上：**Vite 插件之间无法访问对方的内部状态**，另一个插件拿不到主插件的路由缓存与配置。三条出路各有代价：
   - 子包**重新扫一遍用户的 `pagesDir`** —— 等于把整个扫描器复制一份，是「两套解析漂移」的最坏形态
   - 主插件先长出**扩展 / 数据 API**（类似 Nuxt 的 module 体系）—— 是比这个功能本身大得多的设计承诺。**注意：0.12.x 的 `preset` 已经落地了这件事**（见下节），所以这条出路从「大承诺」变成了「现成通道」
   - 子包做成**纯渲染器**（输入一份序列化快照，输出 HTML 与中间件），主插件负责取值并注入 —— 代价最小，但那份快照就成了**必须冻结的公开契约**
3. 无论走哪条，「数据以什么形状过界」都要先定死；而这正是 0.11.x / 0.12.x 在改的东西。
4. **不要走「optional peer + 检测到才启用」**：`plugin-optimization.md` 附录里的 `bundleTypes` 就是 optional peer，缺失时**打印一行提示后静默跳过**。可观测性工具最怕「静默不可用」—— 用户不知道有这个功能，也不知道它为什么没出现。⚠️ 本条是 0.13.x 的同包依据；**0.12.x 的 `preset` 不走这条路**（它是显式传入，不传就是不启用，没有「检测到才启用」的模糊态）。

### 同包内的具体做法

- 代码落在 `packages/plugin/src/devServer/`，**代码分割**；由 `configureServer` 里 `await import()` 在端点被访问时加载 —— 不访问端点就完全不加载。这是「不常驻主入口」的实现方式
- **`vite.config.ts` 的 dts `include` 必须把 `src/devServer/` 整个目录纳入** —— 否则重演 P0-1 的类型链断裂（产物 `.d.ts` 悬空引用），这是已经踩过的坑
- **不新增 `exports` 子路径、不新增公开 API**：端点由中间件提供，用户不 import 任何东西。主插件与它共享一个内部模块（快照 store）传递数据即可 —— 同包内不需要把它公开
- 若将来希望它能**单独开关**，仍然不需要新包：同包内加一个 `./explorer` 入口导出一个插件工厂即可，数据照样走内部共享模块
- 体积影响可控：约 1050 行源码，产物只是服务端 chunk 里的几十 KB 文本，**不进用户 app bundle**

### 什么时候才该跨包

下面任一条成立时才值得重新评估：

1. UI 演化到需要**框架组件**（React / Vue 面板），必须与用户 app 的框架版本匹配 —— 这正是 `@tanstack/router-devtools`、`@nuxt/devtools` 独立成包的真正原因
2. 数据契约稳定（1.0 之后）且出现**第三方**想消费路由快照 —— 那时才值得为主插件设计扩展 API
3. 包体积成为可感知问题 —— 按目前量级不会（`.d.ts` 已经把 dist 推到 74 KB 而没人抱怨）
4. UI 迭代快到每次都要发插件版本 —— 真实动因，但可先由「独立 chunk + 懒加载」缓解

并且还须**同时**满足一条前提：

5. **先拆得出一个公开契约包** —— UnoCSS 之所以能这样拆，是因为有 `@unocss/core` 这个被所有子包硬依赖的公开类型包（见下节）。本功能的等价物是包内 `core/` 的内部类型，尚未公开且正在变动。没有这一层，跨包只是把「内部类型」换个地方漂移

## 待决策

1. **路由前缀 `/_onoxm/routes` 是否可配置**：固定值更简单；若可配置需评估与用户自身 dev 中间件的冲突。倾向固定。
2. **是否提供关闭开关**：体积与开销都极小。倾向不提供（与 0.11.x 的倾向一致 —— 不再加回选项）。
3. **快照刷新时机**：随每次重建同步刷新（开销摊在构建），还是请求时按需重算（每次请求重算整棵树）。
4. **内联 CSS/JS 是否拆成独立文件**：现状是字符串内联（无需构建）；若长期维护负担显现，可改为 `?raw` 导入。

> 原「发布形态」一条已定案并移入上节：同包 + 独立入口 + 懒加载，**不是新包，也不是「元包 + 子包重导出」**。

---

# 发布形态：分层与包边界（参照 UnoCSS）

决定「要不要拆包」的不是包的大小，而是**重导出的方向与依赖的可选性**。UnoCSS 是最贴近本仓库的参照系，以下结论均按 `unocss@66.10.2` 的实际结构核实。

## UnoCSS 的实际分层

| 层     | 包                        | 与上层的关系                                         |
| ------ | ------------------------- | ---------------------------------------------------- |
| 基元层 | `@unocss/core`            | 公开的类型与基元，独立版本                           |
| 功能层 | `@unocss/preset-wind4` 等 | **硬依赖** `@unocss/core`；纯值包（工厂函数 + 类型） |
| 元包层 | `unocss`                  | **硬依赖** 上述全部，根入口重导出                    |

根入口的实现方式是**静态 `import` + 一条具名 `export`**：`import presetWind4 from "@unocss/preset-wind4"`，再统一 `export { defineConfig, presetWind4, ... }`。`defineConfig` 由元包自己定义（纯透传函数），其余全部来自子包。

## 纠正一处常见误读

「只要装了 `@unocss/preset-wind4`，主包就能导出 `presetWind4`」——**因果是反的**。它能在根入口，是因为被 `unocss` 列进了 `dependencies`（与主包**锁定同一版本**），因此**必然安装**；重导出是无条件的、静态的。

真正「可选」的是 `@unocss/astro` / `@unocss/postcss` / `@unocss/webpack` —— 只有它们是 `peerDependenciesMeta.optional`，且**都不在根入口**，各自占一个子路径（`unocss/astro` 等）。而这些子路径本身也是静态导入（`import AstroIntegrationPlugin from "@unocss/astro"`），**没有 `try/catch`、没有动态 `import`**：没装就解析失败。

由此得到三条硬规则：

1. **根入口里的符号，其来源包必须是硬依赖** —— 否则缺包会连坐整个入口
2. **可选依赖只能藏在独立子路径后面**（0.13.x 适用），用户不 `import` 就不进模块图 —— 「可选」是由这一点实现的。⚠️ **0.12.x 把这条再推进一层：藏在独立包后面**，理由见下节
3. **静态重导出不可条件化** —— 「装了才导出」这种写法不存在

## 映射到本包

| UnoCSS                                    | 本包对应                                                          | 说明                                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 根入口 `unocss`（配置值桶）               | **无等价物**                                                      | `.` / `./react` / `./vue` 都是**插件入口**，不是「配置值桶」                             |
| `unocss/astro` 等（可选 peer 的独立入口） | `@onoxm/auto-router-preset-{react,vue}`（**可选 peer 的独立包**） | 0.12.x 比 UnoCSS 更进一步：不是独立子路径，而是独立包                                    |
| —（无对应）                               | 生成的 `RouteNamedMap` 声明                                       | Vue 侧走 vue-router 官方增强点，**只有类型、没有运行时代码**，因此不需要任何运行时入口   |
| `@unocss/core`（公开类型包）              | 主包的**类型专属子路径** `./preset`（**暂住**）                   | 这正是 0.13.x 跨包的障碍所在；0.12.x 先用类型出口顶上，0.13.x 需要时才抽独立契约包（C3） |

本包的 `react-router` / `vue-router` 是**可选 peer**，所以：

- **React 侧不能进主包根入口。** 把 `Link` / `useNavigate` 放进 `.` 或 `./react`，会让没装 react-router 的使用者（Vue 用户）在加载该入口时直接崩 —— 与 `unocss/astro` 同样的坑。**独立包是唯一彻底的位置**（子路径能让运行时躲开，但会让每个 Vue 用户的依赖树上多出一条「未满足的可选 peer」）。
- **Vue 侧不需要任何运行时入口。** 它只有一份生成到磁盘的 `.d.ts`（模块增强），**没有运行时代码、没有 `import`**，因此不存在「误加载可选 peer」的问题 —— 这正是「形态一致、落地不对称」在包边界上的体现。但它仍需要**自己的增强包**来承载「接收元信息 → 生成声明」的代码。
- 因此「像 `import { defineConfig, presetWind4 } from 'unocss'` 那样一句话拿到全部」在本包**不成立**，除非把 `react-router` 从可选 peer 升级为硬依赖，让 Vue 用户也安装它 —— 代价不可接受。

## 0.12.x 的增强包：为什么跨包，为什么不是一个包两个入口

0.12.x 新增两个 npm 包：`@onoxm/auto-router-preset-react` / `-vue`。这是本仓库**第一次真正的跨包**，所以把判据写清楚。

**一、为什么跨包（而不是主包加子路径）**

判据是本节开头那句话：**包边界只有在两端各有一个真实接口时才划算**。0.12.x 两侧都有：

- 用户侧：`import { Link } from '@onoxm/auto-router-preset-react'`
- 数据侧：`preset` 契约 + 磁盘上生成的元信息文件

而**依赖方向是反的**：增强包 `import type` 主包契约，主包对增强包**零引用**。于是「主包硬依赖子包」那条排除理由不成立。

**二、为什么隐藏可选 peer 的手段从「子路径」升级为「独立包」**

主包**能**一份 JS 共用 `.` / `./react` / `./vue`，是因为它全仓对 `react-router` **只有 `import type` 与生成字符串**（`src/virtual.d.ts`、`core/templates.ts` 的 `routeTypeSource`）—— 没有一处运行时 `import`。

增强包做不到这一点：它必须写 `import { Link } from 'react-router'` 的**真实代码**（原因见「实现要点 · 为什么 React 侧必须自带封装」）。所以：

- 走**独立子路径**：运行时确实躲得开，但 `react-router` 会作为该包的可选 peer 出现在**每个 Vue 用户**的依赖树里 —— pnpm 提示「未满足的可选 peer」，`npm ls` 标 missing，用户会问「我不用 React，为什么让我装 react-router」
- 走**独立包**：Vue 用户的依赖里**物理上不存在** react-router，不需要信任任何包管理器的可选 peer 语义

代价是多一个包、多一套 README。收益是「可选」由**物理边界**保证，而不是由工具行为保证。

**三、两个增强包各自的依赖（这是最容易被复制粘贴搞反的地方）**

|            | `preset-react`                                 | `preset-vue`                     |
| ---------- | ---------------------------------------------- | -------------------------------- |
| peer       | `react-router`、主包（锁同 minor）             | `vue-router`、主包（锁同 minor） |
| 运行时代码 | 有（`resolveTarget` + `Link` / `useNavigate`） | **无**                           |
| 产物       | `.onoxm/*.d.ts` + `.onoxm/*.meta.js`           | 只有 `.onoxm/*.d.ts`             |

⚠️ 两个包都是新包的骨架，**不要照搬主包的 peer 列表**：`preset-vue` 声明 `react-router`、或者任一增强包声明 `vite`，都说明是复制过来的，必须删掉。

**四、与 0.13.x 的关系**

0.13.x **不跨包**（用户侧无接口、数据侧是主包内部对象），理由见上一节。两者判据一致、结论相反 —— 差别在接口，不在包大小。

## 结论

- **不采用「元包 + 子包重导出」形态（已排除）**：它的前提是主包把子包列为**硬依赖** —— 使用者装主包就被动装上一堆子包，正如装 `unocss` 就必然带上全部 preset。为了一个可观测性工具或一组类型出口，让所有使用者多装东西，不划算。⚠️ **0.12.x 的增强包不是这个形态**：它的依赖方向是**反的**（增强包依赖主包，主包零引用增强包），所以这条排除理由打不到它。
- **0.12.x**：主包**零额外安装**（不变），需要类型增强时再装对应增强包 —— React 用 `@onoxm/auto-router-preset-react`（带 `react-router` 运行时与增强组件），Vue 用 `@onoxm/auto-router-preset-vue`（只产 `RouteNamedMap` 声明，对接 vue-router 官方机制）。主包只多一个**类型专属**子路径。详见上节新增小节。
- **0.13.x**：同包内实现（结论不变）；跨包的前置条件见上节新增的第 5 条。

---

# 0.12.x 动工现状与待办（截至 2026-10-03）

包结构已按本节定案动手并提交，但**只做了骨架**。以下照定案列出缺口；标 ⚠️ 的是与定案**相反**、会白拆包的项。

## 已完成 / 已定案

- `packages/preset-react/`、`packages/preset-vue/` 已建，包名 `@onoxm/auto-router-preset-react` / `-vue` 与定案一致
- **主包目录保留 `packages/plugin/`（2026-10-03 定案：不改名 `router`）** —— 曾考虑改成 `packages/router` 以便与两个增强包同级，核实后不采纳，三条理由：① **发布链路对目录名零依赖**（包名、`exports`、根 scripts、husky、`.changeset`、`pnpm-workspace.yaml` 的 `packages/*`、`apps/*` 全部按**包名**工作，改名不影响功能、构建与发布）；② 成本集中在 `packages/test` 的 **42 个文件 / 76 处** `../../../plugin/src` 相对引用、`vitest.config.ts` 的覆盖率 `include`、以及 `lint-staged.config.mjs` 的 glob（**最后这条漏改是静默的**：pre-commit 从此不再覆盖该包，且不报错）；③ 消费者看不到目录名，`plugin` + `preset-*` 本身已是自洽的「主产物 + 可选增强件」角色命名。**若将来仍要改，只在增强包有源码之前改**，且必须作为一个独立提交（不与版本升级混在一起），清单：`git mv` → sed 42 个测试文件 → `vitest.config.ts` 的 include → `lint-staged.config.mjs` 的 glob → 23 处文档 → （若届时恢复了 `repository.directory`）改成新路径

## 已定但代码里还没有（照契约实现即可）

契约、命名、两侧增强点名字均已拍板，见「`preset` 契约」与「待决策 · 已定」两节 —— 实现时按那两份走，不要再自行发明名字：

- 主包：`./preset` 仅类型出口（`RouteMeta` / `Preset` / `PresetEmitResult` / `PresetEmitContext`）、`preset?: Preset` 选项、末端元信息出口
- React 增强包：`preset()` + 兜底接口 `RouteRegistry`（**同包，不在主包**）+ `Link` / `useNavigate` / `resolveTarget`
- Vue 增强包：`preset()`，生成件往 **`vue-router` 的 `TypesConfig`** 里填 `RouteNamedMap`（名字由上游决定，不可改）
- `config.ts` 新增 `name?: string`，参与「显式 ∪ 派生」全集的生成期重复检测

## ⚠️ 与定案相反（必须先修，否则拆包无收益）

两个增强包的 `package.json` 都是从主包**原样拷来**的，peer 与 devDependencies 未按各自职责裁剪：

| 项                                              | 应改为                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| `preset-vue` 的 `peerDependencies.react-router` | **删掉** —— 这条在，Vue 用户的依赖树里就仍然有 react-router，拆包白拆 |
| `preset-react` 的 `peerDependencies.vue-router` | 删掉                                                                  |
| 两者的 `peerDependencies.vite`                  | 删掉（增强包不注册 Vite 插件，不接触 Vite API）                       |
| 两者的 `devDependencies`                        | 各自只留自己那一个框架 + 构建工具                                     |
| 两者的 `peerDependencies` 对主包                | **补上**，并锁同 minor（`~0.12.0`）—— 它消费的是主包产出的元信息形状  |

## 发布与 changesets（0.12.x 起三个包各自发版）

多包之后发布规则变了，动工前先定这几条（语义按仓库当前实际核对：`.changeset/config.json` 的 `updateInternalDependencies: "patch"`，以及 `@changesets/config@4.0.0` 与 `@changesets/get-dependents-graph` 的实现）：

- **CHANGELOG 不用手写**：每个包一份，`changeset version` 会为被列到的包生成/追加；两个增强包现在还没有 `CHANGELOG.md`，首次列入时自动创建。要写的是 `.changeset/*.md`。
- **一个 changeset 可列多个包，但描述是共享的**：同一文件里的说明会原样复制进**每个**被列包的 CHANGELOG。两侧要做的事不同（React 侧自带 `Link` / `useNavigate` / `resolveTarget`，Vue 侧只生成 `RouteNamedMap` 声明），因此**应当写成两个 changeset 文件**，而不是在一个文件里列两个包。
- **⚠️ 主包升版会连带升两个增强包**：`updateInternalDependencies: "patch"` 的含义是「内部依赖只要发生 patch 及以上的提升，就自动更新依赖范围并连带升版」，而 changesets 的依赖图**把 `peerDependencies` 也算内部依赖**。所以只要增强包按上表把主包写进 `peerDependencies`（`~0.12.0`），主包每发一次 patch，两个增强包都会跟着升一个 patch，并自动生成一条依赖更新条目（默认生成器的固定文案）。两种收窄方式各有代价，**0.12.x 定稿时选一个写进本节**：① `updateInternalDependencies` 改 `"minor"` —— 只有主包 minor/major 才连带；② 增强包改用 `workspace:*` —— 发布时 pnpm 会落成确切版本，等于把「同版本」写死，消费方拿到的组合被钉住。
- **`files` 必须显式含 `CHANGELOG.md`**：npm 的 always-included 清单**不含**它（P4-7 的教训）。两个增强包已从主包拷来这份 `files`，无需再改；文件尚未生成也不影响打包。
- **`changeset version` 不会替增强包跑 build**：它们的 `build` 要自己接进根 `package.json` 的 `build` / `preflight`（见下节第一条）。
- **⚠️ 增强包真正有产物之前，不能让它们进发布流程**：现在两者都是 `private: false` + `version 0.0.0`，目录里只有 `package.json` / `LICENSE`，而 `packages/*` 在 pnpm workspace 内 —— `pnpm release` 末尾的 `changeset publish` 会把「未发布过的公开包」都发一遍，于是会尝试把这两个空包推到 npm。落地手段三选一：临时 `private: true`、从 `pnpm-workspace.yaml` 移出、或写进 `.changeset/config.json` 的 `ignore`（**推荐最后一种**：改动最小，且能明确表达「暂时不发布」）。**已落地（0.10.7）**：两个增强包已写入 `.changeset/config.json` 的 `ignore`。

## 待补（实现）

- 主包的 `./preset` 类型出口与 `preset` 选项（契约见上节）
- 两个增强包的源码（目前各只有 `package.json` + `LICENSE`）
- 末端元信息取值：**遍历 `processedRoutes` 路由树**，不要读 `cachedRoutes` 的 path —— 后者是**目录名推导的原始路径**（`routes-builder.ts` 用 `compPath` / `rawPath` 作 key），取值会绕开 `replacePath` 改名，正是本节反复警告的那个坑
- 根 `package.json`：`build` / `typecheck` / `preflight` 覆盖三个包（目前只过滤主包，两个增强包不在门禁内）—— 门禁必须覆盖到增强包自己的 `build`，因为 `changeset version` 不会替它们构建（见上节）
- `apps/react-test` / `apps/vue-test` 接入各自的增强包（并作为「包边界可验证」那条验收项的载体）

---

# 版本关系与前置项

- 0.11.x 是 0.10.x 的增量，采用 `__layout__` 后**不改变任何现存行为**（`wrap` 原样保留），属向后兼容的 minor。只需在 CHANGELOG 点明三条边角变化：「`__layout__` 从普通页面变为保留名」「`(group)` 目录不再产生字面 URL 段」「叶子页面不再多套一层 index 子路由外壳（`{ path: '/about', children: [{ path: '', index: true, element }] }` → `{ path: '/about', element }`；有真子节点的节点产物不变）」
- `wrap` 的移除**不在 0.11.x**，放到 0.12.0 之后按使用情况评估
- 0.12.x 依赖 0.11.x 定稿的最终路径计算逻辑（分组段剥离 + `path` 改名），路由元信息必须复用同一套解析，避免两处逻辑漂移
- `path` 改名链路（`replacePath` → `replacePaths`）在两版本间保持不变：0.11.x 让布局复用它，0.12.x 让路由元信息读到它的**结果**，两处都不应各自实现一遍改名
- 两项都建议在动工前先完成 `plugin-optimization.md` 中的 **P0-1（类型声明链）** 与 **P0-2（`peerDependencies` 未声明）**
- 0.12.x 是独立大功能，单独发版，不与 0.11.x 合并为一次 minor
- 0.12.x 的 Vue 侧把 `vue-router` 的**类型化路由（实验性，4.4+）**作为硬前提，peer 范围需据此收紧；React 侧则相反 —— 上游**没有**增强点，只能自带封装。两侧的 peer 声明分别落在**各自的增强包**上，主包不为它们承担
- **跨版本的一次性改动（三处共用）**：`generateRoutesTemplate` 的数据出口（`onCodeGenerated` 今天只回传 `code`）被三件事同时需要 —— 0.11.x 的「路由树序列化归一」、0.12.x 的 `preset` 元信息、0.13.x 的浏览器快照。**应当一次性改造完**，否则要改三遍。⚠️ 另注意 `createPlugin` 的 `generationParams` 是模块级变量，`preset` 出口不要挂到那个状态上。**已完成（2026-10-15）**：`generateRoutes` / `generateRoutesTemplate` 现回传 `GenerateRoutesOutput`（`code` / `routes` / `config` / `cachedRoutes` / `cachedConfigImports` / `cachedConfigs`）—— 走**返回值**而非新回调，`onCodeGenerated` 签名保持不变以兼容既有调用
- 0.12.x 的包名与目录：主包目录 **`packages/plugin`**（包名不变 `@onoxm/vite-plugin-auto-router`；2026-10-03 定案不改名 `router`，理由见「0.12.x 动工现状与待办」节），两个增强包 `packages/preset-react` → `@onoxm/auto-router-preset-react`、`packages/preset-vue` → `@onoxm/auto-router-preset-vue`
- 0.13.x 是 dev-only 的可观测性能力，**同包内实现、不新增 `exports` 子路径与公开 API**，与 0.11.x / 0.12.x 无代码依赖，可独立发版
- 0.13.x 能低成本接入的**前提**是 0.11.x 顺带完成的「路由树序列化归一」—— **已于 2026-10-15 完成**：序列化收敛到 `core/route-snapshot.ts`，`generateRoutesTemplate` 的返回值也已改造（`GenerateRoutesOutput`），`cachedRoutes` / `cachedConfigImports` / `cachedConfigs` 直接可取，无需再对齐内部 API

# 备忘

- 相关文档：`docs/project-summary.md`（现状摘要）、`docs/plugin-optimization.md`（优化记录：已修复项、可迁移结论与已评估但未采用的方案）
- 新增功能需同步：**`src/core/page-config-type.ts` 的 `PageConfig` 类型常量**（P6-14 起它是唯一来源：`templates.ts` 嵌进生成文件、`scripts/dts-postprocess.ts` 渲染 `dist/src/virtual.d.ts`，仓库内的 `src/virtual.d.ts` 只是镜像 —— 漏改会被 `dts-postprocess` 用例拦住）、README 中英双语、`packages/test` 用例、`apps/*` 示例
- 0.12.x 额外需同步：主包只加一个**类型专属**子路径（`./preset`，`types` 条件、无 JS）；两个增强包各自的 `exports` 与 `peerDependencies`（**不要照搬主包的 peer 列表**，各自只需自己那一个框架 + 主包锁同 minor）；生成的元信息文件（React 的注册表 + Vue 的 `RouteNamedMap`，同一份元信息、两份产物，及其在 `.gitignore` / 版本控制中的定位）；根 `package.json` 的 `build` / `typecheck` / `preflight` 需覆盖三个包
- 0.13.x 额外需同步：`log: 'tree' | 'json'` 与浏览器端点**共用同一份序列化结果**（不要各写一份）、README 的 dev-only 与 `--host` 提示
- 包边界（是否拆包、符号放根入口还是放子路径）的判定规则见「发布形态：分层与包边界（参照 UnoCSS）」一节 —— 它同时约束 0.12.x 的子入口位置与 0.13.x 的发布形态
- `docs/project-summary.md` 的失实之处（测试文件数、`peerDependencies` 声明、HMR 防抖值）已于 2026-09-20 随 P3 校订完毕；这类数值（文件数、常量值）最容易随改动漂移，后续改完建议顺手核对
- `docs/plugin-optimization.md` 的 **P4（2026-09-20 复审 → 2026-09-26 修复完毕）** 清了 11 项，靶子是「测试真实性 / 发布链路 / 类型与运行时一致性」。其中两条曾与本路线图的动工前提直接相关，现已闭环：**`createPlugin.test.ts`（不导入源码的复刻测试）已删除**，HMR 行为改由直接导入真源码的 `hmr-controller.test.ts` 覆盖（18 用例，假定时器）；**发布链路门禁已生效** —— 根脚本 `prepublish` 更名 `preflight`、`release` 改为 `pnpm preflight && changeset publish`（注意 pnpm 11+ 的原生 `publish` 会执行 `prepublishOnly` **与** `prepublish`，与 npm 相反）。⚠️ **2026-10-03 校订**：`packages/plugin` 的 `prepublishOnly` 已在 0.10.3 的版本提交 `59b8fad` 中被删除（原位换成 `typecheck`），因此门禁现在**只由 `pnpm release` 保证** —— 直接跑 `changeset publish` 会跳过 preflight、可能发出旧 `dist`。0.11.x 可以按计划动工
- **P5 第三轮回审（2026-09-26 复审 → 同日修复完毕）** 清了 7 项（起初误记为 8 项），靶子是「失败可观测性」与「同一类问题只修了一处的漏网」。与本路线图的关系已闭环：**P5-1**（`buildStart` 吞掉生成失败 → `vite build` 产出空路由仍报成功）已改为 build 下抛错中止；**P5-5 / P5-6**（组件名后缀依赖遍历顺序、类型注入会改用户源码树）已分别用「`globMulti` 出口排序」与「`injectTypes: false` 开关（默认 `true` 保持兼容）」定下口径 —— 0.11.x 动「分组 + 布局」的产物形态时请沿用这两个口径（产物顺序必须确定、类型注入必须可关）。其余 4 项（`indexExts` 死字段、报错信息不可定位、忽略目录未文档化、路径子串替换）与版本计划无耦合，已一并清掉
- **P6 第四轮回审（2026-10-03 复审 → 同日修复完毕）** 清了 14 项，靶子是「死代码与复用率」（做法：导出符号三分类扫描 + 行级克隆检测）。与路线图直接相关的两条：**P6-4** 删掉了 `core/routes-builder.ts` 的 re-export 转发层 —— 0.11.x 改 `route-paths` / `route-transforms` / `route-tree` 时，别再顺手把符号转回 `routes-builder`，`routes.test.ts` 已改为直引真实模块；**P6-14** 让 `PageConfig` 类型有了唯一来源，`dist/src/virtual.d.ts` 改为由常量渲染 —— 0.11.x 给 `RouteObject` / `RouteRecordRaw` 增字段（如布局节点相关字段）时，只需改 `src/core/page-config-type.ts` 与 README，镜像与产物由用例和构建脚本保证。另有 2 项经评估不采纳（入口合并、模板层 `shouldOutputImports` 的重复表达）、3 项结构化重构与 2 项需先量化的项，留在 `plugin-optimization.md` 的「后续可评估项」
