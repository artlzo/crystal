// One cut melting into another, for any scene: slides the surface, in every direction from the middle, from the old shape to
// the new one (on the graphics card, with the mesh from overlay.js), puffing up toward a ball halfway and wobbling as it lands.
import * as THREE from 'three';
import {MAXP} from '../core/uniforms.js';
import {blend, formOf, overlay} from './overlay.js';

const MORPH_DEF = {on:true, auto:false, time:1.4, hold:1.5, bounce:.35, puff:.25};
const smooth5 = p => p * p * p * (p * (p * 6 - 15) + 10);
const springy = p => { const z = .32, w0 = 13, wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * p) * (Math.cos(wd * p) + z * w0 / wd * Math.sin(wd * p)); };
const morphEase = (p, bounce) => p >= 1 ? 1 : smooth5(p) + bounce * (springy(p) - smooth5(p));

// the glass engine's faces. Letters have none; a sphere is a formula; a faceted ball's count is negative
const faces = d => (d.round?.kind === 1 ? [] : d.planes).slice(0, MAXP), count = d => faces(d).length * (d.round?.kind === 2 ? -1 : 1);
// put the old cut's faces in a glass material's quick slots
function dress(M, mat){
  const u = mat?.uniforms; if (!u?.uPlanes) return;
  const list = faces(M.gA); u.uPlanes.value.forEach((v, i) => v.set(...(list[i] || [0, 1, 0, 0])));
}
// from, to: the two cuts' data; sA, sB: the scales they are drawn at; was: the melt this one interrupts, if any
function startMelt({rig, mesh, from, to, sA, sB, was = null}){
  const {MORPHU} = rig;
  const A = was ? blend(was) : formOf(from), B = formOf(to), Rs = (A.mean + B.mean) / 2, geo = overlay(A, B, Rs);
  if (was) sA = was.sNow;
  // the glass engine's table: row 0 the old cut's faces, row 1 the new one's (mid-morph restarts trace from whichever cut was nearer)
  const gA = !was ? from : was.t > .5 ? was.d : was.gA, tbl = new Float32Array(MAXP * 2 * 4);
  faces(gA).forEach((p, i) => tbl.set(p, i * 4)); faces(to).forEach((p, i) => tbl.set(p, (MAXP + i) * 4));
  const tex = new THREE.DataTexture(tbl, MAXP, 2, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const oldTex = MORPHU.uMorphPl.value;
  MORPHU.uMorphPl.value = tex; MORPHU.uMorph.value.set(0, 0, Rs, 0);
  MORPHU.uMorphK.value.set(count(gA), count(to), gA.round?.tilt || 0, to.round?.tilt || 0);
  MORPHU.uMorphR.value.set(gA.round?.r || 1, to.round?.r || 1);
  mesh.geometry = geo; mesh.morphTargetInfluences = [0, 0]; mesh.frustumCulled = false;
  was?.geo.dispose(); oldTex?.dispose();
  const bb = to.geo.boundingBox;
  return {d:to, gA, A, B, Rs, sA, sB, sNow:sA, geo, t:0, w:0,
    spanA:rig.shape.activeSpan.slice(), spanB:[(bb.min.y + bb.max.y) / 2, (bb.max.y - bb.min.y) / 2]};
}
// p: how far along, 0 to 1. mats: the materials on show
function stepMelt(M, p, {rig, mesh, wrap, mats, bounce, puff}){
  const {MORPHU, shape} = rig;
  const t = M.t = morphEase(p, bounce), w = M.w = puff * .9 * Math.sin(Math.PI * p);
  mesh.morphTargetInfluences[0] = (1 - w) * t; mesh.morphTargetInfluences[1] = w;
  MORPHU.uMorph.value.x = t; MORPHU.uMorph.value.y = w;
  M.sNow = M.sA + (M.sB - M.sA) * t; wrap.scale.setScalar(M.sNow);
  shape.activeSpan = [M.spanA[0] + (M.spanB[0] - M.spanA[0]) * t, M.spanA[1] + (M.spanB[1] - M.spanA[1]) * t];
  for (const m of mats) { const u = m?.uniforms; if (!u?.uShape) continue; u.uShape.value = 4; if (u.uSpan) u.uSpan.value.set(shape.activeSpan[0], shape.activeSpan[1]); }
}
// hand the mesh back: the caller puts the finished shape on it between these two
function endMelt(M, {rig, mesh}, land){
  rig.MORPHU.uMorph.value.x = 0;
  land(); mesh.morphTargetInfluences = [0, 0]; mesh.frustumCulled = true;
  M.geo.dispose();
}

export {MORPH_DEF, dress, endMelt, smooth5, startMelt, stepMelt};
