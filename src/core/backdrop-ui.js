import * as THREE from 'three';
import {state} from './state.js';
import {$, wake} from './util.js';
import {BGU} from './uniforms.js';
import {scene, stage} from './renderer.js';
import {BACKDROPS, BGP, bgRT, buildStudio, paintBackdrop, sizeBackdrop} from './backdrop.js';
import {bloom} from './post.js';
import {colorRow, onColor, showColor} from './rows.js';
import {BURST, transition} from './transition.js';

let studioTimer;
$('bgtools').innerHTML = colorRow({label:'Color', aria:'Background color'});
const showLight = B => { stage.dataset.aaTheme = B.light ? 'light' : 'dark'; };   // the text on the stage reads on either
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
  showLight(B);
  $('bgs').value = BACKDROPS.indexOf(B);
  $('bgtools').hidden = $('bgshuffle').hidden = !B.id;
  if (B.id) showColor($('bgtools'), B.color);
}
$('bgs').innerHTML = BACKDROPS.map((x, i) => `<option value="${i}">${x.name}</option>`).join('');
$('bgs').addEventListener('change', e => { const B = BACKDROPS[+e.target.value];
  if (B !== state.backdrop) transition(BURST, () => setBackdrop(B)); });
onColor($('bgtools'), hex => {
  state.backdrop.color = hex;
  BGP.uColor.value.set(state.backdrop.color);
  clearTimeout(studioTimer);                      // relight the studio once the color settles
  studioTimer = setTimeout(() => { buildStudio(state.backdrop); showLight(state.backdrop); }, 160);
});
$('bgshuffle').addEventListener('click', () => {
  BGP.uSeed.value = Math.random() * 40;
  clearTimeout(studioTimer); studioTimer = setTimeout(() => buildStudio(state.backdrop), 60);
});
setBackdrop(BACKDROPS[0]);

export {setBackdrop};
