---
'@onoxm/auto-router-preset-react': patch
---

- 移除多余的 `vite` peer 依赖 —— 本包不注册 Vite 插件、不接触 Vite API，保留它只会给用户增加无谓的 peer 约束。
- 补充中英文 README，说明用法、生成件位置与版本要求。
