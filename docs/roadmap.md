# ono-auto-router 路线图（未来计划）

> 记录已规划、尚未实现的功能。按 minor 版本分组，只写「做什么、为什么、怎么做、验收标准」与待决策项，不写排期。
> **已完成的内容不进本文档**：对外行为变化写 `packages/plugin/CHANGELOG.md`，内部改动与验证写 `docs/plugin-optimization.md`，现状基线写 `docs/project-summary.md`。
> 最近更新：2026-11-14

## 版本基线

- **0.11.0（`__layout__` + `(group)` + `asIndex`）已定稿**：能力与现状见 `docs/project-summary.md`；对外用法与 `wrap` → `__layout__` 的迁移对照见 `packages/plugin/README.md`；对外行为变化见 `packages/plugin/CHANGELOG.md` 的 0.11.0 段；内部改动与验证见 `docs/plugin-optimization.md` 的 **P9**（路由树序列化归一 + 数据出口改造）、**P10**（叶子页面不再多套 index 子路由外壳）与 **P11**（页面配置项 `asIndex`）
- `__root__` / `keepRoot` / `type: 'wrap'` 已弃用，行为在 0.11.x–0.12.x 保持不变；`wrap` 的移除排在 0.12.0 之后按使用情况评估
- **0.13.1 将目录布局保留名改为 `+layout`**（如 `+layout.tsx` / `+layout.vue` / `+layout.config.ts`）：旧名 `__layout__` 仍兼容，但构建时输出一次性弃用告警；同一目录并存两种名字会报错；旧名计划在 **1.0 移除**。开启 `migrateConfig` 时自动完成 `__layout__.*` 与 pages 根目录 `__root__.*` 的重命名（`keepRoot: true` 时跳过 `__root__`）
- **0.13.1 起使用独立配置文件 `*.config.*` 会输出一次性提示**：独立配置仍受支持且行为不变，但计划在 **1.0 移除**，提示会引导改用页面内联 `routeConfig` 或开启 `migrateConfig` 自动迁移；每个文件只提示一次，已被迁移删除的文件不再提示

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
import { Link, useNavigate } from '@onoxm/auto-router-preset-react/navigation'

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

|                | Vue 侧                                                                                                             | React 侧                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| 上游有无增强点 | **有** —— `TypesConfig.RouteNamedMap`（`RouteMap` 由它推导，进而决定 `RouteLocationRaw`）                          | **无** —— `To` 是 type alias（`string \| Partial<Path>`），类型别名不参与接口合并                     |
| 落地方式       | **生成一份 `.d.ts` 做模块增强**，原生 `RouterLink` / `useRouter` **自动**收窄                                      | 必须**自带封装** `Link` / `useNavigate`，自己声明 `to` 的类型                                         |
| 需要运行时逻辑 | **基本不需要** —— vue-router 原生就吃这三种形态；仅「`[id]` 模式 + params」需要薄壳换算                            | **需要** —— vue-router 式对象形态（`{ path, params }`）不是 react-router 的原生形态，得先解析成字符串 |
| 需要新增入口   | **可选** —— 原生 `RouterLink` 已够用；`/navigation` 薄壳只为补齐 `[id]` 模式形态（需要一个可选增强包来产类型声明） | 需要（`@onoxm/auto-router-preset-react`；主包只多一个类型出口）                                       |

因此：

- **Vue 侧**：产出 `RouteNamedMap` 声明，对接 vue-router 官方的实验性「类型化路由」。用户可直接 `import { RouterLink } from 'vue-router'`，三形态与补全自动到位；需要「`[id]` 模式 + params」这一原生没有的形态时，改用 `/navigation` 子路径的 `Link` 薄壳（其余完全透传）。详见「Vue 侧差异」
- **React 侧**：由**可选增强包 `@onoxm/auto-router-preset-react`** 导出（**不是主包新增 `exports` 子路径，也不是把组件放进主包**）：
  - 包根 `.` 只导出 `preset`（Node 安全，供 `vite.config.ts` 使用）
  - 子路径 `./navigation` 导出增强版 `Link` / `useNavigate`（运行时才求值 React / react-router / 虚拟模块）
  - `Link`：`to` 收窄为三形态联合；运行时把对象形态经 `resolveTarget` 编译成字符串后交给 react-router 原组件。**基于 `NavLink`** —— 不单独导出 `NavLink`，active 能力（`end` / `caseSensitive` / `className`·`style` 函数 / render-prop `children`）直接并入 `Link`
  - `Navigate`：与 `Link` 同一套 `to` 收窄，供声明式跳转
  - `useNavigate`：同上，并保留 `(delta: number)` 重载
  - 不在 0.12.0：`useParams` —— 已在增强包 `0.2.0` 落地，见「待决策 · 后续增量」
- **产物**：一份类型文件 + 一条虚拟模块通道，内容同源（都是「路由元信息」：最终路径模式 + 参数映射 + 路由名）：
  - `onoxm-auto-router.d.ts` —— **类型**，只给 TS 看，写在 `PresetContext.typesDir`（插件选项 `typesDir` 显式优先；未配置时取从 `pagesDir` 向上探测到的 `vite-env.d.ts` 所在目录，Vite 模板为 `src`），自动落在 `tsconfig.include` 内
  - `virtual:onoxm-auto-router/meta` —— **运行时数据**，由主插件在 `resolveId` / `load` 中提供，供增强包的 `resolveTarget` 解析对象形态；dev 与 build 走同一条通道，不落盘、用户零配置
  - 为什么运行时数据不能用磁盘文件：npm 包无法静态 `import` 用户项目里生成的文件（路径与包名都不固定）；虚拟模块由主插件解析，才是增强包唯一能直接 `import` 的载体
- **承载者：主包 + 两个可选增强包**（本节最靠前的结构决定，其余各条都建立在它之上）：
  - `@onoxm/auto-router-preset-react` —— 导出 `preset` 与增强版 `Link` / `useNavigate`；运行时**真的要** `import react-router`
  - `@onoxm/auto-router-preset-vue` —— 导出 `preset` 与增强版 `Link` / `useNavigate`；运行时**真的要** `import vue-router`。`Link` 是 `RouterLink` 的**薄壳**（attrs 与 slots 全透传，只为补齐 `[id]` 模式形态），原生 `RouterLink` 的 active 能力（`active-class` / `exact-active-class` / `v-slot` 的 `isActive`·`isExactActive`）因此原样可用
  - 主包（`@onoxm/vite-plugin-auto-router`）只多一个**类型专属**子路径 `./preset` 用来导出契约类型，**零新增运行时依赖、不认识增强包**。⚠️ 该出口本身是**暂住的**：契约形状可能随 1.0 前的包拆分迁移，不要在 README 里当作稳定公开 API
  - **依赖方向是反的**：增强包 `import type` 主包契约，主包对增强包零引用。因此「主包硬依赖子包」那条排除理由**不适用**
  - **为什么不做成主包子路径**：增强包必须写 `import { Link } from 'react-router'` 的真实代码，而主包全仓对 `react-router` **只有 `import type` 与生成字符串**（`src/virtual.d.ts`、`core/templates.ts` 的 `routeTypeSource`）。所以主包能一份 JS 共用 `.`/`./react`/`./vue`，增强包不能 —— 合并成一个包会让**每个 Vue 用户的依赖树上出现「未满足的可选 peer」**
- **触发方式**：`preset` 由用户显式传给主插件，**不传就不生成任何类型产物**。这比「无条件在 `configResolved` 里写盘」干净 —— 不需要类型增强的项目不该凭空长出生成件
- **为什么 React 侧必须是独立入口、不能进主包根入口**：它在运行时要 `import react-router`，而后者在主包是**可选 `peerDependencies`**。静态重导出不可条件化，一旦放进 `.`，没装 react-router 的使用者会在加载根入口时直接崩 —— 与 UnoCSS 把可选 peer 藏在 `unocss/astro` 子路径后面是同一个机制。**本版本把这个机制再推进一层：可选 peer 藏在独立包后面，而不是独立子路径后面**

## `to` 的三种形态与类型安全的分层

三形态的**补全来源是同一份类型产物**（路由元信息），所以「两种形态都有提示」并不意味着成本翻倍。

| 形态       | 能得到什么                                        | 参数级安全                |
| ---------- | ------------------------------------------------- | ------------------------- |
| ① 字符串   | 路径补全 + 动态段用 `` `${string}` `` 模板约束    | ✗ 只能到「前缀对 + 有值」 |
| ② 路径对象 | `path` 补全 + `params` 的**键与类型由 path 推导** | **✓**                     |
| ③ 命名对象 | 同上，且与 `path` 改名解耦                        | **✓**                     |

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

  - 生成时机**由 `preset` 是否传入决定**（在每次生成完成后写，含 HMR 增量重建），不传就完全不产生生成件；并需在 README 提示把生成文件纳入版本控制（「首次使用必读」一节已有同类说明可复用）。
  - **生成件位置已定：`vite-env.d.ts` 同目录**（`PresetContext.typesDir`）。该目录必然在 `tsconfig.include` 内（Vite 模板的 `src`），因此**不需要**再往 env 文件注入 `/// <reference path>`；`injectTypes` 只控制插件是否写 `vite-env.d.ts` 的虚拟模块 types 引用。

- **生成期**：`generator.ts` 在产出 `routes` 的同时产出**路由元信息**（`RouteRecord[]` + 派生的 `RouteMeta`），交给 preset。三形态都靠它，内容有三份：
  - `paths`：有序去重的最终路径模式列表；字符串形态的**类型联合**由增强包按它拼接（含动态段的模板字面量形式）
  - `patterns`：**路径模式 → 参数映射**（`{ '/order/detail/[id]': { id: 'string' } }`），对象形态的 `params` 校验靠它 —— 这是「参数级安全」的全部来源
  - `names`：路由名 → 路径模式，供 Vue 的 `RouteNamedMap` key 与 React 的 `{ name }` 形态
  - ⚠️ **这份元信息必须是管道最末端的产物**：已剥掉 `(group)` 段、**已应用 `path` 改名（`replacePath`）**、已去重、已排除 404 通配。若取自改名之前的中间结果，`user/index.config.ts` 里写了 `path: '/users/v2'` 的项目，补全里会显示 `/user` 而真实路由是 `/users/v2` —— 类型安全反而**引导用户写错的路径**。类型清单必须与运行时路由同源，并复用 0.11.x 定稿后的同一套解析逻辑，**不要另写一份**。
  - ⚠️ **路径模式的语法要选一种并对齐**：插件对外是 `[id]`（`replaceBracketsWithColon` 转成 react-router 的 `:id`），vue-router 内部用 `:id`。建议**对外一律 `[id]`**（与目录名、README 一致），生成给 vue-router 的 `RouteRecordInfo.path` 时再转 `:id`，避免用户看到两套语法。
- **为什么 React 侧必须自带封装（不能用模块增强替代）**：曾考虑「不导出新组件，直接 `declare module 'react-router'` 给 `to` 收窄」，核实 react-router 7.18.2 后**不可行** —— `To` 是 **type alias**（类型别名不参与接口合并）、`Path.pathname` 虽可合并但同名不同类型会直接报错、`NavigateFunction` 的接口合并语义是**追加重载**（新增签名会排在接受任意字符串的原签名之后），三条都收不窄 `to`。所以**增强版 `Link` / `useNavigate` 是必需的，不是可选糖**：只有自己声明 `to` 的类型才可能收窄。**这条不对称由上游设计决定，不是本插件的取舍** —— 对接 react-router 时不能假设它像 vue-router 一样可增强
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
- **运行时数据也要一条通道（别只想到类型）**：`resolveTarget` 在**运行时**需要真实的 `patterns` / `names` 数据，而 `.d.ts` 只给 TS 看。**已定：运行时数据走虚拟模块 `virtual:onoxm-auto-router/meta`**，由主插件的 `resolveId` / `load` 提供（dev 与 build 同一条通道）：
  - 早前设想的 `onoxm-auto-router.meta.js` 落盘方案**不可行**：增强包在 `node_modules` 里，不能静态 `import` 用户项目中的生成文件（包无法知道项目路径）；让用户把生成文件拷进源码目录又会破坏「零额外操作」
  - 「虚拟模块只在 dev 存在」是误解：插件同时实现了 `resolveId` 与 `load`，`vite build` 同样会请求这两个钩子，产物里是内联的数据
  - 增强包必须标记为不参与依赖预打包（`optimizeDeps.exclude`），否则 esbuild 在预构建时解析不到该 id
  - 类型与运行时数据都来自同一份 `RouteMeta`（`preset-runner` 每次执行时回传），不可能不同源
- **打包**：主包 `exports` **只增加一个类型专属子路径** `./preset`（`types` 条件 + 无 JS）；React 增强包 `@onoxm/auto-router-preset-react` 自己出 `exports`（`.` 与 `./navigation` 双入口）、自己声明 `react` / `react-router` 为 peer；Vue 增强包同理只需 `vue-router`（**不要照搬主包的 peer 列表** —— 这是本方案最容易被复制粘贴搞反的地方）。**版本强耦合在增强包与主包之间**，不是主包与框架之间：增强包的 `peerDependencies` 锁 `>=0.12.0 <1.0.0`（覆盖主包整个 0.x），增强包自身从 `0.1.0` 独立演进，到 `1.0` 才与主包同步。
- **HMR**：路由变化不影响运行时行为，只影响类型与元信息文件。已落地：首次 `buildStart` 与 HMR 增量重建共用同一入口，新增页面后元信息与生成件自动刷新；元信息未变化时按指纹跳过，不产生无意义写盘。

