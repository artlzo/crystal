import {later, state} from '../core/state.js';
import {$, wake} from '../core/util.js';
import {toast} from '../core/save.js';
import {onSlider, showSlider, sliderRow} from '../core/rows.js';
import {SHAPES} from './shapes.js';
import {EM, inkData} from './letters.js';
import {setShape} from './text.js';

// ---------- your own SVG: drawn flat by the browser, then traced and pushed into 3D the way letters are.
// Drawing it as a picture means strokes, masks and gradients all work, and nothing inside the file can run or load.
const SVG_DEF = {src:'', keep:'all', depth:.6, bevel:.05};
const SVG = {...SVG_DEF, ...(() => { try { return JSON.parse(localStorage.getItem('svg')) || {}; } catch { return {}; } })()};
const saveSvg = () => {
  try { localStorage.setItem('svg', JSON.stringify(SVG)); }
  catch { try { localStorage.removeItem('svg'); } catch {} }         // too big to remember: it lasts until the page closes
};
const SVG_SHAPE = SHAPES.find(x => x.svg);
const LOOK = 512, SIZE = 512, FINE = 3, PAD = 64;   // pixels: the first look, the longest side of the final drawing, its oversampling, room around it
const FAINT = 38;                                 // alpha (of 255) under which a pixel counts as empty
let art = null, ink = null;                       // art: the opened file; ink: its solid parts as a map of coverage

function canvas(w, h){
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  return cv.getContext('2d', {willReadFrequently:true});
}
// the file as a picture with a known size, whatever units it was saved in
async function openSvg(src){
  const parse = s => new DOMParser().parseFromString(s, 'image/svg+xml');
  let doc = parse(src.trim());
  if (doc.documentElement.localName === 'svg' && !doc.documentElement.namespaceURI) doc = parse(src.trim().replace(/<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"'));
  const root = doc.documentElement;
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('not an SVG');
  let [, , w, h] = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (!(w > 0 && h > 0)) {
    const px = k => { const v = root.getAttribute(k) || ''; return v.endsWith('%') ? 0 : parseFloat(v); };
    w = px('width') || 300; h = px('height') || 150;
    root.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  const k = 1024 / Math.max(w, h); w *= k; h *= k;
  root.setAttribute('width', w); root.setAttribute('height', h);
  root.style.width = root.style.height = root.style.maxWidth = root.style.maxHeight = '';
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc));
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('could not be drawn')); });
  return look({img, w, h});
}
const luma = (px, i) => px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114;
// a first look: where its dark and light colors part, and which of them are the drawing
function look(a){
  const k = LOOK / Math.max(a.w, a.h), W = Math.max(1, Math.round(a.w * k)), H = Math.max(1, Math.round(a.h * k)), g = canvas(W, H);
  g.drawImage(a.img, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data, hist = new Float64Array(256);
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && px[(y * W + x) * 4 + 3] > FAINT;
  let n = 0, sum = 0, x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) {
    const l = Math.round(luma(px, (y * W + x) * 4)); hist[l]++; n++; sum += l;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (!n) throw new Error('empty');
  // the split that sets the two groups furthest apart (Otsu's method)
  let split = 127, gap = 0, hi = -1;
  for (let t = 0, c = 0, s = 0; t < 255; t++) {
    c += hist[t]; s += hist[t] * t;
    if (!c || c === n) continue;
    const m0 = s / c, m1 = (sum - s) / (n - c), v = c * (n - c) * (m1 - m0) ** 2;
    if (v > hi) { hi = v; split = (m0 + m1) / 2; gap = m1 - m0; }
  }
  // one color all along the outside and another inside: a background to drop, or a badge with its mark to cut out
  let rim = 0, rimDark = 0, dark = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (on(x, y)) {
    const d = luma(px, (y * W + x) * 4) <= split; dark += d;
    if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) { rim++; rimDark += d; }
  }
  const edgeDark = rimDark > rim / 2, pure = Math.max(rimDark, rim - rimDark) / rim, inside = (edgeDark ? n - dark : dark) / n;
  const plate = n / ((x1 - x0 + 1) * (y1 - y0 + 1)) > .9;
  let keep = 'all';
  if (gap > 76 && pure > .95 && inside > .01 && inside < (plate ? .85 : .6)) keep = edgeDark === plate ? 'light' : 'dark';
  return {...a, W, H, px, split, keep};
}
const solid = (px, i, split, keep) => px[i + 3] > FAINT && (keep === 'all' || (luma(px, i) <= split) === (keep === 'dark'));
// the solid parts, drawn again to fill the map, with soft edges for a smooth outline
function drawInk(a, keep){
  let x0 = a.W, x1 = -1, y0 = a.H, y1 = -1;
  for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) if (solid(a.px, (y * a.W + x) * 4, a.split, keep)) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const look = a.W / a.w, bw = (x1 - x0 + 1) / look, bh = (y1 - y0 + 1) / look, bx = x0 / look, by = y0 / look;
  const k = Math.min(SIZE / Math.max(bw, bh), 8000 / FINE / Math.max(a.w, a.h));   // map pixels to a unit of the drawing
  const W = Math.ceil(bw * k) + PAD * 2, H = Math.ceil(bh * k) + PAD * 2, g = canvas(W * FINE, H * FINE), f = k * FINE;
  g.drawImage(a.img, PAD * FINE - bx * f, PAD * FINE - by * f, a.w * f, a.h * f);
  const px = g.getImageData(0, 0, W * FINE, H * FINE).data, A = new Float32Array(W * H);
  for (let y = FINE; y < (H - 1) * FINE; y++) for (let x = FINE; x < (W - 1) * FINE; x++)   // the border stays empty, so every outline closes
    if (solid(px, (y * W * FINE + x) * 4, a.split, keep)) A[((y / FINE) | 0) * W + ((x / FINE) | 0)] += 1 / (FINE * FINE);
  if (!A.some(v => v > .5)) return null;
  return {A, W, H, ppu:Math.max(bw * k / 1.25, bh * k) / EM};
}
// until there is a file: a heart
function sample(){
  const W = SIZE + PAD * 2, g = canvas(W, W), k = SIZE / 24;
  g.translate(PAD, PAD); g.scale(k, k);
  g.fill(new Path2D('M12 22 2.6 12.7A6.2 6.2 0 0 1 11.4 4l.6.6.6-.6a6.2 6.2 0 0 1 8.8 8.7Z'));
  const px = g.getImageData(0, 0, W, W).data;
  return {A:Float32Array.from({length:W * W}, (_, i) => px[i * 4 + 3] / 255), W, H:W, ppu:SIZE / EM};
}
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
