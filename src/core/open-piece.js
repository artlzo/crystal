// "Open in editor" in the gallery: ?piece=its-id sets the page up as that piece, the way Copy code would write it back.
// Handles the props the pieces use; one that needs another prop has to be read here too.
import {page, state} from './state.js';
import {$, wake} from './util.js';
import {PIECES} from '../gallery/pieces.js';
import {MATERIALS, slug} from '../materials/library.js';
import {BACKDROPS, BGP} from './backdrop.js';
import {setBackdrop} from './backdrop-ui.js';
import {setFx} from './effects.js';
import {FX} from './looks.js';
import {camLens, setLight} from './lighting.js';
import {showMotion} from './motion-ui.js';
import {HOME, goal, view} from './turntable.js';
import {show} from './library-ui.js';

const LIGHTS = {intensity:'uLight', softness:'uSoft', rim:'uRim', fill:'uFill'};
const piece = PIECES.find(p => p.id === new URLSearchParams(location.search).get('piece'));
// what the page starts with, or nothing. take(props) puts the page's own part up: the shape, the letters or the device
function openPiece(take){
  if (!piece || (piece.name === 'Device') !== (page.kind === 'devices')) return false;
  const P = piece.props, seed = typeof P.seed === 'object' ? P.seed : {};
  take(P, seed);
  const m = MATERIALS.find(m => slug(m) === P.material);
  show(m);
  // every visit gives patterns a place of their own; the pieces have the components' first one
  if (m.mat.userData.u) m.mat.userData.u.uSeed.value = seed.pattern ?? 7.3;
  for (const [label, v] of Object.entries(P.settings || {})) m.controls.find(c => c.label === label).set(m.mat, v);
  m.swatchUrl = null; show(m);                      // the sliders and the swatch, as they are now

  const B = BACKDROPS.find(B => slug(B) === P.background);
  if (P.backgroundColor) B.color = P.backgroundColor;
  BGP.uSeed.value = seed.background ?? 3.7;
  setBackdrop(B);
  const effects = {};
  for (const [t, v] of Object.entries(P.effects || {})) effects[t] = typeof v === 'number' ? {[FX[t].params[0].k]:v} : {};
  setFx(P.look || 'vivid', effects);
  for (const [k, v] of Object.entries(P.light || {})) setLight(LIGHTS[k], v);
  if (P.lens) camLens.set(P.lens);

  const zoom = P.text ? 1 : P.zoom || 1;             // the components fit words to the frame's width, the editor doesn't: show them whole
  Object.assign(goal, {yaw:P.yaw ?? HOME.yaw, pitch:P.pitch ?? HOME.pitch, dist:HOME.dist / zoom}); Object.assign(view, goal);
  showMotion({spin:!!P.spin, rpm:P.spin || 0, float:P.float || 0});
  wake();
  return true;
}

export {openPiece};
