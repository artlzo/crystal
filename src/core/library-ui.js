import {page, state} from './state.js';
import {$, now, wake} from './util.js';
import {TEXTURES} from '../materials/textures.js';
import {MATERIALS, slug} from '../materials/library.js';
import {BURST, motion, transition} from './transition.js';
import {renderSwatch} from './swatch.js';
import {colorRow, onColor, showColor, showSlider, sliderRow} from './rows.js';

// ---------- switching materials + the panel
function fromHash(){ const h = location.hash.slice(1); return MATERIALS.find(m => slug(m) === h); }
function show(m){
  wake();
  state.current = m;
  m.mat ||= m.make();
  m.fresh ||= Object.fromEntries(m.controls.map(c => [c.id, c.get(m.mat)]));   // its settings before anyone moves them
  page.paint(m.mat);
  $('mname').textContent = m.name; $('mnum').textContent = m.n; $('mcount').textContent = ' / ' + MATERIALS.length;
  $('mtags').textContent = page.tags(m);
  $('swatch').style.background = m.proc || m.swatchUrl ? `url(${m.swatchUrl ||= renderSwatch(m.mat)}) center/cover`
    : m.tex ? `url(${TEXTURES[m.tex]().toDataURL('image/jpeg', 0.85)}) center/cover` : m.swatch;
  $('lib').value = MATERIALS.indexOf(m);
  buildControls();
  if (location.hash.slice(1) !== slug(m)) { try { history.replaceState(null, '', '#' + slug(m)); } catch {} }
}
const showWithDissolve = m => { if (m !== state.current) transition(BURST, () => show(m), state.current?.mat); };
$('lib').innerHTML = MATERIALS.map((x, i) => `<option value="${i}">${x.n}  ${x.name}</option>`).join('');
$('lib').addEventListener('change', e => { showWithDissolve(MATERIALS[+e.target.value]); if (cycleAt) startCycle(); });
const stepMaterial = d => { const m = MATERIALS[(MATERIALS.indexOf(state.current) + d + MATERIALS.length) % MATERIALS.length];
  $('lib').value = MATERIALS.indexOf(m); showWithDissolve(m); if (cycleAt) startCycle(); };
$('mprev').addEventListener('click', () => stepMaterial(-1));
$('mnext').addEventListener('click', () => stepMaterial(1));
addEventListener('keydown', e => {
  if (e.target.closest?.('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); stepMaterial(-1); }
  if (e.key === 'ArrowRight') { e.preventDefault(); stepMaterial(1); }
});

// ---------- auto cycle: a new material every few seconds, with a dissolve
let cycleAt = 0;                                 // when the next one is due (0: off). The render loop checks it
function startCycle(){
  cycleAt = now() + motion.every;
  $('cyc').style.setProperty('--dur', motion.every + 's');
  $('cycle').checked = true; document.body.classList.add('cycling'); restartBar();
}
function stopCycle(){
  if (!cycleAt) return;
  cycleAt = 0;
  $('cycle').checked = false; document.body.classList.remove('cycling');
}
function stepCycle(){ if (cycleAt && now() >= cycleAt) { cycleAt = now() + motion.every; nextMaterial(); } }
function restartBar(){ const b = $('cyc'); b.classList.remove('run'); void b.offsetWidth; b.classList.add('run'); }
function nextMaterial(){
  const next = MATERIALS[(MATERIALS.indexOf(state.current) + 1) % MATERIALS.length];
  showWithDissolve(next);
  restartBar();
}
$('cycle').addEventListener('change', e => e.target.checked ? startCycle() : stopCycle());
addEventListener('hashchange', () => { const m = fromHash(); if (m) showWithDissolve(m); });

function buildControls(){
  const mat = state.current.mat;
  $('ctls').innerHTML = state.current.controls.map(c => (c.color ? colorRow : sliderRow)({...c, id:c.id + '-row'})).join('');
  for (const c of state.current.controls) {
    const row = $(c.id + '-row');
    if (c.color) {
      showColor(row, c.get(mat));
      onColor(row, hex => { stopCycle(); c.set(mat, hex); wake(); }, () => { if (mat.uniforms) return;   // glass keeps its drawn swatch
        state.current.swatchUrl = renderSwatch(mat); $('swatch').style.background = `url(${state.current.swatchUrl}) center/cover`; });
      row.addEventListener('dblclick', e => { if (e.target.closest('input')) return; c.set(mat, c.def); showColor(row, c.def); wake(); });
      continue;
    }
    const show = v => showSlider(row, v, (+v).toFixed(c.step < 0.01 ? 3 : c.step >= 1 ? 0 : 2));
    show(c.get(mat));
    row.querySelector('input').addEventListener('input', e => { stopCycle(); c.set(mat, +e.target.value); show(e.target.value); });
  }
  if (state.current.proc) {
    $('ctls').insertAdjacentHTML('beforeend', '<button class="aa-btn" id="newpat">New pattern</button>');
    $('newpat').addEventListener('click', () => {
      stopCycle();
      mat.userData.u.uSeed.value = Math.random() * 60;
      state.current.swatchUrl = renderSwatch(mat);
      $('swatch').style.background = `url(${state.current.swatchUrl}) center/cover`;
    });
  }
}

export {cycleAt, fromHash, show, startCycle, stepCycle};