## `preset` 契约（2026-10-20 修订为函数式，已落地）

这一节定的是**主包与增强包之间过界的数据形状** —— 三个包唯一的共享面。原则：**主包只递数据、只写文件，其余全部由增强包决定**。⚠️ 唯一带「暂住」性质的是主包这个 `./preset` 出口本身（见「设计目标 · 承载者」），将来可升为独立契约包。

> 2026-10-03 的初版是「`Preset` 对象 + `emit(meta, ctx)`」。实现时改为**函数 + 返回值**：同一挂载点既能给两个增强包用，也能让用户自己写个内联函数产出清单，不必为此再引入第二个并行机制。初版无任何实现，改动零迁移成本。

### 主包 `./preset` 子路径导出的内容（仅类型，无 JS）

```ts
// ① 单条路由 —— 已剥分组、已应用 replacePath、已建树的末端结果
export interface RouteRecord {
  path: string // 对外语法，动态段统一 [id]
  name: string // 默认 = path；页面配置 name 覆盖
  params: string[] // 按出现顺序提取
  index?: true
  layout?: true
  notFound?: true
  componentKey?: string
  componentPath?: string // 相对 projectRoot
  groups?: string[] // (a)/(b) → ['a','b']
  layouts?: string[] // 由外到内，相对 projectRoot
  parentPath?: string // 顶层为 undefined；供扁平列表重建树
  config: Record<string, unknown> // 已剔除插件保留字段
}

// ② 元信息 —— 由 RouteRecord[] 派生，两侧共用
export interface RouteMeta {
  /** 有序去重的路径模式列表（类型联合由增强包自己拼） */
  paths: string[]
  /** 路径模式 → 参数映射；键用对外语法 `[id]`。参数级安全的唯一来源 */
  patterns: Record<string, Record<string, string>>
  /** 路由名 → 路径模式 */
  names: Record<string, string>
}

// ③ 回调入参
export interface PresetContext {
  framework: 'react' | 'vue'
  projectRoot: string
  pagesDir: string
  /** 虚拟路由模块 id，如 virtual:onoxm-auto-router/react */
  routesFile: string
  /** 扁平列表，顺序与路由树前序遍历一致 */
  routes: RouteRecord[]
  meta: RouteMeta
}

// ④ 返回值：不写盘，只描述要写什么
export interface PresetOutput {
  /** 待写文件；路径相对 projectRoot，且必须落在项目根内 */
  files?: PresetFile[]
  /** 追加进 `vite-env.d.ts` 的 `/// <reference path>` 行（**不含** reference 语法，由主包拼装） */
  references?: string[]
}

// ⑤ 增强包实现这个函数类型
export type Preset = (
  context: PresetContext
) => PresetOutput | void | Promise<PresetOutput | void>
```

主包只依赖 `Preset` 这一个类型。增强包导出的 `preset` 只要本身就是 `Preset` 函数即可，**不需要与主包共享实现**：

```ts
// @onoxm/auto-router-preset-react
export const preset: Preset // 结构满足 @onoxm/vite-plugin-auto-router/preset 的 Preset
```

**已决策（2026-10-22）**：不做工厂函数，直接导出预设函数，用法与 `log.tree` 一致 —— `preset: preset` / `preset: [preset, log.tree]`。原因是忘记写 `()` 时 preset runner 会把工厂函数当成一个不产出任何文件的 preset 静默跳过（`typeof result !== 'object'`），静静地什么都不生成。将来确需参数时再新增 `createPreset(options)`，不改变默认导出形态。

`RouteRecord.path` 与 `RouteMeta` 的键一律用**对外语法 `[id]`**：最终路由对象里是 react-router 的 `:id`，收集时统一转回；Vue 增强包生成 `RouteRecordInfo` 时再转回 `:id`。绝不能读 `cachedRoutes` 的原始路径 —— 那会绕开 `replacePath`。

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

1. **主包不 import 任何框架类型**：`RouteMeta` 全是可序列化的普通数据（`string[]` / `Record`）—— 这正是「一份元信息、两侧共用」在类型层的落地。框架相关的一切（拼接类型联合 / `RouteRecordInfo` / React 组件）只出现在增强包的 `preset` 里
2. **由主包写盘，不由增强包自己写** ⚠️：若让增强包自己 `fs.writeFile`，写盘就散落在多处，`projectRoot` 校验与「改不改用户 `vite-env.d.ts`」的控制权也会落到增强包手里 —— 主包必须能统一控制「我们改了用户哪些文件」
3. **`references` 由增强包返回、主包注入**：文件生成出来了、类型却没有被引入，等于静默不可用（本路线图反复警惕的失败模式）。用户要「完全不碰源码树」时用既有的 `injectTypes: false`，**该开关同时覆盖 preset 的 reference 注入** —— 一条开关管两条通道
4. **`preset` 是纯函数**：同一份 `PresetContext` → 同一份 `files`，便于单测、也是「指纹未变则跳过」成立的前提；增强包不持有状态，也不读磁盘

### 调用时机与重复执行控制（已落地）

初版设想的「`configResolved` 先写空骨架、生成后再补写」已废弃：元信息只能在异步生成完成后得到，写空骨架既多一条写盘路径，又会让首帧类型短暂为空。实现改为**只挂生成完成之后**：

- 首次 `buildStart` 与 HMR 增量重建共用同一个入口（`generateWithPresets`），因此「新增页面 → 元信息刷新」在 dev 期间自动跟随，不依赖 `tsc --watch`
- ⚠️ **不要在 `onCodeGenerated` 里再写一次**：那是第三条写入路径。元信息与文件写入必须是同一份数据的两个视图，由同一次生成产出
- **指纹跳过**：每轮生成后对 `routes` 做稳定序列化 + SHA-1；与上一轮相同则**完全不调用 preset**。`meta` 是 `routes` 的纯投影，其余上下文字段在实例生命周期内固定，不必参与指纹
- **写盘前内容比对**：即使指纹变化，文件内容与现有内容一致时也跳过写入 —— 避免 mtime 抖动导致 TS Server 重新检查、或 Vite 监听触发模块失效
- **失败不前移指纹**：任一 preset 抛错、产物路径重复、路径逃出项目根，整轮不提交，下一轮自动重试
- 指纹状态放在 `createPlugin` 闭包（不是模块级变量），多个插件实例互不干扰；dev server 重启后复位，首次生成必执行

稳定序列化需要处理 `JSON.stringify` 覆盖不到的情况：对象键排序、数组保序、`undefined` / `NaN` / `±Infinity` / `-0` / `BigInt` / `Symbol` / 函数（按源码）/ `Date` / `RegExp` / `Map` / `Set`、循环引用固定标记、`toJSON` 优先。实现见 `core/stable-stringify.ts`。

### 与 `log` 的关系（已决策：内置日志消费者，结构变化闸门）

曾评估「把 `log` 做成 `log.tree` / `log.json` 两个内置 preset」，早期结论是 0.12.x 不做（数据不足 / 触发语义不同 / 需新增运行时子路径）。**2026-10-21 修订**：0.12.x 落地为**内置消费者**，但不改变公开契约：

- `log.tree` / `log.json` 由新增的 `./log` 运行时子路径导出，作为 `preset` 数组里的特殊标记传入；由 `createPlugin` 识别为 `preview` 模式。
- **复用的是生成产物而非公开元信息**：标记不进入 `PresetContext`，渲染直接读 `GenerateRoutesOutput`（`routes` / `config` / `cachedRoutes` / `cachedConfigImports`），因此 `log.tree` 的布局容器与 `log.json` 的统计字段都不需要升格为公开契约。
- **触发语义改为结构变化**：标记与普通 preset 共享同一道元信息指纹闸门，只在路由结构变化时输出；**旧 `log` 选项保留**为废弃别名，仍是每次生成都打印（`log` 与标记冲突时直接报错）。
- stdout 纯度按模式分别保证：`json` 模式仅输出 JSON 载荷；tree 模式复用 `logAlways` 打印同样前缀的预览，全局 logger 仍处于关闭状态。
- **后续时机**：可观测性数据出口（`/_onoxm/routes.json`、增强后的 `log.tree` / `log.json`）落地时，数据出口与日志共用同一份内部快照。**已决策（2026-10-21）**：端点以插件选项 `devtools` 启用，不经 `preset`；`PresetContext` 不因此新增 `tree` / `stats`。**2026-12-06 修订**：完整浏览器 UI 已降级，先只做只读 JSON 出口，见「0.13.x — 开发期可观测性」顶部决策。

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
  /** 传入即启用：单个函数或按顺序执行的数组；不传行为与今天完全一致 */
  preset?: Preset | Preset[]
}
```

**为什么支持数组**：最常见的组合是「官方增强包 + 用户自己的清单生成」：

```ts
onoAutoRouter({
  preset: [
    reactPreset(),
    ({ routes }) => ({
      files: [
        {
          path: 'src/config/route-menu.json',
          content: JSON.stringify(
            routes.filter(route => !route.notFound),
            null,
            2
          )
        }
      ]
    })
  ]
})
```

多个 preset 顺序执行；任一 preset 输出同一路径即报错（不静默覆盖），全部成功后才统一写盘。不传时主包行为与今天**完全一致**（既有断言全绿）；`preset` 本身是无状态的，可以安全地作为模块级单例传入。

### 配套：`config.ts` 新增 `name` 字段（已落地）

路由名的覆盖入口（见「命名形态」，已定为 A + C）：

- `PageConfigBase` 接受 `name?: string`，并同步到 `src/virtual.d.ts` 镜像。已确认**透传行为分框架**：React 侧 `name` 在生成产物前剥离（react-router 无此字段），Vue 侧原生保留（vue-router 用它做命名路由）
- 参与**重复检测**：解析后的最终 name 重复在**生成期报错**（比对对象是「显式 name ∪ 路径派生 name」的全集，不能只比对显式的那部分）；`name` 非空字符串校验同样在生成期
- 未被显式覆盖时，name = 最终路径模式（0.11.x 的分组剥离与 `path` 改名**之后**的值）
- `name` 进入元信息的 `names`，同时作为 Vue 侧 `RouteNamedMap` 的 key

### 后续增量：嵌套树（不在 0.12.x 范围）

`preset` 当前只给**扁平列表** + `parentPath`，两个官方增强包都不需要嵌套视图（Vue 的 `RouteNamedMap` 是扁平键值表，React 的 `patterns` / `names` 也是查表）。菜单类消费方可以靠 `parentPath` 自行重建。

将来若需要，按**可选字段增量**扩展，不破坏现有契约：

```ts
export interface PresetContext {
  // …既有字段
  tree?: RouteRecordNode[] // 与 routes 同一批节点，只是嵌套视图
}

export interface RouteRecordNode extends RouteRecord {
  children?: RouteRecordNode[]
}
```

约束：`routes` 仍是前序遍历的扁平列表，`tree` 只是同一份数据的另一种视图，不引入第二套解析；新增字段全部可选，已有 preset 零改动。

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

**这意味着 Vue 侧三个形态全部白拿**：`RouteLocationAsString`、`RouteLocationAsPath`、`RouteLocationAsRelative`（带 `name` + `paramsRaw`）本来就是 `RouteLocationRaw` 的分支，收窄后自动获得补全与参数级校验 —— 用户即使继续 `import { RouterLink } from 'vue-router'`、**不改写法、零运行时**，也能拿到补全。

需要落实的三点：

- 生成件要为每条路由产出一个 `RouteRecordInfo<name, path, paramsRaw, params, childrenNames>` 五元组，其中 `path` 用 vue-router 的 `:id` 语法（转换规则见「实现要点 · 生成期」）
- **`TypesConfig` 标着 `@internal` 与 "ONLY FOR INTERNAL USAGE"**，且官方把类型化路由标为**实验性（4.4.0+）** —— 版本变动可能破坏生成件。对策：把 `vue-router` 的 peer 范围收紧到实际验证过的 minor，生成件头部写明产出包名（**2026-11-11 决定不写版本号**：生成件随源码提交，写版本会让每次升版都产生一次纯噪声 diff）；**必须实测 `apps/vue-test` 后再定稿**
- 官方文档自己给了 TIP：「这种方式繁琐且容易出错，强烈推荐用 unplugin-vue-router 自动生成」—— **本插件正是那个「生成方」**。一个约定式路由插件天然就是 `RouteNamedMap` 的生产者，这让 Vue 侧方案顺理成章，而不是绕路。**只是这个「生成方」的落点是增强包 `@onoxm/auto-router-preset-vue`，不是主包**
- **Vue 增强包与 React 增强包同形**：都实现同一个 `preset` 契约、都只做「接收元信息 → 编译成生成件 → 交回文件与 reference 行」，区别只在产物（Vue 为 `.d.ts` + 可选的 `/navigation` 薄壳，React 为 `.d.ts` + 运行时组件，两者的运行时数据都来自主包的 meta 虚拟模块）。这样主包只需认识**一个**结构，两侧差异全部落在增强包内部

**已补齐的一层：`/navigation` 运行时入口（薄壳）**。原生 `RouterLink` 没有 `{ path: '[id]' 模式 + params }` 这一形态（`RouteLocationAsPath` 只接受已填好的字符串），因此补一个薄壳：

