import {$, wake} from './util.js';
import {MOTION_DEF, motion, saveMotion} from './transition.js';
import {goHome, view} from './turntable.js';
import {cycleTimer, startCycle} from './library-ui.js';
import {sliderPos} from './effects.js';

$('spin').addEventListener('click', e => { view.spin = !view.spin; e.currentTarget.setAttribute('aria-pressed', view.spin); });
$('spin').setAttribute('aria-pressed', view.spin);
const MCTL = [
  {k:'rpm', label:'Spin speed', min:-20, max:20, step:.5, bi:true, fmt:v => (+v === 0 ? '0' : (+v).toFixed(1)) + ' rpm'},
  {k:'float', label:'Float', min:0, max:1, step:.01},
  {k:'fade', label:'Transition', min:.2, max:3, step:.05, fmt:v => (+v).toFixed(2) + ' s'},
  {k:'every', label:'Cycle every', min:2, max:20, step:.5, fmt:v => (+v).toFixed(1) + ' s'},
];
for (const c of MCTL) $(c.k === 'fade' || c.k === 'every' ? 'cyclerows' : 'motionrows').insertAdjacentHTML('beforeend', `<label class="dk${c.bi ? ' bi' : ''}" id="m-${c.k}"><span class="fill"></span><span class="ticks"></span>
  <span class="lab">${c.label}</span><output class="val"></output><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" aria-label="${c.label}"></label>`);
function setMotion(k, v, start = false){
  const c = MCTL.find(x => x.k === k), row = $('m-' + k);
  motion[k] = +v; row.querySelector('input').value = v; row.querySelector('.val').textContent = c.fmt ? c.fmt(v) : (+v).toFixed(2);
  sliderPos(row, c, v);
  if (k === 'every' && cycleTimer) startCycle();
  if (k === 'rpm' && +v !== 0 && !view.spin && !start) $('spin').click();   // moving the speed turns spinning on
  saveMotion(); wake();
}
for (const c of MCTL) {
  const row = $('m-' + c.k);
  row.querySelector('input').addEventListener('input', e => setMotion(c.k, e.target.value));
  row.addEventListener('dblclick', () => setMotion(c.k, MOTION_DEF[c.k]));   // double-click: back to default
  setMotion(c.k, motion[c.k], true);   // the saved values: no side effects
}
$('reset').addEventListener('click', goHome);
