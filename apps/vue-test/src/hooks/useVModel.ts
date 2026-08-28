import { computed } from 'vue'

export function useVModel(
  props: any,
  propName: string = 'modelValue',
  emit: (...args: any[]) => void
) {
  const modelValue = computed({
    get() {
      const proxy = new Proxy(props[propName], {
        get(target, key) {
          return Reflect.get(target, key)
        },
        set(target, key, val) {
          emit(`update:${propName}`, {
            ...target,
            [key]: val
          })
          return true
        }
      })
      return proxy
    },
    set: val => emit(`update:${propName}`, val)
  })
  return modelValue
}
