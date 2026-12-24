import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {Pass, FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

// ---------- post: bloom glow
// The 3D scene is drawn once with 4x multisampling (smooth edges), then handed to the effects as a
// plain image. The effects (glow, grade, grain, transitions) work on flat images, so they run without
// multisampling: drawing every one of them at 4 samples a pixel was most of the frame time.
class ScenePass extends Pass {
  constructor(scene, camera){
    super();
    this.scene = scene; this.camera = camera;
    this.needsSwap = false;
    this.msaa = new THREE.WebGLRenderTarget(1, 1, {type:THREE.HalfFloatType, samples:4});
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({uniforms:{t:{value:this.msaa.texture}},
      vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader:'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }',
      depthTest:false, depthWrite:false, blending:THREE.NoBlending}));
  }
  setSize(w, h){ this.msaa.setSize(w, h); }
  dispose(){ this.msaa.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
  render(renderer, writeBuffer, readBuffer){
    renderer.setRenderTarget(this.msaa); renderer.clear(); renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(readBuffer); this.quad.render(renderer);
  }
}
const noiseTexture = () => {
  const n = 256, d = new Uint8Array(n * n * 4); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 256;
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true; return t; };
function createPost(renderer, scene, camera){
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, {type:THREE.HalfFloatType}));
  const scenePass = new ScenePass(scene, camera);
  composer.addPass(scenePass);
  // at full Retina sharpness the screen's own pixels already smooth the edges; multisample only below that
  function setSamples(want = renderer.getPixelRatio() >= 1.9 ? 0 : 4){
    if (scenePass.msaa.samples !== want) { scenePass.msaa.dispose(); scenePass.msaa.samples = want; } }
  setSamples();
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.45, 0.85);
  { const ss = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => ss(Math.max(2, w / 2 | 0), Math.max(2, h / 2 | 0)); }
  // uCap: the brightest a pixel counts as. Glass letters have edges of a few very bright pixels each, which glow as blocks without one
  const cap = bloom.materialHighPassFilter.uniforms.uCap = {value:64};
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('void main()', 'uniform float uCap;\n\t\tvoid main()')
    .replace(/(vec4 texel = [^;]+;)/, '$1 texel.rgb = min( texel.rgb, uCap );');
  composer.addPass(bloom);
  const grain = new ShaderPass({
    uniforms:{tDiffuse:{value:null}, tScene:{value:null}, uT:{value:0}, uAmt:{value:0}, uVig:{value:0}, uVigIn:{value:.35}, uSize:{value:1.2}, uNoise:{value:0}, uPR:{value:1},
      uGrade:{value:/flat/.test(location.search) ? 0 : 1}, uCurve:{value:0}, uFade:{value:0}, uSplit:{value:0}, uMono:{value:0},
      uExp:{value:0}, uBri:{value:0}, uCon:{value:0}, uSat:{value:0}, uHue:{value:0}, uTemp:{value:0}, uTint:{value:0},
      uCA:{value:0}, uSharp:{value:0}, uTexel:{value:new THREE.Vector2(1e-3, 1e-3)},
      uDuo:{value:0}, uDuoA:{value:new THREE.Vector3()}, uDuoB:{value:new THREE.Vector3(1, 1, 1)}, uLeak:{value:0}, uLeakHue:{value:.06},
      uCut:{value:0}, uNT:{value:noiseTexture()}, toneMappingExposure:{value:1.1}},
    vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:`#include <tonemapping_pars_fragment>
      uniform sampler2D tDiffuse, tScene, uNT; uniform float uT, uAmt, uVig, uVigIn, uGrade, uSize, uNoise, uPR; varying vec2 vUv;
      uniform float uCurve, uFade, uSplit, uMono, uExp, uBri, uCon, uSat, uHue, uTemp, uTint, uCA, uSharp, uDuo, uLeak, uLeakHue;
      uniform vec2 uTexel; uniform vec3 uDuoA, uDuoB; uniform float uCut;
      // the scene arrives in light units: tone map it (AgX) and encode for the screen right here, in the same pass
      // a device's screen is marked with alpha 2: it skips the tone mapping, so a screenshot keeps its own colors
      float screenAt(vec2 uv){ return clamp(texture2D(tScene, uv).a - 1., 0., 1.); }
      vec4 tx(vec2 uv){ vec4 c = texture2D(tDiffuse, uv); c.rgb = mix(AgXToneMapping(c.rgb), clamp(c.rgb, 0., 1.), screenAt(uv));
        c.a = min(c.a, 1.); return sRGBTransferOETF(c); }
      // cut out (uCut): no background, for a crystal that floats on someone's page. Edge pixels are part crystal, part
      // nothing, so the crystal's own color is worked out first and the edge thinned after; otherwise bright edges go jagged.
      vec3 cutGlow(vec2 uv){ return max(texture2D(tDiffuse, uv).rgb - texture2D(tScene, uv).rgb, 0.); }
      vec4 cutBody(vec2 uv){ vec4 s = texture2D(tScene, uv); vec3 c = s.rgb / clamp(s.a, .001, 1.) + cutGlow(uv);
        return sRGBTransferOETF(vec4(mix(AgXToneMapping(c), clamp(c, 0., 1.), screenAt(uv)), 1.)); }
      // a pixel near this one. Beside a cut-out object there is nothing to pick up, so it stays with this one's color
      vec3 near(vec2 uv, vec3 own){ return uCut > 0. ? mix(own, cutBody(uv).rgb, smoothstep(0., .5, texture2D(tScene, uv).a)) : tx(uv).rgb; }
      vec3 hue3(float h){ return clamp(abs(fract(h + vec3(0., 2., 1.) / 3.) * 6. - 3.) - 1., 0., 1.); }
      vec3 hueRot(vec3 c, float a){ const vec3 k = vec3(.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca); }
      float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      void main(){
        vec4 c = uCut > 0. ? cutBody(vUv) : tx(vUv); float scr = screenAt(vUv);
        // chromatic aberration: red and blue drift apart toward the edges
        if (uCA > 0.) { vec2 d = (vUv - .5) * uCA * .014; c.r = near(vUv + d, c.rgb).r; c.b = near(vUv - d, c.rgb).b; }
        // sharpen: push each pixel away from the average of its neighbours
        if (uSharp > 0.) {
          vec3 n = near(vUv + vec2(uTexel.x, 0.), c.rgb) + near(vUv - vec2(uTexel.x, 0.), c.rgb)
                 + near(vUv + vec2(0., uTexel.y), c.rgb) + near(vUv - vec2(0., uTexel.y), c.rgb);
          c.rgb = max(c.rgb + (c.rgb - n * .25) * uSharp * 1.6, 0.);
        }
        vec3 c0 = c.rgb;
        // color grade: vibrance (muted colors gain the most, already-strong ones barely move) + a soft S-curve
        float l = dot(c.rgb, vec3(.2126, .7152, .0722));
        float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        vec3 g = mix(vec3(l), c.rgb, 1.16 + .45 * (1. - sat));
        g = clamp(g, 0., 1.);
        g = mix(g, g * g * (3. - 2. * g), .22);
        c.rgb = mix(c.rgb, g, uGrade * 1.4 * (1. - scr));   // 1.4: the strength the looks were tuned at
        // look: extra curve, split toning (warm highlights / cool shadows, or the reverse), black and white
        c.rgb = clamp(c.rgb, 0., 1.);
        c.rgb = mix(c.rgb, c.rgb * c.rgb * (3. - 2. * c.rgb), uCurve);
        float lk = dot(c.rgb, vec3(.2126, .7152, .0722));
        c.rgb += uSplit * mix(vec3(-.035, -.005, .045), vec3(.06, .018, -.045), smoothstep(.1, .9, lk));
        c.rgb = mix(c.rgb, vec3(lk), uMono);
        // adjustments
        c.rgb *= exp2(uExp);
        c.rgb = (c.rgb - .5) * (1. + uCon) + .5 + uBri * .22;
        if (uHue != 0.) c.rgb = hueRot(c.rgb, uHue);
        c.rgb = mix(vec3(dot(c.rgb, vec3(.2126, .7152, .0722))), c.rgb, 1. + uSat);
        c.rgb *= vec3(1. + uTemp * .13 + uTint * .04, 1. - uTint * .09, 1. - uTemp * .13 + uTint * .04);
        c.rgb = uFade + clamp(c.rgb, 0., 1.) * (1. - uFade * 1.35);              // faded film: lifted blacks, softer whites
        // duotone: map the picture's brightness onto two colors
        float ld = clamp(dot(c.rgb, vec3(.2126, .7152, .0722)), 0., 1.);
        c.rgb = mix(c.rgb, mix(uDuoA, uDuoB, smoothstep(0., 1., ld)), uDuo);
        c.rgb = mix(c0, c.rgb, c.a);                                             // keep see-through pixels clean in transparent exports
        // light leak: warm glows bleeding in from two corners, drifting slowly
        vec2 q1 = (vUv - vec2(1.02 + .04 * sin(uT * .23), .95)) * vec2(1.5, 1.), q2 = (vUv - vec2(-.05, .08 + .05 * sin(uT * .17 + 2.))) * vec2(1.6, 1.);
        vec3 lc = hue3(uLeakHue) * exp(-dot(q1, q1) * 3.2) + hue3(uLeakHue + .08) * exp(-dot(q2, q2) * 5.) * .7;
        c.rgb = 1. - (1. - c.rgb) * (1. - lc * uLeak * c.a);
        c.rgb *= 1. - uVig * smoothstep(uVigIn, uVigIn + .7, length((vUv - .5) * vec2(1.2, 1.)));
        // film grain, measured in screen points so it looks the same at any sharpness or export size:
        // soft clumps, strongest in the mid-tones, a touch of color. It re-rolls 18 times a second.
        vec2 px = gl_FragCoord.xy / uPR, gp = px / uSize + floor(uT * 18.) * 37.;
        vec4 n1 = texture2D(uNT, gp / 256.), n2 = texture2D(uNT, (gp * 1.83 + 11.) / 256.);   // noise from a tiling texture: 2 reads instead of 20 hashes
        float gm = n1.r + n2.g - 1.;
        vec3 gc = vec3(n1.b, n2.a, n1.a * .5 + n2.b * .5) - .5;
        vec3 gr = mix(vec3(gm), gm * .6 + gc * 1.2, .28);
        float L = clamp(dot(c.rgb, vec3(.2126, .7152, .0722)), 0., 1.);
        // noise: a still, coarser mottle, like printed paper
        float nz = texture2D(uNT, px / 870.4).g * .55 + texture2D(uNT, (px / 1.4 + 5.) / 256.).r * .45 - .5;
        c.rgb += (gr * uAmt * (.3 + 2.8 * L * (1. - L)) + nz * uNoise * (.35 + .9 * L)) * c.a * (1. - .65 * scr);   // lighter on a screen, so small text stays clean
        c.rgb += (n1.g - .5) / 255. * c.a;                                       // breaks up banding in soft gradients
        gl_FragColor = c;
        if (uCut > 0.) {                                                         // the glow spills onto the page as light, fading before the box ends
          float a = clamp(texture2D(tScene, vUv).a, 0., 1.);
          vec3 g = sRGBTransferOETF(vec4(max(AgXToneMapping(cutGlow(vUv)) - AgXToneMapping(vec3(0.)), 0.), 1.)).rgb;
          float b = 1. - smoothstep(.65, 1., length(vUv * 2. - 1.)); g = mix(g, g * g * (3. - 2. * g), .3) * b;
          float m = max(g.r, max(g.g, g.b)); g *= smoothstep(0., .3, m);          // no faint haze reaching far out
          gl_FragColor = vec4(c.rgb * a + g * (1. - a), a + (uCut > 1. ? m * smoothstep(0., .3, m) * (1. - a) : 0.));   // on a page it adds light (1); a picture file can only cover (2)
        }
      }`});
  grain.material.toneMapped = false;   // it does its own
  grain.uniforms.tScene.value = scenePass.msaa.texture;   // set here: a ShaderPass copies the uniforms it's given
  composer.addPass(grain);
  const dispose = () => { for (const p of [scenePass, bloom, grain]) p.dispose(); grain.uniforms.uNT.value.dispose(); composer.dispose(); };
  return {bloom, cap, composer, dispose, grain, setSamples};
}

export {createPost};
