// Letters as solids: drawn flat with a real font, traced into outlines, then pushed into 3D. Knows nothing of the page's controls,
// so the components use it too.
import * as THREE from 'three';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';

const TEXT_FONTS = [
  {name:'Bold sans', css:'900 {s}px "Inter"'},
  {name:'Heavy', css:'400 {s}px "Archivo Black"'},
  {name:'Serif', css:'900 {s}px "Playfair Display"'},
  {name:'Script', css:'400 {s}px "Pacifico"'},
  {name:'Rounded', css:'700 {s}px "Fredoka"'},
  {name:'Neon lines', css:'400 {s}px "Monoton"'},
];
const TEXT_DEF = {str:'HELLO', font:0, depth:.6, bevel:.05, track:0};
const fontCss = (f, s) => (TEXT_FONTS[f]?.css || f).replace('{s}', s);
// how far every pixel is from the ink's edge (Felzenszwalb's exact distance transform, as in TinySDF)
function edt(grid, w, h){
  const f = new Float64Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1), v = new Uint16Array(Math.max(w, h)), d = new Float64Array(Math.max(w, h));
  const pass = (off, stride, n) => {
    for (let q = 0; q < n; q++) f[q] = grid[off + q * stride];
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    for (let q = 0, k2 = 0; q < n; q++) { while (z[k2 + 1] < q) k2++; const r = v[k2]; d[q] = (q - r) * (q - r) + f[r]; }
    for (let q = 0; q < n; q++) grid[off + q * stride] = d[q];
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
}
// outlines where the ink crosses half-cover (marching squares), each loop wound the same way
function traceOutlines(A, W, H){
  const next = new Int32Array(W * H * 2).fill(-1), pts = new Float32Array(W * H * 4);
  const at = (x, y) => A[y * W + x];
  const edgePt = id => {
    const c = id >> 1, x = c % W, y = (c / W) | 0;
    if (id & 1) { const a = at(x, y), b = at(x, y + 1); return [x, y + (.5 - a) / (b - a)]; }
    const a = at(x, y), b = at(x + 1, y); return [x + (.5 - a) / (b - a), y];
  };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const v = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)], ins = v.map(a => a > .5);
    if (ins[0] === ins[1] && ins[1] === ins[2] && ins[2] === ins[3]) continue;
    const E = [(y * W + x) * 2, (y * W + x + 1) * 2 + 1, ((y + 1) * W + x) * 2, (y * W + x) * 2 + 1];
    const io = [], oi = [];
    for (let k = 0; k < 4; k++) { const a = ins[k], b = ins[(k + 1) % 4]; if (a && !b) io.push(k); else if (!a && b) oi.push(k); }
    if (io.length === 1) next[E[io[0]]] = E[oi[0]];
    else { const mid = (v[0] + v[1] + v[2] + v[3]) / 4 > .5;
      for (const k of io) next[E[k]] = E[(k + (mid ? 1 : 3)) % 4]; }
  }
  const loops = [], seen = new Uint8Array(W * H * 2);
  for (let id = 0; id < next.length; id++) {
    if (next[id] < 0 || seen[id]) continue;
    const loop = []; let e = id;
    while (e >= 0 && !seen[e]) { seen[e] = 1; loop.push(edgePt(e)); e = next[e]; }
    if (loop.length > 4) loops.push(loop);
  }
  return loops;
}
function simplify(pts, eps){                     // Ramer–Douglas–Peucker on a closed loop
  const n = pts.length, keep = new Uint8Array(n); keep[0] = 1;
  let far = 0, fd = -1; for (let i = 1; i < n; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  keep[far] = 1;
  const stack = [[0, far], [far, n]];
  while (stack.length) {
    const [a, b] = stack.pop(), A = pts[a], B = pts[b % n];
    let best = -1, bd = eps * eps; const dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy || 1e-9;
    for (let i = a + 1; i < b; i++) { const P = pts[i]; const t = Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / L));
      const d = (A[0] + t * dx - P[0]) ** 2 + (A[1] + t * dy - P[1]) ** 2; if (d > bd) { bd = d; best = i; } }
    if (best >= 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j];
  if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
// the exact distance to the outlines (negative inside), for pixels within `reach` of one. The transform above is off by a
// fraction of a pixel in steps, which glass shows as stripes along slanted sides
function distNear(loops, W, H, reach){
  const D = new Float32Array(W * H).fill(1e10), rows = Array.from({length:H}, () => []);
  for (const l of loops) for (let i = 0; i < l.length; i++) {
    const [ax, ay] = l[i], [bx, by] = l[(i + 1) % l.length], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-9;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + reach));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - reach)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + reach));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)), ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey;
      if (d < D[y * W + x]) D[y * W + x] = d;
    }
    for (let y = Math.ceil(Math.min(ay, by)); y < Math.max(ay, by); y++) rows[y].push(ax + (y - ay) / dy * dx);   // where each row crosses the outline
  }
  for (let y = 0; y < H; y++) { const r = rows[y].sort((a, b) => a - b); let k = 0;
    for (let x = 0; x < W; x++) { while (k < r.length && r[k] <= x) k++;
      const i = y * W + x; D[i] = D[i] > reach * reach ? 1e10 : Math.sqrt(D[i]) * (k % 2 ? -1 : 1); } }
  return D;
}
const EM = 2.6;                                  // one letter-height in the scene's units: about a crystal's size
// any flat drawing as a solid the glass engine can trace. A: how much ink is on each pixel (0 to 1), rows from the top;
// ppu: pixels per scene unit; leave a margin of empty pixels all round
function inkData(A, W, H, ppu, {depth, bevel}){
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let i = 0; i < W * H; i++) { const a = A[i]; if (a > .5) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // outlines → flat shapes with holes → solid letters with rounded edges
  const loops = traceOutlines(A, W, H).map(l => simplify(l, .3)).filter(l => l.length > 2 && Math.abs(area(l)) > 4);
  loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const outerSign = Math.sign(area(loops[0] || [[0, 0], [1, 0], [0, 1]]));
  const outers = loops.filter(l => Math.sign(area(l)) === outerSign).map(l => ({l, holes:[]}));
  for (const h of loops.filter(l => Math.sign(area(l)) !== outerSign)) {
    const o = outers.filter(o => inPoly(h[0], o.l)).sort((a, b) => Math.abs(area(a.l)) - Math.abs(area(b.l)))[0];
    if (o) o.holes.push(h);
  }
  const toV = l => l.map(([x, y]) => new THREE.Vector2((x - cx) / ppu, -(y - cy) / ppu));
  const shapes = outers.map(o => { const sh = new THREE.Shape(toV(o.l)); sh.holes = o.holes.map(h => new THREE.Path(toV(h))); return sh; });
  const D = depth, r = bevel;
  let geo = new THREE.ExtrudeGeometry(shapes, {depth:D, steps:1, curveSegments:1, bevelEnabled:r > 0, bevelThickness:r, bevelSize:r, bevelSegments:5});
  geo.translate(0, 0, -D / 2);
  geo = toCreasedNormals(geo, .7);
  // the front and back stay perfectly flat: rounding them into the edge leaves creases that mirrors show
  const p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    const z = p.getZ(i);
    if (Math.abs(z - p.getZ(i + 1)) < 1e-6 && Math.abs(z - p.getZ(i + 2)) < 1e-6) for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 0, Math.sign(z));
  }
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .5, uv.getY(i) * .5);
  geo.computeBoundingBox();
  // the distance map for the glass engine, in scene units (negative inside the ink)
  const outer = new Float64Array(W * H), inner = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) { const a = A[i];
    outer[i] = a === 1 ? 0 : a === 0 ? 1e20 : Math.max(0, .5 - a) ** 2; inner[i] = a === 1 ? 1e20 : a === 0 ? 0 : Math.max(0, a - .5) ** 2; }
  edt(outer, W, H); edt(inner, W, H);
  const near = distNear([...outers.map(o => o.l), ...outers.flatMap(o => o.holes)], W, H, Math.ceil(.14 * ppu) + 4);   // as far out as the roundest edge
  const half = new Uint16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {          // rows flipped: the texture's first row is the bottom
    const i = y * W + x; half[(H - 1 - y) * W + x] = THREE.DataUtils.toHalfFloat((near[i] < 1e9 ? near[i] : Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / ppu);
  }
  const tex = new THREE.DataTexture(half, W, H, THREE.RedFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  // scene point → texture: pixel x = p.x*ppu + cx, row from the bottom = H-1 - (cy - p.y*ppu)
  const box = new THREE.Vector4(ppu / W, (cx + .5) / W, ppu / H, (H - 1 - cy + .5) / H);
  return {geo, planes:[], round:{kind:3, r:1, tilt:0}, sdf:{tex, box, z:new THREE.Vector2(D / 2, r)}};
}
// the word as an ink map, then as a solid. font: a number in TEXT_FONTS, or a CSS font with {s} for its size
function textData({str, font, depth, bevel, track} = TEXT_DEF){
  const word = (str || '').trim() || 'A', S = 200, ppu = S / EM, pad = 24;
  const cv = document.createElement('canvas'), g = cv.getContext('2d', {willReadFrequently:true});
  g.font = fontCss(font, S);
  try { g.letterSpacing = track * S + 'px'; } catch {}
  const m = g.measureText(word);
  const W = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight + Math.abs(track * S) * word.length) + pad * 2;
  const H = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2;
  cv.width = W; cv.height = H;
  g.font = fontCss(font, S); try { g.letterSpacing = track * S + 'px'; } catch {}
  g.fillStyle = '#fff'; g.fillText(word, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
  const px = g.getImageData(0, 0, W, H).data, A = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) A[i] = px[i * 4 + 3] / 255;
  return inkData(A, W, H, ppu, {depth, bevel});
}

export {EM, TEXT_DEF, TEXT_FONTS, fontCss, inkData, textData};
