// What every live component is made of: a see-through canvas in someone's element, with its own lights, glow, background and
// effects, that turns when dragged and draws only while something moves. create-crystal.js and create-device.js put the object in it.
import * as THREE from 'three';
import {createRig} from '../core/uniforms.js';
import {createStudio} from '../core/studio.js';
import {createPost} from '../core/post-chain.js';
import {createStill} from '../core/still-chain.js';
import {BACKDROPS, createBackdrop} from '../core/backdrops.js';
import {FX, LOOKS, applyLook} from '../core/looks.js';
import {LDEF, pointLights} from '../core/light-rig.js';
import {showing} from '../materials/plastic.js';
import {slug} from '../materials/library.js';

// the props every component has
const DEFAULTS = {
  yaw:.35, pitch:0,       // the angle it starts at, in radians
  spin:false,             // true, or turns a minute
  drag:true,              // turn it by dragging
  zoom:1,                 // closer or further away
  lens:45,                // in mm: a longer one flattens it, a wider one exaggerates it; the size stays the same
  float:0,                // 0 to 1: a slow bob and sway
  glow:true,              // bright highlights spill light around it
  light:{},               // {intensity, softness, rim, fill, around, height, follow}; around and height in degrees;
                          // follow: the lights turn with it, as round shapes' do
  background:null,        // a name from BACKGROUND_NAMES; without one the page shows through
  backgroundColor:null,   // like '#5cc6e8'; each background has its own to start with
  look:'vivid',           // a name from LOOK_NAMES
  effects:{},             // by name from EFFECT_NAMES: {grain:true, vignette:.4, duotone:{Shadows:'#102', Highlights:'#fc8'}}
  seed:1,                 // where patterns such as marble veins fall, and what 'Random' is. Any number, or one for each part,
                          // as the app's Copy code gives them: {pattern, background, shape, wallpaper}
  onReady:null,           // called once, when the first picture is up
};
const BACKGROUND_NAMES = BACKDROPS.map(slug), LOOK_NAMES = Object.keys(LOOKS), EFFECT_NAMES = Object.keys(FX);
const plain = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const find = (list, name, what) => {
  const hit = list.find(x => plain(x.name) === plain(name));
  if (!hit) console.warn(`Crystal: no ${what} called "${name}". There is: ${list.map(slug).join(', ')}`);
  return hit;
};
const kindsOf = list => list.map(({id, k, label, min, max, step, color}) =>
  color ? {id:id || k, label, type:'color'} : {id:id || k, label, type:'number', min, max, step});
const effectSettings = name => kindsOf(FX[name]?.params || []);
// the seed for one part. from: what a plain number means for it
const seedFor = (seed, part, from) => typeof seed === 'object' ? seed[part] ?? from(1) : from(seed);
// a hex color, whatever way of writing one CSS allows
const hexOf = c => '#' + new THREE.Color(c).getHexString();

// effects={{...}} as the final pass wants it: by effect, each setting by its uniform
function readEffects(want){
  const out = {};
  for (const [name, v] of Object.entries(want || {})) {
    if (v === false || v == null) continue;
    const t = EFFECT_NAMES.find(t => t === name || plain(FX[t].name) === plain(name));
    if (!t) { console.warn(`Crystal: no effect called "${name}". There is: ${EFFECT_NAMES.join(', ')}`); continue; }
    const e = out[t] = {v:{}};
    if (typeof v === 'number') e.v[FX[t].params[0].k] = v;
    else if (typeof v === 'object') for (const [key, x] of Object.entries(v)) {
      const p = FX[t].params.find(p => p.k === key || plain(p.label) === plain(key));
      if (p) e.v[p.k] = p.color ? hexOf(x) : x; else console.warn(`Crystal: ${t} has no setting "${key}". It has: ${FX[t].params.map(p => p.label).join(', ')}`);
    }
  }
  return out;
}

