import * as THREE from 'three';
import {page, state} from '../core/state.js';
import {$} from '../core/util.js';
import {PLANES} from '../core/uniforms.js';
import {MATERIALS, slug} from '../materials/library.js';
import {scene} from '../core/renderer.js';
import {fromHash, show} from '../core/library-ui.js';
import {warmUp} from '../core/loop.js';
import {SHAPES} from './shapes.js';
import {loadClassic} from './build.js';
import {setShape} from './text.js';

page.fileName = () => `crystal-${slug(state.shape)}-${slug(state.current)}`;
page.paint = mat => { state.mesh.material = mat; };
page.shadowBox = () => [state.mesh.geometry.boundingBox, state.mesh.matrixWorld];

loadClassic(PLANES).then(data => {
  SHAPES[0].data = data;
  state.wrap = new THREE.Group(); scene.add(state.wrap);
  state.mesh = new THREE.Mesh(); state.wrap.add(state.mesh);
  // ?shape=shard: the front page's Edit links
  const asked = new URLSearchParams(location.search).get('shape');
  setShape(SHAPES.find(S => !S.text && slug(S) === asked) || SHAPES[0]);
  $('load').remove();
  show(fromHash() || MATERIALS[14]);
  setTimeout(warmUp, 1500);
}).catch(err => { console.error(err); const el = $('load'); if (el) el.textContent = 'The crystal model could not load.'; });
