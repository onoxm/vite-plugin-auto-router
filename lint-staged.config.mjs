export default {
  'apps/**/*': 'oxfmt',
  'docs/**/*': 'oxfmt',
  'test/**/*': ['oxfmt', 'test'],
  'packages/**/*': [
    'oxfmt',
    'test',
    'pnpm --filter @onoxm/vite-plugin-auto-router build'
  ]
}
