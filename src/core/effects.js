import {$, wake} from './util.js';
import {grain} from './post.js';

// ---------- effects: a stack of looks applied over the whole picture (remembered between visits)
const IC = {
  adjust:'<path d="M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6"/><circle cx="10" cy="5" r="1.5"/><circle cx="6" cy="11" r="1.5"/>',
  grain:'<circle cx="4" cy="4" r=".8"/><circle cx="8" cy="5" r=".8"/><circle cx="12" cy="3.5" r=".8"/><circle cx="5" cy="8.5" r=".8"/><circle cx="10" cy="9" r=".8"/><circle cx="3.5" cy="12.5" r=".8"/><circle cx="8" cy="12" r=".8"/><circle cx="12.5" cy="12.5" r=".8"/>',
  noise:'<path d="M2 9c1.2-3 2.2 3 3.4 0s2.2-3 3.4 0 2.2 3 3.4 0 1.2-1 1.8-.5"/>',
  vignette:'<rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><ellipse cx="8" cy="8" rx="3.2" ry="2.6"/>',
  chroma:'<circle cx="6.5" cy="8" r="3.5"/><circle cx="9.5" cy="8" r="3.5"/>',
  sharpen:'<path d="M8 2.5 13.5 13h-11z"/>',
  duotone:'<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor"/>',
  leak:'<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/>',
};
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
    {k:'uExp', label:'Exposure', min:-2, max:2, step:.05, v:0, bi:1},
    {k:'uBri', label:'Brightness', min:-1, max:1, step:.01, v:0, bi:1},
    {k:'uCon', label:'Contrast', min:-1, max:1, step:.01, v:0, bi:1},
    {k:'uSat', label:'Saturation', min:-1, max:1, step:.01, v:0, bi:1},
    {k:'uHue', label:'Hue', min:0, max:360, step:1, v:0, map:deg, fmt:v => Math.round(v) + '°'},
    {k:'uTemp', label:'Temperature', min:-1, max:1, step:.01, v:0, bi:1},
    {k:'uTint', label:'Tint', min:-1, max:1, step:.01, v:0, bi:1}]},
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
const EYE = '<path d="M1.8 8s2.3-4.3 6.2-4.3S14.2 8 14.2 8 11.9 12.3 8 12.3 1.8 8 1.8 8z"/><circle cx="8" cy="8" r="1.9"/>';
const EYE_OFF = EYE + '<path d="M2.5 2.5l11 11"/>';
const svg = (d, w = 1.5) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const fmt = (p, v) => p.fmt ? p.fmt(v) : (+v).toFixed(p.step < .01 ? 3 : 2).replace(/^-?0\.00$/, '0');
function sliderPos(row, p, v){
  const t = (v - p.min) / (p.max - p.min);
  if (p.bi) { row.style.setProperty('--a', Math.min(t, .5)); row.style.setProperty('--w', Math.abs(t - .5)); }
  else row.style.setProperty('--p', t);
}
function renderFx(){
  const list = $('fxlist'); list.innerHTML = '';
  fx.stack.forEach((e, i) => {
    const D = FX[e.t], card = document.createElement('div');
    card.className = 'fx' + (e.on ? '' : ' off') + (e.open ? '' : ' closed');
    card.innerHTML = `<div class="fxh"><span class="fxi">${svg(IC[e.t])}</span><span class="name">${D.name}</span>
      ${D.fixed ? '' : `<button class="icon rm" aria-label="Remove ${D.name}">${svg('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>')}</button>`}
      <button class="icon eye" aria-pressed="${e.on}" aria-label="${e.on ? 'Hide' : 'Show'} ${D.name}">${svg(e.on ? EYE : EYE_OFF)}</button>
      <button class="icon chv" aria-expanded="${e.open}" aria-label="Collapse ${D.name}">${svg('<path d="M4.5 9.5 8 6l3.5 3.5"/>', 1.6)}</button></div>
      <div class="rows"></div>`;
    const rows = card.querySelector('.rows');
    if (e.t === 'adjust') {
      const lab = document.createElement('label'); lab.className = 'dk';
      lab.innerHTML = `<span class="lab" id="lookv"></span><svg class="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4.5 6.5 8 10l3.5-3.5"/></svg>
        <select aria-label="Look">${Object.entries(LOOKS).map(([k, L]) => `<option value="${k}">${L.name}</option>`).join('')}</select>`;
      const sel = lab.querySelector('select'); sel.value = fx.look; lab.querySelector('.lab').textContent = LOOKS[fx.look].name;
      sel.addEventListener('change', () => { fx.look = sel.value; lab.querySelector('.lab').textContent = LOOKS[fx.look].name; applyFx(); saveFx(); });
      rows.append(lab);
    }
    for (const p of D.params) {
      const row = document.createElement('label');
      if (p.color) {
        row.className = 'dk';
        row.innerHTML = `<span class="lab">${p.label}</span><span class="val">${e.v[p.k].toUpperCase()}</span><input type="color" value="${e.v[p.k]}" aria-label="${p.label}">`;
        const inp = row.querySelector('input');
        inp.addEventListener('input', () => { e.v[p.k] = inp.value; row.querySelector('.val').textContent = inp.value.toUpperCase(); applyFx(); saveFx(); });
      } else {
        row.className = 'dk' + (p.bi ? ' bi' : '');
        row.innerHTML = `<span class="fill"></span><span class="ticks"></span><span class="lab">${p.label}</span><output class="val"></output>
          <input type="range" min="${p.min}" max="${p.max}" step="${p.step}" aria-label="${D.name} ${p.label}">`;
        const inp = row.querySelector('input'), out = row.querySelector('.val');
        const set = v => { e.v[p.k] = +v; inp.value = v; out.textContent = fmt(p, v); sliderPos(row, p, v); };
        set(e.v[p.k]);
        inp.addEventListener('input', () => { set(inp.value); applyFx(); saveFx(); });
        row.addEventListener('dblclick', () => { set(p.v); applyFx(); saveFx(); });   // double-click: back to default
      }
      rows.append(row);
    }
    const reset = document.createElement('button'); reset.className = 'dk act';
    reset.innerHTML = `${svg('<path d="M3 8a5 5 0 1 0 1.5-3.5M3 3v2.5h2.5"/>')} Reset`;
    reset.addEventListener('click', () => { const f = fresh(e.t); e.v = f.v; if (e.t === 'adjust') fx.look = DEFAULT_FX().look; applyFx(); saveFx(); renderFx(); });
    rows.append(reset);
    card.querySelector('.eye').addEventListener('click', () => { e.on = !e.on; applyFx(); saveFx(); renderFx(); });
    card.querySelector('.chv').addEventListener('click', () => { e.open = !e.open; card.classList.toggle('closed', !e.open);
      card.querySelector('.chv').setAttribute('aria-expanded', e.open); saveFx(); });
    card.querySelector('.rm')?.addEventListener('click', () => { fx.stack.splice(i, 1); applyFx(); saveFx(); renderFx(); });
    list.append(card);
  });
  $('fxempty').hidden = fx.stack.length > 1;
  $('fxmenu').innerHTML = Object.entries(FX).filter(([, D]) => !D.fixed).map(([t, D]) =>
    `<button data-t="${t}" ${fx.stack.some(e => e.t === t) ? 'disabled' : ''}>${svg(IC[t])}${D.name}</button>`).join('');
}
$('fxadd').addEventListener('click', ev => { ev.stopPropagation(); const m = $('fxmenu'); m.hidden = !m.hidden; $('fxadd').setAttribute('aria-expanded', !m.hidden); });
$('fxmenu').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-t]'); if (!b || b.disabled) return;
  fx.stack.push(fresh(b.dataset.t)); $('fxmenu').hidden = true; $('fxadd').setAttribute('aria-expanded', false);
  applyFx(); saveFx(); renderFx(); $('pane-fx').scrollTop = 1e6;
});
document.addEventListener('click', ev => { if (!ev.target.closest('.addwrap')) { $('fxmenu').hidden = true; $('fxadd').setAttribute('aria-expanded', false); } });
renderFx(); applyFx();

export {sliderPos};
