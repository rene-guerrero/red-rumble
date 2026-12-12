import { defineConfig } from 'vite';
import { resolve, relative, join } from 'node:path';
import { readdirSync, statSync } from 'node:fs';

// every file under public/sprites and public/ui, for the loading screen (src/preload.js) to fetch up front
function listAssets(dir, out = []) {
  for (const f of readdirSync(dir)) {
    if (f.startsWith('.')) continue;
    const p = join(dir, f);
    if (statSync(p).isDirectory()) listAssets(p, out);
    else out.push({ path: relative(resolve(__dirname, 'public'), p).replace(/\\/g, '/'), size: statSync(p).size });
  }
  return out;
}
const assetList = () => ({
  name: 'asset-list',
  resolveId: (id) => (id === 'virtual:asset-list' ? '\0asset-list' : null),
  load(id) {
    if (id !== '\0asset-list') return null;
    const pub = resolve(__dirname, 'public');
    const list = ['sprites', 'ui'].flatMap((d) => listAssets(join(pub, d)));
    return `export default ${JSON.stringify(list)};`;
  },
});

// GitHub Pages serves the build from /red-rumble/; the dev server stays at /
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/red-rumble/' : '/',
  plugins: [assetList()],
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
