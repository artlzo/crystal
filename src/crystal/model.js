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
import {openPiece} from '../core/open-piece.js';
import {TEXT_FONTS, setShape, showText} from './text.js';

page.fileName = () => `crystal-${slug(state.shape)}-${slug(state.current)}`;
page.paint = mat => { state.mesh.material = mat; };
page.shadowBox = () => [state.mesh.geometry.boundingBox, state.mesh.matrixWorld];

// a piece from the gallery: its cut or its letters
function takePiece({shape = 'classic', text, letters:{font, depth, rounding, spacing} = {}}){
  if (!text) { setShape(SHAPES.find(S => slug(S) === shape)); return; }
  showText({str:text, ...(font && {font:TEXT_FONTS.findIndex(f => slug(f) === font)}), ...(depth && {depth}),
    ...(rounding != null && {bevel:rounding * .14}), ...(spacing != null && {track:spacing})});
}

loadClassic(PLANES).then(data => {
  SHAPES[0].data = data;
  state.wrap = new THREE.Group(); scene.add(state.wrap);
  state.mesh = new THREE.Mesh(); state.wrap.add(state.mesh);
  setShape(SHAPES[0]);
  $('load').remove();
  if (!openPiece(takePiece)) show(fromHash() || MATERIALS[14]);
  setTimeout(warmUp, 1500);
}).catch(err => { console.error(err); const el = $('load'); if (el) el.textContent = 'The crystal model could not load.'; });
