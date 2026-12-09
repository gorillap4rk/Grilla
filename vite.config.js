import { defineConfig } from 'vite';

// GitHub Pages serves a project site from /<repo-name>/, so absolute asset
// paths ("/assets/...") would 404. A relative base ('./') makes the built
// index.html, JS and CSS load from wherever the site is hosted. Runtime asset
// URLs are built from import.meta.env.BASE_URL (see src/assets.js).
//
// To pin the base to a specific repo instead, build with:
//   GRILLA_BASE=/my-repo/ npm run build
export default defineConfig({
  base: process.env.GRILLA_BASE || './',
  build: {
    target: 'es2020',
    assetsDir: 'bundle', // keeps hashed JS/CSS apart from public/assets (the game's images and sounds)
    chunkSizeWarningLimit: 900,
  },
  server: { host: true },
});
