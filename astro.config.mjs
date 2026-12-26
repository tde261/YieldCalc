import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

const site = process.env.PUBLIC_SITE_URL || 'https://yieldcalc.tdx262.workers.dev';

// Astro 5 loads `.mjs` configs via plain Node `import()`, so this must be a
// plain config object (not a function). Separate dev/build Vite caches so
// `astro build` can't overwrite the dev server's pre-bundled
// react/jsx-dev-runtime with the production stub (jsxDEV = undefined), which
// causes "jsxDEV is not a function" in the browser.
const cacheDir = process.env.NODE_ENV === 'development'
  ? 'node_modules/.vite/dev'
  : 'node_modules/.vite/build';

export default defineConfig({
  site,
  output: 'static',
  integrations: [
    react(),
    tailwind({
      applyBaseStyles: false,
    }),
    sitemap({
      changefreq: 'daily',
      priority: 0.7,
      lastmod: new Date(),
      filter: (page) => !page.includes('/go/'),
    }),
  ],
  trailingSlash: 'never',
  build: {
    format: 'directory',
  },
  vite: {
    cacheDir,
  },
});