// The material on show. list: the presets to pick from; prepare(mat): anything a new one needs before it is first drawn
function createFinish(list, rig, prepare = () => {}){
  let preset = null, mat = null, defaults = {};   // defaults: each setting's value before anyone changed it
  function drop(){
    for (const m of [mat, mat?.userData.twin]) if (m) { for (const k of ['map', 'bumpMap', 'anisotropyMap']) m[k]?.dispose(); m.dispose(); }
    mat = null;
  }
  // returns the material to draw with
  function set(name, settings, seed){
    const next = find(list, name, 'material') || preset || list[14];
    if (next !== preset) {
      drop();
      preset = next; mat = preset.make(rig);
      for (const m of [mat, mat.userData.twin]) if (m) { m.userData.morph = rig.MORPHU; prepare(m); }
      defaults = Object.fromEntries(preset.controls.map(c => [c.id, c.get(mat)]));
    }
    if (mat.userData.u) mat.userData.u.uSeed.value = seedFor(seed, 'pattern', n => n * 7.3 % 60);
    const want = {...defaults};
    for (const [key, v] of Object.entries(settings || {})) {
      const c = preset.controls.find(c => c.id === key || c.label.toLowerCase() === key.toLowerCase());
      if (c) want[c.id] = v; else console.warn(`Crystal: ${preset.name} has no setting "${key}". It has: ${preset.controls.map(x => x.label).join(', ')}`);
    }
    for (const c of preset.controls) if (c.get(mat) !== want[c.id]) c.set(mat, want[c.id]);
    return showing(mat);
  }
  return {drop, set, both:() => [mat, mat?.userData.twin].filter(Boolean)};
}

const FILL = 1.2;                                 // the object fills about 70% of the frame's height: room for the glow
const TALL = 2 * 10.5 * Math.tan(15 * Math.PI / 180) / FILL;   // how much of the scene that shows, top to bottom
const PITCH = .7, FAR = 10.5, REACH = [3.2, 18];   // how far away the camera is, and how near and far zoom may take it

