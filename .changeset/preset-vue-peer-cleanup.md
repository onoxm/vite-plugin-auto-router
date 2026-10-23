---
'@onoxm/auto-router-preset-vue': patch
---

- 移除多余的 `vite` peer 依赖 —— 本包不注册 Vite 插件、不接触 Vite API，保留它只会给用户增加无谓的 peer 约束。
- `vue-router` peer 范围由 `^4.0.0` 收紧到 `^4.4.0` —— 类型化路由（`TypesConfig.RouteNamedMap`）从 4.4 起才可用，旧范围会让 4.0–4.3 用户装上后类型增强静默失效。
- 补充中英文 README，说明用法、生成件位置与版本要求。
