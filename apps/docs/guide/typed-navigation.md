# 类型安全导航

类型化路由通过两个**独立的增强包**按需启用。每个包都导出一个 `preset` 传给主插件，并提供运行时导航入口：

| 包                                | 类型增强                                                      | 运行时入口     |
| --------------------------------- | ------------------------------------------------------------- | -------------- |
| `@onoxm/auto-router-preset-react` | 供 `Link` / `Navigate` / `useNavigate` 使用的 `RouteRegistry` | `./navigation` |
| `@onoxm/auto-router-preset-vue`   | `vue-router` 的 `TypesConfig.RouteNamedMap` + `RouteRegistry` | `./navigation` |

不装增强包也能正常使用路由，只是导航时没有路径与参数的补全。

## 安装与注册

::: code-group

```bash [React]
npm install -D @onoxm/auto-router-preset-react
```

```bash [Vue]
npm install -D @onoxm/auto-router-preset-vue
```

:::

```ts
// vite.config.ts
import { preset } from '@onoxm/auto-router-preset-react'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

也可以与其他 preset 并列：

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: [preset, log.tree] })]
})
```

::: warning preset 是函数，不是工厂
直接传入 `preset`，不要写成 `preset()`——`preset` **本身就是**那个函数，当工厂调用会被执行器静默跳过。
:::

## 生成的文件

- 写在 `vite-env.d.ts` 所在目录（通常是 `src/`），该目录本就在 `tsconfig.include` 内，因此不需要 `/// <reference path>`；
- 没有 env 文件时回退到项目根目录（`typesDir` 可显式指定，见[插件选项](/reference/options)）；
- **仅在路由元信息变化时生成**：修改页面组件内容不会重写文件；
- 建议加入格式化工具的忽略列表（如 `.prettierignore`）——它是生成件，格式化后每次构建都会产生新的 diff；
- 建议纳入版本控制；若每次类型检查前都会重新生成，也可以加入 `.gitignore`。

::: tip 没传 preset 会怎样
如果 `package.json` 里声明了增强包但没传 `preset`，插件会在 `configResolved` 阶段打印一行提示。运行时入口仍可用，只是类型退回宽类型。
:::

## React 侧

### 三种形态

```tsx
import {
  Link,
  Navigate,
  useNavigate
} from '@onoxm/auto-router-preset-react/navigation'

export const Nav = () => {
  const navigate = useNavigate()
  return (
    <>
      {/* ① 字符串形态：静态路径有补全 */}
      <Link to="/order/list" />

      {/* ② 路径对象形态：params 的键与类型由模式推导 */}
      <Link to={{ path: '/order/detail/[id]', params: { id: '42' } }} />

      {/* ③ 命名形态：显式配置 name 后，路径改名不影响这里 */}
      <button
        onClick={() => navigate({ name: 'orderDetail', params: { id } })}
      />
    </>
  )
}
```

### Link 基于 NavLink

`Link` 基于原生 `NavLink`，因此 `end`、`caseSensitive`、`className` / `style` 函数、渲染函数 `children`，以及 `active` / `aria-current` 行为全部保留。包**不再单独导出** `NavLink`。

```tsx
<Link
  to="/order/detail/42"
  end
  className={({ isActive }) => (isActive ? 'active' : '')}
/>
```

### Navigate 与 useNavigate

```tsx
// 声明式重定向
;<Navigate to={{ path: '/order/detail/[id]', params: { id: '42' } }} replace />

// 命令式导航，数字重载保留
navigate('/user/profile')
navigate({ path: '/user/[id]', params: { id } })
navigate(-1)
```

### 补全的边界

- 字符串形态给出**静态路径**的补全（来自生成件的 `patterns`，如 `/`、`/about`、`/lib`），同时仍接受任意字符串：外部链接（`https://…`）、`tel:`、`mailto:` 与运行时拼出来的地址不受影响。
- 带 `[id]` 的动态路由**不会**出现在字符串补全里——请用 `{ path, params }` 或 `{ name, params }` 形态。
- `{ path }` 形态只接受**已知路径模式**（与 `paths` 同一份列表）；运行时拼出来的地址请用字符串形态或原生 `{ pathname, search, hash }` 形态。
- `{ name }` 使用**显式配置的 name** 时，`params` 回退为宽类型：显式名与路径模式无关，参数键无法推导。

## Vue 侧

Vue 侧走的是 `vue-router` 官方的**类型化路由**（实验性，`^4.4.0` 起）：增强包生成 `RouteNamedMap` 声明，原生 `RouterLink`、`useRoute`、`useRouter` 自动获得补全，不需要替换组件。

```vue
<script setup lang="ts">
  // 需要 [id] + params 形态时才用薄壳
  import { Link, useNavigate } from '@onoxm/auto-router-preset-vue/navigation'

  const navigate = useNavigate()
</script>

<template>
  <!-- 字符串形态：与原生 RouterLink 完全一致 -->
  <Link to="/about">about</Link>

  <!-- 项目自己的 [id] 模式：params 键名传错直接报错 -->
  <Link :to="{ path: '/user/[userId]', params: { userId: '42' } }">user</Link>

  <!-- 原生 name 写法原样透传 -->
  <Link :to="{ name: 'userDetail', params: { userId: '42' } }">user</Link>

  <button @click="navigate('/pricing')">pricing</button>
</template>
```

### 薄壳不破坏原生体验

`Link` 是 `RouterLink` 的**薄壳**：除 `to` 外所有 props、`v-slot` / `custom` 插槽、`replace` / `state` 等全部原样透传。类型上也完整继承 `RouterLink` 的 props 与槽位（`active-class`、`exact-active-class`、`aria-current-value`、`isActive`、`isExactActive` 等），模板里的补全与校验和原生一致。

### 与 React 侧的刻意差异

vue-router 原生就支持 `{ name, params }`，所以 Vue 侧不做额外编译；只有**派生名**（默认等于路径、运行时并不存在该 name）需要借助主包的 `virtual:onoxm-auto-router/meta` 换算成具体路径。显式配置的 `name` 与路径模式不相等，直接交给原生解析。

### 类型宽严

- `string` 保持原样透传（外部链接、运行时拼出来的地址都不受校验）；
- `{ name }` 收窄到生成件里的 `RouteNamedMap`，`params` 的键同样受校验；
- `{ path }` 与原生 vue-router 一样宽松——接受任意字符串，普通路径写错只会在运行时暴露；
- `[id]` 模式形态会补全路径并校验 `params` 键名，但**漏传**不会被类型层拦住（vue-router 本身就把 `params` 视为可选，运行时由 resolver 抛错）；
- 所有形式最终都还是 `RouteLocationRaw`，`query` / `hash` / `replace` / `state` 一并保留。

::: warning 声明 RouteNamedMap 之后
不带参数的 `useRoute()` 得到的是**全部路由的并集**，`route.params` 需要收窄——改为传入路由名：`useRoute('/user/[id]')`。
:::

## 下一步

- [preset 元信息输出](/reference/preset)：自定义产物、`PresetContext` 字段与行为约定
