import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src',
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('/three/')) return 'three';
          if (id.includes('/gsap/')) return 'gsap';
        },
      },
    },
  },
  server: {
    open: true,
  },
});
