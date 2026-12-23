// Draws the pictures <CrystalStill> shows, into public/stills: every shape, material and angle in its STILLS list, with and without glow.
//   npm run stills             all of them
//   npm run stills -- gold     only those with "gold" in the name
// Needs Playwright with Chromium: npm i -g playwright && npx playwright install chromium
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {STILLS} from '../src/components/CrystalStill.js';

const {chromium} = createRequire(import.meta.url)('playwright');
const SIZE = 1280, only = process.argv[2] || '', out = new URL('../public/stills/', import.meta.url);
const jobs = STILLS.shape.flatMap(shape => STILLS.material.flatMap(material => Object.entries(STILLS.angle).flatMap(([angle, yaw]) => [true, false].map(glow =>
  ({name:`${shape}-${material}-${angle}${glow ? '' : '-plain'}`, props:{shape, material, yaw, glow}}))))).filter(j => j.name.includes(only));

await mkdir(out, {recursive:true});
const server = await (await createServer({server:{port:0}, logLevel:'error'})).listen();
const browser = await chromium.launch({args:['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  await page.route('**/blank', r => r.fulfill({contentType:'text/html', body:'<div id="box" style="width:64px;height:64px"></div>'}));
  await page.goto(server.resolvedUrls.local[0] + 'blank');
  for (const {name, props} of jobs) {
    const data = await page.evaluate(async ([props, size]) => {
      const {createCrystal} = await import('/src/components/create-crystal.js');
      const c = await new Promise(done => createCrystal(document.getElementById('box'), {...props, onReady:done}));
      const blob = await c.snapshot({width:size, type:'image/webp', quality:.9});
      c.dispose();
      return new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(blob); });
    }, [props, SIZE]);
    await writeFile(new URL(name + '.webp', out), Buffer.from(data, 'base64'));
    console.log(name);
  }
} finally { await browser.close(); await server.close(); }
