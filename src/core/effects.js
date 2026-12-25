import {$, wake} from './util.js';
import {grain} from './post.js';
import {icon} from './icons.js';
import {FX, LOOKS, applyLook} from './looks.js';
import {colorRow, onColor, onSlider, showColor, showSlider, sliderRow} from './rows.js';

// ---------- effects: a stack of looks applied over the whole picture (remembered between visits)
const IC = {adjust:'sliders-horizontal', grain:'grip', noise:'audio-waveform', vignette:'focus', chroma:'blend', sharpen:'triangle', duotone:'contrast', leak:'sun'};
const fresh = t => ({t, on:true, open:true, v:Object.fromEntries(FX[t].params.map(p => [p.k, p.v]))});
const DEFAULT_FX = () => ({look:/flat/.test(location.search) ? 'raw' : 'vivid', stack:['adjust', 'grain', 'noise', 'vignette'].map(fresh)});
let fx = DEFAULT_FX();
try {
  const sv = JSON.parse(localStorage.getItem('fx') || 'null');
  if (sv && Array.isArray(sv.stack) && sv.stack[0]?.t === 'adjust' && sv.stack.every(e => FX[e.t])) {
    fx = {look:LOOKS[sv.look] ? sv.look : 'vivid', stack:sv.stack.map(e => ({...fresh(e.t), on:e.on !== false, open:e.open !== false, v:{...fresh(e.t).v, ...e.v}}))};
  }
} catch {}
const saveFx = () => { try { localStorage.setItem('fx', JSON.stringify(fx)); } catch {} };
function applyFx(){
  applyLook(grain.uniforms, fx.stack[0].on ? fx.look : 'raw', t => fx.stack.find(x => x.t === t));
  wake();
}
const fmt = (p, v) => p.fmt ? p.fmt(v) : (+v).toFixed(p.step < .01 ? 3 : 2).replace(/^-?0\.00$/, '0');
function renderFx(){
  const list = $('fxlist'); list.innerHTML = '';
  fx.stack.forEach((e, i) => {
    const D = FX[e.t], card = document.createElement('details');
    card.className = 'aa-collapse fx' + (e.on ? '' : ' off'); card.open = e.open;
    card.innerHTML = `<summary>${icon(IC[e.t])}${D.name}<span class="aa-collapse-actions">
      ${D.fixed ? '' : `<button class="aa-icon-btn rm" data-variant="ghost" aria-label="Remove ${D.name}">${icon('x')}</button>`}
      <button class="aa-icon-btn eye" data-variant="ghost" aria-label="${e.on ? 'Hide' : 'Show'} ${D.name}">${icon(e.on ? 'eye' : 'eye-off')}</button></span></summary>
      <div class="aa-collapse-body"></div>`;
    const rows = card.querySelector('.aa-collapse-body');
    if (e.t === 'adjust') {
      rows.innerHTML = `<div class="aa-row"><span class="aa-label">Look</span><div class="aa-select"><select aria-label="Look">${Object.entries(LOOKS).map(([k, L]) => `<option value="${k}">${L.name}</option>`).join('')}</select></div></div>`;
      const sel = rows.querySelector('select'); sel.value = fx.look;
      sel.addEventListener('change', () => { fx.look = sel.value; applyFx(); saveFx(); });
    }
    for (const p of D.params) {
      rows.insertAdjacentHTML('beforeend', (p.color ? colorRow : sliderRow)({...p, aria:`${D.name} ${p.label}`}));
      const row = rows.lastElementChild;
      if (p.color) {
        showColor(row, e.v[p.k]);
        onColor(row, hex => { e.v[p.k] = hex; applyFx(); saveFx(); });
      } else {
        const show = v => { e.v[p.k] = +v; showSlider(row, v, fmt(p, v)); }, set = v => { show(v); applyFx(); saveFx(); };
        show(e.v[p.k]);
        onSlider(row, set, () => set(p.v));
      }
    }
    const reset = document.createElement('button'); reset.className = 'aa-btn';
    reset.innerHTML = `${icon('rotate-ccw')} Reset`;
    reset.addEventListener('click', () => { const f = fresh(e.t); e.v = f.v; if (e.t === 'adjust') fx.look = DEFAULT_FX().look; applyFx(); saveFx(); renderFx(); });
    rows.append(reset);
    card.querySelector('.eye').addEventListener('click', () => { e.on = !e.on; applyFx(); saveFx(); renderFx(); });
    card.addEventListener('toggle', () => { e.open = card.open; saveFx(); });
    card.querySelector('.rm')?.addEventListener('click', () => { fx.stack.splice(i, 1); applyFx(); saveFx(); renderFx(); });
    list.append(card);
  });
  $('fxempty').hidden = fx.stack.length > 1;
  const more = Object.entries(FX).filter(([t, D]) => !D.fixed && !fx.stack.some(e => e.t === t));   // each effect goes in once
  $('fxadd').disabled = !more.length;
  $('fxmenu').innerHTML = more.map(([t, D]) => `<button role="menuitem" data-t="${t}">${icon(IC[t])}${D.name}</button>`).join('');
}
$('fxadd').addEventListener('click', ev => { ev.stopPropagation(); const m = $('fxmenu'); m.hidden = !m.hidden; $('fxadd').setAttribute('aria-expanded', !m.hidden); });
$('fxmenu').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-t]'); if (!b) return;
  fx.stack.push(fresh(b.dataset.t)); $('fxmenu').hidden = true; $('fxadd').setAttribute('aria-expanded', false);
  applyFx(); saveFx(); renderFx(); $('pane-fx').scrollTop = 1e6;
});
document.addEventListener('click', ev => { if (!ev.target.closest('#fxadding')) { $('fxmenu').hidden = true; $('fxadd').setAttribute('aria-expanded', false); } });
renderFx(); applyFx();
// a look and effects from elsewhere in place of yours, which stay remembered until you change something. want: {type: {uniform: value}}
function setFx(look, want){
  fx.look = look; fx.stack = [fresh('adjust')];
  for (const [t, v] of Object.entries(want)) { if (t !== 'adjust') fx.stack.push(fresh(t)); Object.assign(fx.stack.find(e => e.t === t).v, v); }
  renderFx(); applyFx();
}

export {fx, setFx};