- 只改写 `to`，其余 props / 插槽 / `replace` / `state` 全部透传，**不改变 vue-router 的原生体验**
- 字符串与原生 `{ path }` / `{ name }` 原样交付；仅「项目自己的路径模式 + params」与「派生名」需要在运行时换算（后者借 `virtual:onoxm-auto-router/meta`）
- 与 React 侧的差异刻意保留：vue-router 原生支持 `{ name, params }`，显式 name 不做任何编译；React 侧没有这个原生能力，才需要完整 `resolveTarget`
- 用户仍可直接用 `RouterLink`：类型化路由已由生成件覆盖，`/navigation` 只是「多一层 `[id]` 模式形态」

**官方的宽松边界（实测 4.6.4）**：`name` 会被收窄到 `RouteNamedMap` 的键，`params` 的键也受校验；但 `RouteLocationAsPathTyped.path` 是 `_LiteralUnion<Path>`（字面量 `| string`），且 `params` 在命名/路径形态里都是可选的 —— 因此 `{ path: '/拼错' }`、`{ name: '/user/[id]' }` 漏传参数都**不会**编译报错。`/navigation` 的 `to` 保留原生 `RouteLocationRaw` 分支，只额外叠加 `[id]` 模式 + `params` 形态（可补全路径、校验键名；漏传在运行时抛错），不为了严格而破坏原生写法。这一点在 README 里如实写明。

**仍未解决的**：模板补全依赖 Volar / `vue-tsc` 的类型检查（`<script setup>` 与模板都要在 TS 管辖内），纯 JS 项目（如 `apps/vue-js-test`）拿不到提示。这条要在 README 写清适用条件。

**与 React 侧的对照**：两侧 `to` 形态一致，但 Vue 侧靠「官方增强点 + 生成声明 + 可选薄壳」，React 侧靠「自带封装 + 运行时解析」—— 这就是「一份元信息、两侧落地不对称」的来源。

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
- 主包在**不传 `preset`** 时的行为完全不变：不产生生成件、不改 `vite-env.d.ts`（现有断言应全绿）
- README 中英双语 + 迁移指南（说明可与原生并存、如何逐步迁移、逃生口的边界）

## 风险与依赖

- **强依赖类型声明链修复**：`plugin-optimization.md` P0-1（dts `include` 漏 `core` / `parser` / `utils`，导致消费端符号退化为 `any`）必须先修，否则类型安全功能在消费端形同虚设。
- **Vue 侧挂在上游的实验性接口上**：`TypesConfig` 标着 `@internal`，类型化路由官方标为实验性（4.4.0+）。生成件的稳定性取决于 vue-router 的版本策略 —— 收紧 peer 范围、生成件头部写明产出包名、并在 CI 里用 `apps/vue-test` 锁住实际行为。
- **Vue 侧依赖 Volar / `vue-tsc`**：模板补全只在 TS 管辖的项目里生效，纯 JS 项目拿不到。这是能力边界而非缺陷，需在 README 讲明。
- **`resolveTarget` 与 `patterns` 漂移**：React 侧的运行时解析与生成期的类型产物必须同源。一旦漂移，症状是「编译期通过、运行时 404」—— 最隐蔽的失败模式。对策：解析器与生成期共用同一份元信息，并加「给定元信息 → 解析结果」的单测。
- **测试成本**：类型测试需要引入新的工具链与断言写法，是本次的主要额外开销。
- **生成类型可能陈旧**：dev 期间已由 HMR 增量重建覆盖（新增页面后自动刷新）；但 dev server 未运行、只用 `tsc --watch` 的场景无法感知文件新增，仍可能出现「路由存在却报错」，需在 README 讲明「先启动 dev server」。
- **与官方能力的确切差异（已核实，对外说明必须写准）**：两侧的官方现状完全不同，这是最容易讲错的一节。
  - **Vue 侧 —— 官方已有这个能力**：vue-router 4.4+ 的「类型化路由」（实验性）。本插件不是发明者，而是 **`RouteNamedMap` 的生成方** —— 对接官方机制、不另造机制。对外必须这样表述，否则会被认为在重复造轮子。
  - **React 侧 —— 官方没有**。React Router 7 的 framework mode 确有类型安全，但**不是**对 `Link to` 的路径字符串做校验：它的类型安全来自 `+types` 代码生成与 `href('/products/:id', { id })` 这个**「函数 + 参数对象」**写法。**`Link to="/typo"` 官方并不报错** —— 本地 `react-router@7.18.2` 的 `.d.ts` 印证了这点：`To` 是 type alias（`string | Partial<Path>`），无法收窄。
  - RR7 给出的类型安全答案是**改用法**（`href()` + 参数对象），与本功能「保持既有写法、只加类型」的定位不同 —— 这恰好是 React 侧存在的理由，也是必须写进 README 的对比。
  - 对外讲清三条：① 校验对象是 `Link to` / `useNavigate` 的**路径与 `params`**（RR7 不做）；② 不要求 framework mode（library / data mode 即可）；③ 同一份元信息同时供 React 与 Vue。
  - 最接近的对照物是 **Next.js 的 typed routes**（它确实校验路径字符串）；TanStack Router 则是「补全体验接近、但用法需改写」。
- **与 React Router 7 类型体系的耦合**：`Link` / `useNavigate` 的类型签名版本间可能变动 → 收紧 `react-router` 的 peer 范围，责任落在 **React 增强包**上。
- **契约类型暂住在主包（C1 的代价）**：`preset` 的接口与 `RouteMeta` 形状定义在主包的类型出口里，而主包的 `core/` 类型**正在变动**（0.11.x 就在改路径解析）。风险是「内部类型换个地方漂移」。对策：该出口标注为**暂住**、不写进稳定 API 承诺；两个增强包对主包锁同 minor；若 0.13.x 出现第三个消费方，按 C3 抽独立契约包。
- **增强包与主包的版本耦合**：增强包消费的是主包产出的元信息**形状**，不是稳定公开 API。主包 minor 内改一次元信息字段，两个增强包可能同时失配 —— 症状是「类型生成成功但补全全错」或运行时 `resolveTarget` 解错。对策：锁同 minor + 生成件头部写明产出包名（不写版本号，否则每次升版都产生纯噪声 diff）+ 用 `apps/*` 各锁一条端到端断言。
- **`preset` 未传时的静默降级**：这是本方案唯一残留的「静默」风险 —— 用户装了增强包但忘了把 `preset` 传给插件，`Link` 会退化成宽类型（补全没了但不报错）。对策：增强包在模块加载时无法感知，但**主插件可以在检测到「项目装了增强包、却没有传 `preset`」时打一行提示**（类似 P5 的口径：失败要可观测）。**已落地（2026-10-31）**：`createPlugin` 的 `configResolved` 读项目 `package.json` 的四个依赖字段（`dependencies` / `devDependencies` / `optionalDependencies` / `peerDependencies`），命中对应框架的增强包且 `preset` 未传（`undefined` 与 `[]` 都算）时 `warn` 一行，指引补 `preset`；不改变任何运行时行为。
- **`generationParams` 是模块级变量**（`createPlugin.ts` 的 `let generationParams`）：多个插件实例会互相覆盖。`preset` 是新入口，**不要挂到那个状态上**，要从 `createPlugin` 的闭包走。

## 待决策

已定：

- **路由名的生成规则（原第 1 条，2026-10-03 拍板）**：**A 起步 + C 作为覆盖**，B 不做主规则。即默认取**最终路径模式**为 name，`config.ts` 可写 `name` 覆盖，解析后重复即生成期报错。⚠️ 配套结论：**默认规则下 name 与路径改名不解耦**，解耦只由「显式写 `name`」提供 —— README 必须按这句写，不能讲成 A 自带解耦。这条同时决定 Vue 侧 `RouteNamedMap` 的 key
- **React 侧支持 `{ name }` 命名形态（原第 1 条，已落地）**：Vue 侧因 `RouteNamedMap` 天然带 name，不做反而两侧不一致；实现靠 `names → path` 映射与 `resolveTarget` 分支（**落在增强包里**）。它是「显式 name 换取改名解耦」在 React 侧的落点，两侧形态因此一致
- **逃生口的强度（原第 2 条，已定）**：`to` 的联合里**保留** `string` 宽分支（`StaticPathUnion | (string & {})`）。保留 → 外部链接、模板拼接都能过，但字符串形态的拼写检查只对字面量收窄；收紧 → 拼写检查最强，但会拒掉合法用法。「只加类型、不改写法」优先，代价已写进 README。⚠️ 注意不能写成裸 `string | ...`：裸 `string` 会归并掉字面量，补全随之消失（`LiteralUnion` 模式的意义就在这里）
- **Vue 不支持分组布局，生成期直接报错（2026-11-01 拍板）**：vue-router 要求每条记录都有 `path`，不占段容器只能写空串；但**顶层**的 `''` 会被归一化成 `/` 并压过首页路由（实测：`resolve('/')` 命中容器、默认子路由不渲染）。而「不占段布局」要求目录路径的每一段都是分组（`isPathlessLayoutDir`），只要出现真实目录段就不再是这种容器 —— 即容器**必然**落在顶层、没有父路由可挂。React 的 pathless layout 不占用任何 URL，不受影响。选择「生成期报错 + 出口（布局配置写显式 `path`，或把壳放进真实目录如 `user/__layout__.vue`）」，不选「静默丢布局」也不选「造合成根路由」（合成根没有组件，会把整棵树 `matched[0]` 打空）。demo 因此删掉了 `(marketing)/__layout__.vue`，分组只演示「分组 + 页面」

后续增量（**已落地于增强包 `0.2.0`**）：

1. **`useParams`（2026-11-06 定方案，2026-11-11 落地）**：原生 API 做不到「按当前路由推导参数类型」—— React 的 `useParams()` 返回 `Readonly<Params>`（字符串索引），Vue 不带泛型的 `useRoute().params` 是全部路由参数的并集，二者都与 `patterns` / `RouteNamedMap` 无关。这正是增强包要补的缺口。
   - **API**：两侧同名 `useParams<P extends keyof PatternMap & string = never>()`，返回 `[P] extends [never] ? <原生类型> : PatternMap[P]`。React 默认 `Readonly<Params>`、Vue 默认 `RouteParamsGeneric` —— 不传泛型时与各自原生完全同型（可直接替换原生写法，既有代码不受影响）；传模式字面量时得到精确参数对象，多写或拼错的 key 直接编译报错
   - **为什么是显式泛型而不是自动推导**：类型系统看不到运行中的 location，返回类型无法由「当前 URL」反推。唯一替代是「页面配置里声明 schema、由生成件把它绑到组件」，会侵入页面配置格式，代价大于收益 → 不做
   - **运行时零逻辑（与原方案的偏差，2026-11-11）**：原计划用 `meta.patterns` 转成 `:id` 后按序 `matchPath(location.pathname)`。实测后否决：① 模式顺序即目录遍历顺序，`/user/[id]` 与 `/user/new` 这类静态/动态并存时**前者可能先命中**，与路由器的优先级规则不一致；② `matchPath` 无论如何都校验不了泛型 `P`（类型参数运行时被擦除），收益为零。改为直接转交框架：React 调原生 `useParams()`、Vue 返回 `route.params` —— 借用路由器自己的匹配结果（含父路由继承的参数），「未命中返回空对象、不抛异常」天然成立
   - **Vue 侧的偏差**：不需要内部的 `matched` → name 查找，`route.params` 本身就是合并后的结果且保持响应式；`PatternMap` 在 Vue 侧同样由生成件提供，因此两侧模式键语法一致（都用 `[id]`，不是路由名）
   - **值类型保持 `string`**：路径参数运行时就是字符串。`{ id: number }` 这类解析（参数 schema + 与 `Link` / `resolveTarget` 的序列化规则配对）属于更大的设计，**不在本项范围**
   - **验收**：① `useParams<'/user/[id]/[uid]'>().id` 为 `string`、`.idx` 编译报错；② `useParams()` 与原生同型可互换；③ 未匹配场景不抛异常（由框架保证）。①② 用两个 demo app 的 `tsc -b` / `vue-tsc -b` 配合 `@ts-expect-error` 探针验证（探针验证后已移除）。⚠️ 仍缺**常驻**的类型测试（曾计划在此项内解决，实际未做），与「类型测试进 CI」一并推迟

已定（命名，2026-10-03）：

