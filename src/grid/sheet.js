// Many live crystals at once. Browsers allow about 16 live 3D canvases on a page, so one hidden one draws every crystal in
// turn, and each picture is copied onto that crystal's own canvas. Only the ones on screen are drawn.
//   const sheet = createSheet();  const c = sheet.add(canvas, 'gold', 'shard');  c.setShape('sphere');  c.onReady = ...
import * as THREE from 'three';
import {createRig} from '../core/uniforms.js';
import {createStudio} from '../core/studio.js';
import {createPost} from '../core/post-chain.js';
import {LDEF, pointLights} from '../core/light-rig.js';
import {applyLook} from '../core/looks.js';
import {setPlanes} from '../materials/glass.js';
import {MATERIALS, slug} from '../materials/library.js';
import {SHAPES} from '../crystal/shapes.js';
import {cutData, loadClassic, shapeScale} from '../crystal/build.js';
import CLASSIC_FACES from '../crystal/crystal_planes.json';
import {createFinish} from '../components/viewer.js';

const HOME = .35, PITCH = .7, SWAP = .16;              // SWAP: seconds to fade a shape out, and the next one in
let classic;
const dataFor = S => S.pts || S.round ? S.data ||= cutData(S) : classic ||= loadClassic(CLASSIC_FACES);

