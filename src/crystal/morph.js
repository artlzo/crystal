import * as THREE from 'three';
import {$, wake} from '../core/util.js';
import {MAXP, MORPHU} from '../core/uniforms.js';
import {MATERIALS} from '../materials/library.js';
import {BURST, calm, dissolve, pendingSwitch, transition} from '../core/transition.js';
import {pointers} from '../core/turntable.js';
import {SHAPES, V} from './shapes.js';
import {TEXT, TEXT_FONTS, buildShape, fontCss, prepShapes, setShape, shapeScale} from './text.js';
import {later, page, state} from '../core/state.js';

// ---------- morph: melt one cut into another. Every shape is measured from its middle outward in
// thousands of directions; a morph slides each direction's distance from the old shape to the new one
// (on the graphics card), optionally puffing up toward a ball halfway and wobbling as it lands.
const MORPH_DEF = {on:true, auto:false, time:1.4, hold:1.5, bounce:.35, puff:.25};
const MORPH = {...MORPH_DEF, ...(() => { try { return JSON.parse(localStorage.getItem('morph')) || {}; } catch { return {}; } })()};
const saveMorph = () => { try { localStorage.setItem('morph', JSON.stringify(MORPH)); } catch {} };
const MN = 100;                                  // grid per side of the cube the ball is made from
let MDIRS, MIDX, MUV;
function morphGrid(){                            // a ball made of six curved squares, plus the map's directions
  if (MDIRS) return;
  const F = [[[1,0,0],[0,0,-1],[0,1,0]], [[-1,0,0],[0,0,1],[0,1,0]], [[0,1,0],[1,0,0],[0,0,-1]],
             [[0,-1,0],[1,0,0],[0,0,1]], [[0,0,1],[1,0,0],[0,1,0]], [[0,0,-1],[-1,0,0],[0,1,0]]];
  const row = MN + 1, nv = row * row * 6;
  MDIRS = new Float32Array(nv * 3); const uv = new Float32Array(nv * 2), idx = new Uint32Array(MN * MN * 6 * 6);
  let v = 0, k = 0;
  F.forEach(([N, U, W], f) => {
    for (let j = 0; j <= MN; j++) for (let i = 0; i <= MN; i++, v++) {
      const a = Math.tan((i / MN * 2 - 1) * Math.PI / 4), b = Math.tan((j / MN * 2 - 1) * Math.PI / 4);
      const x = N[0] + U[0] * a + W[0] * b, y = N[1] + U[1] * a + W[1] * b, z = N[2] + U[2] * a + W[2] * b, l = Math.hypot(x, y, z);
      MDIRS[v * 3] = x / l; MDIRS[v * 3 + 1] = y / l; MDIRS[v * 3 + 2] = z / l;
      uv[v * 2] = i / MN * 2.5 + f; uv[v * 2 + 1] = j / MN * 2.5;
    }
    const o = f * row * row;
    for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) {
      const a = o + j * row + i, b = a + 1, c = a + row + 1, d = a + row;
      idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = a; idx[k++] = c; idx[k++] = d;
    }
  });
  MIDX = new THREE.BufferAttribute(idx, 1); MUV = new THREE.Float32BufferAttribute(uv, 2);
}
// one shape, measured: distance to its surface in each direction, and the surface's facing there
const PROFILES = new WeakMap();
function profile(d){                            // all at once
  const P = PROFILES.get(d); if (P) return P;
  const it = measureSteps(d); let x; while (!(x = it.next()).done); return x.value;
}
async function profileIdle(d, idle){              // in small pieces, between frames
  if (PROFILES.has(d)) return;
  const it = measureSteps(d); while (!it.next().done) await idle();
}
function* measureSteps(d){
  morphGrid();
  const pl = d.planes, kind = d.round?.kind || 0, R = d.round?.r || 1, tilt = d.round?.tilt || 0, np = pl.length;
  const measure = function* (D, n, r, nor){
    for (let v = 0; v < n; v++) {
      if (v % 6000 === 5999) yield;
      const x = D[v * 3], y = D[v * 3 + 1], z = D[v * 3 + 2];
      let best = 1e9, bi = -1;
      if (kind === 0) {
        for (let i = 0; i < np; i++) { const p = pl[i], c = p[0] * x + p[1] * y + p[2] * z; if (c > 1e-6) { const q = p[3] / c; if (q < best) { best = q; bi = i; } } }
        if (bi < 0) best = 1;
      } else best = R;
      r[v] = best;
      if (!nor) continue;
      let nx = x, ny = y, nz = z;
      if (kind === 0 && bi >= 0) { nx = pl[bi][0]; ny = pl[bi][1]; nz = pl[bi][2]; }
      else if (kind === 2 && tilt > 0) {
        let sc = -1e9, f = null;
        for (let i = 0; i < np; i++) { const p = pl[i], c = p[0] * x + p[1] * y + p[2] * z + p[3]; if (c > sc) { sc = c; f = p; } }
        if (f) { nx = x + (f[0] - x) * tilt; ny = y + (f[1] - y) * tilt; nz = z + (f[2] - z) * tilt; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
      }
      nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    }
  };
  const nv = MDIRS.length / 3, r = new Float32Array(nv), n = new Float32Array(nv * 3);
  yield* measure(MDIRS, nv, r, n);
  let mean = 0; for (let v = 0; v < nv; v++) mean += r[v];
  const P = {r, n, mean:mean / nv};
  PROFILES.set(d, P);
  return P;
}
let M = null, autoNext = 0;                      // the morph under way
const smooth5 = p => p * p * p * (p * (p * 6 - 15) + 10);
const springy = p => { const z = .32, w0 = 13, wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * p) * (Math.cos(wd * p) + z * w0 / wd * Math.sin(wd * p)); };
const morphEase = p => p >= 1 ? 1 : smooth5(p) + MORPH.bounce * (springy(p) - smooth5(p));
function blendNow(){                             // the in-between shape on screen, measured like a real one
  const {A, B, Rs} = M, t = M.t, w = M.w, nv = A.r.length, r = new Float32Array(nv), n = new Float32Array(nv * 3);
  const ka = (1 - w) * (1 - t), kb = (1 - w) * t;
  let mean = 0;
  for (let v = 0; v < nv; v++) {
    r[v] = ka * A.r[v] + kb * B.r[v] + w * Rs; mean += r[v];
    const q = v * 3; let x = ka * A.n[q] + kb * B.n[q] + w * MDIRS[q], y = ka * A.n[q + 1] + kb * B.n[q + 1] + w * MDIRS[q + 1], z = ka * A.n[q + 2] + kb * B.n[q + 2] + w * MDIRS[q + 2];
    const l = Math.hypot(x, y, z) || 1; n[q] = x / l; n[q + 1] = y / l; n[q + 2] = z / l;
  }
  return {r, n, mean:mean / nv};
}
const morphable = S => S && !S.text;
function changeShape(S){                         // what picking a cut does
  if (!state.mesh) return;
  if (MORPH.on && morphable(S) && morphable(state.shape) && !calm.matches) { startMorph(S); return; }
  if (M) finishMorph();
  transition(BURST, () => setShape(S));
}
function startMorph(S){
  wake();
  const from = state.shape, dB = (!S.data || S.random || S.dirty) ? buildShape(S) : S.data; S.dirty = false;
  const A = M ? blendNow() : profile(from.data), sA = M ? M.sNow : state.wrap.scale.x;
  const B = profile(dB), sB = shapeScale(S, dB), Rs = (A.mean + B.mean) / 2;
  const nv = A.r.length, pa = new Float32Array(nv * 3), pb = new Float32Array(nv * 3), ps = new Float32Array(nv * 3);
  let big = 0;
  for (let v = 0; v < nv; v++) for (let c = 0; c < 3; c++) {
    const q = v * 3 + c, u = MDIRS[q]; pa[q] = u * A.r[v]; pb[q] = u * B.r[v]; ps[q] = u * Rs;
    big = Math.max(big, A.r[v], B.r[v]);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(MIDX); g.setAttribute('uv', MUV);
  g.setAttribute('position', new THREE.BufferAttribute(pa, 3)); g.setAttribute('normal', new THREE.BufferAttribute(A.n, 3));
  g.morphAttributes.position = [new THREE.BufferAttribute(pb, 3), new THREE.BufferAttribute(ps, 3)];
  g.morphAttributes.normal = [new THREE.BufferAttribute(B.n, 3), new THREE.BufferAttribute(MDIRS, 3)];
  big *= 1.4; g.boundingBox = new THREE.Box3(V(-big, -big, -big), V(big, big, big)); g.boundingSphere = new THREE.Sphere(V(0, 0, 0), big);
  // the glass engine's table: row 0 the old cut's faces, row 1 the new one's (mid-morph restarts trace from the last target)
  const gA = M ? M.d : from.data, tbl = new Float32Array(MAXP * 2 * 4);
  const faces = g2 => (g2.round?.kind ? [] : g2.planes).slice(0, MAXP);
  faces(gA).forEach((p, i) => tbl.set(p, i * 4)); faces(dB).forEach((p, i) => tbl.set(p, (MAXP + i) * 4));
  const tex = new THREE.DataTexture(tbl, MAXP, 2, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const oldGeo = M?.geo, oldTex = MORPHU.uMorphPl.value;
  MORPHU.uMorphPl.value = tex; MORPHU.uMorph.value.set(0, 0, Rs, 0);
  MORPHU.uMorphK.value.set(faces(gA).length, faces(dB).length, 0, 0);
  for (const m of MATERIALS) for (const x of [m.mat, m.mat?.userData.twin]) { const u = x?.uniforms; if (!u?.uPlanes) continue;   // the old cut's faces, in the quick slots
    u.uPlanes.value.forEach((v, i) => v.set(...(faces(gA)[i] || [0, 1, 0, 0]))); } MORPHU.uMorphR.value.set(gA.round?.r || 1, dB.round?.r || 1);
  state.mesh.geometry = g; state.mesh.morphTargetInfluences = [0, 0]; state.mesh.frustumCulled = false;
  if (oldGeo) oldGeo.dispose(); if (oldTex) oldTex.dispose();
  const bb = dB.geo.boundingBox;
  M = {S, d:dB, A, B, Rs, sA, sB, sNow:sA, geo:g, t0:performance.now() / 1000, t:0, w:0,
       spanA:state.activeSpan.slice(), spanB:[(bb.min.y + bb.max.y) / 2, (bb.max.y - bb.min.y) / 2]};
  state.shape = S; $('shapes').value = SHAPES.indexOf(S); $('shapesv').textContent = S.name;
  stepMorph(M.t0);
}
function finishMorph(){
  const {S, d, geo} = M; M = null;
  setShape(S, d); state.mesh.morphTargetInfluences = [0, 0]; state.mesh.frustumCulled = true;
  geo.dispose();
  autoNext = performance.now() / 1000 + MORPH.hold; restartMorphBar();
}
function stepMorph(now){
  if (!M) {
    if (MORPH.auto && state.mesh && pointers.size === 0 && now >= autoNext && !pendingSwitch && !dissolve.enabled) {
      const list = SHAPES.filter(morphable);
      changeShape(list[(list.indexOf(state.shape) + 1) % list.length]);
    }
    return;
  }
  const p = Math.min((now - M.t0) / MORPH.time, 1);
  const t = M.t = morphEase(p), w = M.w = MORPH.puff * .9 * Math.sin(Math.PI * p);
  state.mesh.morphTargetInfluences[0] = (1 - w) * t; state.mesh.morphTargetInfluences[1] = w;
  MORPHU.uMorph.value.x = t; MORPHU.uMorph.value.y = w;
  M.sNow = M.sA + (M.sB - M.sA) * t; state.wrap.scale.setScalar(M.sNow);
  state.activeSpan = [M.spanA[0] + (M.spanB[0] - M.spanA[0]) * t, M.spanA[1] + (M.spanB[1] - M.spanA[1]) * t];
  for (const m of [state.current?.mat, state.liveOld]) { const u = m?.uniforms; if (!u?.uShape) continue; u.uShape.value = 4; if (u.uSpan) u.uSpan.value.set(state.activeSpan[0], state.activeSpan[1]); }
  if (p >= 1) finishMorph();
}
// the morph panel
const MOCTL = [
  {k:'time', label:'Morph time', min:.3, max:4, step:.05, fmt:v => (+v).toFixed(2) + ' s'},
  {k:'hold', label:'Hold', min:0, max:6, step:.1, fmt:v => (+v).toFixed(1) + ' s'},
  {k:'bounce', label:'Bounce', min:0, max:1, step:.01, fmt:v => Math.round(v * 100) + '%'},
  {k:'puff', label:'Puff', min:0, max:1, step:.01, fmt:v => Math.round(v * 100) + '%'},
];
$('morphrows').innerHTML = MOCTL.map(c => `<label class="dk" id="mo-${c.k}"><span class="fill"></span><span class="ticks"></span>
  <span class="lab">${c.label}</span><output class="val"></output><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" aria-label="${c.label}"></label>`).join('');
function restartMorphBar(){ const b = $('mcyc'); b.style.animationDuration = Math.max(MORPH.hold, .05) + 's'; b.classList.remove('run'); void b.offsetWidth; if (MORPH.auto) b.classList.add('run'); }
function setMorphOpt(k, v){
  const c = MOCTL.find(x => x.k === k), row = $('mo-' + k);
  MORPH[k] = +v; row.querySelector('input').value = v; row.querySelector('.val').textContent = c.fmt(+v);
  row.style.setProperty('--p', (v - c.min) / (c.max - c.min));
  saveMorph();
}
for (const c of MOCTL) {
  const row = $('mo-' + c.k);
  row.querySelector('input').addEventListener('input', e => setMorphOpt(c.k, e.target.value));
  row.addEventListener('dblclick', () => setMorphOpt(c.k, MORPH_DEF[c.k]));
  setMorphOpt(c.k, MORPH[c.k]);
}
function showMorphToggles(){
  $('morphon').setAttribute('aria-pressed', MORPH.on); $('morphauto').setAttribute('aria-pressed', MORPH.auto);
  document.body.classList.toggle('morphing', MORPH.auto);
}
$('morphon').addEventListener('click', () => { MORPH.on = !MORPH.on; showMorphToggles(); saveMorph(); });
$('morphauto').addEventListener('click', () => {
  MORPH.auto = !MORPH.auto; showMorphToggles(); saveMorph(); wake();
  autoNext = performance.now() / 1000 + (MORPH.auto ? .35 : 0); restartMorphBar();
});
showMorphToggles();
autoNext = performance.now() / 1000 + 2;
setTimeout(prepShapes, 2500);

// fetch the fonts early so picking "Your text" is instant
setTimeout(() => TEXT_FONTS.forEach((f, i) => document.fonts.load(fontCss(i, 200), TEXT.str || 'A').catch(() => {})), 2500);

// the crystal page's per-frame work, and keep drawing while a morph runs
page.step = stepMorph;
page.busy = () => !!M || MORPH.auto;

Object.assign(later, {changeShape, profileIdle});   // used by parts that load earlier
