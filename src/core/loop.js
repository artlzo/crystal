import * as THREE from 'three';
import {$, awakeUntil, now, wake} from './util.js';
import {BGU} from './uniforms.js';
import {MATERIALS} from '../materials/library.js';
import {MAX_PR, MIN_PR, camera, renderer, scene, stage} from './renderer.js';
import {BGP, paintBackdrop, sizeBackdrop} from './backdrop.js';
import {bloom, composer, grain, setSamples} from './post.js';
import {refine} from './still.js';
import {calm, dissolve, dissolveS, dissolveStart, motion, paintAll, pendingSwitch, sizeSnap, snapTex, startPendingSwitch} from './transition.js';
import {fling, goal, pointers, stepView, view} from './turntable.js';
import {renderSwatch} from './swatch.js';
import {stepCycle} from './library-ui.js';
import {aimLights, camLens} from './lighting.js';
import {later, page, state} from './state.js';

// ---------- size + loop
$('collapse').addEventListener('click', e => {
  const min = $('panel').classList.toggle('min');
  e.currentTarget.setAttribute('aria-expanded', !min); e.currentTarget.setAttribute('aria-label', min ? 'Show controls' : 'Hide controls');
  fit();
});
const fit = (exporting = false) => {
  wake();
  const w = state.output?.w ?? stage.clientWidth, h = state.output?.h ?? stage.clientHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  renderer.getDrawingBufferSize(BGU.uRes.value);
  sizeBackdrop(); paintBackdrop();
  bloom.resolution.set(w, h);
  grain.uniforms.uPR.value = renderer.getPixelRatio();
  grain.uniforms.uTexel.value.set(1 / (w * renderer.getPixelRatio()), 1 / (h * renderer.getPixelRatio()));
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? camLens.fov / Math.max(w / h, 0.45) * 0.8 : camLens.fov;   // keep it in frame on tall screens
  // the panel covers part of the window: shift the view so the crystal sits in the open part
  const pr = $('panel').getBoundingClientRect(), sheet = w <= 760;
  const open = !$('panel').classList.contains('min');
  const dx = sheet || !open || w <= 900 ? 0 : Math.round((w - pr.left + 14) / 2);
  // on phones the panel is a sheet at the bottom: center in what's left above it, smaller when that's short
  const k = sheet ? Math.min(1, 1.8 * (1 - pr.height / h)) : 1, dy = sheet ? pr.height / 2 : 0;
  if (exporting || state.output) camera.clearViewOffset(); else camera.setViewOffset(w * k, h * k, dx - w * (1 - k) / 2, dy - h * (1 - k) / 2, w, h);   // an export is centered
  camera.updateProjectionMatrix();
};
const ro = new ResizeObserver(() => fit()); ro.observe(stage);
let qT0 = 0, qN = 0, qSum = 0, qGood = 0, qBad = 0;
function setPR(v){ state.pr = v; renderer.setPixelRatio(state.pr); composer.setPixelRatio(state.pr); setSamples(); fit(); qT0 = 0; }
let vsync = 1 / 60;
function tuneQuality(t, dt){
  if (dt >= 0.049) return;                                      // a stall (tab switch, resize): not a real frame time
  if (dt < vsync && dt > 1 / 250) vsync += (dt - vsync) * .02;   // drifts down to the screen's real frame time
  if (!qT0) { qT0 = t + 0.5; qN = qSum = 0; return; }           // let things settle first
  if (t < qT0) return;
  qN++; qSum += dt;
  if (t - qT0 < 1.2) return;
  const avg = qSum / qN; qT0 = t; qN = qSum = 0;
  // aim for the screen's own rate (60, 120...): measured from the quickest frames seen
  // on fast screens (120 Hz) it gives up a little sharpness to keep up, but never goes below 1x for it
  const slow = vsync * 1.3, fine = vsync * 1.08, floor = vsync < 1 / 90 && avg < 1 / 48 ? Math.max(1, MIN_PR) : MIN_PR;
  // a change of sharpness shows as a jump, so it waits for a morph to land
  if (avg > slow) { qGood = 0; if (++qBad >= 2 && state.pr > floor && page.steady()) { qBad = 0; state.prCeil = state.pr; setPR(Math.max(floor, state.pr - 0.25)); } return; }
  qBad = Math.max(0, qBad - .5);                               // slow spells between smooth ones still add up
  if (avg > fine || state.pr >= MAX_PR) { qGood = 0; return; }
  qGood++;
  if (qGood >= 20) state.prCeil = MAX_PR + 0.25;                       // smooth for half a minute: allow another try higher up
  if (qGood % 3 === 0 && page.steady() && state.pr + 0.25 < state.prCeil - 1e-3) setPR(Math.min(state.pr + 0.25, MAX_PR));
}

// ---------- draw only while something changes. Any click, key or slider wakes it for a moment;
// movement, dissolves, living backgrounds and the glass shimmer keep it awake.
let drew = false, opened = false;                          // opened: the object has been on screen once
for (const ev of ['pointerdown', 'wheel', 'keydown', 'input', 'change', 'click', 'drop', 'paste', 'focus'])
  addEventListener(ev, () => wake(), {passive:true, capture:true});
document.addEventListener('visibilitychange', () => wake());
const moving = () => pointers.size > 0 || view.spin || motion.float > 0 || Math.abs(fling) > 1e-3 || Math.abs(goal.yaw - view.yaw) > 1e-4
  || Math.abs(goal.pitch - view.pitch) > 1e-4 || Math.abs(goal.dist - view.dist) > 1e-3;