function createSheet(){
  const renderer = new THREE.WebGLRenderer({antialias:false, alpha:true, powerPreference:'high-performance'});
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.1; renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  const post = createPost(renderer, scene, camera), grain = post.grain.uniforms;
  applyLook(grain, 'vivid', () => null);
  grain.uCut.value = 1;                                // see-through around the crystal
  camera.position.set(0, .2, 10.5); camera.lookAt(0, 0, 0); camera.zoom = 1.3;
  // solid materials reflect a baked studio: one for the cuts, one for the round shapes
  const studios = ['crystal', 'round'].map(f => {
    const lights = createRig().LIGHTU;
    for (const k of ['uLight', 'uSoft', 'uRim', 'uFill']) lights[k].value = LDEF[f][k];
    return createStudio(renderer, {kind:'crystal', lights})();
  });
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), items = [], inverse = new THREE.Matrix4();

  // ---------- size: all the crystals are equally large. Sharper than the screen where the machine keeps up.
  // While the window is being resized the browser stretches the pictures it has; they are redrawn at the new size once it rests
  let pr = 2, side = 0, last = 0, raf = 0, beat = {n:0, sum:0}, resting = 0;
  function resized(){
    clearTimeout(resting);
    if (!side) return resize();
    resting = setTimeout(() => { resting = 0; pr = 2; resize(); }, 150);
  }
  function resize(){
    const w = items[0].canvas.clientWidth, want = Math.ceil(w * pr / 64) * 64;   // in steps, so a small change needs nothing new
    if (!w || want === side) return;
    side = want; beat = {n:0, sum:0};
    renderer.setPixelRatio(1); post.composer.setPixelRatio(1); post.setSamples(4);
    renderer.setSize(side, side, false); post.composer.setSize(side, side); post.bloom.setSize(960, 960);
    grain.uPR.value = side / w; grain.uTexel.value.set(1 / side, 1 / side);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    for (const c of items) c.dirty = true;
    wake();
  }
  function pace(dt){
    if (resting || dt > .25 || dt <= 0) return;        // not a frame time to judge by: mid-resize, or the tab was away
    beat.n++; beat.sum += dt;
    if (beat.n < 30) return;
    const slow = beat.sum / beat.n > 1 / 45; beat = {n:0, sum:0};
    if (slow && pr > 1) { pr -= .25; resize(); }
  }

  // ---------- drawing
  function draw(c, time){
    const {rig, mesh, wrap} = c, round = c.shape.round ? 1 : 0, L = rig.LIGHTU;
    for (const k of ['uLight', 'uSoft', 'uRim', 'uFill']) L[k].value = LDEF[round ? 'round' : 'crystal'][k];
    scene.environment = studios[round]; scene.environmentIntensity = L.uLight.value;
    wrap.rotation.set(c.pitch, c.yaw, 0); wrap.scale.setScalar(c.scale * (1 - .15 * c.gone));
    scene.add(wrap); wrap.updateMatrixWorld(true);
    pointLights(L, scene, {yaw:(c.yaw - HOME) * round, pitch:c.pitch * round});   // round shapes look alike from every side: their lights turn with them
    const u = mesh.material.uniforms;
    if (u?.uCam) {
      inverse.copy(mesh.matrixWorld).invert();
      u.uCam.value.copy(camera.position).applyMatrix4(inverse);
      u.uToView.value.setFromMatrix4(inverse.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld));
      u.uTime.value = time;
    }
    rig.BGU.uRes.value.set(side, side);
    post.composer.render(0);
    if (c.canvas.width !== side) c.canvas.width = c.canvas.height = side;   // empties it, so only right before filling it
    c.g.globalCompositeOperation = 'copy'; c.g.globalAlpha = 1 - c.gone;
    c.g.drawImage(renderer.domElement, 0, 0);
    scene.remove(wrap);
  }
  function tick(ms){
    raf = 0;
    const gap = (ms - last) / 1000, dt = Math.min(gap, .05); last = ms;
    let busy = false, drawn = 0;
    for (const c of items) {
      if (!c.ready || !c.seen) continue;
      if (!c.held) { if (!calm.matches) c.yaw += .42 * dt; c.yaw += c.fling * dt; c.fling *= Math.exp(-2.6 * dt); if (Math.abs(c.fling) < .002) c.fling = 0; }
      if (c.next) { c.gone = Math.min(1, c.gone + dt / SWAP); if (c.gone === 1) { wear(c, ...c.next); c.next = null; } c.dirty = true; }
      else if (c.gone) { c.gone = Math.max(0, c.gone - dt / SWAP); c.dirty = true; }
      const moving = !calm.matches || c.fling || c.held || c.next || c.gone;
      if (moving || c.dirty) { c.dirty = false; draw(c, calm.matches ? 0 : ms / 1000); drawn++; }
      busy ||= moving;
      if (!c.told) { c.told = true; c.onReady?.(); }
    }
    if (drawn) pace(gap);
    if (busy) wake();
  }
  function wake(){ if (!raf) { raf = requestAnimationFrame(tick); } }

  // ---------- a crystal
  function wear(c, S, d){
    c.shape = S; c.mesh.geometry = d.geo; c.scale = shapeScale(S, d);
    const {min, max} = d.geo.boundingBox;
    Object.assign(c.rig.shape, {activePlanes:d.planes, activeRound:d.round || {kind:0, r:1, tilt:0}, activeSpan:[(min.y + max.y) / 2, (max.y - min.y) / 2]});
    for (const m of c.finish.both()) if (m.uniforms?.uPlanes) setPlanes(m.uniforms, c.rig.shape);
  }
  // shaders are made one crystal at a time, off to the side, so the page stays smooth while it fills up
  let line = Promise.resolve();
  function add(canvas, material, shape){
    const rig = createRig(), c = {canvas, g:canvas.getContext('2d'), rig, mesh:new THREE.Mesh(), wrap:new THREE.Group(), finish:createFinish(MATERIALS, rig),
      yaw:HOME + items.length * .7, pitch:0, fling:0, gone:0, scale:1, held:null, next:null, ready:false, seen:false, dirty:true};
    let job = 0;
    c.wrap.add(c.mesh); c.mesh.material = c.finish.set(material, {}, 1);
    c.setShape = async name => {
      const mine = ++job, S = SHAPES.find(S => slug(S) === name), d = await dataFor(S);
      if (mine !== job) return;
      if (c.ready) { c.next = [S, d]; wake(); return; }
      wear(c, S, d);
      if (c.queued) return;
      c.queued = true;
      line = line.then(async () => {
        const alone = new THREE.Scene(); alone.environment = studios[0]; alone.add(c.wrap);
        renderer.setRenderTarget(post.composer.readBuffer);
        const made = renderer.compileAsync(alone, camera);
        renderer.setRenderTarget(null);
        await made; alone.remove(c.wrap);
        c.ready = true; wake();
      }).catch(err => console.error(`${material} could not be drawn.`, err));
    };
    items.push(c);
    see.observe(canvas); dragging(c);
    if (items.length === 1) sizes.observe(canvas);
    return c.setShape(shape), c;
  }
  const see = new IntersectionObserver(list => { for (const e of list) { const c = items.find(c => c.canvas === e.target); c.seen = e.isIntersecting; c.dirty = true; } wake(); }, {rootMargin:'80px'});
  const sizes = new ResizeObserver(resized);
  calm.addEventListener('change', wake);

  // drag to turn. c.dragged tells a click that it was the end of a drag
  function dragging(c){
    const el = c.canvas;
    el.addEventListener('pointerdown', e => { if (c.held) return; c.held = {id:e.pointerId, x:e.clientX, y:e.clientY, t:e.timeStamp}; c.fling = 0; c.dragged = 0; el.setPointerCapture(e.pointerId); wake(); });
    el.addEventListener('pointermove', e => {
      const h = c.held; if (h?.id !== e.pointerId) return;
      const dx = e.clientX - h.x, dy = e.clientY - h.y, sec = Math.max(e.timeStamp - h.t, 8) / 1000;
      Object.assign(h, {x:e.clientX, y:e.clientY, t:e.timeStamp}); c.dragged += Math.abs(dx) + Math.abs(dy);
      c.yaw += dx * .01; c.pitch = THREE.MathUtils.clamp(c.pitch + dy * .008, -PITCH, PITCH);
      c.fling = THREE.MathUtils.clamp(c.fling * .4 + dx * .01 / sec * .6, -7, 7);
    });
    const letGo = e => { if (c.held?.id !== e.pointerId) return; if (e.timeStamp - c.held.t > 90) c.fling = 0; c.held = null; };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, letGo);
  }
  return {add};
}

export {createSheet};
