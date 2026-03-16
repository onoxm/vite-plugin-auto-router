export const replaceBracketsWithColon = (str: string, useTs: boolean) => {
  // 使用正则表达式匹配 [uid] 并替换成 :uid
  return str
    .replace(/\[([^\]]+)\]/g, ':$1')
    .replace(useTs ? '.tsx' : '.jsx', '')
}
