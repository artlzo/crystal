// Reads an SVG as a map of where it is solid, for inkData in letters.js to push into 3D. Touches no page, so the components use it too.
// Drawing it as a picture means strokes, masks and gradients all work, and nothing inside the file can run or load.
import {EM} from './letters.js';

const LOOK = 512, SIZE = 512, FINE = 3, PAD = 64;   // pixels: the first look, the longest side of the final drawing, its oversampling, room around it
const FAINT = 38;                                 // alpha (of 255) under which a pixel counts as empty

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
const HEART = 'M12 22 2.6 12.7A6.2 6.2 0 0 1 11.4 4l.6.6.6-.6a6.2 6.2 0 0 1 8.8 8.7Z';
const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${HEART}"/></svg>`;
function sample(){
  const W = SIZE + PAD * 2, g = canvas(W, W), k = SIZE / 24;
  g.translate(PAD, PAD); g.scale(k, k);
  g.fill(new Path2D(HEART));
  const px = g.getImageData(0, 0, W, W).data;
  return {A:Float32Array.from({length:W * W}, (_, i) => px[i * 4 + 3] / 255), W, H:W, ppu:SIZE / EM};
}

export {SAMPLE, drawInk, openSvg, sample};
