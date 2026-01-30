const hasDuplicateProperty = <T>(items: T[], propName: keyof T) => {
  const seenValues = new Set();
  return items.some((item) => {
    if (seenValues.has(item[propName])) {
      return true; // 发现重复值
    }
    seenValues.add(item[propName]);
    return false;
  });
};

const replaceBracketsWithColon = (str: string) => {
  // 使用正则表达式匹配 [uid] 并替换成 :uid
  return str.replace(/\[([^\]]+)\]/g, ":$1").replace(".tsx", "");
};

export default { hasDuplicateProperty, replaceBracketsWithColon };
