function removeCustomTagFunctionFromJSX(str: string): string {
  return str.replace(/"<start>([\s\S]*?)<\/end>"/g, '$1')
}

export function removeCustomTagFunctionFromJSXAll(str: string): string {
  let result = str

  while (true) {
    const newResult = removeCustomTagFunctionFromJSX(result)
    if (newResult === result) break
    result = newResult
  }

  return result
}
