import * as THREE from 'three';
import {page, state} from '../core/state.js';
import {wake} from '../core/util.js';
import {GLASS_FRAG, glassMaterial} from './glass.js';

// ---------- see-through plastic: light goes in, crosses the body once and comes out tinted by the color.
// No inner bounces, so none of glass's sparkle; Frost blurs what you see through it and fills the body with soft glow.
const PLASTIC_FRAG = GLASS_FRAG.slice(0, GLASS_FRAG.indexOf('void main(){')) + `
uniform vec3 uTint;
uniform float uClear, uFrost, uMatte, uCoat, uVelvet;
void main(){
  vec3 p = vP;
  vec3 v = normalize(p - uCam);
  vec3 n = uShape == 4 ? normalize(vN) : uShape == 3 ? textN(p) : uShape > 0 ? roundN(p) : normalize(cross(dFdx(p), dFdy(p)));
  if (dot(n, v) > 0.) n = -n;
  float cosv = clamp(dot(n, -v), 0., 1.);
  float F = fres(cosv, .045);
  gR = .03 + uMatte * 1.2;                              // matte: the shine spreads into a broad, soft sheen
  vec3 skin = F * env(reflect(v, n)) * (.3 + .7 * uCoat) * (1. - .45 * uMatte);
  gR = .95;
  vec3 soft = env(n);                                   // light falling on the surface, very blurred
  vec3 solid = uTint * (soft * .45 + .05);
  // through the body: light bends in, bounces off the inside faces (that's what shows the shape's back)
  // and leaves tinted by the color; Frost blurs everything inside, so it glows instead of sparkling
  vec3 absorb = -log(max(uTint, vec3(.004)));
  vec3 d = refract(v, n, 1. / 1.49), o = p, acc = vec3(0.);
  float thr = 1., path = 0.;
  gR = .02 + max(uFrost * .8, uMatte * .75);
  for (int b = 0; b < 4; b++){
    vec3 nk;
    float t = exitT(o + d * 1e-4, d, nk);
    o += d * t; path += t;
    float ci = dot(d, nk), s2 = 2.22 * (1. - ci * ci);
    if (s2 < 1.){ float Fx = fres(sqrt(1. - s2), .045); acc += thr * (1. - Fx) * env(refract(d, -nk, 1.49)) * exp(-absorb * path * .17); thr *= Fx; }
    d = reflect(d, -nk);
    if (thr < .02) break;
  }
  vec3 glow = mix(uTint, vec3(.8), .3) * (.05 + .3 * uFrost) * (1. - exp(-path * .5)) * (.55 + .45 * uLight);
  vec3 clear = acc * 1.25 + glow;
  // a matte skin scatters what's inside into a soft glow (like a frosted phone case), thicker parts deeper in color
  vec3 scatter = uTint * (soft * .55 + .12) * (.55 + .45 * (1. - exp(-path * .7))) + glow;
  clear = mix(clear, scatter, smoothstep(.1, 1., uMatte) * .85);
  vec3 col = skin + (1. - F) * mix(solid, clear, uClear);
  col += uVelvet * .35 * pow(1. - cosv, 3.) * soft;     // soft touch: a pale haze at the edges
  col = min(max(col, vec3(0.)), vec3(64.));
  gl_FragColor = vec4(col, 1.);
}`;
function clearPlastic(hex, rig){
  const m = glassMaterial({ior:1.49, split:0, rough:0, sheen:0, haze:0, rainbow:0}, rig);
  m.fragmentShader = PLASTIC_FRAG;
  Object.assign(m.uniforms, {uTint:{value:new THREE.Color(hex)}, uClear:{value:0}, uFrost:{value:.15},
    uMatte:{value:.14}, uCoat:{value:1}, uVelvet:{value:0}});
  return m;
}
// the version to show: see-through once Translucency is above 0. Materials without a twin are always themselves
const showing = m => m.userData.twin && clearOf(m).uniforms.uClear.value > 0 ? clearOf(m) : m.userData.twin ? solidOf(m) : m;
// plastic's controls drive both versions; Translucency above 0 shows the see-through one
const solidOf = m => m.isMeshPhysicalMaterial ? m : m.userData.twin, clearOf = m => m.isMeshPhysicalMaterial ? m.userData.twin : m;
const both = (id, label, min, max, step, key, uni) => ({id, label, min, max, step,
  get:m => solidOf(m)[key], set:(m, v) => { solidOf(m)[key] = v; clearOf(m).uniforms[uni].value = v; }});
const PLASTIC_CONTROLS = [
  {id:'col', label:'Color', color:true, def:'#ff3d1f', get:m => solidOf(m).userData.hex || '#ff3d1f',
   set:(m, h) => { solidOf(m).userData.hex = h; solidOf(m).color.set(h); clearOf(m).uniforms.uTint.value.set(h); }},
  {id:'uClear', label:'Translucency', min:0, max:1, step:.01, get:m => clearOf(m).uniforms.uClear.value,
   set:(m, v) => { clearOf(m).uniforms.uClear.value = v;
     const want = showing(m);
     if ((state.current?.mat === solidOf(m) || state.current?.mat === clearOf(m)) && state.current.mat !== want) { state.current.mat = want; page.paint(want); }
     wake(); }},
  {id:'uFrost', label:'Frost', min:0, max:1, step:.01, get:m => clearOf(m).uniforms.uFrost.value, set:(m, v) => clearOf(m).uniforms.uFrost.value = v},
  {id:'roughness', label:'Matte', min:0, max:1, step:.01, get:m => solidOf(m).roughness,
   set:(m, v) => { const s = solidOf(m); s.roughness = v; s.clearcoatRoughness = .03 + Math.max(0, v - .14) * .65;   // keeps a soft plastic sheen even fully matte
     s.specularIntensity = .8 - .35 * v; const c = clearOf(m); if (c) c.uniforms.uMatte.value = v; }},
  both('clearcoat', 'Gloss coat', 0, 1, .01, 'clearcoat', 'uCoat'),
  both('sheen', 'Soft touch', 0, 1, .01, 'sheen', 'uVelvet'),
];

export {PLASTIC_CONTROLS, clearPlastic, showing};
