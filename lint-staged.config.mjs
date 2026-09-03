export default {
  '**/*.{js,ts,vue,jsx,tsx,md,json,css,scss,html,mjs}': 'oxfmt',
  'test/**/*': 'pnpm --filter @ono-auto-router/test test:run',
  'packages/**/*.{js,ts,vue,jsx,tsx}': [
    'pnpm --filter @ono-auto-router/test test:run',
    'pnpm --filter @onoxm/vite-plugin-auto-router build'
  ]
}
