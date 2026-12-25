import {$, wake} from './util.js';
import {MOTION_DEF, motion, saveMotion} from './transition.js';
import {goHome, view} from './turntable.js';
import {cycleAt, startCycle} from './library-ui.js';
import {onSlider, showSlider, sliderRow} from './rows.js';

$('spin').addEventListener('change', e => { view.spin = e.target.checked; });
$('spin').checked = view.spin;
const MCTL = [
  {k:'rpm', label:'Spin speed', min:-20, max:20, step:.5, fmt:v => (+v === 0 ? '0' : (+v).toFixed(1)) + ' rpm'},
  {k:'float', label:'Float', min:0, max:1, step:.01},
  {k:'fade', label:'Transition', min:.2, max:3, step:.05, fmt:v => (+v).toFixed(2) + ' s'},
  {k:'every', label:'Cycle every', min:2, max:20, step:.5, fmt:v => (+v).toFixed(1) + ' s'},
];
for (const c of MCTL) $(c.k === 'fade' || c.k === 'every' ? 'cyclerows' : 'motionrows').insertAdjacentHTML('beforeend', sliderRow({...c, id:'m-' + c.k}));
function setMotion(k, v, start = false){
  const c = MCTL.find(x => x.k === k), row = $('m-' + k);
  motion[k] = +v; showSlider(row, v, c.fmt ? c.fmt(v) : (+v).toFixed(2));
  if (k === 'every' && cycleAt) startCycle();
  if (k === 'rpm' && +v !== 0 && !view.spin && !start) $('spin').click();   // moving the speed turns spinning on
  saveMotion(); wake();
}
for (const c of MCTL) {
  onSlider($('m-' + c.k), v => setMotion(c.k, v), () => setMotion(c.k, MOTION_DEF[c.k]));
  setMotion(c.k, motion[c.k], true);   // the saved values: no side effects
}
$('reset').addEventListener('click', goHome);
// motion from elsewhere in place of yours, which stays remembered until you move a slider
function showMotion({spin, rpm, float}){
  view.spin = $('spin').checked = spin;
  Object.assign(motion, {rpm:rpm || MOTION_DEF.rpm, float});
  for (const c of MCTL) showSlider($('m-' + c.k), motion[c.k], c.fmt ? c.fmt(motion[c.k]) : (+motion[c.k]).toFixed(2));
}

export {showMotion};
