import {later, state} from '../core/state.js';
import {$, wake} from '../core/util.js';
import {TEXTU} from '../core/uniforms.js';
import {setPlanes} from '../materials/glass.js';
import {MATERIALS} from '../materials/library.js';
import {lightFamily} from '../core/lighting.js';
import {onSlider, showSlider, sliderRow} from '../core/rows.js';
import {SHAPES} from './shapes.js';
import {TEXT_DEF, TEXT_FONTS, fontCss, textData} from './letters.js';
import {cutData, shapeScale} from './build.js';

// ---------- your own letters: what the panel sets, remembered between visits (letters.js makes the solids)
const TEXT = {...TEXT_DEF, ...(() => { try { return JSON.parse(localStorage.getItem('text')) || {}; } catch { return {}; } })()};
const saveText = () => { try { localStorage.setItem('text', JSON.stringify(TEXT)); } catch {} };
function buildShape(S){
  if (S.text) { const old = S.data; S.data = S.svg ? later.svgData() : textData(TEXT); if (old) setTimeout(() => { old.geo.dispose(); old.sdf.tex.dispose(); }, 2000); return S.data; }
  if (S.random && S.ready) { S.data = S.ready; S.ready = null; setTimeout(prepShapes, 400); }
  else if (S.round || S.pts) S.data = cutData(S);
  return S.data;
}
// measure every cut for morphing in quiet moments (and have the next random one ready), so a morph never stutters
async function prepShapes(){
  const idle = () => new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, {timeout:200}) : setTimeout(r, 150));
  for (const S of SHAPES) {
    if (S.text) continue;
    await idle();
    if (S.random) { if (!S.ready) { S.ready = cutData(S); await later.profileIdle(S.ready, idle); } continue; }
    if (!S.data) buildShape(S);
    await later.profileIdle(S.data, idle);
  }
}
function setShape(S, ready){
  state.shape = S;
  const d = ready || ((!S.data || S.random || S.dirty) ? buildShape(S) : S.data);
  S.dirty = false;
  if (d.sdf) { TEXTU.uSdf.value = d.sdf.tex; TEXTU.uSdfBox.value.copy(d.sdf.box); TEXTU.uSdfZ.value.copy(d.sdf.z); }
  $('textrows').style.display = S.text && !S.svg ? 'contents' : 'none'; $('svgrows').style.display = S.svg ? 'contents' : 'none';
  state.mesh.geometry = d.geo;
  state.activePlanes = d.planes;
  state.activeRound = d.round || {kind:0, r:1, tilt:0};
  { const bb = d.geo.boundingBox; state.activeSpan = [(bb.min.y + bb.max.y) / 2, (bb.max.y - bb.min.y) / 2]; }
  for (const m of MATERIALS) for (const x of [m.mat, m.mat?.userData.twin]) if (x?.uniforms?.uPlanes) setPlanes(x.uniforms);
  state.wrap.scale.setScalar(shapeScale(S, d));
  $('shapes').value = SHAPES.indexOf(S);
  lightFamily(!!S.round);
}
$('shapes').innerHTML = SHAPES.map((x, i) => `<option value="${i}">${x.name}</option>`).join('');
$('shapes').addEventListener('change', e => later.changeShape(SHAPES[+e.target.value]));
$('reroll').addEventListener('click', () => later.changeShape(SHAPES.find(x => x.random)));
const TEXT_SHAPE = SHAPES.find(x => x.text && !x.svg);
let textTimer;
function retext(now){                     // rebuild the letters once the font is in and typing pauses
  clearTimeout(textTimer); saveText();
  textTimer = setTimeout(async () => {
    try { await document.fonts.load(fontCss(TEXT.font, 200), TEXT.str || 'A'); } catch {}
    TEXT_SHAPE.dirty = true; if (state.shape === TEXT_SHAPE) { setShape(TEXT_SHAPE); wake(); }
  }, now ? 0 : 140);
}
$('txt').value = TEXT.str;
$('txt').addEventListener('input', e => { TEXT.str = e.target.value; retext(); });
$('txt').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('font').innerHTML = TEXT_FONTS.map((f, i) => `<option value="${i}">${f.name}</option>`).join('');
const showFont = () => { $('font').value = TEXT.font; };
$('font').addEventListener('change', e => { TEXT.font = +e.target.value; showFont(); retext(true); });
showFont();
const TCTL = [
  {k:'depth', label:'Depth', min:.1, max:2.5, step:.01},
  {k:'bevel', label:'Rounded edges', min:0, max:.14, step:.002, fmt:v => Math.round(v / .14 * 100) + '%'},
  {k:'track', label:'Letter spacing', min:-.08, max:.3, step:.005, fmt:v => Math.round(v * 100)},
];
$('textsliders').innerHTML = TCTL.map(c => sliderRow({...c, id:'t-' + c.k})).join('');
// letters from elsewhere in place of yours, which stay remembered until you change something
function showText(want){
  Object.assign(TEXT, TEXT_DEF, want);
  $('txt').value = TEXT.str; showFont();
  for (const c of TCTL) setTextOpt(c.k, TEXT[c.k], true);
  setShape(TEXT_SHAPE);
  document.fonts.load(fontCss(TEXT.font, 200), TEXT.str).then(() => { TEXT_SHAPE.dirty = true; if (state.shape === TEXT_SHAPE) { setShape(TEXT_SHAPE); wake(); } }, () => {});
}
function setTextOpt(k, v, quiet){
  const c = TCTL.find(x => x.k === k), row = $('t-' + k);
  TEXT[k] = +v; showSlider(row, v, c.fmt ? c.fmt(+v) : (+v).toFixed(2));
  if (!quiet) retext();
}
for (const c of TCTL) {
  onSlider($('t-' + c.k), v => setTextOpt(c.k, v), () => setTextOpt(c.k, TEXT_DEF[c.k]));
  setTextOpt(c.k, TEXT[c.k], true);
}

export {TEXT, TEXT_FONTS, buildShape, fontCss, prepShapes, setShape, showText};
