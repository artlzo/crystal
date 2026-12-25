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

// the parts that touch no page: materials, shapes, studio, effects chain
const ENGINE = /\/src\/(materials\/|devices\/(model|finishes)\.js|crystal\/(shapes|build|ink|letters|overlay|melt)\.js|core\/(uniforms|util|studio|post-chain|still-chain|light-rig|backdrops|looks)\.js)/;

export default defineConfig({
  base:'./',
  plugins:[include()],
  build:{
    target:'es2022',
    chunkSizeWarningLimit:900,    // three.js on its own is about 680 kB
    rollupOptions:{
      input:{gallery:resolve(__dirname, 'index.html'), editor:resolve(__dirname, 'editor.html'), devices:resolve(__dirname, 'devices.html'),
        components:resolve(__dirname, 'components.html')},
      // state.js gets a chunk of its own: each page's config fills it in before the app chunk runs
      // Vite's import helper too: both the pages and the app use it, and inside the app chunk it would pull the app in early
      output:{manualChunks:id => id.includes('vite/preload-helper') ? 'preload' : id.includes('node_modules/three') ? 'three' : id.endsWith('/src/core/state.js') ? 'state'
        : id.endsWith('/src/core/encode.js') ? undefined   // the video encoder loads on the first export
        // small parts the gallery shares with the app: left alone they would land in the app chunk, and the gallery would start the app
        : /\/src\/(gallery\/pieces|core\/(code|icons)|aa\/aa)\.js|lucide-static/.test(id) ? 'shared'
        : id.includes('node_modules/react') ? 'react'
        : ENGINE.test(id) ? 'engine'   // what the components share with the pages: it must not pull the app in
        : id.includes('/src/core/') ? 'app' : undefined},
    },
  },
});
