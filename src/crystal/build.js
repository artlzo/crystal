// Turns a cut into geometry and the flat faces the glass engine needs. Touches no page, so the components use it too.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {SHAPES, V, orbData, seeded, sphereData} from './shapes.js';

// flat facets, each with its own texture coordinates laid flat on that facet
const OFFSETS = new Map();
function facetUVs(geo){
  const g = (geo.index ? geo.toNonIndexed() : geo.clone());
  g.deleteAttribute('normal'); g.computeVertexNormals();
  const pos = g.attributes.position, nor = g.attributes.normal, uv = new Float32Array(pos.count * 2);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < pos.count; i += 3) {
    n.fromBufferAttribute(nor, i);
    t1.crossVectors(Math.abs(n.y) < 0.9 ? Y : X, n).normalize(); t2.crossVectors(n, t1);
    const key = [n.x, n.y, n.z].map(v => Math.round(v * 200)).join();      // same facet, same offset
    const off = OFFSETS.get(key) || OFFSETS.set(key, [Math.random() * 10, Math.random() * 10]).get(key);
    for (let k = 0; k < 3; k++) { p.fromBufferAttribute(pos, i + k); uv[(i + k) * 2] = p.dot(t1) * 0.5 + off[0]; uv[(i + k) * 2 + 1] = p.dot(t2) * 0.5 + off[1]; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// the faces of a convex mesh as planes (normal, distance), merging triangles that share a face
function planesOf(geo){
  const pos = geo.attributes.position, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), out = [];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.length() < 1e-6) continue;
    n.normalize();
    const d = n.dot(a);
    if (!out.some(q => q[0] * n.x + q[1] * n.y + q[2] * n.z > .9995 && Math.abs(q[3] - d) < .01)) out.push([n.x, n.y, n.z, d]);
  }
  return out;
}
// some of the Blender model's sides are bent by a hair, which mirrors show as a seam: light each side as one flat face
function flatten(geo, planes){
  const nor = geo.attributes.normal, n = V(0, 0, 0);
  for (let i = 0; i < nor.count; i++) {
    n.fromBufferAttribute(nor, i);
    let best = .99, face = null;
    for (const p of planes) { const d = n.x * p[0] + n.y * p[1] + n.z * p[2]; if (d > best) { best = d; face = p; } }
    if (face) nor.setXYZ(i, face[0], face[1], face[2]);
  }
}
function centered(geo, planes){
  geo.computeBoundingBox();
  const c = geo.boundingBox.getCenter(V(0, 0, 0));
  geo.translate(-c.x, -c.y, -c.z);
  const g = facetUVs(geo); flatten(g, planes); g.computeBoundingBox();
  return {geo:g, planes:planes.map(([x, y, z, d]) => [x, y, z, d - (x * c.x + y * c.y + z * c.z)])};
}
// any cut that is made here (not Classic, not letters). seed: which random crystal; left out, a new one every time
function cutData(S, seed = Math.random() * 1e9 | 0){
  if (S.round) return S.round === 1 ? sphereData() : orbData(seeded(4242));
  const geo = new ConvexGeometry(S.pts(seeded(S.random ? seed : 1009 + SHAPES.indexOf(S) * 7919)));
  return {...centered(geo, planesOf(geo)), seed};
}
// Classic: the crystal modelled in Blender. faces: its flat faces, from crystal_planes.json
const GLB_URL = new URL('./crystal.glb', import.meta.url).href;
async function loadClassic(faces){
  const gltf = await new GLTFLoader().loadAsync(GLB_URL);
  let g;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (o.isMesh) g = o; });
  // bake the Blender node's turn and offset into the mesh, and move its faces along with it
  const M = g.matrixWorld, R3 = new THREE.Matrix3().setFromMatrix4(M);
  const geo = g.geometry.clone().applyMatrix4(M);
  const planes = faces.map(([x, y, z, d]) => {
    const n = V(x, y, z).applyMatrix3(R3).normalize(), on = V(x, y, z).multiplyScalar(d).applyMatrix4(M);
    return [n.x, n.y, n.z, n.dot(on)];
  });
  return centered(geo, planes);
}
// how big a shape is drawn, so every cut fills about the same space
function shapeScale(S, d){
  const s = d.geo.boundingBox.getSize(V(0, 0, 0));
  return S.svg ? Math.min(5.2 / s.x, 3 / s.y) : S.text ? Math.min(5.2 / s.x, 2.6 / s.y) : S.round ? 2.9 / s.y : 3.4 / Math.max(s.y, Math.max(s.x, s.z) * 1.35);
}

export {cutData, loadClassic, shapeScale};
