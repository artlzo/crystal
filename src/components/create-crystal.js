// One live crystal in any element, with everything it needs of its own: several can sit on a page and differ.
//   const c = createCrystal(el, {shape:'Shard', material:'glass'});
//   c.update({material:'gold'});  c.dispose();
import * as THREE from 'three';
import {setPlanes} from '../materials/glass.js';
import {MATERIALS, slug} from '../materials/library.js';
import {SHAPES} from '../crystal/shapes.js';
import {cutData, loadClassic, shapeScale} from '../crystal/build.js';
import {TEXT_DEF, TEXT_FONTS, fontCss, inkData, textData} from '../crystal/letters.js';
import {drawInk, openSvg} from '../crystal/ink.js';
import {MORPH_DEF, dress, endMelt, smooth5, startMelt, stepMelt} from '../crystal/melt.js';
import {formIdle} from '../crystal/overlay.js';
import CLASSIC_FACES from '../crystal/crystal_planes.json';
import {BACKGROUND_NAMES, DEFAULTS as SHARED, EFFECT_NAMES, LOOK_NAMES, createFinish, createViewer, effectSettings, find, kindsOf, plain, seedFor, takeProps} from './viewer.js';

// these, and everything in viewer.js's DEFAULTS
const DEFAULTS = {
  ...SHARED,
  shape:'Classic',        // a name from SHAPE_NAMES; or a list of them, to take turns
  text:'',                // your own letters instead of a shape
  letters:{},             // {font, weight, depth, rounding, spacing}: font is a name from FONT_NAMES or any font your page has loaded;
                          // depth .1 to 2.5, rounding 0 to 1, spacing in letter heights
  svg:null,               // your own drawing instead: an SVG's code or its address, or {src, keep, depth, rounding}: keep is 'all', 'dark' or
                          // 'light', the colors that become solid (left out, it picks); depth and rounding as for letters
  material:'holographic', // a name from MATERIAL_NAMES
  settings:{},            // the material's own sliders, by label or id: {Roughness:.2, Tint:'#9cf'}
  morph:true,             // melt from one shape to the next; {time, hold, bounce, puff} to tune it: seconds, seconds, 0 to 1, 0 to 1
};
const cuts = SHAPES.filter(S => !S.text), LETTERS = SHAPES.find(S => S.text && !S.svg), DRAWING = SHAPES.find(S => S.svg);
const SHAPE_NAMES = cuts.map(slug), MATERIAL_NAMES = MATERIALS.map(slug), FONT_NAMES = TEXT_FONTS.map(slug);
// a material's settings with their ranges, for building your own controls
const settingsOf = name => kindsOf(find(MATERIALS, name, 'material')?.controls || []);

let classic;                                      // the Blender model, fetched once for the whole page
const classicData = () => classic ||= loadClassic(CLASSIC_FACES).catch(err => { classic = null; throw err; });

// the font for the letters, as CSS with {s} for its size. The named ones come from Google Fonts, once a page
const sheets = new Map();
function fontFor({font = FONT_NAMES[0], weight = 900}){
  const i = TEXT_FONTS.findIndex(f => plain(f.name) === plain(font));
  if (i < 0) return font.includes('{s}') ? font : `${weight} {s}px ${/["',]/.test(font) ? font : `"${font}"`}`;
  const css = fontCss(i, '{s}'), [, bold, family] = css.match(/^(\d+) .*"(.+)"$/);
  if (!sheets.has(family)) sheets.set(family, new Promise(done => {
    const link = Object.assign(document.createElement('link'), {rel:'stylesheet', onload:done, onerror:done,
      href:`https://fonts.googleapis.com/css2?family=${family.replaceAll(' ', '+')}:wght@${bold}&display=swap`});
    document.head.append(link);
  }));
  return css;
}
async function wordData(P){
  const {depth = TEXT_DEF.depth, rounding = TEXT_DEF.bevel / .14, spacing = TEXT_DEF.track} = P.letters, str = String(P.text), font = fontFor(P.letters);
  await Promise.all(sheets.values());
  try { await document.fonts.load(font.replace('{s}', 200), str); } catch {}   // without it, the letters come out in the page's fallback font
  return textData({str, font, depth, bevel:rounding * .14, track:spacing});
}
async function drawingData(svg){
  const {src, keep, depth = TEXT_DEF.depth, rounding = TEXT_DEF.bevel / .14} = typeof svg === 'string' ? {src:svg} : svg;
  let code = src;
  if (!/^\s*</.test(src)) {
    const got = await fetch(src);
    if (!got.ok) throw new Error(`${src} is not there (${got.status})`);
    code = await got.text();
  }
  const art = await openSvg(code), ink = drawInk(art, keep || art.keep);
  if (!ink) throw new Error('nothing in the SVG is solid');
  return inkData(ink.A, ink.W, ink.H, ink.ppu, {depth, bevel:rounding * .14});
}

