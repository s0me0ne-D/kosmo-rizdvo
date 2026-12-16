import { defineConfig, loadEnv } from 'vite';

/**
 * Content Security Policy for the production build (GitHub Pages can't send
 * headers, so it goes in a <meta> tag). Scripts come only from our own origin,
 * network requests only to our origin and the Supabase project. If an injected
 * name ever slipped through as HTML, the browser would still refuse to run it.
 * Dev builds skip it because Vite's hot reload needs inline scripts.
 */
function csp(supabaseUrl) {
  let supabase = '';
  try {
    if (supabaseUrl) supabase = new URL(supabaseUrl).origin;
  } catch {
    /* a malformed URL just leaves Supabase out */
  }
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    `connect-src 'self'${supabase ? ' ' + supabase : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'csp-meta',
    apply: 'build',
    // Right after <meta charset>, before any stylesheet or script it has to cover.
    transformIndexHtml: (html) =>
      html.replace(
        /<meta charset="UTF-8" \/>/i,
        (m) =>
          `${m}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />` +
          `\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`,
      ),
  };
}

// base must match the repository name for GitHub Pages:
// https://<account>.github.io/kosmo-rizdvo/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: '/kosmo-rizdvo/',
    plugins: [csp(env.VITE_SUPABASE_URL)],
    build: {
      // three.js alone is ~600 KB, so the default 500 KB limit gives a pointless warning.
      chunkSizeWarningLimit: 1000,
    },
  };
});
