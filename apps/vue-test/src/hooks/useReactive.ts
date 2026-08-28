import { reactive } from 'vue'

export const useReactive = <T extends object>(initialState: T) => {
  const state = reactive(initialState)

  const setState = (newState: Partial<T>) => {
    if (Array.isArray(state) && Array.isArray(newState)) {
      if (state.length !== 0) state.length = 0
      state.push(...newState)
    } else {
      Object.assign(state, newState)
    }
  }

  return [state, setState] as const
}
