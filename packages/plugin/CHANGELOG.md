# @onoxm/vite-plugin-auto-router

## 0.10.3

### Patch Changes

- 修复构建静默失败与路径处理问题，新增 `injectTypes` 开关，并修正包元数据。
  - **构建期路由生成失败不再被静默吞掉**：`vite build` 下若生成失败会让构建直接失败。此前只打印一条错误日志，构建仍以退出码 0 结束、产物里只剩一段占位注释。dev 下保持原有容错，不阻塞 dev server。
  - **新增 `injectTypes` 选项（默认 `true`）**：类型注入会改写受版本控制的 `src/vite-env.d.ts`，需要关掉时设为 `false` 即可；默认值与旧行为一致，不改变现有项目表现。
  - **Node 版本要求显式化**：新增 `engines`，要求 `^20.19.0 || >=22.12.0`（与 Vite 8 一致）。使用更早 Node 的项目安装时可能收到引擎不匹配的警告。
  - 重复路径的报错现在会指出冲突的 path 以及占用它的组件，便于定位来源。
  - 生成结果的顺序不再受文件系统返回顺序影响（此前同名组件的 `_1` 之类唯一化后缀归属可能跨机器变化）。
  - 目录名命中固定忽略列表而被跳过时会打一次提示（此前完全静默），便于发现「页面目录被规则吃掉」。
  - 路径处理统一按路径段边界进行，修正了把目录名前缀当作子串替换所产生的错误路径。
  - 包元数据修正：`exports` 各条件补齐 `default`、补上 `sideEffects: false`、`files` 补 `CHANGELOG.md`。
  - README 示例修正：组件 import 路径由 `./pages/...` 改为 `../pages/...`（原写法在默认布局下会生成冗余或失配的说明符）。

## 0.10.2

### Patch Changes

- 优化字符串替换规则及扫描器性能

## 0.10.1

### Patch Changes

- 生成完整的.d.ts文件，优化peerDependencies配置、警告提示以及路径解析

## 0.10.0

### Minor Changes

- 移除virtualModel、routesFile、hmr、hmrDebounceMs、dryRun和onGenerated参数，默认开启virtualModel模式，修复0.9.x不触发hmr功能的bug，将**404**页面移动到**root**页面下
