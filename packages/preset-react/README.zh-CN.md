# @onoxm/auto-router-preset-react

为 [`@onoxm/vite-plugin-auto-router`](../plugin/README.zh-CN.md) 的 React 项目提供路由类型增强。

[English](./README.md) | 中文

## ✨ 功能

- 导出 `preset`，直接传给主插件的 `preset` 配置项（包根入口 Node 安全）
- 生成 `<typesDir>/onoxm-auto-router.d.ts`（与 `vite-env.d.ts` 同目录），通过 `RouteRegistry` 模块增强：
  - `paths`：所有可导航路径的联合类型，动态段变成模板字面量类型（如 `` `/order/${string}` ``）
  - `patterns`：路径模式 → 参数名 → 参数类型
  - `names`：路由名联合类型
- 运行时入口 `@onoxm/auto-router-preset-react/navigation`：类型安全的 `Link` / `Navigate` / `useNavigate`
  - `to` 支持路径字符串、`{ path, params }`、`{ name, params }` 与原生 `{ pathname, search, hash }`
  - `params` 的键由生成件推导；动态值在运行时由主插件的 `virtual:onoxm-auto-router/meta` 解析
  - `Link` 基于原生 `NavLink`：`end`、`caseSensitive`、`className` / `style` 函数、`children` 渲染函数与 `active` / `aria-current` 行为全部保留，不再单独导出 `NavLink`
  - `Navigate` 是声明式重定向，`replace` / `state` / `relative` 原样透传
- **仅在路由元信息变化时生成**：修改页面组件内容不会重写文件

## 🚀 安装

```bash
npm install -D @onoxm/auto-router-preset-react
```

需要 `@onoxm/vite-plugin-auto-router@>=0.12.0`。

## 🔧 使用

```ts
import { preset } from '@onoxm/auto-router-preset-react'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

也可以与其他 preset 并列，例如内置的日志预览：

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: [preset, log.tree] })]
})
```

不要把它当工厂函数调用 —— `preset` **本身就是**那个函数。

### 类型安全导航

```tsx
import { Link, useNavigate } from '@onoxm/auto-router-preset-react/navigation'

export const Nav = () => {
  const navigate = useNavigate()
  return (
    <>
      {/* 字符串形态：有补全，动态段用模板字面量约束 */}
      <Link to="/order/detail/42" />

      {/* 路径对象形态：params 的键与类型由模式推导 */}
      <Link to={{ path: '/order/detail/[id]', params: { id: '42' } }} />

      {/* active 形态：与原生 NavLink 完全一致 */}
      <Link
        to="/order/detail/42"
        end
        className={({ isActive }) => (isActive ? 'active' : '')}
      />

      {/* 命名形态：在 config 里写了 name 后，路径改名不影响这里 */}
      <button
        onClick={() => navigate({ name: 'orderDetail', params: { id } })}
      />
    </>
  )
}
```

声明式重定向同样支持这些形态：

```tsx
import { Navigate } from '@onoxm/auto-router-preset-react/navigation'
;<Navigate to={{ path: '/order/detail/[id]', params: { id: '42' } }} replace />
```

字符串形态会给出**静态路径的补全**（来自生成件的 `patterns`，如 `/`、`/about`、`/lib`），同时仍接受任意字符串：外部链接（`https://…`）与运行时拼出来的地址不受影响，其余形态都参与校验。带 `[id]` 的动态路由不会出现在字符串补全里 —— 请用 `{ path, params }` 或 `{ name, params }` 形态。`{ path }` 形态只接受**已知路径模式**（与 `paths` 同一份列表）；运行时拼出来的地址请用字符串形态或原生 `{ pathname, search, hash }` 形态。

运行时入口依赖主插件提供的路由元信息，因此 `preset` 必须注册；类型与运行时数据来自同一份元信息。

## 📄 生成文件

- 写在 `vite-env.d.ts` 所在目录（通常是 `src/`），该目录本就在 `tsconfig.include` 内，因此不需要 `/// <reference path>`
- 没有 env 文件时回退到项目根目录
- 元信息未变化时内容与上一轮一致，不会触发 TypeScript / Vite 重新处理
- 建议加入格式化工具的忽略列表（如 `.prettierignore`）—— 它是生成件，格式化后每次构建都会产生新的 diff
- 建议纳入版本控制；若每次类型检查前都会重新生成，也可以加入 `.gitignore`

## 📝 说明

- 包根入口没有运行时依赖；`./navigation` 需要 `react` 与 `react-router`（后者是可选 peer，应用真的 import 它时才需要安装）
- `injectTypes: false` 只关闭插件对 `vite-env.d.ts` 的改写，生成件本身仍会写入
- 生成件尚未产出时 `RouteRegistry` 退化为宽类型，消费方不会编译失败，只是暂时没有补全
- `{ name }` 形态在使用**显式配置的 name** 时，`params` 回退为宽类型：显式名与路径模式无关，参数键无法推导
