import {$, wake} from './util.js';
import {grain} from './post.js';
import {icon} from './icons.js';
import {colorRow, onColor, onSlider, showColor, showSlider, sliderRow} from './rows.js';

// ---------- effects: a stack of looks applied over the whole picture (remembered between visits)
const IC = {adjust:'sliders-horizontal', grain:'grip', noise:'audio-waveform', vignette:'focus', chroma:'blend', sharpen:'triangle', duotone:'contrast', leak:'sun'};
const LOOKS = {
  raw:{name:'None (Raw)', uGrade:0, uCurve:0, uFade:0, uSplit:0, uMono:0},
  vivid:{name:'Vivid', uGrade:1, uCurve:0, uFade:0, uSplit:0, uMono:0},
  punchy:{name:'Punchy', uGrade:1, uCurve:.45, uFade:0, uSplit:0, uMono:0},
  warm:{name:'Warm film', uGrade:.6, uCurve:.15, uFade:.05, uSplit:.9, uMono:0},
  cool:{name:'Cool chrome', uGrade:.7, uCurve:.25, uFade:0, uSplit:-.9, uMono:0},
  faded:{name:'Faded', uGrade:.35, uCurve:-.25, uFade:.1, uSplit:.3, uMono:0},
  mono:{name:'Mono', uGrade:0, uCurve:.3, uFade:.02, uSplit:0, uMono:1},
  noir:{name:'Noir', uGrade:0, uCurve:.85, uFade:0, uSplit:0, uMono:1},
};
const deg = v => v * Math.PI / 180;
const FX = {
  adjust:{name:'Adjustments', fixed:true, params:[
    {k:'uExp', label:'Exposure', min:-2, max:2, step:.05, v:0},
    {k:'uBri', label:'Brightness', min:-1, max:1, step:.01, v:0},
    {k:'uCon', label:'Contrast', min:-1, max:1, step:.01, v:0},
    {k:'uSat', label:'Saturation', min:-1, max:1, step:.01, v:0},
    {k:'uHue', label:'Hue', min:0, max:360, step:1, v:0, map:deg, fmt:v => Math.round(v) + '°'},
    {k:'uTemp', label:'Temperature', min:-1, max:1, step:.01, v:0},
    {k:'uTint', label:'Tint', min:-1, max:1, step:.01, v:0}]},
  grain:{name:'Film grain', params:[
    {k:'uAmt', label:'Amount', min:0, max:.2, step:.005, v:.06},
    {k:'uSize', label:'Size', min:.6, max:3, step:.05, v:1.2, keep:1}]},
  noise:{name:'Noise', params:[{k:'uNoise', label:'Amount', min:0, max:.15, step:.005, v:.03}]},
  vignette:{name:'Vignette', params:[
    {k:'uVig', label:'Amount', min:0, max:.8, step:.01, v:.22},
    {k:'uVigIn', label:'Size', min:.05, max:.8, step:.01, v:.35, keep:1}]},
  chroma:{name:'Aberration', params:[{k:'uCA', label:'Amount', min:0, max:1, step:.01, v:.35}]},
  sharpen:{name:'Sharpen', params:[{k:'uSharp', label:'Amount', min:0, max:1, step:.01, v:.4}]},
  duotone:{name:'Duotone', params:[
    {k:'uDuo', label:'Amount', min:0, max:1, step:.01, v:.85},
    {k:'uDuoA', label:'Shadows', color:1, v:'#2b0b6b'},
    {k:'uDuoB', label:'Highlights', color:1, v:'#ff9a62'}]},
  leak:{name:'Light leak', params:[
    {k:'uLeak', label:'Amount', min:0, max:1, step:.01, v:.45},
    {k:'uLeakHue', label:'Hue', min:0, max:360, step:1, v:22, map:v => v / 360, fmt:v => Math.round(v) + '°', keep:1}]},
};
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
const hex3 = (h, out) => out.set(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
// push every effect into the shader: missing or hidden effects fall back to "no change"
function applyFx(){
  const U = grain.uniforms, adj = fx.stack[0], L = LOOKS[adj.on ? fx.look : 'raw'];
  for (const k of ['uGrade', 'uCurve', 'uFade', 'uSplit', 'uMono']) U[k].value = L[k];
  for (const [t, D] of Object.entries(FX)) {
    const e = fx.stack.find(x => x.t === t), live = e && e.on;
    for (const p of D.params) {
      const v = e ? e.v[p.k] : p.v;
      if (p.color) hex3(v, U[p.k].value);
      else U[p.k].value = live || p.keep ? (p.map ? p.map(v) : v) : 0;
    }
  }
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