- **包名**：`@onoxm/auto-router-preset-react` / `-vue`（目录 `packages/preset-{react,vue}`）
- **契约侧名字**：`preset` / `Preset` / `PresetContext` / `PresetOutput` / `RouteRecord` / `RouteMeta`；映射字段收在 `RouteMeta.patterns` 里，**不导出** `PatternMap` 之类单名。`RouteMeta.paths` 是运行时 `string[]`，字符串形态的类型联合由增强包按它拼接；不引入 `RoutePath` 别名（别名只会给「未生成时退化为宽类型」多绕一层）
- **两侧增强点名字**：Vue 侧 `TypesConfig`（**上游 vue-router 定的，我们无权选**）、React 侧 `RouteRegistry`（我们自己的）。二者**不是候选关系**，见「`preset` 契约 · 两侧的增强点名字不对称」
- **产物路径**：`onoxm-auto-router.d.ts`（类型）+ `onoxm-auto-router.meta.js`（运行时数据），写在 `PresetContext.typesDir` —— 即 `vite-env.d.ts` 所在目录（Vite 模板为 `src`，env 在根时为空串），因此自动落在 `tsconfig.include` 内，**不需要任何 `/// <reference path>`**；**默认要求纳入版本控制** —— TS 不执行插件，忽略后 CI 会静默失去全部类型校验，仅当流水线保证「先重新生成再 typecheck」时才可加入 `.gitignore`；生成件本身**不参与格式化**（否则每次构建都产生一次无意义 diff，已在 `oxfmt.config.ts` 里忽略）。**已决策（2026-10-22）**：不用项目根的 `.onoxm/` 隐藏目录，也不用根目录放置生成件（必须靠 env 里额外一行引用，且生成件缺失时 TS 报「文件不存在」）；文件名统一带 `onoxm-` 前缀，避免覆盖用户手写的同名文件；`node_modules/` 内的方案同样不采用（会被安装清掉、编辑器不监听）。**`vite-env.d.ts` 只承载虚拟模块的 types 引用**（由 `ensureVirtualModuleTypes` 维护），这一行不依赖任何生成文件 —— 未配置 `preset` 的项目只多这一行，不产生额外文件。`PresetContext.typesDir` 由 `resolveTypesDir(projectRoot)` 统一解析，与 env 文件位置保持一致

---

# 0.13.x — 开发期可观测性：路由浏览器（`/_onoxm/routes`）

> **决策（2026-12-06）：完整浏览器 UI 降级，优先做数据出口。** 路由语义（分组段剥离、`__layout__` 的 index 层、`path` 改名）已经稳定，`log.tree` / `log.json` 与 `preset` manifest 已覆盖主要排查场景；约 1050 行「无构建、无类型、无测试」的内联 CSS/JS 维护成本，以及 `vite dev --host` 下的源码暴露面，不再匹配收益。因此：
>
> 1. **0.13.x 不做 `/_onoxm/routes` 完整 UI**，不再作为 0.13.x 的必做项。
> 2. 先做**只读数据出口**，按顺序：
>    - `/_onoxm/routes.json`：复用 `RouteSnapshot`，只读、仅 dev、默认关闭；无 UI、无内联 JS/CSS。
>    - 增强 `log.tree` / `log.json`：补最终 `path`、来源文件、配置来源（内联 / 独立模块 / `*.config.*`）。
>    - 在文档里补 `preset` manifest 的可视化示例，让用户自行消费。
> 3. UI 只在出现真实需求后再做**裁剪版 v1**：树 + 最终路径 + 组件/来源文件 + 配置摘要；不做 `virtualCode` / `sourcePreview`；默认关闭、固定 localhost、文档标注 experimental，并保留 `--host` 暴露提示。
> 4. **重新评估条件**：有用户明确反馈「最终路径 / 布局 / 分组看不懂」，或插件开始面向中大型项目、复杂 `__layout__` + group + `wrap` 组合成为主要使用场景。

## 落地顺序（2026-12-06）

1. **只读 JSON 端点** `/_onoxm/routes.json`
   - 复用 `core/route-snapshot.ts` 的 `RouteSnapshot`，不新增第二套序列化；
   - 仅 dev、显式 `devtools` 开启、默认关闭；未开启时端点不存在；
   - 只返回结构化数据，不返回 HTML / 虚拟模块源码；`--host` 文档照常提示暴露面；
   - 验收：`apps/react-test` / `apps/vue-test` 下返回结构与 `log.tree` 一致；未开启时 404；`log.json` 输出不变。
2. **增强 `log.tree` / `log.json`**
   - `log.tree` 增加最终 `path`、来源文件、配置来源（内联 / 独立模块 / `*.config.*`）等展示信息；
   - `log.json` 只做**向后兼容的可选字段新增**，并同步更新 inline snapshot；
   - 验收：现有断言更新后全绿；纯组件内容编辑仍不打印。
3. **`preset` manifest 可视化文档**
   - 不改 `preset` 契约，只补一个「用 manifest 自行渲染路由树」的示例；
   - 验收：中英文文档各一节，示例可直接消费。
4. **UI（延后，不排期）**
   - 仅在满足「重新评估条件」后启动；
   - 裁剪版 v1 范围：树 + 最终路径 + 组件/来源文件 + 配置摘要；
   - 不做 `virtualCode` / `sourcePreview`；默认关闭、固定 localhost、标注 experimental。

## 来源与定位

已有独立实现（当前放在本地 `E:\desktop\devServer\`，约 1050 行有效代码、零外部依赖）：在 dev 下注册一个只读端点 `/_onoxm/routes`，用浏览器查看完整的路由结构。

**定位是「开发期可观测性」，不是面向运行时的功能** —— 不进任何 bundle、不影响产物、随主包发版。原计划纳入 0.13.x；**2026-12-06 修订：完整 UI 降级，先做只读 JSON 出口，见本节顶部决策与「落地顺序」。以下完整 UI 描述仅作为将来裁剪版的参考。**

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

- **前置条件（均已闭环，2026-10-15，见 `docs/plugin-optimization.md` 的 P9）**：序列化已收敛到 `core/route-snapshot.ts`（快照 + 投影）；`generateRoutes` / `generateRoutesTemplate` 已回传 `GenerateRoutesOutput`（`code` / `routes` / `config` / `cachedRoutes` / `cachedConfigImports` / `cachedConfigs`）。本功能只剩「中间件 + 模板」，届时在 `RouteSnapshot` 上补超集字段（见上表「独有」列）即可
- **集成点**：`vite-plugin/createPlugin.ts` 的 `configureServer`（现只有 `devServer = server`，供 HMR 用）。快照的暂存挂到 `onCodeGenerated` 最自然。
- **目录与依赖**：`types.ts` / `transform.ts` 用的是 `../core/...`、`../utils/...`，预期落在 `packages/plugin/src/devServer/`。纯字符串 HTML + 内联 CSS/JS、无 CDN，符合插件「零运行时 dependencies」的设计。

## 落地时必须处理的三件事（仅做 UI 时）

1. **删掉 `route-explorer.ts`（949 行）** —— 全目录零引用，是拆分前的遗留实现（`index.ts` 注释仍写着 `from './route-explorer'`），不要跟着拷进来。按有效代码算约 1050 行。
2. **端点只注册在 dev**（`configureServer` 本身就只在 dev 触发 ✓），但 `vite dev --host` 时同网段可访问，会把完整的虚拟模块代码（含源码路径、页面配置内容）暴露在 HTTP 上 —— README 需提示。
3. **讲清 586 行内联 CSS/JS 的维护定位**：无构建、无类型检查、无测试。dev-only 所以可接受，但要明确它是「一次性写就的模板」，不随主包类型体系演进。

## 验收标准（仅做 UI 时）

- `/_onoxm/routes` 在 `apps/react-test` 与 `apps/vue-test` 下均可打开，树结构与 `log: 'tree'` 一致
- **0.11.x 的三项能力在页面上肉眼可验**：`(group)` 段已剥离、`__layout__` 的 index 层存在、`path` 改名后的最终路径正确 —— 这是它纳入计划的核心理由，应作为验收项而非附带
- 数据层归一后 `log: 'json'` 输出不变（既有 inline snapshot 断言全绿）
- README 中英双语各补一节：dev-only、`--host` 暴露提示、与 `log: 'json'` 的分工

## 发布形态：同包 + 独立入口 + 懒加载

**结论**：既不是常驻主入口，也不是新 npm 包。判据只有一条 —— **包边界只有在两端各有一个真实接口时才划算**：0.12.x 两侧都有（用户侧 `import { Link } from '@onoxm/auto-router-preset-react'`；数据侧是 `preset` 契约 + 磁盘上的元信息文件），所以跨包；本功能两侧都没有（用户只是打开一个 URL、不 import 任何东西；数据来自插件实例闭包里的 `cachedRoutes` / `GeneratorConfig`），所以留在同包。同一个判据、不同结论，差别在接口，不在包大小。

- **为什么跨包会卡在数据上**：Vite 插件之间访问不到对方的内部状态。三条出路的代价依次是「复制一遍用户的 `pagesDir` 扫描器（两套解析漂移）」「主插件长出扩展 API（0.12.x 的 `preset` 正好把这条从大承诺变成现成通道）」「子包做成纯渲染器，代价最小但那份快照就必须冻结成公开契约」—— 无论哪条，都要先把「数据以什么形状过界」定死
- **不要走「optional peer + 检测到才启用」**：`plugin-optimization.md` 附录里的 `bundleTypes` 就是 optional peer，缺失时**打印一行提示后静默跳过**；可观测性工具最怕静默不可用。0.12.x 的 `preset` 不走这条路（显式传入，不传就是不启用）
- **同包内的做法**：代码落 `packages/plugin/src/devServer/`、**代码分割**，由 `configureServer` 里 `await import()` 在端点被访问时加载；**`vite.config.ts` 的 dts `include` 必须纳入 `src/devServer/`**（否则重演 P0-1 的类型链断裂）；不新增 `exports` 子路径（公开面只增加 `devtools` 选项；端点由中间件提供，数据走内部共享模块）；约 1050 行源码的产物只是服务端 chunk 里的几十 KB 文本，**不进用户 app bundle**；启用与否由 `devtools` 选项控制，不需要额外的 `./explorer` 入口
- **什么时候才该跨包**（任一条成立才重新评估）：① UI 演化到需要框架组件（对齐用户 app 的框架版本，`@tanstack/router-devtools` / `@nuxt/devtools` 独立成包的原因）；② 数据契约稳定（1.0 后）且出现第三方想消费路由快照；③ 包体积成为可感知问题；④ UI 迭代快到每次都要发插件版本。**前置条件**：先拆得出一个公开契约包（UnoCSS 的 `@unocss/core` 等价物）—— 本功能的等价物是包内 `core/` 的内部类型，尚未公开且正在变动，没有这一层，跨包只是把「内部类型」换个地方漂移
- **三条硬规则**（按 `unocss@66.10.2` 的实际结构核实，约束根入口与子入口的位置）：① 根入口里的符号，其来源包必须是**硬依赖**，否则缺包会连坐整个入口；② 可选依赖只能藏在**独立入口**后面（UnoCSS 是独立子路径，0.12.x 起升级为独立包），用户不 import 就不进模块图；③ **静态重导出不可条件化** —— 「装了才导出」这种写法不存在

## 形态决策（2026-10-21）

- **启用方式：插件选项 `devtools?: boolean | { path?: string }`，默认关闭**。不传就不注册中间件、不产生运行时开销；显式传入才启用，与 0.12.x `preset`「显式传入才生效」的口径一致。
- **不放进 `preset`**：`preset` 是纯函数产物管道（指纹跳过依赖这一前提），而端点在 `configureServer` 注册、需要长期持有最新快照、且只在 dev 存在。塞进 `preset` 会要求 `PresetContext` 暴露 `server` 与注册钩子，把 `./preset` 从纯类型出口变成运行时出口，并让每个 preset 作者自行保证中间件幂等。
- **不做伴生插件**：`plugins: [onoAutoRouter(...), routeInspector()]` 需要显式传递主插件实例或共享内部状态，API 更繁；端点与插件同生命周期，做成选项最直接。
- **数据层统一、配置层分开**：内部按「快照消费者」组织 —— `log.tree` / `log.json`、端点、`preset`（公开扁平 manifest）读同一份快照，不各写一份序列化；`preset` 契约不变。
- **保留后续拆分空间**：若 UI 演化到需要框架组件或第三方依赖，再按「什么时候才该跨包」的条件评估；届时可加独立入口而不动 `devtools` 选项语义。

## 待决策

1. **数据出口路径**：JSON 端点固定为 `/_onoxm/routes.json`（与将来 UI 的 `/_onoxm/routes` 分开）；固定值更简单，可配置需评估与用户自身 dev 中间件的冲突。倾向固定。
2. **是否提供关闭开关**：**已定（2026-10-21）**：以 `devtools` 选项显式启用、默认关闭，详见「形态决策」。体积与开销都极小，但显式启用可避免「端点悄悄暴露」。
3. **快照刷新时机**：随每次重建同步刷新（开销摊在构建），还是请求时按需重算（每次请求重算整棵树）。
4. **内联 CSS/JS 是否拆成独立文件**：仅适用于将来的 UI；JSON 出口无此问题，UI 延后期间不处理。

> 原「发布形态」一条已定案并移入上节：同包 + 插件选项启用 + 代码分割懒加载，**不是新包，也不是「元包 + 子包重导出」**。

---

# 0.12.x 之后 — 配置内联（`routeConfig`，0.12.x 已实现）

把 `*.config.*` 的配置**内联进组件文件**。本节记录 2026-10-16 / 11-13 的定案、**动工前置（依赖分析的实现成本评估）**，以及 2026-11-14 的**定位修正与技术路线收窄**。与旧条目冲突时，以「决策（2026-11-14）」为准。

> **状态（2026-12-05）**：0.12.1 已实现开关（默认关闭）与提取器；0.12.2 完成严格 L2 引用检查、字段取值校验、默认名形状告警与文档；0.12.3 完成 **transform 剥离**；0.13.0 完成**独立配置模块出口**与**自动迁移选项 `migrateConfig`**。配置内联功能已全部落地，剩余 1.0 的 `*.config.*` 退役，见「修正后的发布拆分」。

## 决策（2026-10-16）

React / Vue 统一为**导出一个 `routeConfig` 对象**：

```tsx
// pages/about.tsx
export const routeConfig = { title: '关于', asIndex: true }

