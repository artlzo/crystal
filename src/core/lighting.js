import * as THREE from 'three';
import {later, state} from './state.js';
import {$, wake} from './util.js';
import {LIGHTU} from './uniforms.js';
import {scene} from './renderer.js';
import {buildStudio} from './backdrop.js';
import {HOME, view} from './turntable.js';
import {onSeg, onSlider, showSeg, showSlider, sliderRow} from './rows.js';

// ---------- lighting: move the rig, set its strength, softness, rim lights and fill
const camLens = {mm:45, fov:30, k:1};
const LSET = {az:0, el:0, mode:'turntable'};
const LCTL = [
  {k:'uLight', label:'Intensity', min:0, max:2, step:.01},
  {k:'uSoft', label:'Softness', min:.05, max:1.2, step:.01},
  {k:'uRim', label:'Rim lights', min:0, max:1.5, step:.01},
  {k:'uFill', label:'Fill', min:0, max:1, step:.01},
];
// crystals sparkle best under crisp lights that stay put; round shapes look real under soft, big lights you move around
const LDEF = {
  crystal:{uLight:1, uSoft:.12, uRim:1, uFill:0, mode:'turntable'},
  round:{uLight:1, uSoft:.3, uRim:.25, uFill:.2, mode:'orbit'},
};
let lfam = null, restudio;
let orbitK = 0, gliding = false;                 // how much the lights turn with the object: 0 turntable, 1 orbit
function setLight(k, v){
  LIGHTU[k].value = +v;
  if (k === 'uLight') scene.environmentIntensity = +v;
  showSlider($('l-' + k), v, (+v).toFixed(2));
  if (k !== 'uLight') { clearTimeout(restudio); restudio = setTimeout(() => buildStudio(state.backdrop), 90); }   // relight the studio once it settles
  wake();
}
$('lights').innerHTML = LCTL.map(c => sliderRow({...c, id:'l-' + c.k})).join('');
for (const c of LCTL) onSlider($('l-' + c.k), v => setLight(c.k, v), () => setLight(c.k, LDEF[lfam || 'crystal'][c.k]));
function setMode(m){ LSET.mode = m; orbitK = m === 'orbit' ? 1 : 0; showSeg($('orbit'), m); wake(); }
onSeg($('orbit'), setMode);
// slide from the lights as they are to the ones that suit the next shape. Returns what to call with 0..1
function glideLights(round){
  const f = round ? 'round' : 'crystal';
  if (f === lfam && !gliding) return () => {};
  const D = LDEF[f], from = Object.fromEntries(LCTL.map(c => [c.k, LIGHTU[c.k].value])), k0 = orbitK, k1 = D.mode === 'orbit' ? 1 : 0;
  gliding = true; let done = 0;
  clearTimeout(restudio);
  return k => {
    for (const c of LCTL) LIGHTU[c.k].value = from[c.k] + (D[c.k] - from[c.k]) * k;
    scene.environmentIntensity = LIGHTU.uLight.value; orbitK = k0 + (k1 - k0) * k;
    // solid materials are lit by a baked studio: rebake it in small steps on the way
    if (!state.current?.mat?.uniforms && k < 1 && k - done > .06) { done = k; buildStudio(state.backdrop); }
    if (k >= 1) { gliding = false; lfam = null; lightFamily(round); }
  };
}
function lightFamily(round){
  const f = round ? 'round' : 'crystal';
  if (f === lfam) return;
  lfam = f; const D = LDEF[f];
  for (const c of LCTL) setLight(c.k, D[c.k]);
  setMode(D.mode);
}
// the pad: left/right swings the lights around, up/down raises or lowers them.
// It works in degrees, finer than the kit's own 0 to 100, so its events stop here.
const pad = $('lpad');
function setPad(az, el){
  LSET.az = THREE.MathUtils.clamp(az, -180, 180); LSET.el = THREE.MathUtils.clamp(el, -80, 80);
  pad.style.setProperty('--x', 50 + LSET.az / 3.6 + '%'); pad.style.setProperty('--y', 50 - LSET.el / 1.8 + '%');
  $('lpadv').textContent = `${Math.round(LSET.az)}° · ${Math.round(LSET.el)}°`;
  pad.setAttribute('aria-valuetext', `${Math.round(LSET.az)} degrees around, ${Math.round(LSET.el)} degrees up`);
  wake();
}
const padAt = e => { const r = pad.getBoundingClientRect(); setPad(((e.clientX - r.left) / r.width - .5) * 360, (.5 - (e.clientY - r.top) / r.height) * 180); };
pad.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); pad.focus(); try { pad.setPointerCapture(e.pointerId); } catch {} padAt(e); });
pad.addEventListener('pointermove', e => { if (e.buttons) padAt(e); });
pad.addEventListener('dblclick', () => setPad(0, 0));
pad.addEventListener('keydown', e => {
  const d = {ArrowLeft:[-5, 0], ArrowRight:[5, 0], ArrowUp:[0, 5], ArrowDown:[0, -5]}[e.key];
  if (d) { e.preventDefault(); e.stopPropagation(); setPad(LSET.az + d[0], LSET.el + d[1]); }
});
setPad(0, 0);
// point the rig: the pad's angle, plus the object's own turn in Orbit mode
const _e = new THREE.Euler(), _r = new THREE.Matrix4(), _o = new THREE.Matrix4(), _t = new THREE.Matrix4();
function aimLights(){
  _r.makeRotationFromEuler(_e.set(-LSET.el * Math.PI / 180, LSET.az * Math.PI / 180, 0, 'YXZ'));
  if (orbitK > 0) {
    const yaw = view.yaw - HOME.yaw, turn = Math.PI * 2;         // the short way round, so a half-way mix doesn't spin
    _o.makeRotationFromEuler(_e.set((view.pitch - HOME.pitch) * orbitK, (yaw - turn * Math.round(yaw / turn)) * orbitK, 0, 'XYZ')); _r.premultiply(_o);
  }
  _t.copy(_r).transpose();
  LIGHTU.uLightRot.value.setFromMatrix4(_t);
  _e.setFromRotationMatrix(_t, 'XYZ');
  scene.environmentRotation.set(-_e.x, -_e.y, -_e.z, 'XYZ');
}
// camera lens: a longer lens flattens the object, a wider one exaggerates it; the framing stays the same
{
  $('camrows').insertAdjacentHTML('afterbegin', sliderRow({id:'lensrow', label:'Lens', min:18, max:200, step:1, aria:'Lens focal length'}));
  const row = $('lensrow'), showLens = mm => showSlider(row, mm, `${Math.round(mm)} mm`);
  const setLens = mm => {
    camLens.mm = +mm; camLens.fov = 2 * Math.atan(12 / camLens.mm) * 180 / Math.PI;
    camLens.k = Math.tan(15 * Math.PI / 180) / Math.tan(camLens.fov / 2 * Math.PI / 180);
    showLens(mm); later.fit();
  };
  onSlider(row, setLens, () => setLens(45));
  camLens.set = setLens;
  showLens(45);
}
lightFamily(false);

export {aimLights, camLens, glideLights, lightFamily};
