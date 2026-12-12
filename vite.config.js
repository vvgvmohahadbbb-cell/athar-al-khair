import { defineConfig } from 'vite';

// مسار نسبي حتى تعمل اللعبة على GitHub Pages وعلى أندرويد (file://) بنفس الملفات.
export default defineConfig({
  base: './',
  build: {
    target: 'es2019',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] }
      }
    }
  },
  server: { host: true, port: 5173 }
});
