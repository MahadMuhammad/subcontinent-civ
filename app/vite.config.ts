import { defineConfig, type Plugin } from 'vite';

// Escape literal U+FFFD (from bundled libraries) so the bundle survives re-encoding when the page is
// wrapped into another document shell. "�" is equivalent inside JS strings and regexes.
const escapeReplacementChar = (): Plugin => ({
  name: 'escape-u-fffd',
  generateBundle(_o, bundle) {
    for (const f of Object.values(bundle)) if (f.type === 'chunk') f.code = f.code.split('�').join('\\uFFFD');
  },
});

// base './' so the built site works from any sub-path (all data fetched with relative URLs).
export default defineConfig({
  base: './',
  plugins: [escapeReplacementChar()],
  build: { outDir: 'dist', assetsDir: 'assets', sourcemap: false, chunkSizeWarningLimit: 900 },
  server: { host: '127.0.0.1', port: 5173, strictPort: false },
  preview: { host: '127.0.0.1', port: 4173 },
});
