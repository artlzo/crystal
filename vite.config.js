import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// <!-- include name.html --> in a page pulls in src/partials/name.html: markup both pages share
const include = () => ({
  name:'include-partials',
  transformIndexHtml:{order:'pre', handler:html =>
    html.replace(/<!--\s*include\s+(\S+)\s*-->\n?/g, (_, f) => readFileSync(resolve(__dirname, 'src/partials', f), 'utf8'))},
  handleHotUpdate({file, server}){ if (file.includes('/src/partials/')) server.ws.send({type:'full-reload'}); },
});

export default defineConfig({
  base:'./',
  plugins:[include()],
  build:{
    target:'es2022',
    chunkSizeWarningLimit:900,    // three.js on its own is about 680 kB
    rollupOptions:{
      input:{crystal:resolve(__dirname, 'index.html'), devices:resolve(__dirname, 'devices.html')},
      output:{manualChunks:id => id.includes('node_modules/three') ? 'three' : id.includes('/src/core/') || id.includes('/src/materials/') ? 'app' : undefined},
    },
  },
});
