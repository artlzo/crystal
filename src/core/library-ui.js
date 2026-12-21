import {page, state} from './state.js';
import {$, now, wake} from './util.js';
import {TEXTURES} from '../materials/textures.js';
import {MATERIALS, slug} from '../materials/library.js';
import {BURST, motion, transition} from './transition.js';
import {renderSwatch} from './swatch.js';

// ---------- switching materials + the panel
function fromHash(){ const h = location.hash.slice(1); return MATERIALS.find(m => slug(m) === h); }
function show(m){
  wake();
  state.current = m;
  m.mat ||= m.make();
  page.paint(m.mat);
  $('mname').textContent = m.name; $('mnum').textContent = m.n; $('mcount').textContent = ' / ' + MATERIALS.length;
  $('mtags').textContent = page.tags(m);
  $('swatch').style.background = m.proc || m.swatchUrl ? `url(${m.swatchUrl ||= renderSwatch(m.mat)}) center/cover`
    : m.tex ? `url(${TEXTURES[m.tex]().toDataURL('image/jpeg', 0.85)}) center/cover` : m.swatch;
  $('lib').value = MATERIALS.indexOf(m); $('libv').textContent = m.name;
  buildControls();
  if (location.hash.slice(1) !== slug(m)) { try { history.replaceState(null, '', '#' + slug(m)); } catch {} }
}
const showWithDissolve = m => { if (m !== state.current) transition(BURST, () => show(m), state.current?.mat); };
$('lib').innerHTML = MATERIALS.map((x, i) => `<option value="${i}">${x.n}  ${x.name}</option>`).join('');
$('lib').addEventListener('change', e => { showWithDissolve(MATERIALS[+e.target.value]); if (cycleAt) startCycle(); });
const stepMaterial = d => { const m = MATERIALS[(MATERIALS.indexOf(state.current) + d + MATERIALS.length) % MATERIALS.length];
  $('lib').value = MATERIALS.indexOf(m); $('libv').textContent = m.name; showWithDissolve(m); if (cycleAt) startCycle(); };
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
  $('cyc').style.animationDuration = motion.every + 's';
  $('cycle').setAttribute('aria-pressed', 'true'); document.body.classList.add('cycling'); restartBar();
}
function stopCycle(){
  if (!cycleAt) return;
  cycleAt = 0;
  $('cycle').setAttribute('aria-pressed', 'false'); document.body.classList.remove('cycling');
}
function stepCycle(){ if (cycleAt && now() >= cycleAt) { cycleAt = now() + motion.every; nextMaterial(); } }
function restartBar(){ const b = $('cyc'); b.classList.remove('run'); void b.offsetWidth; b.classList.add('run'); }
function nextMaterial(){
  const next = MATERIALS[(MATERIALS.indexOf(state.current) + 1) % MATERIALS.length];
  showWithDissolve(next);
  restartBar();
}
$('cycle').addEventListener('click', () => cycleAt ? stopCycle() : startCycle());
addEventListener('hashchange', () => { const m = fromHash(); if (m) showWithDissolve(m); });

function buildControls(){
  const mat = state.current.mat;
  $('ctls').innerHTML = state.current.controls.map(c => c.color ? `
    <label class="dk" id="${c.id}-row"><span class="lab">${c.label}</span><span class="val" id="${c.id}-v"></span>
      <input type="color" id="${c.id}" aria-label="${c.label}"></label>` : `
    <label class="dk" id="${c.id}-row"><span class="fill"></span><span class="ticks"></span>
      <span class="lab">${c.label}</span><output class="val" id="${c.id}-v"></output>
      <input type="range" id="${c.id}" min="${c.min}" max="${c.max}" step="${c.step}" aria-label="${c.label}">
    </label>`).join('');
  for (const c of state.current.controls) {
    const el = $(c.id), out = $(c.id + '-v'), row = $(c.id + '-row');
    if (c.color) {
      const show = h => { el.value = h; out.textContent = h.toUpperCase(); };
      show(c.get(mat));
      el.addEventListener('input', () => { stopCycle(); c.set(mat, el.value); show(el.value); wake(); });
      el.addEventListener('change', () => { if (mat.uniforms) return;   // glass keeps its drawn swatch
        state.current.swatchUrl = renderSwatch(mat); $('swatch').style.background = `url(${state.current.swatchUrl}) center/cover`; });
      row.addEventListener('dblclick', e => { if (e.target === el) return; c.set(mat, c.def); show(c.def); wake(); });
      continue;
    }
    const fmt = v => { out.textContent = (+v).toFixed(c.step < 0.01 ? 3 : c.step >= 1 ? 0 : 2);
      row.style.setProperty('--p', (v - c.min) / (c.max - c.min)); };
    el.value = c.get(mat); fmt(el.value);
    el.addEventListener('input', () => { stopCycle(); c.set(mat, +el.value); fmt(el.value); });
  }
  if (state.current.proc) {
    $('ctls').insertAdjacentHTML('beforeend', '<button class="dk act" id="newpat">New pattern</button>');
    $('newpat').addEventListener('click', () => {
      stopCycle();
      mat.userData.u.uSeed.value = Math.random() * 60;
      state.current.swatchUrl = renderSwatch(mat);
      $('swatch').style.background = `url(${state.current.swatchUrl}) center/cover`;
    });
  }
}

export {cycleAt, fromHash, show, startCycle, stepCycle};
