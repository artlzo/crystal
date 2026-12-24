// Draws the pictures the ...Still components show, into public/stills: everything listed in src/components/stills.js.
//   npm run stills             all of them
//   npm run stills -- gold     only those with "gold" in the name (devices/, letters/ and backgrounds/ are part of it)
//   npm run stills -- --new    only those that aren't there yet
// Needs Playwright with Chromium: npm i -g playwright && npx playwright install chromium
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {jobs as all} from '../src/components/still-jobs.js';

const {chromium} = createRequire(import.meta.url)('playwright');
const asked = process.argv[2] || '', out = new URL('../public/stills/', import.meta.url), at = name => new URL(name + '.webp', out);
const jobs = all().filter(j => asked === '--new' ? !existsSync(at(j.name)) : j.name.includes(asked));

for (const dir of ['', 'devices/', 'letters/', 'backgrounds/']) await mkdir(new URL(dir, out), {recursive:true});
const server = await (await createServer({server:{port:0}, logLevel:'error'})).listen();
const browser = await chromium.launch({args:process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []});   // a server has no graphics card
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  await page.route('**/blank', r => r.fulfill({contentType:'text/html', body:'<div id="box" style="width:64px;height:64px"></div>'}));
  await page.goto(server.resolvedUrls.local[0] + 'blank');
  for (const {name} of jobs) {
    const data = await page.evaluate(async name => {
      const {draw} = await import('/src/components/still-jobs.js'), blob = await draw(name, document.getElementById('box'));
      return new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(blob); });
    }, name);
    await writeFile(at(name), Buffer.from(data, 'base64'));
    console.log(name);
  }
} finally { await browser.close(); await server.close(); }
