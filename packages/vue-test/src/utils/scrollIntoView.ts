export const scrollIntoView = (
  element: HTMLElement,
  options?: ScrollIntoViewOptions
) => {
  element.scrollIntoView({ behavior: 'smooth', ...options })
}
