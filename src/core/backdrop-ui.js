import * as THREE from 'three';
import {state} from './state.js';
import {$, wake} from './util.js';
import {BGU} from './uniforms.js';
import {scene, stage} from './renderer.js';
import {BACKDROPS, BGP, bgRT, buildStudio, paintBackdrop, sizeBackdrop} from './backdrop.js';
import {bloom} from './post.js';
import {BURST, transition} from './transition.js';

let studioTimer;
function setBackdrop(B){
  wake();
  state.backdrop = B; BGU.uBg.value = B.id;
  if (B.id) {
    BGP.uColor.value.set(B.color); BGP.uShadow.value = B.shadow;
    sizeBackdrop(); paintBackdrop();
  }
  scene.background = B.id ? bgRT.texture : new THREE.Color(0);
  buildStudio(B);
  bloom.strength = B.bloom[0]; bloom.threshold = B.bloom[1];
  stage.classList.toggle('light', !!B.light);
  $('bgs').value = BACKDROPS.indexOf(B); $('bgsv').textContent = B.name;
  $('bgtools').hidden = $('bgshuffle').hidden = !B.id;
  if (B.id) { $('bgcolor').value = B.color; $('bghex').textContent = B.color.toUpperCase(); }
}
$('bgs').innerHTML = BACKDROPS.map((x, i) => `<option value="${i}">${x.name}</option>`).join('');
$('bgs').addEventListener('change', e => { const B = BACKDROPS[+e.target.value]; $('bgsv').textContent = B.name;
  if (B !== state.backdrop) transition(BURST, () => setBackdrop(B)); });
$('bgcolor').addEventListener('input', e => {
  state.backdrop.color = e.target.value; $('bghex').textContent = e.target.value.toUpperCase();
  BGP.uColor.value.set(state.backdrop.color);
  clearTimeout(studioTimer);                      // relight the studio once the color settles
  studioTimer = setTimeout(() => { buildStudio(state.backdrop); stage.classList.toggle('light', !!state.backdrop.light); }, 160);
});
$('bgshuffle').addEventListener('click', () => {
  BGP.uSeed.value = Math.random() * 40;
  clearTimeout(studioTimer); studioTimer = setTimeout(() => buildStudio(state.backdrop), 60);
});
setBackdrop(BACKDROPS[0]);
