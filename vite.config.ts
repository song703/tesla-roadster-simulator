/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { renderHowItWorks } from './scripts/howItWorks';

const withSlash = (url: string) => (url.endsWith('/') ? url : `${url}/`);

// Cloudflare Pages (and most root-hosted static hosts) serve from "/"; GitHub Pages serves from
// /<repo>/. CF Pages sets CF_PAGES / CF_PAGES_URL during the build, so no manual setup is needed.
const onCloudflare = !!process.env.CF_PAGES || !!process.env.CF_PAGES_URL;
const base = process.env.BASE_PATH ?? (onCloudflare ? '/' : '/tesla-roadster-simulator/');
// Absolute site URL for canonical links, Open Graph and JSON-LD.
const site = withSlash(
  process.env.SITE_URL ??
    process.env.CF_PAGES_URL ??
    'https://eduardmur.github.io/tesla-roadster-simulator/',
);

/** Fills the static /how-it-works page with the same article the app shows. */
function howItWorks(): Plugin {
  return {
    name: 'trs:how-it-works',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (ctx.filename.includes('how-it-works'))
          return renderHowItWorks(html, site, import.meta.dirname);
        return html.split('{{site}}').join(site);
      },
    },
  };
}

/** robots.txt + sitemap.xml, written with whatever absolute URL this build is served from. */
function seoFiles(): Plugin {
  return {
    name: 'trs:seo',
    apply: 'build',
    generateBundle() {
      const pages = ['', 'how-it-works/'];
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${site}${p}</loc></url>`).join('\n')}
</urlset>
`,
      });
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), howItWorks(), seoFiles()],
  build: {
    target: 'es2022',
    // The Rapier physics chunk embeds its WASM and is lazy-loaded; it is expected to be large.
    chunkSizeWarningLimit: 4500,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        howItWorks: resolve(import.meta.dirname, 'how-it-works/index.html'),
      },
    },
  },
  test: {
    include: [
      'tests/physics/**/*.test.ts',
      'tests/sim/**/*.test.ts',
      'tests/scripting/**/*.test.ts',
    ],
    environment: 'node',
    testTimeout: 30000,
  },
});