function createCrystal(host, first = {}){
  const P = {...DEFAULTS};
  const mesh = new THREE.Mesh();
  let shape = null, data = null, key = '', job = 0;   // job: which shape request is the latest, as some arrive later
  let M = null, turn = 0, timer = 0;                  // M: the melt under way; turn: whose turn it is in a list of shapes
  let finish = null;
  const view = createViewer(host, P, {
    kind:'crystal', step,
    ready:() => !!shape, mesh:() => mesh,
    round:() => M ? M.roundA + (M.roundB - M.roundA) * M.k : shape?.round ? 1 : 0,
    shadow:() => [mesh.geometry.boundingBox, mesh.matrixWorld],
    caustic:() => mesh.material.uniforms ? 1 : 0,
    cap:() => shape?.text ? 1.6 : 64,
    wide:() => shape?.text ? (data.geo.boundingBox.max.x - data.geo.boundingBox.min.x) * shapeScale(shape, data) : 0,
    dispose(){ clearTimeout(timer); finish.drop(); mesh.geometry.dispose(); data?.sdf?.tex.dispose(); rig.MORPHU.uMorphPl.value?.dispose(); },
  });
  const {api, calm, rig, wake, wrap} = view;
  wrap.add(mesh); wrap.visible = false;
  finish = createFinish(MATERIALS, rig);

  // tell the glass engine about the shape
  function trace(){ for (const m of finish.both()) if (m.uniforms?.uPlanes) { setPlanes(m.uniforms, rig.shape); if (M) dress(M, m); } }
  function setShape(S, d){
    if (data?.sdf && data !== d) data.sdf.tex.dispose();
    mesh.geometry.dispose();
    mesh.geometry = d.geo.clone();                // a copy: this scene can be thrown away without touching the others'
    mesh.geometry.computeBoundingBox();
    const {min, max} = mesh.geometry.boundingBox;
    shape = S; data = d;
    Object.assign(rig.shape, {activePlanes:d.planes, activeRound:d.round || {kind:0, r:1, tilt:0}, activeSpan:[(min.y + max.y) / 2, (max.y - min.y) / 2]});
    if (d.sdf) { rig.TEXTU.uSdf.value = d.sdf.tex; rig.TEXTU.uSdfBox.value.copy(d.sdf.box); rig.TEXTU.uSdfZ.value.copy(d.sdf.z); }
    trace();
    wrap.scale.setScalar(shapeScale(S, d)); wrap.visible = true;
  }
  const morph = () => ({...MORPH_DEF, ...P.morph});
  function land(){ const was = M; M = null; endMelt(was, {rig, mesh}, () => setShape(was.S, was.d)); }
  function show(S, d){
    if (P.morph && shape && !shape.text && !S.text && !calm.matches && view.isSeen()) {
      const was = M, roundA = was ? was.roundA + (was.roundB - was.roundA) * was.k : shape.round ? 1 : 0;
      if (!was) mesh.geometry.dispose();
      M = {...startMelt({rig, mesh, from:data, to:d, sA:wrap.scale.x, sB:shapeScale(S, d), was}), S, t0:null, k:0, roundA, roundB:S.round ? 1 : 0};
      shape = S; data = d; trace();
    } else {
      if (M) land();
      setShape(S, d); view.fit(); view.setLight(); queue();
    }
    wake();
  }
  // one frame of the melt. True while it runs
  function step(ms){
    if (!M) return false;
    const {time, bounce, puff} = morph(), p = Math.min((ms - (M.t0 ??= ms)) / 1000 / Math.max(time, .01), 1);
    stepMelt(M, p, {rig, mesh, wrap, mats:finish.both(), bounce, puff}); M.k = smooth5(p);
    if (p >= 1) { land(); view.setLight(); queue(); }
    return true;
  }
  // a list of shapes: the next one's turn, once this one has been up for a while
  function queue(){
    clearTimeout(timer);
    if (Array.isArray(P.shape) && P.shape.length > 1 && !P.text && !P.svg) timer = setTimeout(() => {
      if (calm.matches || !view.isSeen() || document.hidden) return queue();
      turn++; askShape();
    }, morph().hold * 1000);
  }
  const randomSeed = () => seedFor(P.seed, 'shape', n => n);
  const dataFor = S => S.pts || S.round ? S.random ? cutData(S, randomSeed()) : S.data ||= cutData(S) : classicData();
  function askShape(){
    const list = [P.shape].flat(), name = list[turn % list.length] ?? 'Classic';
    const S = P.svg ? DRAWING : P.text ? LETTERS : find(cuts, name, 'shape') || shape || SHAPES[0];
    const want = P.svg ? JSON.stringify(P.svg) : P.text ? JSON.stringify([P.text, P.letters]) : S.name + (S.random ? randomSeed() : '');
    if (want === key) return;
    const mine = ++job; key = want;
    const got = S.svg ? drawingData(P.svg) : S.text ? wordData(P) : dataFor(S);
    if (!got.then) { show(S, got); return; }
    got.then(d => { if (!view.isDead() && mine === job) show(S, d); else d.sdf?.tex.dispose(); },
      err => { if (mine === job) { key = ''; console.error(`Crystal: the ${S.svg ? 'SVG' : 'model'} could not load.`, err); } });
  }
  // measure the shapes that are coming up in quiet moments, so their melts don't stutter
  async function prepare(){
    const idle = () => new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, {timeout:200}) : setTimeout(r, 50));
    for (const name of P.shape) {
      const S = cuts.find(S => plain(S.name) === plain(name));
      if (S && !S.random) try { await idle(); await formIdle(await dataFor(S), idle); } catch {}
      if (view.isDead()) return;
    }
  }
  let listed = '';
  function update(next = {}){
    if (view.isDead()) return;
    takeProps(P, next, DEFAULTS);
    const was = finish.both()[0];
    mesh.material = finish.set(P.material, P.settings, P.seed);
    if (finish.both()[0] !== was) trace();
    const names = Array.isArray(P.shape) && !P.text && !P.svg ? P.shape.join() : '';
    if (names !== listed) { listed = names; turn = 0; clearTimeout(timer); if (names) { prepare(); if (shape) queue(); } }
    askShape(); view.apply();
  }
  api.update = update;
  update(first);
  return api;
}

export {BACKGROUND_NAMES, EFFECT_NAMES, FONT_NAMES, LOOK_NAMES, MATERIAL_NAMES, SHAPE_NAMES, createCrystal, effectSettings, settingsOf};
