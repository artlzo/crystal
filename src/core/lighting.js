import * as THREE from 'three';
import {later, state} from './state.js';
import {$, wake} from './util.js';
import {LIGHTU} from './uniforms.js';
import {scene} from './renderer.js';
import {buildStudio} from './backdrop.js';
import {HOME, view} from './turntable.js';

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
function setLight(k, v){
  LIGHTU[k].value = +v;
  if (k === 'uLight') scene.environmentIntensity = +v;
  const c = LCTL.find(x => x.k === k), row = $('l-' + k);
  if (row) { row.querySelector('input').value = v; row.querySelector('.val').textContent = (+v).toFixed(2);
    row.style.setProperty('--p', (v - c.min) / (c.max - c.min)); }
  if (k !== 'uLight') { clearTimeout(restudio); restudio = setTimeout(() => buildStudio(state.backdrop), 90); }   // relight the studio once it settles
  wake();
}
$('lights').innerHTML = LCTL.map(c => `<label class="dk" id="l-${c.k}"><span class="fill"></span><span class="ticks"></span>
  <span class="lab">${c.label}</span><output class="val"></output><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" aria-label="${c.label}"></label>`).join('');
for (const c of LCTL) {
  const row = $('l-' + c.k);
  row.querySelector('input').addEventListener('input', e => setLight(c.k, e.target.value));
  row.addEventListener('dblclick', () => setLight(c.k, LDEF[lfam || 'crystal'][c.k]));
}
function setMode(m){ LSET.mode = m; $('orbit').setAttribute('aria-pressed', m === 'orbit'); wake(); }
$('orbit').addEventListener('click', () => setMode(LSET.mode === 'orbit' ? 'turntable' : 'orbit'));
function lightFamily(round){
  const f = round ? 'round' : 'crystal';
  if (f === lfam) return;
  lfam = f; const D = LDEF[f];
  for (const c of LCTL) setLight(c.k, D[c.k]);
  setMode(D.mode);
}
// the pad: left/right swings the lights around, up/down raises or lowers them
const pad = $('lpad');
function setPad(az, el){
  LSET.az = THREE.MathUtils.clamp(az, -180, 180); LSET.el = THREE.MathUtils.clamp(el, -80, 80);
  pad.style.setProperty('--x', .5 + LSET.az / 360); pad.style.setProperty('--y', .5 - LSET.el / 180);
  $('lpadv').textContent = `${Math.round(LSET.az)}° · ${Math.round(LSET.el)}°`;
  pad.setAttribute('aria-valuetext', `${Math.round(LSET.az)} degrees around, ${Math.round(LSET.el)} degrees up`);
  wake();
}
const padAt = e => { const r = pad.getBoundingClientRect(); setPad(((e.clientX - r.left) / r.width - .5) * 360, (.5 - (e.clientY - r.top) / r.height) * 180); };
pad.addEventListener('pointerdown', e => { try { pad.setPointerCapture(e.pointerId); } catch {} padAt(e); });
pad.addEventListener('pointermove', e => { if (e.buttons) padAt(e); });
pad.addEventListener('dblclick', () => setPad(0, 0));
pad.addEventListener('keydown', e => {
  const d = {ArrowLeft:[-5, 0], ArrowRight:[5, 0], ArrowUp:[0, 5], ArrowDown:[0, -5]}[e.key];
  if (d) { e.preventDefault(); setPad(LSET.az + d[0], LSET.el + d[1]); }
});
setPad(0, 0);
// point the rig: the pad's angle, plus the object's own turn in Orbit mode
const _e = new THREE.Euler(), _r = new THREE.Matrix4(), _o = new THREE.Matrix4(), _t = new THREE.Matrix4();
function aimLights(){
  _r.makeRotationFromEuler(_e.set(-LSET.el * Math.PI / 180, LSET.az * Math.PI / 180, 0, 'YXZ'));
  if (LSET.mode === 'orbit') { _o.makeRotationFromEuler(_e.set(view.pitch - HOME.pitch, view.yaw - HOME.yaw, 0, 'XYZ')); _r.premultiply(_o); }
  _t.copy(_r).transpose();
  LIGHTU.uLightRot.value.setFromMatrix4(_t);
  _e.setFromRotationMatrix(_t, 'XYZ');
  scene.environmentRotation.set(-_e.x, -_e.y, -_e.z, 'XYZ');
}
// camera lens: a longer lens flattens the object, a wider one exaggerates it; the framing stays the same
{
  const row = document.createElement('label'); row.className = 'dk'; row.id = 'lensrow';
  row.innerHTML = `<span class="fill"></span><span class="ticks"></span><span class="lab">Lens</span><output class="val"></output>
    <input type="range" min="18" max="200" step="1" aria-label="Lens focal length">`;
  $('camrows').prepend(row);
  const inp = row.querySelector('input');
  const setLens = mm => {
    camLens.mm = +mm; camLens.fov = 2 * Math.atan(12 / camLens.mm) * 180 / Math.PI;
    camLens.k = Math.tan(15 * Math.PI / 180) / Math.tan(camLens.fov / 2 * Math.PI / 180);
    inp.value = mm; row.querySelector('.val').textContent = `${Math.round(mm)} mm`;
    row.style.setProperty('--p', (mm - 18) / (200 - 18)); later.fit();
  };
  inp.addEventListener('input', () => setLens(inp.value));
  row.addEventListener('dblclick', () => setLens(45));
  camLens.set = setLens;
  inp.value = 45; row.querySelector('.val').textContent = '45 mm'; row.style.setProperty('--p', (45 - 18) / (200 - 18));
}
lightFamily(false);

export {aimLights, camLens, lightFamily};
