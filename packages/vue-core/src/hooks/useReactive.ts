import { reactive } from 'vue'

export const useReactive = <T extends object>(initialState: T) => {
  const state = reactive(initialState)

  const changeState = (newState: Partial<T>) => {
    Object.assign(state, newState)
  }

  return [state, changeState] as const
}
