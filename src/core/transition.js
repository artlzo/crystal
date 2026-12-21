import * as THREE from 'three';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {page, state} from './state.js';
import {renderer} from './renderer.js';
import {composer} from './post.js';

// ---------- dissolve transitions: freeze the last frame, then dissolve it into the live one.
// Only one scene renders, so a switch costs nothing extra. Patterns: 0 noise, 1 crackle, 2 frost, 3 sweep.
let snapTex = new THREE.FramebufferTexture(1, 1);
const dissolve = new ShaderPass({
  uniforms:{tDiffuse:{value:null}, tOld:{value:snapTex}, uP:{value:0}, uKind:{value:0}, uAspect:{value:1}, uSeed:{value:0}, uC:{value:new THREE.Vector2(.5, .5)}},
  vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader:`uniform sampler2D tDiffuse, tOld; uniform float uP, uKind, uAspect, uSeed; uniform vec2 uC; varying vec2 vUv;
    vec2 h22(vec2 p){ vec3 a = fract(vec3(p.xyx) * vec3(.1031, .103, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h22(i).x, h22(i + vec2(1, 0)).x, f.x), mix(h22(i + vec2(0, 1)).x, h22(i + 1.).x, f.x), f.y); }
    float fbm(vec2 p){ return vn(p) * .5 + vn(p * 2.1 + 3.) * .3 + vn(p * 4.3 + 7.) * .2; }
    void main(){
      vec2 q = (vUv - uC) * vec2(uAspect, 1.);   // centered on the object, wherever it sits on screen
      float m, crack = 0.;
      if (uKind < .5) m = smoothstep(.2, .8, fbm(q * 3.2 + uSeed));                    // noise dissolve
      else if (uKind < 1.5) {                                                         // crackle: shards flip one by one
        vec2 g = q * 5. + uSeed, i = floor(g), f = fract(g); float d1 = 9., d2 = 9.; vec2 id = vec2(0.);
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
          vec2 o = vec2(x, y), r = o + h22(i + o) - f; float d = dot(r, r);
          if (d < d1) { d2 = d1; d1 = d; id = i + o; } else if (d < d2) d2 = d;
        }
        crack = 1. - smoothstep(0., .035, sqrt(d2) - sqrt(d1));     // thin lines between the shards
        m = h22(id + 7.).x * .55 + length((id - uSeed) / 5. / vec2(uAspect, 1.)) * .45 / 1.;
      }
      else if (uKind < 2.5) m = length(q) * 1.15 + (fbm(q * 6. + uSeed) - .5) * .35;   // frost: grows out from the crystal
      else m = (q.x / uAspect + .5) * .7 + (.5 - q.y) * .3 + (fbm(q * 5. + uSeed) - .5) * .18;   // sweep
      m = clamp(m, 0., 1.);
      float w = .05, t = uP * (1. + 2. * w) - w;
      float a = smoothstep(m - w, m + w, t);
      vec4 now = texture2D(tDiffuse, vUv), old = texture2D(tOld, vUv);
      vec4 c = mix(old, now, a);
      float edge = uKind > .5 && uKind < 1.5 ? crack * exp(-pow((t - m) / .18, 2.)) * 1.2
                 : exp(-pow((t - m) / (w * .6), 2.)) * sin(3.1416 * uP);
      vec3 tint = mix(vec3(1.), .5 + .5 * cos(6.2832 * (m * 1.5 + vec3(0., .33, .67))), .45);
      gl_FragColor = vec4(c.rgb + tint * edge * .11 * c.a, c.a);   // see-through stays see-through
    }`});
dissolve.enabled = false;
composer.addPass(dissolve);
// ---------- animation settings (Motion section). Saved between visits.
const MOTION_DEF = {rpm:4, float:0, fade:0.9, every:5};
const motion = Object.assign({}, MOTION_DEF, (() => { try { return JSON.parse(localStorage.getItem('motion')) || {}; } catch { return {}; } })());
const saveMotion = () => { try { localStorage.setItem('motion', JSON.stringify(motion)); } catch {} };
const dissolveS = () => /slow/.test(location.search) ? 8 : motion.fade;   // ?slow plays it in slow motion
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let pendingSwitch = null, dissolveStart = 0; state.liveOld = null;
const paintAll = mat => page.paint(mat);
const BURST = 2;   // the one transition used everywhere: the new look bursts out from the middle
// old: the material being replaced. While it fades out it keeps rendering live, so a spin never pauses.
function transition(kind, fn, old = null){
  if (!state.mesh || calm.matches) { fn(); return; }
  if (pendingSwitch) pendingSwitch.fn();            // two clicks in one frame: apply the first right away
  pendingSwitch = {kind, fn, old};
}
const bufSize = new THREE.Vector2();
function sizeSnap(){                                // the saved frame always matches the screen
  renderer.getDrawingBufferSize(bufSize);
  if (snapTex.image.width !== bufSize.x || snapTex.image.height !== bufSize.y) {
    snapTex.dispose(); snapTex = new THREE.FramebufferTexture(bufSize.x, bufSize.y);
    dissolve.uniforms.tOld.value = snapTex;
  }
}
function startPendingSwitch(t){
  sizeSnap();
  renderer.setRenderTarget(null);
  renderer.copyFramebufferToTexture(snapTex);       // what's on screen right now, mid-dissolve included
  const p = pendingSwitch; pendingSwitch = null;
  p.fn();
  state.liveOld = p.old && p.old !== state.current?.mat ? p.old : null;
  dissolve.uniforms.uKind.value = p.kind; dissolve.uniforms.uSeed.value = Math.random() * 50;
  dissolve.uniforms.uAspect.value = bufSize.x / bufSize.y; dissolve.uniforms.uP.value = 0;
  dissolve.enabled = true; dissolveStart = t;
}

export {BURST, MOTION_DEF, calm, dissolve, dissolveS, dissolveStart, motion, paintAll, pendingSwitch, saveMotion, sizeSnap, snapTex, startPendingSwitch, transition};