export default function About() {
  return <div />
}
```

```vue
<!-- pages/about.vue -->
<script lang="ts">
  export const routeConfig = { title: '关于', asIndex: true }
</script>

<script setup lang="ts">
  // ...
</script>
```

- **类型口径**：`routeConfig` 的**形状**必须与 `*.config.*` 默认导出的对象一致（对象字面量 / `defineConfig({...})` / 箭头或函数返回对象 —— 复用 `getDefaultExportContent` 的既有有效性规则）。
- **形状不符 → 静默跳过，不报错**：`routeConfig` 是常见名字，用户可能在本文件里定义同名对象或函数作别的用途，报错会把这些合法写法打成错误。**这是本仓库「不静默报错」原则的一处有意识例外**（与「空布局配置直接删除」同一性质）。
- **能力口径**：按**「内联配置可以引用组件文件里的其它顶层定义与 import」**推进，即**不收窄**现有能力（今天 `*.config.*` 已支持 `import { fetchUser } from '../api'` + `loader: async () => ...`；React 侧 `PageConfig` 保留了 `RouteObject` 的 `loader` / `action`）。正因如此，**`routeConfig` 不需要宏**。
- **Vue 侧不用 `definePage()` 宏，用普通 `<script>` 块的命名导出**：宏需要「擦除」（不擦就是运行时 ReferenceError）与 SFC 编译依赖（或脆弱的文本定位），且上游官方明确「不能用变量、不支持 `beforeEnter`」；命名导出是**真导出**，无需擦除、无需新增依赖、能力不退化，与 React **同机制、同提取管道**。上游 `<route>` 自定义块的取舍登记在此备查：它是纯 JSON/YAML 数据块，提取简单，但连 `defineConfig()` 都放不下。

> **已被 2026-11-14 取代**：上一条「内联配置可以引用组件文件里的其它顶层定义」与「形状不符静默跳过」不再成立。现行口径是**严格 L2**（只允许字面量 + import 绑定 + 全局自由标识符）与「默认名告警、自定义名报错」，见「决策（2026-11-14）」。

## 前置：依赖分析的实现成本（2026-10-16 评估，已被取代）

> 本节记录的档 1 / 档 2 闭包方案已在 2026-11-14 被「严格 L2」取代，仅作决策历史保留；实现现状见文末「当前实现现状」。

现状的搬运机制是**全量搬运**（`scanner.ts` 的 `getDefaultExportContent`：顶层定义全部重命名提升进生成文件、import 全部搬进生成文件），这只对「只有配置、没有组件代码」的小配置文件成立。内联后必须改为**最小闭包搬运** —— 从 `routeConfig` 出发，只搬「它（传递）引用到的本文件顶层定义」与「这些定义引用到的 import」，**组件自身的定义与 import 原样留在原地**。

| 档位               | 做法                                                                                                             | 成本                                                                                                                                                 | 风险                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 档 1（启发式闭包） | 用「本文件顶层定义名集合」+「这些名字在 `routeConfig` 表达式的词法文本里是否出现」求传递闭包，**不做作用域分析** | **低**：复用既有词法扫描（字符串/正则感知、`findMatchingBracket`、`replaceIdentifierOutsideStrings`），只新增「顶层定义清单 → 引用名集合」的闭包循环 | 与顶层定义**同名**的局部变量会让闭包**多收**（多搬一个纯常量，通常无害）；反向的 shadow 漏判会让生成文件**悬空引用** |
| 档 2（精确作用域） | 在词法层之上加绑定识别（函数/箭头参数、解构、块级 `const`/`let`、`catch` 变量、`for-of` 变量……）                 | **高**：这是**新增能力**而非复用 —— 现有扫描器是词法级、不做作用域                                                                                   | 漏判局部绑定 → 多搬（副作用扩大）；漏判自由标识符 → 悬空引用（**报错点在生成产物、不可定位**，与 P5-3 同类）         |

**结论：档 1 先做，档 2 只在被真实用例打脸时再做。** 判据是「同名局部变量」的出现率 —— 动工前建议先拿一个带 `loader` + `import` + 同名局部变量的页面做**最小原型**量一次漏判率，再定档位。

### 其余已识别成本（非算法）

1. **「配置用到的本文件 `type` / `interface`」也要一起搬**（搬函数时签名引用会跟着走），否则生成文件 tsc 报错 —— 类型侧的传递闭包比值侧更容易漏。
2. **`hasNamedExport` 规则反转要分流**：`*.config.*` 必须继续**拒绝** named export（现状 warn + skip），组件文件必须**接受** `routeConfig`。并存期先按「文件名是否匹配 `configPattern`」分流，再走各自的提取规则。
3. **扫描面从「只读 config 文件」扩到「读所有页面文件」**：增量缓存键、mtime 跟踪、HMR 粒度（`hmr-controller.ts`）都要跟着改；`cachedTopLevelDefs` / `cachedFunctions` / `cachedConfigs` 的**失效粒度要从文件级降到符号级**。
4. **Vue 侧定位必须限定在 `<script>` 块内**：SFC 的 `<template>` / `<style>` 里可能出现同名文本。只需标签边界扫描（不需要 SFC 编译），但同属「字符级扫描」面 —— 必须字符串/注释/正则感知。
5. **失败模式需要不变式兜底**：生成文件里被引用的标识符必须有对应定义或 import —— 可作为一条不变式用例（与 P10 的 `findMissingIndexShell` 同一思路），否则漏判的报错点会落在产物而非用户源码。

## 迁移口径（照 `type: 'wrap'` 的先例）

`.config.*` **保留至 1.0**：内联与独立配置**并存**，不标 `@deprecated`、行为不变，但 0.13 起对使用中的文件输出一次性提示（计划 1.0 移除）；1.0 移除，前提是「独立配置模块出口」已落地（**0.13.0 已落地**，见「决策（2026-11-14）」）。同一页面两者都写时**生成期报错**（见决策 2）。

## 决策（2026-11-13）

1. **范围定为 B**：布局 + 页面全部内联；A（只内联布局）不再作为备选。~~`*.config.*` 整体退役~~ —— **2026-11-14 更新：1.0 退役，前提是提供「独立配置模块 + 显式 import」出口（见下节）**。
2. **并存直接报错**：同一页面同时存在内联 `routeConfig` 与独立 `*.config.*` 时，生成期抛错，不做「内联优先」的静默覆盖。
3. **档位先量后定**：动工前先做最小原型，量档 1 启发式闭包的漏判/多搬率，再决定是否需要档 2。
4. **功能走开关**：新增插件选项 `routeConfig?: boolean | string` —— `undefined` / `false` 关闭；`true` 开启并使用默认导出名 `routeConfig`；字符串则开启并使用该导出名。关闭时页面文件不参与配置提取，生成结果与现状逐字节一致。**关闭 = 回退到 `*.config.*`，不表示失去配置能力**。~~实现完整后再于 minor 中改为默认开启；`*.config.*` 退役时选项收窄为 `string`~~ —— **已被 2026-11-14 修正：长期保持 opt-in，不默认开启；选项保持 `boolean | string`，不随退役收窄**。
5. **发布拆分**：patch 只放「开关关闭时零行为差异」的内部改动（扫描输入扩展到页面文件、缓存粒度细化、`hasNamedExport` 规则分流）；可观测的新能力（并存报错、校验告警、transform 剥离）统一进 minor，changeset 与 CHANGELOG 也只在 minor 记一条。~~默认开启、`*.config.*` 废弃警告~~ 已随 2026-11-14 的定位修正撤回；**2026-12-06 恢复为「使用提示」**——不默认开启、不阻断，只在用到独立配置时每个文件提示一次。

## 前提条件（2026-11-13）

1. **必须与页面组件同文件**：只从该页面文件自身读取 `routeConfig`。`export { routeConfig } from './x'`、以及从 `.config.*` 转出的写法，一律视为「本文件没有内联配置」，不跟随、不报错。**（2026-11-14 放宽：页面内先 `import` 再绑定到导出名的形式允许 —— 值是一个 import 引用，见「独立配置模块出口」；仅纯 re-export 仍视为没有内联配置）**
2. **形状必须与 `*.config.*` 默认导出的对象一致**：对象字面量 / `defineConfig({...})` / 箭头或函数返回对象，复用 `getDefaultExportContent` 的有效性规则；形状不符时的处理按 7 分界。**（2026-11-14 收窄：后续 minor 改为只允许字面量 + import，见「决策（2026-11-14）」）**
3. **判定只看文本形状，不看类型标注**：构建期无法读取 `tsc` 结果，`routeConfig: PageConfig` 这类标注不参与通过/跳过判定；类型一致性由 4 兜住。
4. **补齐用户侧类型**：主包导出一个与 `PageConfig` 同形的 `RouteConfig` 类型，供 `export const routeConfig: RouteConfig = ...` 使用，让「类型与 `*.config.*` 默认导出不一致」在编辑器里报错，而不是等到生成期。
5. **规则分流**：页面文件允许 `routeConfig` 命名导出 + 默认导出组件；`*.config.*` 继续拒绝任何 named export（维持现状 warn + skip）。
6. **自定义导出名校验**：必须是合法 JS 标识符，且不能是 `default` 或保留字；空白、非法名字直接 throw。该名字同时用于页面与 `__layout__`，全局唯一一份，不做按目录覆盖。
7. **跳过与报错的分界**：导出名为默认 `routeConfig` 时形状不符~~静默跳过~~（常见名字，避免把合法用途打成错误）—— **2026-11-14 修正：改为 warn + 按文件去重**；用户显式指定自定义名时形状不符**直接报错**，错误信息需含文件路径与期望形状 —— 名字已无歧义，写错就是真错。

## 原型结果（2026-11-13）

三个夹具（React 页面 / 同名键 + 副作用 / Vue SFC）跑档 1 闭包，结论是**闭包算法本身可用，卡点在现有扫描器不能直接用于页面文件**：

| 夹具                                                               | 结果                                                                                                                                                                 |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 无类型标注页面（`const pageMeta = {...}`）                         | 闭包按名字求对；`routeConfig` 的对象键 `title` 因与顶层 `const title` 同名被多搬，连带多搬其 `createLogger` import（副作用会被二次执行）                             |
| 带类型标注页面（`const pageMeta: PageMeta = {...}` + `interface`） | **悬空引用**：`pageMeta` 根本没进 `topLevelDefs`；`interface` 被并进下一个 `const` 的源码；`loader` 的源码从 `: PageMeta = ...` 开头、止于参数解构的 `}`，函数体丢失 |
| Vue SFC                                                            | 同上；此外 `loader` 源码跨到 typed const 残片，把 `PAGE_TITLE` / `<script setup>` 的 `title` 一并拉进闭包（多搬）                                                    |

根因在 [top-level-scanner.ts](file:///d:/Code/private/ono-auto-router/packages/plugin/src/parser/top-level-scanner.ts#L349-L446)：`handleVariableDeclaration` 只认 `ident =`，遇到 `:` 直接早退并让 `lastDefStart` 停在该处，导致后续声明边界整体错位；`type` / `interface` 完全未识别。另：本次 `unresolved` 里混入大量对象键、参数名与关键字，说明「被引用标识符必须有定义或 import」这条不变式不能直接落地，需先收窄口径。→ **2026-11-14 结论：不再修闭包口径，直接收窄为「只允许字面量 + import」，档 1 / 档 2 一并降级**（见「决策（2026-11-14）」）。

### 因此新增的动工前置（按顺序）

1. 变量声明支持类型标注（`const x: T = ...`、泛型、`satisfies` / `as`），并保证解析失败时**不污染下一条声明的起点**。
2. 顶层 `type` / `interface`（含 `export` 形式）进入 `topLevelDefs`，参与闭包；这是类型侧唯一的硬缺口。
3. 函数 / 箭头函数的源码边界改为「声明起点 → 函数体配对花括号」，匹配不到时标记该定义无效而不是截断。
4. Vue 扫描限定在 `<script>` 块内（`<template>` 不参与词法扫描）。
5. ~~不变式改为「每个被搬运的定义源码自身可闭合」+「`routeConfig` 直接引用的名字必须在定义或 import 中」~~ —— **已被 2026-11-14 取代**：改为「只允许字面量 + import，禁止引用本文件顶层定义」，不再需要闭包与不变式（见下节）。

## 决策（2026-11-14）— 定位修正与技术路线

### 定位

- **长期 opt-in**：`routeConfig` 不默认开启。`*.config.*` 保留至 1.0，在 1.0 移除 —— **前提是「独立配置模块出口」已落地（0.13.0 已落地）**，否则不退役。理由是本方案有**无法消除**的固有成本：只支持静态子集、Vue `<script setup>` 在 Volar / `vue-tsc` 下仍报错（1.0 规范为使用普通 `<script>` 块）、配置与组件关注点混合、`routeConfig` 是保留名。
- **目标明确为「产物等价」**：build 后的体积、分包与运行时应与用户**手写路由配置表**一致。这条目标反过来决定实现必须坚持**文本搬运**，而不是 TanStack 式的 `import` 引用 —— 后者会把页面模块的顶层副作用与依赖拉进路由链路，并破坏按页面代码分割。

### 已否决的方案

- **`defineConfig` 包裹对象**（`export const routeConfig = defineConfig({...})`）：否决。① 页面文件是浏览器代码，从插件包 `import` 会把 Node 依赖拉进前端 bundle，必须额外增加浏览器安全子路径；② `defineConfig({...})` 是函数调用，Rollup 默认视为有副作用，配置会残留在页面 chunk，与「产物等价」目标冲突。识别继续用「导出名 + 对象字面量形状」。
- **Vue 改用 `<route>` 自定义块**（vite-plugin-pages / unplugin-vue-router 的形态）：本阶段否决。它天然不进产物、也无需剥离，但会引入第二套配置入口与 YAML 依赖，削弱「React / Vue 同一套 API」这一核心价值。Vue 用户写普通 `<script>` 块（可与 `<script setup>` 共存）的 `export const routeConfig`，Volar 不报错。`<route>` 块登记为将来可选的补充入口。

### transform 剥离（2026-12-04 已实现）

- 在 `enforce: 'pre'` 的 `transform` 中，把页面文件里的整条 `export const routeConfig = ...` **完全删除**（不是替换为 `void 0`、也不是保留导出），Vue 侧在 `<script>` 块区间内改写。dev 与 build 走同一路径，不加环境判断。
  - 实现：`createPlugin.ts` 的 `transform` 调用 `extractInlineRouteConfig`，用返回的 `strip` 区间从后往前删除；拆分写法（`const` + `export { }`）会同时删除声明与 specifier。
  - 删除时保留区间内的换行，不提供 sourcemap 也能让后续行号与源文件对齐。
- 收益：① 页面 chunk 不再残留配置，产物与手写配置表一致；② **恢复 React Fast Refresh** —— react-refresh 依据模块导出列表判定，剥离后页面模块只剩默认导出的组件，不再退化为整页刷新。
- 约束：剥离排在 `@vitejs/plugin-react` / `@vitejs/plugin-vue` 之前（插件整体 `enforce: 'pre'`）；剥离区间与提取复用同一次 `extractInlineRouteConfig` 调用，避免「搬了 A、删了 B」。
- 边界：页面组件内部不得引用 `routeConfig`（剥离后会变成 `ReferenceError`），已写进文档；形状不符 / 引用顶层定义时不剥离（后者的报错由生成阶段负责）。

### 收窄搬运规则（替代档 1 / 档 2，2026-12-02 已实现）

- `routeConfig` **只允许字面量 + import 绑定**：字面量内部可以引用 import 进来的绑定（如 `loader: () => helper()`、函数体内的 `[...items]` / `{ ...base }`），**禁止引用本文件顶层定义**。违反时明确报错，不静默跳过。
  - 允许：`import { helper } from './api'` + `export const routeConfig = { loader: () => helper() }` —— 生成文件复制的是一条 import，拿到的是**同一模块实例**。
  - 禁止：`helper` 与 `routeConfig` 同文件 —— 需要词法求闭包，且搬运结果是**构建期快照**（与页面运行时不再是同一对象，初始化副作用会执行两次）。
  - 错误信息包含：文件路径、被引用的顶层定义名、引导改法（内联该值，或把整份配置改用 `*.config.*`）。
  - **当前限制**：配置对象本身仍不支持顶层 `{ ...base }` 合并（`parseObjectLiteral` 不接受 spread）；整份配置改由「独立配置模块」表达（已实现）。
- 收益：多搬、漏搬、自由标识符三类问题从实现上消失，不需要「引用位置识别」与「闭包 unresolved 校验」；产物天然等于手写。代价是表达力下降，与「内联只服务短配置」的定位一致。
- **引用识别带绑定**：对象键、函数参数 / 局部声明、类型位置（`: T` / `satisfies T` / 泛型实参）与顶层定义同名时不计为引用，避免误报；这是实现严格 L2 的必要条件（纯词法扫描会把这三类都当成引用）。
- **与 `*.config.*` 刻意不对称**：config 文件是整文件搬运、成本低，继续支持引用顶层定义；内联是局部搬运、成本高，故收窄。README 已说明。
- 因此上文「档 1 / 档 2」降级为**仅在真实用例证明表达力不足时再评估**。
- 默认名 `routeConfig` 形状不符：已从**静默跳过改为 warn**（含文件路径与期望形状），按文件去重，避免 watch / HMR 刷屏。

**2026-11-15 复核：维持 error，不采用「允许 + warn」**

- 想要的写法用「独立配置模块」即可表达，且语义更好（共享实例而非快照）。（2026-12-05：该出口已实现；内联配置对象仍不支持顶层 spread。）
- error → warn 是纯放宽、不破坏现有代码；warn → error 会直接打断用户构建。严格规则应前置。
- 「允许 + warn」成本最高：要保留全部闭包搬运实现，却仍留下静默的运行时分歧（快照不同步、副作用重复），且警告大概率被忽略。
- 若后续有真实用户反馈「为三行配置单开文件太烦」，再放宽为 allow + warn（纯增量、不破坏）。
- **文档口径**：不写「只有遵循文档写法性能才最好」——生成物与手写配置表在 AST 层面等价，性能无差异。真正差异是语义：快照 vs 共享实例。

### 独立配置模块出口（1.0 退役 `*.config.*` 的前提，2026-12-05 已实现）

复杂配置（`loader` / 权限 / 大 `meta`）不塞进页面文件，而是放在独立模块，由页面**显式 import**：

```ts
// pages/order/detail.route.ts —— 可自由引用、可写函数
export default { path: '/custom', meta: {}, loader: () => fetchDetail() }
```

```ts
// pages/order/detail.tsx
import routeConfig from './detail.route'
export { routeConfig }
```

- **搬运 import + 轻量解析构建期字段**：生成的路由文件里写入 `import ... from './detail.route'`（路径按生成文件位置重算），并展开运行时字段；`path` / `name` / `asIndex` / `type` 由插件读取模块默认导出的静态字面量。不做闭包求值，也不内联模块源码。
- **模块形状**：默认导出必须是对象字面量或返回对象的调用（`defineConfig({...})`）；函数 / 箭头导出、命名 / 命名空间导入、无法解析的路径都会明确报错。
- **与「禁止引用本文件顶层定义」不冲突**：被禁的是同文件内 `const base = ...`（需要词法求闭包）；import 是跨模块、可解析的绑定，只需复制一行 import。
- **判定分界**：
  - 允许 —— `import cfg from './x'` + `export const routeConfig = cfg`，或 `import routeConfig from './x'` + `export { routeConfig }`（本地有绑定，可解析到 import）。
  - 禁止 —— `export { routeConfig } from './x'`（纯 re-export，页面文件内无本地绑定）。
- **路径支持**：相对路径与 `@/` 别名；其他自定义别名暂不解析并明确报错。
- **HMR**：被页面 import 的配置模块登记为路由依赖，模块变更时全量重扫并重新生成；运行时字段本身无需重生成。
- **相对 `*.config.*` 的收益**：显式关联（IDE 可跳转、改名/移动一起搬），消除「同目录 + 同 basename」隐式配对导致的**孤儿文件静默失效**。
- **验收**：生成文件只多一条 import，不内联独立模块源码；产物与手写路由表 `import` 同一模块一致；独立模块被删除时编译期直接报错。（已由集成测试与 dev/build 实测覆盖。）

### 字段取值校验（2026-12-02 已实现）

插件自己消费的字段取值非法时**生成期报错**；透传给路由库的字段不校验。

| 字段                                        | 归属   | 非法时                           |
| ------------------------------------------- | ------ | -------------------------------- |
| `path` / `name` / `replacePath`             | 插件   | error（必须是 string）           |
| `type`                                      | 插件   | error（仅 `'single' \| 'wrap'`） |
| `asIndex`                                   | 插件   | error（仅 boolean）              |
| `meta` / `redirect` / `loader` / `props` 等 | 路由库 | 不校验，原样透传                 |

- **判据**：插件要读它做决策 → 必须校验；插件只是原样传下去 → 不管。
- **理由**：`asIndex: 'false'` 是真值陷阱（字符串被当作 `true`）；`type: 'warp'` 会静默降级为 `single`。两者都不崩溃、只行为异常，是最难排查的一类问题。
- **无法静态判定时不校验**：`type: TYPE_CONST`（import 常量）在构建期读不到值 → 跳过，不误报。
- **`*.config.*` 先 warn 后 error**：内联（新功能）直接 error；`*.config.*` 现无校验，直接 error 会让存量项目构建失败，故先 warn，后续 minor 收敛。
- **错误信息**：包含文件路径、字段名、实际值、期望值。

### 当前实现现状（2026-12-04）

严格 L2、字段取值校验、默认名形状告警、Vue `<script>` 块定位、**transform 剥离**与**独立配置模块出口**均已落地；剩余 1.0 的 `*.config.*` 退役。

| 情况                                                                     | 当前行为                                                             |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 插件选项 `routeConfig` 传了非法导出名（非标识符 / `default` / 保留字等） | **创建插件时 throw**                                                 |
| 显式指定**自定义**导出名，页面导出了该名字但形状不符                     | **生成期 throw**（含文件路径与期望形状）                             |
| 默认名 `routeConfig` 形状不符                                            | **warn**（按文件去重）后跳过，不打断构建                             |
| 页面内联配置与同目录 `*.config.*` 并存                                   | **生成期 throw**                                                     |
| 内联字段取值非法（`asIndex: 'yes'` / `type: 'warp'`）                    | **生成期 throw**（含文件、字段、实际值、期望值）                     |
| `*.config.*` 字段取值非法                                                | **warn**，继续生成（1.0 退役后该路径一并移除）                       |
| `routeConfig` 引用本文件顶层定义（`const base = ...`）                   | **生成期 throw**（含文件路径与被引用的定义名）                       |
| 对象键 / 参数名 / 局部声明 / 类型位置与顶层定义同名                      | 不计为引用，不误报                                                   |
| 自由标识符（未定义、未 import 的名字）                                   | 静默忽略，生成代码运行时报错（L2 不校验中间位置的自由名）            |
| 纯 re-export（`export { routeConfig } from './x'`）                      | 视为「本文件没有内联配置」，静默跳过                                 |
| 先 `import` 再 `export`（独立配置模块）                                  | **识别为配置来源**：复制 import + 轻量解析构建期字段                 |
| 独立模块的 `path` / `name` / `asIndex` / `type` 不是静态字面量           | **生成期 throw**（运行时字段请放 `meta` 等透传字段）                 |
| 独立模块默认导出不是对象字面量 / 返回对象的调用                          | **生成期 throw**                                                     |
| 顶层对象 spread（`{ ...base }`）                                         | 形状不符（`invalid`）；用独立配置模块表达                            |
| Vue `<script setup>` 里写 `export`                                       | Vue 编译期报错（Volar / vue-tsc 更早）；文档规定用普通 `<script>` 块 |
| React 页面同时导出 `routeConfig` 与组件                                  | **产物中已剥离**，页面模块只剩默认导出，react-refresh 正常           |
| 页面组件内部引用 `routeConfig`                                           | 运行时 `ReferenceError`（剥离后的明确边界，文档已说明）              |

### 编译宏 `defineRouteConfig`（2026-12-06 定案，未实现）

**定位：宏 = 文件级页面声明。** 作用域严格限定在**所在文件**：它声明「这个文件是一个页面」（可附带配置），配置只挂到该文件的 route，不存在跨页传播。宏虽然是全局标识符，但只有所在文件里的顶层调用会被读取。

动机：① 页面发现从「路径规则」变为「显式声明」，现被 `filterComponentFiles` 丢弃的嵌套非 index `.vue` 可以成为页面；② 配置入口从「恰好导出了保留名」变为「显式调用了宏」；③ 内联 `export const routeConfig` 在 1.0 退役后由宏接替。

宏是**全局标识符**：页面里直接调用，不写任何 import。

```tsx
// pages/user/Card.tsx
defineRouteConfig({ title: '用户卡片' })

