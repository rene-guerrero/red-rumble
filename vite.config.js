import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// GitHub Pages serves the build from /red-rumble/; the dev server stays at /
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/red-rumble/' : '/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        realtime: resolve(__dirname, 'realtime.html'),
        demo: resolve(__dirname, 'demo.html'),
        items: resolve(__dirname, 'items.html'),
        monsters: resolve(__dirname, 'monsters.html'),
      },
    },
  },
}));
