import {
  type WatchCallback,
  type WatchOptions,
  type WatchSource,
  watch
} from 'vue'

function isObject(value: unknown) {
  return Object.prototype.toString.call(value) === '[object Object]'
}

export const useWatch = <T, Immediate extends Readonly<boolean> = false>(
  source: T | WatchSource<T>,
  cb: WatchCallback<T, T>,
  options?: WatchOptions<Immediate>
) => {
  const _deps: any = []
  let deep = false

  for (let i = 0; i < (Array.isArray(source) ? source.length : 1); i++) {
    const formatSource = Array.isArray(source) ? source[i] : source

    if (isObject(formatSource)) {
      deep = true
    }
    _deps.push(() => formatSource)
  }

  watch(
    _deps.length > 1 ? _deps : _deps[0],
    cb,
    Object.assign({ deep }, options)
  )
}
