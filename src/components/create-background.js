// One of the living backgrounds on its own, filling any element.
//   const b = createBackground(el, {name:'mesh-gradient', color:'#ff5c9d'});
import * as THREE from 'three';
import {BACKGROUND_NAMES, DEFAULTS as SHARED, createViewer, takeProps} from './viewer.js';

const DEFAULTS = {
  name:'mesh-gradient',   // a name from BACKGROUND_NAMES
  color:null,             // like '#5cc6e8'; each has its own to start with
  seed:1,                 // another arrangement
  look:'raw', effects:{}, // as for <Crystal>
  onReady:null,
};
function createBackground(host, first = {}){
  const given = {...DEFAULTS}, P = {...SHARED, yaw:0, drag:false, glow:false};
  const away = new THREE.Box3(new THREE.Vector3(1e3, 1e3, 0), new THREE.Vector3(1e3, 1e3, 0)), still = new THREE.Matrix4();   // nothing on it, so no shadow
  const {api, apply, isDead} = createViewer(host, P, {kind:'crystal', ready:() => true, shadow:() => [away, still]});
  api.update = (next = {}) => {
    if (isDead()) return;
    takeProps(given, next, DEFAULTS);
    const {name, color, seed, look, effects, onReady} = given;
    Object.assign(P, {background:name, backgroundColor:color, seed, look, effects, onReady}); apply();
  };
  api.update(first);
  return api;
}

export {BACKGROUND_NAMES, createBackground};