// P: the props, kept up to date by the caller. What the object has to say for itself (all but ready, material and shadow optional):
//   ready()      there is something to draw
//   mesh()       the mesh glass is traced through
//   step(ms)     move it along; true while it is changing by itself
//   round()      0 to 1: lit as a crystal, or as a round shape, whose lights turn with it
//   shadow()     [box, matrix]: where it is, for its shadow on the background
//   caustic()    1 if it focuses light
//   cap()        the brightest a pixel counts as for the glow
//   wide()       how wide it is, in scene units
//   home()       {yaw, pitch}: the angle its lights are set up for
//   dispose()
function createViewer(host, P, {kind, cameraY = .2, threshold = .85, ...obj}){
  const rig = createRig(), L = rig.LIGHTU;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({canvas, antialias:false, alpha:true});
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  const post = createPost(renderer, scene, camera), still = createStill(renderer, camera, post.composer);
  const drop = createBackdrop(renderer, rig.BGU), relight = createStudio(renderer, {kind, lights:L, backMap:drop.bgRT.texture});
  const wrap = new THREE.Group(); scene.add(wrap);

  let dragged = {yaw:0, pitch:0}, turned = 0, fling = 0, pointer = null;
  let raf = 0, last = 0, dirty = true, onScreen = true, dead = false, announced = false;
  let B = null, bgKey = null, litAs = '';  // B: the background, if there is one
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const ready = () => obj.ready(), roundness = () => obj.round?.() ?? 0;

  // ---------- size. Lines inside glass and fine patterns need more than one sample a pixel, so it draws larger than
  // the screen and lets the browser scale it down: as much larger as the machine keeps up with.
  let extra = 1.5, ceil = 2, beat = {n:0, sum:0, best:1 / 60};
  const MAX_PIXELS = 4e6;
  function frame(w, h, pr){
    renderer.setPixelRatio(pr); post.composer.setPixelRatio(pr); post.setSamples(4);
    renderer.setSize(w, h, false); post.composer.setSize(w, h);
    post.bloom.setSize(960 * w / h, 960);         // a fixed size, so the glow is as wide in a small box as in a big picture
    still.refine.reset();
    renderer.getDrawingBufferSize(rig.BGU.uRes.value);
    if (B) drop.size(B);
    post.grain.uniforms.uPR.value = pr; post.grain.uniforms.uTexel.value.set(1 / (w * pr), 1 / (h * pr));
    const narrow = Math.min(1.2, TALL / ((obj.wide?.() || 1) * 1.2));
    const far = THREE.MathUtils.clamp(FAR / P.zoom, ...REACH), half = Math.atan(12 / P.lens), back = Math.tan(15 * Math.PI / 180) / Math.tan(half);
    camera.position.set(0, cameraY, far).multiplyScalar(back); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    camera.fov = half * 360 / Math.PI; camera.aspect = w / h;
    camera.zoom = FILL * P.zoom * far / FAR * Math.min(1, w / h * narrow);   // in a narrow box, fit the width
    camera.updateProjectionMatrix();
  }
  function fit(){
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    frame(w, h, Math.min(Math.min(devicePixelRatio, 2) * extra, Math.max(1, Math.sqrt(MAX_PIXELS / (w * h)))));
    wake();
  }
  // after every 40 moving frames: larger if there is room, smaller if they ran slow
  function pace(dt){
    if (dt >= .05 || dt <= 0) return;             // a stall, not a frame time
    beat.best = Math.min(beat.best, Math.max(dt, 1 / 125)); beat.n++; beat.sum += dt;
    if (beat.n < 40) return;
    const avg = beat.sum / beat.n, was = extra; beat.n = beat.sum = 0;
    if (avg > Math.max(beat.best * 1.35, 1 / 75)) { extra = Math.max(.5, extra - .25); ceil = extra; }   // and don't climb back to what ran slow
    else if (extra + .25 <= ceil) extra += .25;
    if (extra !== was) fit();
  }

  // ---------- drawing: only while something moves, and only while it is on screen
  function pose(time){
    const yaw = dragged.yaw + turned, pitch = THREE.MathUtils.clamp(P.pitch + dragged.pitch, -PITCH, PITCH), follow = +(P.light.follow ?? roundness());
    const f = calm.matches ? 0 : P.float, home = obj.home?.() || DEFAULTS;
    wrap.position.y = f * .16 * Math.sin(time * 1.15);
    wrap.rotation.set(pitch + f * .05 * Math.sin(time * .9 + 1), P.yaw + yaw, f * .045 * Math.sin(time * .7)); wrap.updateMatrixWorld(true);
    // round shapes look the same from every side, so their lights turn with them
    pointLights(L, scene, {az:P.light.around, el:P.light.height, yaw:(P.yaw + yaw - home.yaw) * follow, pitch:(pitch - home.pitch) * follow});
    const mesh = obj.mesh?.(), u = mesh?.material.uniforms;
    if (u?.uCam) {                                // glass needs to know where the camera is
      const inv = mesh.matrixWorld.clone().invert();
      u.uCam.value.copy(camera.position).applyMatrix4(inv);
      u.uToView.value.setFromMatrix4(inv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld));
      u.uTime.value = time;
    }
    post.grain.uniforms.uT.value = time; post.cap.value = obj.cap?.() ?? 64;
    if (B) {
      drop.shade(...obj.shadow(), camera);
      drop.BGP.uCaustic.value = obj.caustic?.() || 0; drop.BGP.uTime.value = time;
      drop.paint();
    }
  }
  function tick(ms){
    raf = 0;
    if (dead || !onScreen || !ready()) return;
    const dt = Math.min((ms - last) / 1000, .05); last = ms;
    const rpm = calm.matches || !P.spin ? 0 : P.spin === true ? 4 : +P.spin;
    if (!pointer) { turned += rpm * Math.PI / 30 * dt; dragged.yaw += fling * dt; fling *= Math.exp(-2.6 * dt); if (Math.abs(fling) < .002) fling = 0; }
    const changing = obj.step?.(ms);
    if (changing) setLight(true);
    const shimmer = !calm.matches && (B?.id || !!obj.mesh?.()?.material.uniforms);   // light keeps moving inside glass
    const floating = P.float > 0 && !calm.matches, moving = rpm || fling || pointer || shimmer || floating || changing;
    if (moving) pace(dt);                         // may resize, so it comes before drawing
    if (moving || dirty) { dirty = false; still.refine.reset(); pose(shimmer || floating ? ms / 1000 : 0); post.composer.render(0); }
    const smoothing = !moving && still.refine.step();   // at rest: a smoother picture, built up over a few frames
    if (!announced) { announced = true; P.onReady?.(api); }
    if (moving || smoothing || dirty) raf ||= requestAnimationFrame(tick);
  }
  function wake(){ dirty = true; if (!raf && !dead) { last = performance.now(); beat.n = beat.sum = 0; raf = requestAnimationFrame(tick); } }

  // ---------- props
  // passing: on the way between two shapes, so solid materials' baked studio is redone in steps rather than every frame
  function setLight(passing = false){
    const k = roundness(), l = P.light, D = f => LDEF.crystal[f] + (LDEF.round[f] - LDEF.crystal[f]) * k;
    const want = [l.intensity ?? D('uLight'), l.softness ?? D('uSoft'), l.rim ?? D('uRim'), l.fill ?? D('uFill')];
    [L.uLight, L.uSoft, L.uRim, L.uFill].forEach((u, i) => { u.value = want[i]; });
    scene.environmentIntensity = L.uLight.value;
    const key = [...(passing && k % 1 ? [Math.round(k * 12)] : want.slice(1)), bgKey].join();
    if (key === litAs) return;
    litAs = key;
    if (B?.id) drop.paint();                      // the studio reflects it
    scene.environment = relight(B?.id ? drop.average() : null);
  }
  function setBackground(){
    B = P.background ? find(BACKDROPS, P.background, 'background') || null : null;
    const color = B?.id ? P.backgroundColor || B.color : '';
    const seed = seedFor(P.seed, 'background', n => n * 3.7 % 40), key = B ? [B.id, color, seed].join() : '';
    const [strength, from] = B?.id ? B.bloom : [.22, threshold];
    post.bloom.strength = strength; post.bloom.threshold = from;
    if (key === bgKey) return;
    bgKey = key; rig.BGU.uBg.value = B?.id || 0;
    if (B?.id) { drop.BGP.uColor.value.set(color); drop.BGP.uShadow.value = B.shadow; drop.BGP.uSeed.value = seed; }
    scene.background = B ? B.id ? drop.bgRT.texture : new THREE.Color(0) : null;
    post.grain.uniforms.uCut.value = B ? 0 : 1;   // without one, see-through around the object
  }
  function apply(){
    post.bloom.enabled = P.glow;
    canvas.style.touchAction = P.drag ? 'pan-y' : ''; canvas.style.cursor = P.drag ? 'grab' : '';
    const fx = readEffects(P.effects), look = LOOK_NAMES.find(n => plain(n) === plain(P.look) || plain(LOOKS[n].name) === plain(P.look));
    if (!look) console.warn(`Crystal: no look called "${P.look}". There is: ${LOOK_NAMES.join(', ')}`);
    applyLook(post.grain.uniforms, look || 'vivid', t => fx[t]);
    setBackground(); fit(); setLight();
  }

  // ---------- drag to turn
  canvas.addEventListener('pointerdown', e => {
    if (!P.drag || pointer) return;
    pointer = {id:e.pointerId, x:e.clientX, y:e.clientY, t:e.timeStamp}; fling = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });
  canvas.addEventListener('pointermove', e => {
    if (pointer?.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y, sec = Math.max(e.timeStamp - pointer.t, 8) / 1000;
    Object.assign(pointer, {x:e.clientX, y:e.clientY, t:e.timeStamp});
    dragged.yaw += dx * .008;
    dragged.pitch = THREE.MathUtils.clamp(P.pitch + dragged.pitch + dy * .006, -PITCH, PITCH) - P.pitch;
    fling = THREE.MathUtils.clamp(fling * .4 + dx * .008 / sec * .6, -7, 7);
    wake();
  });
  const letGo = e => {
    if (pointer?.id !== e.pointerId) return;
    if (e.timeStamp - pointer.t > 90) fling = 0;  // held still before letting go: no flick
    pointer = null; wake();
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, letGo);

  // a new size empties the canvas, so it is drawn again before the browser gets to show it. Out of sight, that can wait
  let stale = false;
  function resized(){ stale = !onScreen; if (stale) return; fit(); if (raf) { cancelAnimationFrame(raf); tick(last); } }
  const sizes = new ResizeObserver(resized); sizes.observe(host);
  const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) { if (stale) resized(); wake(); } }); seen.observe(host);
  calm.addEventListener('change', wake);

  // the still picture's camera and pose, then back to the live one
  function asPicture(width, height, fn){
    const cut = post.grain.uniforms.uCut;
    if (cut.value) cut.value = 2;
    try { frame(width, height, 1); pose(0); return fn(); } finally { if (cut.value) cut.value = 1; fit(); }
  }
  const api = {
    canvas,
    // it as it looks now, see-through around it unless it has a background. Drawn eight times and averaged, for clean edges
    async snapshot({width = 1024, height = width, type = 'image/png', quality} = {}){
      if (!ready()) throw new Error('Crystal: nothing to save yet; wait for onReady');
      const out = document.createElement('canvas'); out.width = width; out.height = height;
      asPicture(width, height, () => { still.renderStill(); out.getContext('2d').drawImage(canvas, 0, 0); });
      return new Promise((done, fail) => out.toBlob(b => b ? done(b) : fail(new Error('Crystal: the picture could not be made')), type, quality));
    },
    dispose(){
      if (dead) return;
      dead = true; cancelAnimationFrame(raf); sizes.disconnect(); seen.disconnect(); calm.removeEventListener('change', wake);
      obj.dispose?.(); relight.dispose(); drop.dispose(); still.dispose(); post.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();   // browsers allow about 16 live canvases
    },
  };
  return {api, apply, calm, fit, isDead:() => dead, isSeen:() => onScreen, rig, setLight, wake, wrap};
}
// take in new props: one given as undefined or null goes back to its default
function takeProps(P, next, defaults){ for (const k in defaults) if (k in next) P[k] = next[k] ?? defaults[k]; }

export {BACKGROUND_NAMES, DEFAULTS, EFFECT_NAMES, LOOK_NAMES, createFinish, createViewer, effectSettings, find, kindsOf, plain, seedFor, takeProps};
