// Draws the gallery's pictures (src/gallery/pictures) from src/gallery/pieces.js, with the live components themselves.
//   npm run pictures               all of them
//   npm run pictures -- gold ok    only these
// Needs Playwright with Chromium (npx playwright install chromium); a graphics card makes it much quicker.
import {mkdirSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

let chromium;
try { ({chromium} = createRequire(import.meta.url)('playwright')); }
catch { console.error('Playwright is missing: npm install --no-save playwright && npx playwright install chromium'); process.exit(1); }

const LONG = 1280, only = process.argv.slice(2), dir = new URL('../src/gallery/pictures/', import.meta.url);
mkdirSync(dir, {recursive:true});
const server = await createServer({server:{port:0}, logLevel:'error'});
await server.listen();
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
try {
  const tab = await browser.newPage();
  await tab.goto(server.resolvedUrls.local[0] + 'src/gallery/pieces.js');
  await tab.setContent('<div id="host" style="width:40px;height:40px"></div>');
  const ids = await tab.evaluate(async () => (await import('/src/gallery/pieces.js')).PIECES.map(p => p.id));
  for (const id of ids.filter(id => !only.length || only.includes(id))) {
    const url = await tab.evaluate(async ({id, LONG}) => {
      const p = (await import('/src/gallery/pieces.js')).PIECES.find(p => p.id === id), host = document.getElementById('host');
      const create = p.name === 'Device' ? (await import('/src/components/create-device.js')).createDevice : (await import('/src/components/create-crystal.js')).createCrystal;
      const clock = p.name === 'Device' ? {clock:new Date(2027, 0, 4, 9, 41)} : {};   // as in src/gallery/main.js
      const piece = await new Promise(done => { const c = create(host, {...p.props, ...clock, spin:false, onReady:() => setTimeout(() => done(c))}); });
      const blob = await piece.snapshot({width:Math.round(LONG * Math.min(1, p.ratio)), height:Math.round(LONG / Math.max(1, p.ratio)), type:'image/webp', quality:.86});
      piece.dispose();
      return new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
    }, {id, LONG});
    writeFileSync(new URL(id + '.webp', dir), Buffer.from(url.split(',')[1], 'base64'));
    console.log(id);
  }
} finally { await browser.close(); await server.close(); }