export default function Card() {
  return <div />
}
```

```vue
<!-- pages/about.vue -->
<script setup lang="ts">
  defineRouteConfig({ title: '关于' })
</script>
```

**入口与运行时**

- **全局宏，无 import**：`defineRouteConfig` 由插件按「顶层、未被本文件绑定」的自由标识符识别；不提供 `virtual:onoxm-auto-router/macro/*` 模块，因此也没有额外的虚拟模块 id 与 `optimizeDeps.exclude` 条目。
- 类型：按框架各出一份全局声明（React / Vue 的 `PageConfig` 不同），复用现有 `vite-env.d.ts` 的类型引用注入；`injectTypes: false` 时需手动 reference，否则编辑器报未定义。
- **已否决「在生成的路由文件里注入 no-op 桩」**：页面 import 生成文件会形成「页面 ↔ 路由」环，`lazy: false` 时是静态环，存在 TDZ 与初始化顺序风险；且桩与生成文件耦合，路由文件结构变化时两处必须同步改。
- **已否决「虚拟模块 + 显式 import」**：页面 import 宏模块需要额外虚拟模块 id、`optimizeDeps` 与模块类型声明，且与 Vue 宏「无需导入」的使用心智不一致。代价是失去 no-op 兜底：transform 未命中时残留调用是运行时 `ReferenceError`（见「已知风险」）。
- 始终开启，不提供配置开关。
- **同名符号优先**：页面顶层自己定义或 import 了 `defineRouteConfig`，一律视为用户代码，不剥离、也不当作页面声明；需要宏时请改用户侧符号名。

**transform 剥离**（`enforce: 'pre'`）

- 物理删除顶层宏调用语句，配置搬进生成的路由文件（与内联 `routeConfig` 复用同一条提取管道）。
- 只认「顶层、未被本文件绑定」的 `defineRouteConfig` 调用；同名 import 或顶层定义视为用户代码，不剥离。
- 一并删除「只被配置使用、删除后无其它引用」的 import；Vue 保守判定：整份 SFC（含 `<template>`）仍出现该标识符则保留。
- 顶层限制：React 模块顶层；Vue `<script>` / `<script setup>` 块顶层；否则报错。

**页面发现**

- Vue：路径规则集合 ∪ 带宏的嵌套非 index `.vue`（宏 = 顶层未绑定的 `defineRouteConfig` 调用）；读取候选文件并**持久化**检测结果（含负缓存 —— [files.ts](file:///d:/Code/private/ono-auto-router/packages/plugin/src/utils/files.ts) 的 100 条 LRU 不足以支撑全嵌套候选扫描）。
- React：仍要求默认导出；有宏但无默认导出 → 报错，不静默降级为普通组件。
- `__layout__` 里的宏只表示配置，不触发页面化。

**URL 与配置**

- 配置里的 `path` 原样使用；未配置时按文件名派生并**保留大小写**：`pages/user/Card.vue` → `/user/Card`。不改写用户 URL。
- 类型：`(config: PageConfig) => void`。`defineRouteConfig({})` 合法（只声明页面、无配置）；`defineRouteConfig()` 也允许（等价于空配置）。
- 提取规则沿用严格 L2：字面量 / import 绑定 / 全局自由标识符；禁止引用本文件顶层定义。

**互斥**

- 宏 / 内联 `export const routeConfig` / 同目录 `*.config.*` 命中 ≥2 → 生成期报错并列出全部来源，不设优先级。

**迁移与版本**

- `routeConfig` 选项维持现状（不默认开启），与 `*.config.*` 一起在 1.0 移除；宏是 1.0 之后的长期入口。
- 版本归属待定，建议 minor。

**`migrateConfig` 在 1.0 之后的语义**

当前（1.0 前）：`migrateConfig` 把 `*.config.*` 搬进页面的 `export const routeConfig`。1.0 移除 `*.config.*` 扫描后，迁移的源与目标改按**是否显式给出 `configPattern`** 区分：

| `migrateConfig` 配置                                              | 迁移路径                                                          |
| ----------------------------------------------------------------- | ----------------------------------------------------------------- |
| 未给 `configPattern`（`true` / `'dry-run'` / `{ dryRun }`）       | 页面内联 `export const routeConfig` → 宏 `defineRouteConfig(...)` |
| 显式给出 `configPattern`（如 `/**/*.config.ts`、`/**/*.meta.ts`） | `*.config.*` → 宏 `defineRouteConfig(...)`                        |

- 判据只看 `configPattern` 是否显式给出，不看它的值：`/**/*.config.ts`、`/**/*.meta.ts` 等任意 glob 都走「`*.config.*` → 宏」，并按该 glob 扫描配置文件。
- 两条路径的产物都是宏调用，不经过中间态 `routeConfig`。
- `'dry-run'` / `{ dryRun: true }` 只打印迁移计划：不写页面、不删除配置文件；`dryRun` 只控制是否落盘，不改变「源」的选择。
- 未给 `configPattern` 时不再沿用主 `configPattern`（1.0 后它不再用于 `*.config.*` 扫描）。
- 0.13 起「`migrateConfig` 需要 `routeConfig` 开启」的前置校验已移除：单独使用 `migrateConfig` 时只重命名旧布局文件（`__layout__` / 根 `__root__` → `+layout`），独立配置保持原样并提示开启 `routeConfig`；1.0 移除 `routeConfig` 选项后，内联迁移的源与目标改按上表区分。

**实现顺序**

1. 按框架的全局类型声明 + `vite-env.d.ts` 引用注入。
2. 绑定识别（同名定义 / import 视为用户代码）+ 顶层调用剥离 + 互斥报错。
3. 页面发现增强（Vue 嵌套非 index 候选、React 缺默认导出报错）。
4. 持久缓存与「页面 → 非页面」增量迁移清理。
5. 测试矩阵 + changeset + 文档。

**已知风险**

- 绑定感知检测不能用名字或子串匹配；只认顶层未绑定调用，挂在 `window` 上的同名全局函数无法在构建期区分。
- `injectTypes: false` 或类型引用未生效时，编辑器报 `defineRouteConfig` 未定义（构建不受影响）。
- ESLint `no-undef` 需把 `defineRouteConfig` 配进 globals，否则页面里报红（文档说明）。
- transform 未命中（文件不在 `pagesDir` 等）时，残留调用是运行时 `ReferenceError`，没有 no-op 兜底。
- Vue `filterComponentFiles` 目前是同步纯路径过滤（[framework-adapters.ts](file:///d:/Code/private/ono-auto-router/packages/plugin/src/core/framework-adapters.ts#L98-L114)），需要两阶段或异步改造。
- 增量模式下 `apply` 无条件写入（[scanner.ts](file:///d:/Code/private/ono-auto-router/packages/plugin/src/core/scanner.ts#L1127-L1131)），页面转非页面时不会清理旧路由、组件名与 import。
- `lazy: false` 的环验证。

### 修正后的发布拆分

1. **patch / 0.12.1（已完成）**：开关（默认关闭）+ Vue `<script>` 块定位 + 提取器 + 路由规则分流。
2. **patch / 0.12.2（已完成）**：严格 L2 校验 + 字段取值校验 + 默认名形状不符 warn + 文档与 Vue 示例修正。
3. **patch / 0.12.3（已完成）**：transform 剥离（从页面产物删除 `routeConfig`，恢复 React Fast Refresh）+ 剥离语义文档。
4. **minor / 0.13.0（已完成）**：独立配置模块出口（复制 import + 轻量解析构建期字段 + 模块变更 HMR 重生成）+ 顶层 spread 不再需要。
5. **1.0**：移除 `*.config.*`（前提「独立配置模块出口」已落地并有单测覆盖）；「默认开启」不实现。
6. **minor（未排期）**：编译宏 `defineRouteConfig` —— 全局宏（页面无需 import）、transform 剥离、页面发现增强、互斥报错；宏接替内联 `export const routeConfig`（后者 1.0 一并移除），`migrateConfig` 的目标同步切换为宏。

## 待决策

1. ~~`routeConfig` **形状正确但字段非法**（如 `asIndex: 'yes'`）是否报错~~ —— **已定（2026-11-14）：报错**。插件自己消费的字段取值非法 → 生成期 error，不做静默失效；透传字段不校验。见「决策（2026-11-14）」的「字段取值校验」。
2. ~~档位：**档 1 足够**，是否需要档 2 取决于同名局部变量的实际多搬率~~ —— **已定（2026-11-14）**：不启用档 1 / 档 2，改为「只允许字面量 + import」的收窄规则；仅在真实用例证明表达力不足时重新评估。

---

# 0.12.x 之后 — 运行时路由补丁（`patchRoutes`，未排期）

文件系统路由覆盖不到的少量改动（重定向别名、第三方页面、按 path 集中覆盖 `meta`），用一个运行时函数接收「路径 → 补丁」映射，返回合并后的 routes，用户直接交给 `createBrowserRouter` / `createRouter`。

```ts
import { patchRoutes } from '@onoxm/vite-plugin-auto-router/extend/react'

