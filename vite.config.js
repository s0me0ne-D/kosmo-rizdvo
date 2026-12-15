import { defineConfig } from 'vite';

// base must match the repository name for GitHub Pages:
// https://<account>.github.io/kosmo-rizdvo/
export default defineConfig({
  base: '/kosmo-rizdvo/',
  build: {
    // three.js alone is ~600 KB, so the default 500 KB limit gives a pointless warning.
    chunkSizeWarningLimit: 1000,
  },
});
