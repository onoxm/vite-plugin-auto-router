export default {
  "*/*.{js,ts,vue,jsx,tsx,md,json,css,scss,html,mjs}": "oxfmt",
  "apps/**/*": "oxfmt",
  "docs/**/*": "oxfmt",
  "test/**/*": ["oxfmt", "pnpm --filter @ono-auto-router/test related"],
  "packages/**/*.{md,json}": "oxfmt",
  "packages/**/*.{js,ts,vue,jsx,tsx}": [
    "oxfmt",
    "pnpm --filter @ono-auto-router/test related",
    "pnpm --filter @onoxm/vite-plugin-auto-router build",
  ],
};
