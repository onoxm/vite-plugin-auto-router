# @onoxm/auto-router-preset-react

为 [`@onoxm/vite-plugin-auto-router`](../plugin/README.zh-CN.md) 的 React 项目提供路由类型增强：把生成的路由元信息编译成类型，让 `Link`、`useNavigate`、`useParams` 的路径与参数在编译期就能校验。

[English](./README.md) | 中文

📖 **完整文档：https://onoxm.github.io/vite-plugin-auto-router/guide/typed-navigation**

## ✨ 提供什么

- 生成 `<typesDir>/onoxm-auto-router.d.ts`（默认与 `vite-env.d.ts` 同目录）：
  - `paths`：可导航路径的并集，动态段是模板字面量（如 `` `/order/${string}` ``）
  - `patterns`：路径模式 → 参数名 → 参数类型
  - `names`：路由名并集
- 运行时子路径 `@onoxm/auto-router-preset-react/navigation`：`Link`、`Navigate`、`useNavigate`、`useParams`、`resolveTarget`
- `Link` 基于原生 `NavLink`：`end`、`caseSensitive`、`className` / `style` 函数、渲染函数 `children`、`active` / `aria-current` 全部保留
- 仅在路由元信息变化时重写生成件，修改页面内容不会触发

## 🚀 安装

```bash
npm install -D @onoxm/auto-router-preset-react
```

需要 `@onoxm/vite-plugin-auto-router@>=0.12.0`。

## 🔧 注册

```ts
import { preset } from '@onoxm/auto-router-preset-react'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

可以与其他 preset 并列，例如内置的日志预览：`onoAutoRouter({ preset: [preset, log.tree] })`。

> `preset` **本身就是函数**，直接传引用；写成 `preset()` 会被跳过。

## 🧭 使用

```tsx
import { Link, useNavigate } from '@onoxm/auto-router-preset-react/navigation'

export const Nav = () => {
  const navigate = useNavigate()
  return (
    <>
      {/* 字符串：静态路径有补全，外部链接与运行时拼接的地址不受校验 */}
      <Link to="/about" />

      {/* 路径对象：params 的键与类型由模式推导 */}
      <Link to={{ path: '/order/detail/[id]', params: { id: '42' } }} />

      {/* 命名形态：在配置里写了 name 后，路径改名不影响这里 */}
      <button
        onClick={() => navigate({ name: 'orderDetail', params: { id } })}
      />
    </>
  )
}
```

参数收窄：

```tsx
// 不传泛型时与原生 useParams() 完全同型
const { id } = useParams<'/lib/[id]'>()
```

`useParams` 的泛型需要显式传入，键名使用 `[id]` 语法（与生成件的 `patterns` 一致，不是 `:id`）。

## 📄 生成文件

- 写在 `vite-env.d.ts` 所在目录（通常是 `src/`），该目录已在 `tsconfig.include` 内，无需 `/// <reference path>`；无 env 文件时回退到项目根目录
- 生成件未被产出时 `RouteRegistry` 退化为宽类型，消费方不会编译失败，只是暂时没有补全
- 建议加入格式化工具的忽略列表，并纳入版本控制
- `injectTypes: false` 只关闭对 `vite-env.d.ts` 的改写，生成件本身仍会写入

## 📚 相关文档

| 内容          | 链接                                                                   |
| ------------- | ---------------------------------------------------------------------- |
| 类型安全导航  | https://onoxm.github.io/vite-plugin-auto-router/guide/typed-navigation |
| `preset` 选项 | https://onoxm.github.io/vite-plugin-auto-router/reference/preset       |
| 类型目录配置  | https://onoxm.github.io/vite-plugin-auto-router/reference/options      |
| 更新日志      | https://onoxm.github.io/vite-plugin-auto-router/changelog              |
| 主包 README   | https://www.npmjs.com/package/@onoxm/vite-plugin-auto-router           |

## 📄 License

MIT
