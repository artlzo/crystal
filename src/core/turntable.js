import * as THREE from 'three';
import {page} from './state.js';
import {canvas, reduce} from './renderer.js';
import {motion} from './transition.js';

// ---------- turntable: drag to turn, scroll or pinch to zoom. Input moves a goal; what you see
// glides toward it at a rate set in seconds, so it feels the same at 30 or 120 frames a second.
const view = {yaw:page.startYaw, pitch:0, dist:10.5, spin:page.spin ?? !reduce};     // what is on screen
const goal = {yaw:0.35, pitch:0, dist:10.5};                    // where it is heading
const HOME = {yaw:0.35, pitch:0, dist:10.5};
const ZOOM = [3.2, 18], PITCH = 0.7;   // close enough to study a facet
let fling = 0, lastMove = 0;                                    // turn speed after a flick, radians a second
const pointers = new Map();
let pinch0 = 0, dist0 = 0;
const clampPitch = v => THREE.MathUtils.clamp(v, -PITCH, PITCH);
canvas.addEventListener('pointerdown', e => {
  pointers.set(e.pointerId, {x:e.clientX, y:e.clientY}); try { canvas.setPointerCapture(e.pointerId); } catch {} fling = 0;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = goal.dist; }
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId); if (!p) return;
  if (e.pointerType === 'mouse' && !e.buttons) { pointers.delete(e.pointerId); return; }   // a release we never heard about
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()];
    if (pinch0) goal.dist = THREE.MathUtils.clamp(dist0 * pinch0 / Math.hypot(a.x - b.x, a.y - b.y), ...ZOOM); return; }
  const now = performance.now(), sec = Math.max(now - lastMove, 8) / 1000; lastMove = now;
  goal.yaw += dx * 0.008; goal.pitch = clampPitch(goal.pitch + dy * 0.006);
  fling = THREE.MathUtils.clamp(fling * .4 + dx * 0.008 / sec * .6, -7, 7);
});
const up = e => {
  if (!pointers.delete(e.pointerId)) return;
  if (pointers.size < 2) pinch0 = 0;
  if (performance.now() - lastMove > 90) fling = 0;            // held still before letting go: no flick
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
canvas.addEventListener('wheel', e => {
  e.preventDefault();                                           // a trackpad pinch arrives as a wheel with ctrl held
  goal.dist = THREE.MathUtils.clamp(goal.dist * Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0012)), ...ZOOM);
}, {passive:false});
const stopFling = () => { fling = 0; };
const goHome = () => { fling = 0;                               // back to the start, the short way round
  goal.yaw = HOME.yaw + Math.round((view.yaw - HOME.yaw) / (Math.PI * 2)) * Math.PI * 2;
  goal.pitch = HOME.pitch; goal.dist = HOME.dist; };
canvas.addEventListener('dblclick', goHome);
const ease = (k, dt) => 1 - Math.exp(-k * dt);
function stepView(dt){
  if (!pointers.size) { goal.yaw += fling * dt; fling *= Math.exp(-2.6 * dt); if (view.spin) goal.yaw += dt * motion.rpm * Math.PI / 30; }   // rpm → radians a second
  const a = pointers.size ? 1 : ease(9, dt), z = ease(10, dt);   // while dragging it follows the finger exactly: no lag
  view.yaw += (goal.yaw - view.yaw) * a; view.pitch += (goal.pitch - view.pitch) * a; view.dist += (goal.dist - view.dist) * z;
}

export {HOME, fling, goHome, goal, pointers, stepView, stopFling, view};
