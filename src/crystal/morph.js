import {$, now, wake} from '../core/util.js';
import {APP_RIG} from '../core/uniforms.js';
import {MATERIALS} from '../materials/library.js';
import {BURST, calm, dissolve, pendingSwitch, transition} from '../core/transition.js';
import {pointers} from '../core/turntable.js';
import {onSeg, onSlider, showSeg, showSlider, sliderRow} from '../core/rows.js';
import {SHAPES} from './shapes.js';
import {TEXT, TEXT_FONTS, buildShape, fontCss, prepShapes, setShape} from './text.js';
import {shapeScale} from './build.js';
import {glideLights} from '../core/lighting.js';
import {formIdle} from './overlay.js';
import {MORPH_DEF, dress, endMelt, smooth5, startMelt, stepMelt} from './melt.js';
import {later, page, state} from '../core/state.js';

// ---------- morph: melt one cut into another (melt.js does it; this decides when, and runs the panel)
const MORPH = {...MORPH_DEF, ...(() => { try { return JSON.parse(localStorage.getItem('morph')) || {}; } catch { return {}; } })()};
const saveMorph = () => { try { localStorage.setItem('morph', JSON.stringify(MORPH)); } catch {} };
let M = null, autoNext = 0;                      // the morph under way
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
  M = {S, t0:now(), ...startMelt({rig:APP_RIG, mesh:state.mesh, from:from.data, to:dB, sA:state.wrap.scale.x, sB:shapeScale(S, dB), was:M})};
  for (const m of MATERIALS) for (const x of [m.mat, m.mat?.userData.twin]) dress(M, x);
  M.glide = glideLights(!!S.round);
  state.shape = S; $('shapes').value = SHAPES.indexOf(S);
  stepMorph(M.t0);
}
function finishMorph(){
  const was = M; M = null;
  endMelt(was, {rig:APP_RIG, mesh:state.mesh}, () => setShape(was.S, was.d));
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
  stepMelt(M, p, {rig:APP_RIG, mesh:state.mesh, wrap:state.wrap, mats:[state.current?.mat, state.liveOld], bounce:MORPH.bounce, puff:MORPH.puff});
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

export {MORPH, morphable};
