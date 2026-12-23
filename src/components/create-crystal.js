// One live crystal in any element, with everything it needs of its own: several can sit on a page and differ.
//   const c = createCrystal(el, {shape:'Shard', material:'glass'});
//   c.update({material:'gold'});  c.dispose();
import * as THREE from 'three';
import {createRig} from '../core/uniforms.js';
import {createStudio} from '../core/studio.js';
import {createPost} from '../core/post-chain.js';
import {LDEF, pointLights} from '../core/light-rig.js';
import {setPlanes} from '../materials/glass.js';
import {showing} from '../materials/plastic.js';
import {MATERIALS, slug} from '../materials/library.js';
import {SHAPES} from '../crystal/shapes.js';
import {cutData, loadClassic, shapeScale} from '../crystal/build.js';
import CLASSIC_FACES from '../crystal/crystal_planes.json';

const DEFAULTS = {
  shape:'Classic',        // a name from SHAPE_NAMES
  material:'holographic', // a name from MATERIAL_NAMES
  settings:{},            // the material's own sliders, by label or id: {Roughness:.2, Tint:'#9cf'}
  yaw:.35, pitch:0,       // the angle it starts at, in radians
  spin:false,             // true, or turns a minute
  drag:true,              // turn it by dragging
  zoom:1,
  light:{},               // {intensity, softness, rim, fill, around, height}; around and height in degrees
  seed:1,                 // which 'Random' crystal, and where patterns such as marble veins fall
  onReady:null,           // called once, when the first picture is up
};
const cuts = SHAPES.filter(S => !S.text);         // letters need the page's fonts and font picker
const SHAPE_NAMES = cuts.map(slug), MATERIAL_NAMES = MATERIALS.map(slug);
const find = (list, name, what) => {
  const hit = list.find(x => slug(x) === slug({name:String(name)}));
  if (!hit) console.warn(`Crystal: no ${what} called "${name}". There is: ${list.map(slug).join(', ')}`);
  return hit;
};
const controlOf = (m, key) => m.controls.find(c => c.id === key || c.label.toLowerCase() === key.toLowerCase());
// a material's settings with their ranges, for building your own controls
const settingsOf = name => (find(MATERIALS, name, 'material')?.controls || []).map(({id, label, min, max, step, color}) =>
  color ? {id, label, type:'color'} : {id, label, type:'number', min, max, step});

let classic;                                      // the Blender model, fetched once for the whole page
const classicData = () => classic ||= loadClassic(CLASSIC_FACES).catch(err => { classic = null; throw err; });

const FILL = 1.35;                                // a cut fills about 80% of the frame's height
const PITCH = .7;