const routes = patchRoutes({
  '/user/[id]': { meta: { requiresAuth: true } }, // 已存在 → 改
  settings: { element: Settings, parent: '/user/[id]' } // 不存在 → 加到 parent 的 children
})
```

## 决策（2026-10-29）

**位置**：主包新增浏览器侧子路径 `./extend/react`、`./extend/vue`，与 Node 侧插件入口 `./react` / `./vue` 分开。虚拟模块保持纯数据（`routes` + `defineConfig`）。

- 不放进增强包：`patchRoutes` 只消费虚拟模块的 `routes` 与树的形状，不依赖类型安全导航；放增强包会让纯 JS / 非 typed-routes 项目为运行时能力多装一个包，且 Vue 增强包的 peer 锁了 `vue-router ^4.4.0`。
- 类型代价：key 无法复用增强包的 `RouteRegistry` 收窄，只能宽成 `string`，拼错靠运行时校验兜底（新增分支本来也进不了字面量联合，收窄只剩补全）。若以后要 key 补全，在增强包 `/navigation` 加同名薄封装转交主包实现，不搬实现。

**key 语义**：两种写法都支持，靠前导 `/` 区分。

| 写法           | 含义     | `parent`                             |
| -------------- | -------- | ------------------------------------ |
| `'/user/[id]'` | 绝对路径 | 可省略；省略时按路径段前缀推导父节点 |
| `'settings'`   | 相对段   | 必填，缺失直接 throw                 |

- 显式 `parent` 与按 key 推导的结果不一致 → throw：`parent` 只做定位，不构成第二套位置来源。
- 内部统一：先解析绝对路径（`[id]` → `:id` 转换），再决定改还是加；交给框架的永远是**相对段** —— 直接透传绝对路径会让 React 抛「嵌套绝对路径非法」，而 Vue 会静默当根路径用。

**合并口径**：

- 命中已有路由 → `{ ...route, ...patch }`，顶层字段替换。
- 未命中 → 追加到父节点 `children` 末尾（React / Vue 都按评分匹配，顺序不影响命中）。
- 输出前剥离 `parent`：它不是框架原生字段，与 `groupChain` / `asIndex` 同等处理。
- 不修改传入数组，返回新树（结构性共享）—— 生成路由是模块级常量，HMR 会复用。
- 值对象禁止 `path` / `children`（key 即身份，子路由各自用绝对路径寻址），写了 throw，避免子树手术。
- 新增路由互相嵌套时先按深度解析父节点，不依赖对象键顺序；两条记录解析到同一绝对路径 → throw。
- 父节点必须能挂子路由：叶子页面 throw —— React 里父路由没有 `<Outlet />` 时子路由静默不渲染，Vue 同理。
- 两框架函数名、key 语法、返回值一致，值字段按各自原生命名（React `element` / `Component`，Vue `component`）。

## 边界（必须写进 README）

- patch 只影响运行时：不进 `RouteMeta`，`preset` / `log.tree` 看到的仍是生成期原始配置。
- 「改」分支类型完全一致；「增」分支不进 meta —— `Link to` 无补全、`resolveTarget({ name })` 抛 `Unknown route name`。
- 热更新重建 router 会丢失 router 内部状态，调用时机由用户控制。

## 验收

- React / Vue 各一套用例，覆盖绝对 key、相对 key、改、增、叶子父节点、`parent` 校验、重复解析、原数组未被修改。
- 产物中不出现 `parent` 字段；两框架落点一致（`/user/123`，不是 `/user/user/123`）。
- 主包 `typecheck` 与全量用例通过，README 中英双份同步。

## 待决策

1. **未知 key**：默认 throw（与「无效配置不静默」一致，代价是新增必须显式标注）还是直接新增（当前草案语义，代价是写错 `parent` 会静默新增一条）。
2. **`meta` / `handle`** 是否做一层浅合并：只做顶层替换的话，只想加 `requiresAuth` 会冲掉原有 `title`。
3. **新增路由的可渲染字段**：React 的 `element` / `Component`、Vue 的 `component` 缺失时 throw，还是允许先占位。
4. **排期**：devtools（0.13.x）之后，或先插 0.13.0 把 devtools 顺延 —— 0.13.x 与前后版本无代码依赖，换序成本低。
5. **命名**：`patchRoutes` 按「既可改也可增」命名；若最终只保留覆盖，名字要跟着收窄。

---

# 0.12.x 动工现状与待办（截至 2026-11-11）

包结构、两侧增强点、生成件、示例 app 与中英 README 均已落地，0.12.0 与增强包 0.1.0 已发布（见「发布与 changesets」）。其后补的一项增量：`useParams`（增强包 `0.2.0`，见「待决策 · 后续增量」）。

## 已完成 / 已定案

- `packages/preset-react/`、`packages/preset-vue/` 已建，包名 `@onoxm/auto-router-preset-react` / `-vue` 与定案一致
- **公开面已收口（2026-11-01，`useParams` 于 2026-11-11 补入）**：两个增强包都只有 `.`（`preset`，Node 安全）与 `./navigation`（运行时）两个入口。React 侧导出 `Link`（**基于 `NavLink`** —— 不单独导出 `NavLink`，`end` / `caseSensitive` / `className`·`style` 函数 / render-prop `children` 直接并入）、`Navigate`、`useNavigate`、`useParams`；Vue 侧导出 `Link` 薄壳、`useNavigate` 与 `useParams`
- **`to` 形态两侧一致**：字符串 / `{ path, params }` / `{ name, params }` 三形态都带补全与参数级校验；原生对象（`{ pathname, search, hash }`）与 `navigate(-1)` 数字重载原样透传。字符串形态用 `StaticPathUnion | (string & {})` —— 保留逃生口，同时字面量补全仍然存在
- **`preset` 未传可观测（P0，2026-11-01）**：`configResolved` 读项目 `package.json` 的四个依赖字段，装了对应框架的增强包却没传 `preset` 时打一行 warn（见「风险与依赖」）
- **生成件不参与格式化（P0，2026-11-01）**：`oxfmt.config.ts` 的 `ignorePatterns` 已排除 `**/onoxm-auto-router.d.ts`；两个增强包 README（中英）提示加入各自格式化工具的忽略列表。生成件仍随源码提交，构建后不再产生无意义 diff
- **发布前置（P0，2026-11-01）**：两个增强包补 `prepublishOnly`（`typecheck && build`），与主包一致，避免从本地直接 `npm publish` 时打出未构建的产物
- **预打包排除**：`optimizeDeps.exclude` 同时排除两个增强包的 `/navigation` 入口（两者都在模块顶层 import `virtual:onoxm-auto-router/meta`，预构建阶段解析不到）
- **主包目录保留 `packages/plugin/`（2026-10-03 定案：不改名 `router`）** —— 曾考虑改成 `packages/router` 以便与两个增强包同级，核实后不采纳，三条理由：① **发布链路对目录名零依赖**（包名、`exports`、根 scripts、husky、`.changeset`、`pnpm-workspace.yaml` 的 `packages/*`、`apps/*` 全部按**包名**工作，改名不影响功能、构建与发布）；② 成本集中在 `packages/test` 的 **45 个文件 / 85 处** `../../../plugin/src` 相对引用（2026-10-17 复核）、`vitest.config.ts` 的覆盖率 `include`、以及 `lint-staged.config.mjs` 的 glob（**最后这条漏改是静默的**：pre-commit 从此不再覆盖该包，且不报错）；③ 消费者看不到目录名，`plugin` + `preset-*` 本身已是自洽的「主产物 + 可选增强件」角色命名。**若将来仍要改，只在增强包有源码之前改**，且必须作为一个独立提交（不与版本升级混在一起），清单：`git mv` → sed 45 个测试文件 → `vitest.config.ts` 的 include → `lint-staged.config.mjs` 的 glob → 23 处文档 → （若届时恢复了 `repository.directory`）改成新路径

## 发布与 changesets（0.12.x 起三个包同批发版）

- **0.12.0 的发布门槛（2026-10-21 定）**：主包必须与 `@onoxm/auto-router-preset-react` / `-vue` **同批发布**。因此 0.12.0 不能在两个增强包有产物之前发布。固定步骤：实现两个包 → 补齐 peer 依赖与版本 → 从 `ignore` 移除两者 → 各补一份 changeset → `changeset version` → 同一次 `changeset publish`。只发主包视为违规。**当前状态（2026-11-11）**：主包 `0.12.0`、两个增强包 `0.1.0` 已同批发布；其后 `useParams` 以 `minor` changeset 计入增强包 `0.2.0`（待发）。
- **版本策略（2026-10-23 定）**：两个增强包在 0.x 期间**独立演进**，首个版本为 `0.1.0`（`0.0.0` + `minor`），不跟随主包的 `0.12.0`；到 `1.0` 后才与主包版本同步。因此 `package.json` 保持 `0.0.0`，不要预先写成 `0.1.0` 或 `0.12.0`（会被再次 bump）。由于 peer 范围 `>=0.12.0 <1.0.0` 覆盖整个主包 0.x，`updateInternalDependencies: "patch"` **不会**在主包 patch/minor 时连带升增强包，无需改动 `.changeset/config.json`。

多包之后发布规则变了，动工前先定这几条（语义按仓库当前实际核对：`.changeset/config.json` 的 `updateInternalDependencies: "patch"`，以及 `@changesets/config@4.0.0` 与 `@changesets/get-dependents-graph` 的实现）：

- **CHANGELOG 不用手写**：每个包一份，`changeset version` 会为被列到的包生成/追加；两个增强包现在还没有 `CHANGELOG.md`，首次列入时自动创建。要写的是 `.changeset/*.md`。
- **一个 changeset 可列多个包，但描述是共享的**：同一文件里的说明会原样复制进**每个**被列包的 CHANGELOG。两侧要做的事不同（React 侧自带 `Link` / `useNavigate` / `resolveTarget`，Vue 侧只生成 `RouteNamedMap` 声明），因此**应当写成两个 changeset 文件**，而不是在一个文件里列两个包。
- **主包升版默认不会连带升两个增强包**：`updateInternalDependencies: "patch"` 只在「新的主包版本**超出**增强包的 peer 范围」时才连带升版。增强包的范围是 `>=0.12.0 <1.0.0`，覆盖主包整个 0.x，因此主包每个 0.x 版本都在范围内 —— 两者独立演进成立；直到主包发 `1.0` 时才需要同步调整范围并连带升版。若将来收窄范围（例如 `~0.12.0`），则主包跨 minor 时会被连带升一个 patch，需另行取舍。
- **`files` 必须显式含 `CHANGELOG.md`**：npm 的 always-included 清单**不含**它（P4-7 的教训）。两个增强包已从主包拷来这份 `files`，无需再改；文件尚未生成也不影响打包。
- **`changeset version` 不会替增强包跑 build**：它们的 `build` 已接进根 `package.json` 的 `build` / `preflight`（`--filter "./packages/**"` 覆盖三个包），发布前会一起构建。
- **两个增强包已具备发布条件**：都导出了 `preset` 并有实际产物，因此已从 `.changeset/config.json` 的 `ignore` 中移除（该列表最初用于阻止两个空壳包被 `changeset publish` 推上 npm）。

---

# 版本关系与前置项

- 0.11.x 是 0.10.x 的增量，采用 `__layout__` 后**不改变任何现存行为**（`wrap` 原样保留），属向后兼容的 minor。只需在 CHANGELOG 点明三条边角变化：「`__layout__` 从普通页面变为保留名」「`(group)` 目录不再产生字面 URL 段」「叶子页面不再多套一层 index 子路由外壳（`{ path: '/about', children: [{ path: '', index: true, element }] }` → `{ path: '/about', element }`；有真子节点的节点产物不变）」。**已落地**：0.11.0 的 `packages/plugin/CHANGELOG.md` 由 `changeset version` 生成，三条边角变化均在其中（第一条在 Minor Changes 的 `__layout__` 条目内、第二条在 `(group)` 条目内，第三条是 Patch Changes 的独立条目）
- `wrap` 的移除**不在 0.11.x**，放到 0.12.0 之后按使用情况评估
- 0.12.x 依赖 0.11.x 定稿的最终路径计算逻辑（分组段剥离 + `path` 改名），路由元信息必须复用同一套解析，避免两处逻辑漂移
- `path` 改名链路（`replacePath` → `replacePaths`）在两版本间保持不变：0.11.x 让布局复用它，0.12.x 让路由元信息读到它的**结果**，两处都不应各自实现一遍改名
- 两项原列为 0.12.x 的动工前置项 —— `plugin-optimization.md` 中的 **P0-1（类型声明链）** 与 **P0-2（`peerDependencies` 未声明）**，**已于 2026-09-13 闭环**，不再构成阻碍
- 0.12.x 是独立大功能，单独发版，不与 0.11.x 合并为一次 minor；但 0.12.0 必须与两个增强包同批发布（见「发布与 changesets」）
- 0.12.x 的 Vue 侧把 `vue-router` 的**类型化路由（实验性，4.4+）**作为硬前提，peer 范围需据此收紧；React 侧则相反 —— 上游**没有**增强点，只能自带封装。两侧的 peer 声明分别落在**各自的增强包**上，主包不为它们承担
- **跨版本的一次性改动（三处共用）**：`generateRoutesTemplate` 的数据出口（`onCodeGenerated` 今天只回传 `code`）被三件事同时需要 —— 0.11.x 的「路由树序列化归一」、0.12.x 的 `preset` 元信息、0.13.x 的浏览器快照。**应当一次性改造完**，否则要改三遍。⚠️ 另注意 `createPlugin` 的 `generationParams` 是模块级变量，`preset` 出口不要挂到那个状态上。**已完成（2026-10-15，见 P9）**：改造走**返回值**而非新回调，`onCodeGenerated` 签名保持不变以兼容既有调用
- 0.12.x 的包名与目录：主包目录 **`packages/plugin`**（包名不变 `@onoxm/vite-plugin-auto-router`；2026-10-03 定案不改名 `router`，理由见「0.12.x 动工现状与待办」节），两个增强包 `packages/preset-react` → `@onoxm/auto-router-preset-react`、`packages/preset-vue` → `@onoxm/auto-router-preset-vue`
- 0.13.x 的可观测性先落**数据出口**（只读 JSON 端点 + 增强日志），完整浏览器 UI 按 2026-12-06 决策降级，仅在真实需求出现后做裁剪版；无论哪种形态都**同包内实现、不新增 `exports` 子路径与公开 API**，与 0.11.x / 0.12.x 无代码依赖，可独立发版；它能低成本接入的**前提** —— 路由树序列化归一与数据出口改造 —— 已完成（2026-10-15，见 P9），`cachedRoutes` / `cachedConfigImports` / `cachedConfigs` 直接可取，无需再对齐内部 API
- **0.12.x 之后的配置内联（`routeConfig`）**：0.12.1 / 0.12.2 / 0.12.3 / 0.13.0 已实现（开关默认关闭、严格 L2、字段校验、transform 剥离、独立配置模块出口、文档）；剩余 1.0 移除 `*.config.*`，见「0.12.x 之后 — 配置内联（`routeConfig`）」一节。

# 备忘

- 相关文档：`docs/project-summary.md`（现状摘要）、`docs/plugin-optimization.md`（优化记录：已修复项、可迁移结论与已评估但未采用的方案）
- 新增功能需同步：**`src/core/page-config-type.ts` 的 `PageConfig` 类型常量**（P6-14 起它是唯一来源：`templates.ts` 嵌进生成文件、`scripts/dts-postprocess.ts` 渲染 `dist/src/virtual.d.ts`，仓库内的 `src/virtual.d.ts` 只是镜像 —— 漏改会被 `dts-postprocess` 用例拦住）、README 中英双语、`packages/test` 用例、`apps/*` 示例
- 0.12.x 额外需同步：主包只加一个**类型专属**子路径（`./preset`，`types` 条件、无 JS）；两个增强包各自的 `exports` 与 `peerDependencies`（**不要照搬主包的 peer 列表**，各自只需自己那一个框架 + 主包锁同 minor）；生成的元信息文件（React 的注册表 + Vue 的 `RouteNamedMap`，同一份元信息、两份产物，及其在 `.gitignore` / 版本控制中的定位）；根 `package.json` 的 `build` / `typecheck` / `preflight` 需覆盖三个包
- 0.13.x 额外需同步：`log: 'tree' | 'json'` 与只读 JSON 端点**共用同一份序列化结果**（不要各写一份）；JSON 端点默认关闭、仅 dev、固定 localhost；README 补 dev-only 与 `--host` 提示。浏览器 UI 延后，README 暂不承诺 UI
- 包边界（是否拆包、符号放根入口还是放子路径）的判定规则见 0.12.x 的「设计目标」与 0.13.x 的「发布形态」两节
- `docs/project-summary.md` 的失实之处（测试文件数、`peerDependencies` 声明、HMR 防抖值）已于 2026-09-20 随 P3 校订完毕；这类数值（文件数、常量值）最容易随改动漂移，后续改完建议顺手核对
- **P4（测试真实性 / 发布链路 / 类型一致性）**：与本路线图动工前提相关的两条已闭环 —— `createPlugin.test.ts`（不导入源码的复刻测试）已删，HMR 改由直引真源码的 `hmr-controller.test.ts` 覆盖；发布链路门禁为根 `release`（`pnpm preflight && changeset publish`；⚠️ pnpm 11+ 的原生 `publish` 会执行 `prepublishOnly` **与** `prepublish`，与 npm 相反），`packages/plugin` 的 `prepublishOnly` 现为自包含形态（`typecheck && build`），故任何发布路径都会先重建产物、不会发出旧 `dist`。其余项的细节见 `plugin-optimization.md` 的 P4 表
- **P5 的两条口径，0.11.x 动「分组 + 布局」时必须沿用**：产物顺序必须确定（`globMulti` 出口排序）、类型注入必须可关（`injectTypes: false`，默认 `true` 保持兼容）。其余项与版本计划无耦合，细节见 P5 表
- **P6 的两条口径**：改 `route-paths` / `route-transforms` / `route-tree` 时**不要**把符号转回 `routes-builder`（P6-4 已删转发层，测试已直引真实模块）；给 `RouteObject` / `RouteRecordRaw` 增字段只改 `src/core/page-config-type.ts` 与 README，镜像与产物由用例和构建脚本保证（P6-14）。其余项细节见 P6 表
- **P7–P13 均与版本计划无耦合**，属插件内部收尾：P13（2026-10-20）只做两件小事 —— 两个生成入口的 4 个可选字段收敛到 `generator.ts` 的 `GenerateRoutesCommonParams`（**`GenerateRoutesTemplateParams` 现由它继承，给这两个入口加参数只需改这一处**）、`ParsedFilePattern` 去掉多余 `export`。细节见 `plugin-optimization.md` 的 P13 表，其中的「本轮盘点口径」三条可在下次盘点复用（零引用导出须先看声明文件内是否被已导出签名引用、仅测试消费≠可删、行级克隆检测会大量误报）