// ---------- get every material's shaders ready in quiet moments, so switching to one never stutters
async function warmUp(){
  if (!renderer.compileAsync) return;
  const idle = () => new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, {timeout:1200}) : setTimeout(r, 120));
  const tmp = new THREE.Scene(), probe = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8));
  const mg = new THREE.SphereGeometry(1, 12, 8), mprobe = new THREE.Mesh(mg);   // the same, morphing
  mg.morphAttributes.position = [mg.attributes.position.clone(), mg.attributes.position.clone()];
  mg.morphAttributes.normal = [mg.attributes.normal.clone(), mg.attributes.normal.clone()];
  mprobe.morphTargetInfluences = [.5, 0]; mprobe.position.x = 3;
  tmp.add(mprobe);
  const swatchRT = new THREE.WebGLRenderTarget(4, 4); swatchRT.texture.colorSpace = THREE.SRGBColorSpace;
  tmp.add(probe);
  for (const m of MATERIALS) {
    await idle();
    try {
      m.mat ||= m.make();
      tmp.environment = scene.environment; probe.material = mprobe.material = m.mat;
      for (const target of m.proc ? [composer.readBuffer, swatchRT] : [composer.readBuffer]) {
        renderer.setRenderTarget(target);
        const done = renderer.compileAsync(tmp, camera);    // the shader is chosen now, for this kind of target
        renderer.setRenderTarget(null);
        await done;
      }
      const twin = m.mat.userData.twin;                   // plastic's see-through version
      if (twin) { await idle(); probe.material = mprobe.material = twin; renderer.setRenderTarget(composer.readBuffer);
        const done = renderer.compileAsync(tmp, camera); renderer.setRenderTarget(null); await done; }
      if (m.proc && !m.swatchUrl) { await idle(); m.swatchUrl = renderSwatch(m.mat); }
    } catch (err) { console.warn('warm-up skipped', m.name, err); }
  }
  swatchRT.dispose(); probe.geometry.dispose(); mg.dispose();
}

const inv = new THREE.Matrix4(), toView = new THREE.Matrix4(), corner = new THREE.Vector3();
let frame = 0, last = now();
renderer.setAnimationLoop(() => {
  if (state.output) return;                                 // an export is drawing the frames itself
  const t = now(), dt = Math.min(Math.max(t - last, 0), 0.05); last = t;
  drawFrame(t, dt);
});
function drawFrame(time, dt){
  stepView(dt);
  page.step(time);
  stepCycle();
  const glassy = !!state.current?.mat?.uniforms;
  // a slow start can outlast the first wake, so it never sleeps before the first picture
  const live = (!opened && state.mesh) || moving() || page.busy() || dissolve.enabled || pendingSwitch || state.backdrop.id || glassy || state.output || time < awakeUntil;
  if (!live) { drew = false; if (state.mesh) refine.step(); return; }   // nothing changed: smooth the last frame, then leave it up
  refine.reset();
  if (drew && !dissolve.enabled && !state.output) tuneQuality(time, dt); else qT0 = 0;   // a fade draws twice: don't judge speed by it
  drew = true; opened ||= !!state.mesh;
  camera.position.set(0, 0.2, view.dist).multiplyScalar(camLens.k); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  aimLights();
  if (state.wrap) {
    const f = calm.matches ? 0 : motion.float, t = time;   // float: a slow bob and sway, like it hangs in water
    state.wrap.position.y = f * 0.16 * Math.sin(t * 1.15);
    state.wrap.rotation.set(view.pitch + f * 0.05 * Math.sin(t * 0.9 + 1), view.yaw, f * 0.045 * Math.sin(t * 0.7), 'XYZ');
    state.wrap.updateMatrixWorld(true);
  }
  const u = state.current?.mat?.uniforms;
  for (const gu of [u, state.liveOld?.uniforms]) if (gu?.uCam) {    // glass needs to know where the camera is
    inv.copy(state.mesh.matrixWorld).invert();
    gu.uCam.value.copy(camera.position).applyMatrix4(inv);
    toView.multiplyMatrices(camera.matrixWorldInverse, state.mesh.matrixWorld);
    gu.uToView.value.setFromMatrix4(toView);
    gu.uTime.value = time;
  }
  if (state.backdrop.id && state.mesh) {
    // where the crystal is on screen, for its shadow
    const [bb, bm] = page.shadowBox(); let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z)
        .applyMatrix4(bm).project(camera);
      const sx = corner.x * .5 + .5, sy = corner.y * .5 + .5;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    BGP.uObj.value.set((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 * .62, (y1 - y0) / 2 * .8);
    BGP.uCaustic.value = page.caustic(u);
    BGP.uTime.value = time;
    if (++frame % (state.output ? 1 : state.backdrop.every || 1) === 0) paintBackdrop();
  }
  grain.uniforms.uT.value = time;
  if (dissolve.enabled) {
    corner.set(0, 0, 0).applyMatrix4(state.wrap ? state.wrap.matrixWorld : camera.matrixWorld).project(camera);
    dissolve.uniforms.uC.value.set(corner.x * .5 + .5, corner.y * .5 + .5);
    const k = (time - dissolveStart) / dissolveS();
    if (k >= 1) { dissolve.enabled = false; state.liveOld = null; } else dissolve.uniforms.uP.value = k * k * (3 - 2 * k);
  }
  if (dissolve.enabled && state.liveOld && state.mesh) {         // draw the outgoing material this frame too, still turning
    const mat = state.current.mat; paintAll(state.liveOld); dissolve.enabled = false;
    composer.render();
    sizeSnap(); renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(snapTex);
    paintAll(mat); dissolve.enabled = true;
  }
  composer.render();
  if (pendingSwitch) startPendingSwitch(time);
}

export {drawFrame, fit, warmUp};
Object.assign(later, {fit});   // used by parts that load earlier
