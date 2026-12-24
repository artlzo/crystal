import {page, state} from './state.js';
import {BGU, LIGHTU} from './uniforms.js';
import {renderer, scene} from './renderer.js';
import {createStudio} from './studio.js';
import {BACKDROPS, createBackdrop} from './backdrops.js';

// the app's own background, and the studio that picks up its color
state.backdrop = BACKDROPS[0];
const {BGP, average, bgRT, paint, shade, size} = createBackdrop(renderer, BGU);
const sizeBackdrop = () => size(state.backdrop), paintBackdrop = () => paint();
const relight = createStudio(renderer, {kind:page.kind, lights:LIGHTU, backMap:bgRT.texture});
function buildStudio(B){
  const avg = B.id ? average() : null;
  B.light = !!avg && (0.2126 * avg.r + 0.7152 * avg.g + 0.0722 * avg.b) > 0.22;
  scene.environment = relight(avg);
}
buildStudio(state.backdrop);

export {BACKDROPS, BGP, bgRT, buildStudio, paintBackdrop, shade, sizeBackdrop};
