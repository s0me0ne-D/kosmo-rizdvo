import { defineConfig } from 'vite';

// base має збігатися з назвою репозиторію для GitHub Pages:
// https://<акаунт>.github.io/kosmo-rizdvo/
export default defineConfig({
  base: '/kosmo-rizdvo/',
  build: {
    // three.js сам по собі ~600 КБ, тож стандартний ліміт 500 КБ дає зайве попередження.
    chunkSizeWarningLimit: 1000,
  },
});
