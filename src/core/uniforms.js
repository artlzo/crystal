import * as THREE from 'three';
import {page, state} from './state.js';

// ---------- the crystal's flat faces (n.x, n.y, n.z, d), exported from Blender
const PLANES = page.planes;   // each page brings its own (the devices page has none)
const MAXP = 128;
state.activePlanes = PLANES;   // the faces of whichever shape is showing
state.activeRound = {kind:0, r:1, tilt:0};   // 0 flat-faced, 1 sphere, 2 faceted sphere
// letters: a map of how far each point is from the letters' outline, so the glass engine can trace light through them
const TEXTU = {uSdf:{value:null}, uSdfBox:{value:new THREE.Vector4(1, 0, 1, 0)}, uSdfZ:{value:new THREE.Vector2(.25, .05)}};
// morphing: each shape's distance from its middle in every direction (red: from, green: to), and how far along
// (the glass engine traces light through both cuts' faces, stored in a little table, and blends the two)
const MORPHU = {uMorphPl:{value:null}, uMorph:{value:new THREE.Vector4(0, 0, 1, 0)},
  uMorphK:{value:new THREE.Vector4()}, uMorphR:{value:new THREE.Vector2(1, 1)}};
state.activeSpan = [0, 1];   // the shape's middle height and half height (soap drains top to bottom)
// the background, shared by the backdrop, the glass engine and the studio
const BGU = {uBg:{value:0}, uRes:{value:new THREE.Vector2(1, 1)}, uBgTex:{value:null}};
// the light rig, shared by every glass material and mirrored in the studio for solid ones
const LIGHTU = {uLightRot:{value:new THREE.Matrix3()}, uLight:{value:1}, uRim:{value:1}, uFill:{value:0}, uSoft:{value:.12}};

export {BGU, LIGHTU, MAXP, MORPHU, PLANES, TEXTU};
