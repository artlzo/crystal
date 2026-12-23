import * as THREE from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// ---------- clean stills: the same view drawn several times, each shifted by a fraction of a pixel, then
// averaged. The average is taken after tone mapping, so even the edges of very bright highlights,
// reflections and lines inside glass come out smooth, which multisampling alone can't do.
const N = 8;
const SHIFTS = [[1, -3], [-1, 3], [5, 1], [-3, -5], [-5, 5], [-7, -1], [3, 7], [7, -7]].map(p => p.map(v => v / 16));   // spread evenly over a pixel
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = blend => new FullScreenQuad(new THREE.ShaderMaterial({uniforms:{t:{value:null}, k:{value:1}}, vertexShader:VERT,
  fragmentShader:'uniform sampler2D t; uniform float k; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv) * k; }',
  depthTest:false, depthWrite:false, transparent:true, ...blend}));
function createStill(renderer, camera, composer){
  const add = quad({blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor}), out = quad({blending:THREE.NoBlending});
  const size = new THREE.Vector2(), sum = new THREE.WebGLRenderTarget(1, 1, {type:THREE.HalfFloatType, depthBuffer:false});
  let n = 0;

  function addSample(){
    renderer.getDrawingBufferSize(size);
    if (sum.width !== size.x || sum.height !== size.y) { sum.setSize(size.x, size.y); n = 0; }
    // shift the picture by part of a pixel, on top of any shift the view already has
    const e = camera.projectionMatrix.elements, x = e[8], y = e[9];
    e[8] += SHIFTS[n][0] * 2 / size.x; e[9] += SHIFTS[n][1] * 2 / size.y;
    composer.renderToScreen = false;
    try { composer.render(0); } finally { composer.renderToScreen = true; e[8] = x; e[9] = y; }
    const auto = renderer.autoClear; renderer.autoClear = false;
    renderer.setRenderTarget(sum);
    add.material.uniforms.t.value = composer.readBuffer.texture; add.material.uniforms.k.value = 1 / N;
    add.material.blending = n ? THREE.CustomBlending : THREE.NoBlending;   // the first one replaces the last still
    add.render(renderer);
    renderer.autoClear = auto;
    renderer.setRenderTarget(null);
    n++;
  }
  function present(){ out.material.uniforms.t.value = sum.texture; renderer.setRenderTarget(null); out.render(renderer); }
  // all at once, onto the canvas: for exports
  function renderStill(){ n = 0; while (n < N) addSample(); present(); }
  // one sample a frame, shown when the last is in: for the moment the view comes to rest. step() is false once it's done
  const refine = {
    reset(){ n = 0; },
    step(){ if (n >= N) return false; addSample(); if (n === N) present(); return n < N; },
  };
  const dispose = () => { sum.dispose(); for (const q of [add, out]) { q.material.dispose(); q.dispose(); } };
  return {dispose, refine, renderStill};
}

export {createStill};
