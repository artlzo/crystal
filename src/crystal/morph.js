import * as THREE from 'three';
import {$, now, wake} from '../core/util.js';
import {MAXP, MORPHU} from '../core/uniforms.js';
import {MATERIALS} from '../materials/library.js';
import {BURST, calm, dissolve, pendingSwitch, transition} from '../core/transition.js';
import {pointers} from '../core/turntable.js';
import {onSeg, onSlider, showSeg, showSlider, sliderRow} from '../core/rows.js';
import {SHAPES, V} from './shapes.js';
import {TEXT, TEXT_FONTS, buildShape, fontCss, prepShapes, setShape} from './text.js';
import {shapeScale} from './build.js';
import {glideLights} from '../core/lighting.js';
import {blend, formIdle, formOf, overlay} from './overlay.js';
import {later, page, state} from '../core/state.js';

// ---------- morph: melt one cut into another. A morph slides the surface, in every direction from the
// middle, from the old shape to the new one (on the graphics card, with the mesh from overlay.js), optionally puffing up toward a ball halfway and wobbling as it lands.
const MORPH_DEF = {on:true, auto:false, time:1.4, hold:1.5, bounce:.35, puff:.25};
const MORPH = {...MORPH_DEF, ...(() => { try { return JSON.parse(localStorage.getItem('morph')) || {}; } catch { return {}; } })()};
const saveMorph = () => { try { localStorage.setItem('morph', JSON.stringify(MORPH)); } catch {} };
let M = null, autoNext = 0;                      // the morph under way
const smooth5 = p => p * p * p * (p * (p * 6 - 15) + 10);
const springy = p => { const z = .32, w0 = 13, wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * p) * (Math.cos(wd * p) + z * w0 / wd * Math.sin(wd * p)); };
const morphEase = p => p >= 1 ? 1 : smooth5(p) + MORPH.bounce * (springy(p) - smooth5(p));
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
  const A = M ? blend(M) : formOf(from.data), sA = M ? M.sNow : state.wrap.scale.x;
  const B = formOf(dB), sB = shapeScale(S, dB), Rs = (A.mean + B.mean) / 2, g = overlay(A, B, Rs);
  // the glass engine's table: row 0 the old cut's faces, row 1 the new one's (mid-morph restarts trace from whichever cut was nearer)
  const gA = !M ? from.data : M.t > .5 ? M.d : M.gA, tbl = new Float32Array(MAXP * 2 * 4);
  const faces = g2 => (g2.round?.kind === 1 ? [] : g2.planes).slice(0, MAXP), count = g2 => faces(g2).length * (g2.round?.kind === 2 ? -1 : 1);   // negative: a faceted ball
  faces(gA).forEach((p, i) => tbl.set(p, i * 4)); faces(dB).forEach((p, i) => tbl.set(p, (MAXP + i) * 4));
  const tex = new THREE.DataTexture(tbl, MAXP, 2, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const oldGeo = M?.geo, oldTex = MORPHU.uMorphPl.value;
  MORPHU.uMorphPl.value = tex; MORPHU.uMorph.value.set(0, 0, Rs, 0);
  MORPHU.uMorphK.value.set(count(gA), count(dB), gA.round?.tilt || 0, dB.round?.tilt || 0);
  for (const m of MATERIALS) for (const x of [m.mat, m.mat?.userData.twin]) { const u = x?.uniforms; if (!u?.uPlanes) continue;   // the old cut's faces, in the quick slots
    u.uPlanes.value.forEach((v, i) => v.set(...(faces(gA)[i] || [0, 1, 0, 0]))); } MORPHU.uMorphR.value.set(gA.round?.r || 1, dB.round?.r || 1);
  state.mesh.geometry = g; state.mesh.morphTargetInfluences = [0, 0]; state.mesh.frustumCulled = false;
  if (oldGeo) oldGeo.dispose(); if (oldTex) oldTex.dispose();
  const bb = dB.geo.boundingBox;
  M = {S, d:dB, gA, A, B, Rs, sA, sB, sNow:sA, geo:g, t0:now(), t:0, w:0,
       glide:glideLights(!!S.round), spanA:state.activeSpan.slice(), spanB:[(bb.min.y + bb.max.y) / 2, (bb.max.y - bb.min.y) / 2]};
  state.shape = S; $('shapes').value = SHAPES.indexOf(S);
  stepMorph(M.t0);
}
function finishMorph(){
  const {S, d, geo} = M; M = null; MORPHU.uMorph.value.x = 0;
  setShape(S, d); state.mesh.morphTargetInfluences = [0, 0]; state.mesh.frustumCulled = true;
  geo.dispose();
  autoNext = now() + MORPH.hold; restartMorphBar();
}
function stepMorph(time){
  if (!M) {
    if (MORPH.auto && state.mesh && pointers.size === 0 && time >= autoNext && !pendingSwitch && !dissolve.enabled) {
      const list = SHAPES.filter(morphable);
      changeShape(list[(list.indexOf(state.shape) + 1) % list.length]);
    }
    return;
  }
  const p = Math.min((time - M.t0) / MORPH.time, 1);
  const t = M.t = morphEase(p), w = M.w = MORPH.puff * .9 * Math.sin(Math.PI * p);
  state.mesh.morphTargetInfluences[0] = (1 - w) * t; state.mesh.morphTargetInfluences[1] = w;
  MORPHU.uMorph.value.x = t; MORPHU.uMorph.value.y = w;
  M.sNow = M.sA + (M.sB - M.sA) * t; state.wrap.scale.setScalar(M.sNow);
  state.activeSpan = [M.spanA[0] + (M.spanB[0] - M.spanA[0]) * t, M.spanA[1] + (M.spanB[1] - M.spanA[1]) * t];
  for (const m of [state.current?.mat, state.liveOld]) { const u = m?.uniforms; if (!u?.uShape) continue; u.uShape.value = 4; if (u.uSpan) u.uSpan.value.set(state.activeSpan[0], state.activeSpan[1]); }
  M.glide(smooth5(p));
  if (p >= 1) finishMorph();
}
// the morph panel
const MOCTL = [
  {k:'time', label:'Morph time', min:.3, max:4, step:.05, fmt:v => (+v).toFixed(2) + ' s'},
  {k:'hold', label:'Hold', min:0, max:6, step:.1, fmt:v => (+v).toFixed(1) + ' s'},
  {k:'bounce', label:'Bounce', min:0, max:1, step:.01, fmt:v => Math.round(v * 100) + '%'},
  {k:'puff', label:'Puff', min:0, max:1, step:.01, fmt:v => Math.round(v * 100) + '%'},
];
$('morphrows').innerHTML = MOCTL.map(c => sliderRow({...c, id:'mo-' + c.k})).join('');
function restartMorphBar(){ const b = $('mcyc'); b.style.setProperty('--dur', Math.max(MORPH.hold, .05) + 's'); b.classList.remove('run'); void b.offsetWidth; if (MORPH.auto) b.classList.add('run'); }
function setMorphOpt(k, v){
  const c = MOCTL.find(x => x.k === k), row = $('mo-' + k);
  MORPH[k] = +v; showSlider(row, v, c.fmt(+v));
  saveMorph();
}
for (const c of MOCTL) {
  onSlider($('mo-' + c.k), v => setMorphOpt(c.k, v), () => setMorphOpt(c.k, MORPH_DEF[c.k]));
  setMorphOpt(c.k, MORPH[c.k]);
}
function showMorphToggles(){
  showSeg($('morphon'), MORPH.on ? 'morph' : 'fade'); $('morphauto').checked = MORPH.auto;
  document.body.classList.toggle('morphing', MORPH.auto);
}
onSeg($('morphon'), v => { MORPH.on = v === 'morph'; saveMorph(); });
$('morphauto').addEventListener('change', e => {
  MORPH.auto = e.target.checked; showMorphToggles(); saveMorph(); wake();
  autoNext = now() + (MORPH.auto ? .35 : 0); restartMorphBar();
});
showMorphToggles();
autoNext = now() + 2;
setTimeout(prepShapes, 2500);

// fetch the fonts early so picking "Your text" is instant
setTimeout(() => TEXT_FONTS.forEach((f, i) => document.fonts.load(fontCss(i, 200), TEXT.str || 'A').catch(() => {})), 2500);

// the crystal page's per-frame work, and keep drawing while a morph runs
page.step = stepMorph;
page.busy = () => !!M || MORPH.auto;
page.steady = () => !M || (MORPH.auto && MORPH.hold < .3);   // (with next to no hold there is never a better moment)

Object.assign(later, {changeShape, profileIdle:formIdle});   // used by parts that load earlier
