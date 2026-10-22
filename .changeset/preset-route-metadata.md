---
'@onoxm/vite-plugin-auto-router': minor
---

- 新增**路由元信息输出 `preset` 选项**：把生成结果的末端数据交给用户函数，由主包统一写盘，用于产出路由清单、导航数据、类型声明等文件。
  - 回调入参 `PresetContext` 提供 `framework` / `projectRoot` / `pagesDir` / `typesDir` / `routesFile`，以及 **`routes: RouteRecord[]`**（按路由树前序遍历的扁平列表）与由其派生的 **`meta`**（`paths` / `patterns` / `names`）。`RouteRecord.path` 统一使用对外语法 `[id]`，动态参数已提取到 `params`，`parentPath` 可用于自行重建树形。`typesDir` 为 `vite-env.d.ts` 所在目录（相对项目根，项目根为空串），写在这里的 `.d.ts` 无需额外引用即可被 TypeScript 看到。
  - 回调返回 `{ files?, references? }`：`files` 由主包写盘（路径必须落在 `projectRoot` 内，内容未变化时不重写）；`references` 追加进 `vite-env.d.ts`，受现有 `injectTypes` 开关统一控制。
  - **仅在路由元信息变化时执行**：页面组件内容编辑不触发；新增/删除页面、改目录、改分组、改布局、改 `path` / `name` / 页面配置会触发。指纹状态随插件实例存活。
  - 支持传入数组，按配置顺序依次执行；多个 `preset` 输出同一路径时报错，不静默覆盖。空数组等价于未传，不产生任何开销。任一轮失败不记为已处理，下一轮自动重试。
  - 错误语义与现有生成流程一致：dev 下记录日志并继续运行，`vite build` 下让构建失败。
  - 类型从新子路径 `@onoxm/vite-plugin-auto-router/preset` 导入，该出口仅含类型、无运行时代码。
- 新增**页面配置项 `name`**：为路由指定唯一名称，默认等于解析后的最终路径。
  - 须为非空字符串，且在「显式 `name` ∪ 路径派生 `name`」的全集中不重复，否则在生成期报错。
  - 已确认**透传行为分框架**：React 侧在生成产物前剥离该字段（react-router 无此字段），Vue 侧原生保留。
- 新增**内置日志预设 `log.tree` / `log.json`**（新运行时子路径 `@onoxm/vite-plugin-auto-router/log`）：作为 `preset` 条目传入即可输出与旧 `log` 选项完全一致的预览。
  - 与普通 preset 共享元信息指纹闸门，**只在路由结构变化时输出**；纯组件内容编辑、重复启动不会重复打印。
  - 不能与另一个日志标记或旧 `log` 选项同时配置，冲突时直接报错；仅配置日志标记时不写出任何文件。
  - 旧 `log` 选项标记为废弃，但保留「每次生成都打印」的原行为，直至 1.0。
