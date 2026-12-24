import {later, state} from '../core/state.js';
import {$, wake} from '../core/util.js';
import {toast} from '../core/save.js';
import {onSlider, showSlider, sliderRow} from '../core/rows.js';
import {SHAPES} from './shapes.js';
import {inkData} from './letters.js';
import {SAMPLE, drawInk, openSvg, sample} from './ink.js';
import {setShape} from './text.js';

// ---------- your own SVG: read by ink.js, then traced and pushed into 3D the way letters are
const SVG_DEF = {src:'', keep:'all', depth:.6, bevel:.05};
const SVG = {...SVG_DEF, ...(() => { try { return JSON.parse(localStorage.getItem('svg')) || {}; } catch { return {}; } })()};
const saveSvg = () => {
  try { localStorage.setItem('svg', JSON.stringify(SVG)); }
  catch { try { localStorage.removeItem('svg'); } catch {} }         // too big to remember: it lasts until the page closes
};
const SVG_SHAPE = SHAPES.find(x => x.svg);
let art = null, ink = null;                       // art: the opened file; ink: its solid parts as a map of coverage

later.svgData = () => { ink ||= sample(); return inkData(ink.A, ink.W, ink.H, ink.ppu, SVG); };

let svgTimer;
function resvg(){                         // rebuild once the slider rests
  clearTimeout(svgTimer); saveSvg(); SVG_SHAPE.dirty = true;
  svgTimer = setTimeout(() => { if (state.shape === SVG_SHAPE) { setShape(SVG_SHAPE); wake(); } }, 140);
}
const showKeep = () => { $('svgkeep').value = SVG.keep; $('svgkeep').disabled = !art; };
let job = 0;
async function importSvg(src){
  const mine = ++job;
  let a, map;
  try { a = await openSvg(src); map = drawInk(a, a.keep); }
  catch (err) { if (mine === job) toast(err.message === 'empty' ? 'That SVG has nothing visible in it' : 'That SVG could not be read'); return; }
  if (mine !== job) return;               // another file came in meanwhile
  if (!map) { toast('That SVG is too fine to make solid'); return; }
  art = a; ink = map; SVG.src = src; SVG.keep = a.keep; SVG_SHAPE.dirty = true;
  saveSvg(); showKeep(); later.changeShape(SVG_SHAPE);
}
async function importFile(file){
  if (!file) return;
  if (file.type !== 'image/svg+xml' && !/\.svg$/i.test(file.name)) { toast('Only SVG files can become a shape'); return; }
  importSvg(await file.text());
}
$('svgkeep').addEventListener('change', e => {
  const map = art && drawInk(art, e.target.value);
  if (!map) { showKeep(); toast('Nothing in the SVG has those colors'); return; }
  ink = map; SVG.keep = e.target.value; resvg();
});
$('svgimport').addEventListener('click', () => $('svgfile').click());
$('svgfile').addEventListener('change', e => { importFile(e.target.files[0]); e.target.value = ''; });
// or drop a file anywhere, or paste one (design tools copy SVGs as text)
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
let dragDepth = 0;
const dragging = on => { if (!on) dragDepth = 0; document.body.classList.toggle('dragging', on); };
addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; dragging(true); } });
addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) dragging(false); });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); dragging(false); importFile(e.dataTransfer.files[0]); });
addEventListener('paste', e => {
  if (e.target.closest?.('input, textarea')) return;
  const file = e.clipboardData?.files[0], text = e.clipboardData?.getData('text/plain') || '';
  if (/^\s*(<\?xml|<!--|<!doctype svg|<svg)/i.test(text) && /<svg[\s>]/i.test(text)) importSvg(text);
  else if (file) importFile(file);
});

const SCTL = [
  {k:'depth', label:'Depth', min:.1, max:2.5, step:.01},
  {k:'bevel', label:'Rounded edges', min:0, max:.14, step:.002, fmt:v => Math.round(v / .14 * 100) + '%'},
];
$('svgsliders').innerHTML = SCTL.map(c => sliderRow({...c, id:'s-' + c.k})).join('');
function setSvgOpt(c, v, quiet){
  SVG[c.k] = +v; showSlider($('s-' + c.k), v, c.fmt ? c.fmt(+v) : (+v).toFixed(2));
  if (!quiet) resvg();
}
for (const c of SCTL) {
  onSlider($('s-' + c.k), v => setSvgOpt(c, v), () => setSvgOpt(c, SVG_DEF[c.k]));
  setSvgOpt(c, SVG[c.k], true);
}
showKeep();
// the file from last time, ready for when "Your SVG" is picked
if (SVG.src) {
  const mine = ++job;
  openSvg(SVG.src).then(a => {
    const map = drawInk(a, SVG.keep);
    if (mine !== job || !map) return;
    art = a; ink = map; showKeep(); SVG_SHAPE.dirty = true;
    if (state.shape === SVG_SHAPE) { setShape(SVG_SHAPE); wake(); }
  }).catch(() => {});
}

// what is on show, for Copy code
const svgNow = () => art ? {...SVG} : {...SVG, src:SAMPLE, keep:'all'};

export {svgNow};
