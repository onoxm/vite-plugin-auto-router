/**
 * preset 注册表类型工具
 * @description React / Vue 两个增强包共用同一套「生成件未产出时回退宽类型」
 *              与参数对象推导规则；框架差异通过泛型参数表达，避免各写一份。
 */

/**
 * 读取注册表字段
 * @description 入口里的 `RouteRegistry` 是空接口，生成件才对它做接口合并；
 *              合并尚未发生时字段不存在，这里退化为宽类型，保证首次构建前也能编译。
 */
export type RegistryField<
  Registry,
  K extends string,
  Wide
> = K extends keyof Registry ? Registry[K] : Wide

/** 路径模式 → 参数映射；生成件缺失时退化为宽索引签名 */
export type RoutePatternMap<Registry> = RegistryField<
  Registry,
  'patterns',
  Record<string, Record<string, string>>
>

/**
 * 参数对象的形状
 * @description 无动态段的路由不强制传 `params`；生成件缺失时同样放宽为可选，
 *              避免首次构建前所有 name 目标都报「缺少 params」。
 * @param AllowNumber Vue 的原始 params 允许 `number`；React 归一化后是纯字符串
 */
export type ParamsOf<
  P,
  AllowNumber extends boolean = false
> = string extends keyof P
  ? { params?: Record<string, string | number> }
  : keyof P extends never
    ? { params?: Record<string, never> }
    : {
        params: AllowNumber extends true ? { [K in keyof P]: P[K] | number } : P
      }