function createCrystal(host, first = {}){
  const P = {...DEFAULTS};
  const rig = createRig(), L = rig.LIGHTU;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({canvas, antialias:false, alpha:true});
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  camera.position.set(0, .2, 10.5); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const post = createPost(renderer, scene, camera);
  post.bloom.enabled = false;                     // glow would paint over the see-through part
  const relight = createStudio(renderer, {kind:'crystal', lights:L});
  const wrap = new THREE.Group(), mesh = new THREE.Mesh(); wrap.add(mesh); wrap.visible = false; scene.add(wrap);

  let shape = null, shapeKey = '', job = 0;       // job: which shape request is the latest, as Classic arrives later
  let preset = null, mat = null, defaults = {};   // defaults: each setting's value before anyone changed it
  let dragged = {yaw:0, pitch:0}, turned = 0, fling = 0, pointer = null;
  let raf = 0, last = 0, dirty = true, onScreen = true, dead = false, announced = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- size
  function frame(w, h, pr){
    renderer.setPixelRatio(pr); post.composer.setPixelRatio(pr); post.setSamples(pr >= 1.9 ? 0 : 4);
    renderer.setSize(w, h, false); post.composer.setSize(w, h);
    renderer.getDrawingBufferSize(rig.BGU.uRes.value);
    post.grain.uniforms.uPR.value = pr; post.grain.uniforms.uTexel.value.set(1 / (w * pr), 1 / (h * pr));
    camera.aspect = w / h; camera.zoom = FILL * P.zoom * Math.min(1, w / h * 1.2);   // in a narrow box, fit the width
    camera.updateProjectionMatrix();
  }
  function fit(){
    const w = host.clientWidth, h = host.clientHeight;
    if (w && h) { frame(w, h, Math.min(devicePixelRatio, 2)); wake(); }
  }

  // ---------- drawing: only while something moves, and only while it is on screen
  function draw(time){
    const yaw = dragged.yaw + turned, pitch = THREE.MathUtils.clamp(P.pitch + dragged.pitch, -PITCH, PITCH);
    wrap.rotation.set(pitch, P.yaw + yaw, 0); wrap.updateMatrixWorld(true);
    // round shapes look the same from every side, so their lights turn with them
    const follow = shape?.round ? 1 : 0;
    pointLights(L, scene, {az:P.light.around, el:P.light.height, yaw:yaw * follow, pitch:(pitch - P.pitch) * follow});
    const u = mesh.material.uniforms;
    if (u?.uCam) {                                // glass needs to know where the camera is
      const inv = mesh.matrixWorld.clone().invert();
      u.uCam.value.copy(camera.position).applyMatrix4(inv);
      u.uToView.value.setFromMatrix4(inv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld));
      u.uTime.value = time;
    }
    post.composer.render(0);
  }
  function tick(ms){
    raf = 0;
    if (dead || !onScreen || !shape) return;
    const dt = Math.min((ms - last) / 1000, .05); last = ms;
    const rpm = calm.matches || !P.spin ? 0 : P.spin === true ? 4 : +P.spin;
    if (!pointer) { turned += rpm * Math.PI / 30 * dt; dragged.yaw += fling * dt; fling *= Math.exp(-2.6 * dt); if (Math.abs(fling) < .002) fling = 0; }
    dirty = false;
    draw(ms / 1000);
    if (!announced) { announced = true; P.onReady?.(api); }
    const shimmer = !calm.matches && !!mesh.material.uniforms;   // light keeps moving inside glass
    if (rpm || fling || shimmer || dirty) raf ||= requestAnimationFrame(tick);
  }
  function wake(){ dirty = true; if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  // ---------- props
  function setShape(S, data){
    mesh.geometry.dispose();
    mesh.geometry = data.geo.clone();             // a copy: this scene can be thrown away without touching the others'
    mesh.geometry.computeBoundingBox();
    const {min, max} = mesh.geometry.boundingBox;
    shape = S;
    Object.assign(rig.shape, {activePlanes:data.planes, activeRound:data.round || {kind:0, r:1, tilt:0}, activeSpan:[(min.y + max.y) / 2, (max.y - min.y) / 2]});
    trace();
    wrap.scale.setScalar(shapeScale(S, data)); wrap.visible = true;
    setLight(); wake();
  }
  // tell the glass engine about the shape
  function trace(){ for (const m of [mat, mat?.userData.twin]) if (m?.uniforms?.uPlanes) setPlanes(m.uniforms, rig.shape); }
  function askShape(){
    const S = find(cuts, P.shape, 'shape') || SHAPES[0], key = S.name + (S.random ? P.seed : '');
    if (key === shapeKey) return;
    shapeKey = key; const mine = ++job;
    if (S.pts || S.round) { setShape(S, S.random ? cutData(S, P.seed) : S.data ||= cutData(S)); return; }
    classicData().then(d => { if (!dead && mine === job) setShape(S, d); },
      err => { if (mine === job) { shapeKey = ''; console.error('Crystal: the model could not load.', err); } });
  }
  function dropMaterial(){
    for (const m of [mat, mat?.userData.twin]) if (m) { for (const k of ['map', 'bumpMap', 'anisotropyMap']) m[k]?.dispose(); m.dispose(); }
  }
  function setMaterial(){
    const next = find(MATERIALS, P.material, 'material') || preset || MATERIALS[14];
    if (next !== preset) {
      dropMaterial();
      preset = next; mat = preset.make(rig);
      if (mat.userData.u) mat.userData.u.uSeed.value = P.seed * 7.3 % 60;
      defaults = Object.fromEntries(preset.controls.map(c => [c.id, c.get(mat)]));
      trace();
    }
    const want = {...defaults};
    for (const [key, v] of Object.entries(P.settings || {})) {
      const c = controlOf(preset, key);
      if (c) want[c.id] = v; else console.warn(`Crystal: ${preset.name} has no setting "${key}". It has: ${preset.controls.map(x => x.label).join(', ')}`);
    }
    for (const c of preset.controls) if (c.get(mat) !== want[c.id]) c.set(mat, want[c.id]);
    mesh.material = showing(mat);
  }
  function setLight(){
    const D = LDEF[shape?.round ? 'round' : 'crystal'], l = P.light;
    const want = [l.intensity ?? D.uLight, l.softness ?? D.uSoft, l.rim ?? D.uRim, l.fill ?? D.uFill];
    const now = [L.uLight, L.uSoft, L.uRim, L.uFill];
    if (!scene.environment || want.some((v, i) => now[i].value !== v)) {
      now.forEach((u, i) => { u.value = want[i]; });
      scene.environment = relight(); scene.environmentIntensity = L.uLight.value;
    }
  }
  function update(next = {}){
    if (dead) return;
    for (const k in DEFAULTS) if (k in next) P[k] = next[k] ?? DEFAULTS[k];
    const {seed} = P;
    if (mat?.userData.u) mat.userData.u.uSeed.value = seed * 7.3 % 60;
    canvas.style.touchAction = P.drag ? 'pan-y' : ''; canvas.style.cursor = P.drag ? 'grab' : '';
    setMaterial(); askShape(); setLight(); fit();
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
  const drop = e => {
    if (pointer?.id !== e.pointerId) return;
    if (e.timeStamp - pointer.t > 90) fling = 0;  // held still before letting go: no flick
    pointer = null; wake();
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, drop);

  const sizes = new ResizeObserver(fit); sizes.observe(host);
  const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) wake(); }); seen.observe(host);
  calm.addEventListener('change', wake);

  const api = {
    canvas, update,
    // the crystal as it looks now, see-through around it. Drawn large and scaled down, for clean edges
    async snapshot({width = 1024, height = width, type = 'image/png', quality} = {}){
      if (!shape) throw new Error('Crystal: nothing to save yet; wait for onReady');
      const k = 3, out = document.createElement('canvas'); out.width = width; out.height = height;
      const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
      try { frame(width, height, k); draw(0); g.drawImage(canvas, 0, 0, width, height); } finally { fit(); }
      return new Promise((done, fail) => out.toBlob(b => b ? done(b) : fail(new Error('Crystal: the picture could not be made')), type, quality));
    },
    dispose(){
      if (dead) return;
      dead = true; cancelAnimationFrame(raf); sizes.disconnect(); seen.disconnect(); calm.removeEventListener('change', wake);
      dropMaterial(); mesh.geometry.dispose(); relight.dispose(); post.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();   // browsers allow about 16 live canvases
    },
  };
  update(first);
  return api;
}

export {MATERIAL_NAMES, SHAPE_NAMES, createCrystal, settingsOf};
