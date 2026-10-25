/**
 * React 增强包入口（Node 安全）
 * @description 只导出预设与类型注册表，不触碰 React / react-router 与虚拟模块 ——
 *              `vite.config.ts` 里的 `import { preset }` 必须能在 Node 中直接求值。
 *              类型安全导航的运行时入口在子路径 `@onoxm/auto-router-preset-react/navigation`。
 */

/**
 * 路由注册表
 * @description **只声明空接口，不预置宽类型字段**：模块增强由生成件
 *              `onoxm-auto-router.d.ts` 提供。如果这里先写一份 `paths: string`，
 *              生成件再声明 `paths: '/' | '/about' | …`，同一个属性的类型冲突会被
 *              `skipLibCheck` 静默吞掉，首份声明（宽类型）胜出 —— 看起来配好了，
 *              实际毫无收窄。消费方（`/react` 入口）用条件类型在「未生成」时回退到
 *              宽类型。
 */
export interface RouteRegistry {}

export { preset } from './preset'
