import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' = relative Pfade, damit die App unter xaver-b.github.io/dashboard/ (oder jedem anderen Pfad) läuft
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectRegister: false,
      manifest: false, // eigenes Manifest in public/manifest.webmanifest (mit Windows-Widget)
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,json,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024
      },
      devOptions: { enabled: false }
    })
  ]
});
