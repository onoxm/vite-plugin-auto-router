# @onoxm/auto-router-preset-react

为 [`@onoxm/vite-plugin-auto-router`](../plugin/README.zh-CN.md) 的 React 项目提供路由类型增强。

[English](./README.md) | 中文

## ✨ 功能

- 导出 `preset`，直接传给主插件的 `preset` 配置项
- 生成 `<typesDir>/onoxm-auto-router.d.ts`（与 `vite-env.d.ts` 同目录），通过 `RouteRegistry` 模块增强：
  - `paths`：所有可导航路径的联合类型，动态段变成模板字面量类型（如 `` `/order/${string}` ``）
  - `patterns`：路径模式 → 参数名 → 参数类型
  - `names`：路由名联合类型
- **纯类型**：没有运行时代码，也没有运行时依赖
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

## 📄 生成文件

- 写在 `vite-env.d.ts` 所在目录（通常是 `src/`），该目录本就在 `tsconfig.include` 内，因此不需要 `/// <reference path>`
- 没有 env 文件时回退到项目根目录
- 元信息未变化时内容与上一轮一致，不会触发 TypeScript / Vite 重新处理
- 建议纳入版本控制；若每次类型检查前都会重新生成，也可以加入 `.gitignore`

## 📝 说明

- `react-router` 是可选 peer 依赖 —— 只有应用真的 import 它时才需要安装
- `injectTypes: false` 只关闭插件对 `vite-env.d.ts` 的改写，生成件本身仍会写入
- 生成件尚未产出时 `RouteRegistry` 退化为宽类型，消费方不会编译失败，只是暂时没有补全
