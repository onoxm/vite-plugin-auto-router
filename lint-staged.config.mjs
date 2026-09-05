export default {
  '**/*.{js,ts,vue,jsx,tsx,md,json,css,scss,html,mjs}': 'oxfmt',
  'packages/test/**/*.{test,spec}.{js,ts,tsx}': 'pnpm run test',
  'packages/plugin/**/*.{js,ts,vue,jsx,tsx}': [
    'sh -c "pnpm run test"',
    'sh -c "pnpm run build:lib"'
  ]
}
