import * as THREE from 'three';
import {APP_RIG} from '../core/uniforms.js';
import {GLASS_FRAG, glassMaterial} from './glass.js';

// ---------- soap: a hollow film, thinner than light's wavelength. Light bouncing off its front and
// back meets itself and some colors cancel, which paints the swirling bands; where the film drains
// thin at the top they turn gold, then black. Light passes straight through (no bending).
const SOAP_FRAG = GLASS_FRAG.slice(0, GLASS_FRAG.indexOf('void main(){')) + `
uniform float uSwirl, uFlowSpd, uThick, uGain;
uniform vec2 uSpan;
// how much of each color a film d nanometres thick reflects, seen at angle cosi
vec3 soapFilm(float d, float cosi){
  const float nf = 1.33;
  float cosT = sqrt(1. - (1. - cosi * cosi) / (nf * nf));
  float F = fres(cosi, .02);
  vec3 acc = vec3(0.), ws = vec3(0.);
  for (int i = 0; i < 9; i++){
    float lam = 400. + float(i) * 37.5;
    float cd = cos(4. * PI * nf * d * cosT / lam);
    float R = 2. * F * (1. - cd) / (1. + F * F - 2. * F * cd);
    vec3 w = vec3(exp(-pow((lam - 600.) / 42., 2.)) + .3 * exp(-pow((lam - 440.) / 24., 2.)),
                  exp(-pow((lam - 545.) / 40., 2.)), exp(-pow((lam - 452.) / 30., 2.)));
    acc += R * w; ws += w;
  }
  vec3 c = acc / ws; float l = dot(c, vec3(.3333));
  c = max(l + (c - l) * 1.8, 0.);          // richer colors than life
  return 1. - exp(-c * uGain);             // and brighter, without blowing out
}
// film thickness: drains thin toward the top, swirled by slow currents
float thick(vec3 p){
  float h = clamp((p.y - uSpan.x) / uSpan.y, -1., 1.);
  float t = uTime * uFlowSpd;
  vec3 q = p / uSpan.y * 1.7;
  vec3 w = vec3(snoise3(q * .7 + vec3(0., t * .09, t * .03)), snoise3(q * .7 + vec3(5.2, 1.3 - t * .07, 0.)), snoise3(q * .7 + vec3(9.1, 2.7, t * .06)));
  q += w * 1.5 * uSwirl;                   // currents fold the bands into marbled swirls
  float sw = snoise3(q * .9 + vec3(0., -t * .14, t * .05)) * .8 + snoise3(q * 2.2 + 4. + t * .05) * .2;
  float base = uThick * mix(1.3, .12, smoothstep(-1.1, 1.1, h + sw * .45 * uSwirl));
  return max(base * (1. + .5 * sw * uSwirl), 0.);
}
// the soft room around the bubble: lets the colors show even away from the lights
vec3 room(vec3 dirLocal){
  vec3 w = uLightRot * normalize(uToView * dirLocal);
  return vec3(.22, .23, .25) * (.2 + .8 * smoothstep(-.7, 1., w.y)) * (.6 + .4 * uLight);
}
vec3 behind(vec3 v){
  return uBg > 0 ? texture2D(uBgTex, gl_FragCoord.xy / uRes).rgb : vec3(.010, .010, .014);
}
void main(){
  vec3 p = vP;
  vec3 v = normalize(p - uCam);
  vec3 n = uShape == 4 ? normalize(vN) : uShape == 3 ? textN(p) : uShape > 0 ? roundN(p) : normalize(cross(dFdx(p), dFdy(p)));
  if (dot(n, v) > 0.) n = -n;
  float cosv = clamp(dot(n, -v), 0., 1.);
  gR = uRough;
  vec3 r1 = reflect(v, n);
  vec3 F1 = soapFilm(thick(p), cosv);
  vec3 col = F1 * (env(r1) + room(r1));
  if (uShape == 3) col += F1 * (.35 + .25 * pow(1. - cosv, 2.)) * (.6 + .4 * uLight);   // flat letter faces mirror the dark room: a soft front light keeps them colorful
  // straight through to the far wall, which reflects a little too
  vec3 nb; float t = exitT(p + v * 1e-4, v, nb);
  vec3 pb = p + v * t;
  vec3 r2 = reflect(v, -nb);
  vec3 F2 = soapFilm(thick(pb), clamp(dot(v, nb), 0., 1.));
  // the background seen through it takes the opposite tint of what the film reflects
  vec3 thru = clamp(1. - (F1 + F2) * 1.4, 0., 1.);
  col += (1. - F1) * F2 * (env(r2) + room(r2)) * .8 + thru * behind(v);
  col = min(max(col, vec3(0.)), vec3(64.));
  gl_FragColor = vec4(col, 1.);
}`;
function soapMaterial(o, rig = APP_RIG){
  const m = glassMaterial({ior:1, split:0, rough:o.rough ?? 0, sheen:0, haze:0, rainbow:0}, rig);
  m.fragmentShader = SOAP_FRAG;
  Object.assign(m.uniforms, {uSwirl:{value:o.swirl}, uFlowSpd:{value:o.flow}, uThick:{value:o.thick}, uGain:{value:o.gain},
    uSpan:{value:new THREE.Vector2(...rig.shape.activeSpan)}});
  return m;
}

export {soapMaterial};
