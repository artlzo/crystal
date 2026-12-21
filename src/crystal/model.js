import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {later, page, state} from '../core/state.js';
import {$} from '../core/util.js';
import {PLANES} from '../core/uniforms.js';
import {MATERIALS, slug} from '../materials/library.js';
import {scene} from '../core/renderer.js';
import {fromHash, show} from '../core/library-ui.js';
import {warmUp} from '../core/loop.js';
import {SHAPES, V} from './shapes.js';
import {centered, setShape} from './text.js';

page.fileName = () => `crystal-${slug(state.shape)}-${slug(state.current)}`;
page.paint = mat => { state.mesh.material = mat; };
page.shadowBox = () => [state.mesh.geometry.boundingBox, state.mesh.matrixWorld];

const GLB_URL = new URL('./crystal.glb', import.meta.url).href;   // the crystal modelled in Blender
new GLTFLoader().load(GLB_URL, gltf => {
  let g;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (o.isMesh) g = o; });
  // bake the Blender node's turn and offset into the mesh, and move its faces along with it
  const M = g.matrixWorld, R3 = new THREE.Matrix3().setFromMatrix4(M);
  const geo = g.geometry.clone().applyMatrix4(M);
  const planes = PLANES.map(([x, y, z, d]) => {
    const n = V(x, y, z).applyMatrix3(R3).normalize(), on = V(x, y, z).multiplyScalar(d).applyMatrix4(M);
    return [n.x, n.y, n.z, n.dot(on)];
  });
  SHAPES[0].data = centered(geo, planes);
  state.wrap = new THREE.Group(); scene.add(state.wrap);
  state.mesh = new THREE.Mesh(); state.wrap.add(state.mesh);
  setShape(SHAPES[0]);
  $('load').remove();
  show(fromHash() || MATERIALS[14]);
  setTimeout(warmUp, 1500);
}, undefined, () => { $('load').textContent = 'The crystal model could not load.'; });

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

Object.assign(later, {facetUVs});   // used by parts that load earlier
