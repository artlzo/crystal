import * as THREE from 'three';
import {APP_RIG, MAXP} from '../core/uniforms.js';
import {NOISE_GLSL} from './noise.js';

// ---------- glass engine: traces light entering the crystal, bouncing between its
// inner faces, splitting into colors and leaving again, for every pixel.
// The studio lighting is drawn by math (env), fixed to the camera, as in a photo
// shoot where the gem turns on a turntable.
const GLASS_VERT = `
#include <morphtarget_pars_vertex>
varying vec3 vP, vN;
void main(){
  vec3 objectNormal = normal;
  #include <morphnormal_vertex>
  vec3 transformed = position;
  #include <morphtarget_vertex>
  vP = transformed; vN = objectNormal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.);
}`;

const GLASS_FRAG = `
precision highp float;
#define MAXP ${MAXP}
#define BOUNCES 6
uniform vec4 uPlanes[MAXP];
uniform int uCount, uShape;
uniform float uR, uTilt;
uniform sampler2D uSdf;
uniform vec4 uSdfBox;
uniform vec2 uSdfZ;
uniform sampler2D uMorphPl;
uniform vec4 uMorphK;
uniform vec2 uMorphR;
uniform vec4 uMorph;
varying vec3 vN;
uniform vec3 uCam;
uniform mat3 uToView;
uniform float uIor, uSplit, uRough, uSheen, uHaze, uRainbow, uTime, uSmudge, uRibbon;
uniform vec3 uAbs;
uniform int uBg;
uniform vec2 uRes;
uniform mat3 uLightRot;
uniform float uLight, uRim, uFill, uSoft;
uniform sampler2D uBgTex;
varying vec3 vP;
float gR;
${NOISE_GLSL}
const float PI = 3.14159265;

vec3 spectrum(float t){ return clamp(0.5 + 0.55*cos(6.2831*(t + vec3(0., .33, .67))), 0., 1.); }

// a rectangular softbox seen from the crystal; rougher glass = blurrier edges
float softbox(vec3 w, vec3 c, vec2 s){
  float a = dot(w, c);
  if (a <= 0.) return 0.;
  vec3 t1 = normalize(cross(c, abs(c.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.)));
  vec3 t2 = cross(t1, c);
  vec2 q = abs(vec2(dot(w, t1), dot(w, t2)) / a);
  vec2 e = s * (uSoft + gR * 2.5);
  return smoothstep(s.x + e.x, s.x - e.x, q.x) * smoothstep(s.y + e.y, s.y - e.y, q.y);
}

vec3 env(vec3 dirLocal){
  vec3 w = normalize(uToView * dirLocal);
  vec3 c = vec3(.010, .010, .014) * (.6 + .4 * w.y);
  if (uBg > 0) {                         // the backdrop, bent through the glass
    vec2 suv = gl_FragCoord.xy / uRes + w.xy * .25;
    float b = gR * .12;
    vec3 bk = texture2D(uBgTex, clamp(suv, .001, .999)).rgb;
    if (b > .004) bk = (bk + texture2D(uBgTex, clamp(suv + vec2(b, b * .6), .001, .999)).rgb
      + texture2D(uBgTex, clamp(suv - vec2(b * .7, b), .001, .999)).rgb + texture2D(uBgTex, clamp(suv + vec2(-b, b * .8), .001, .999)).rgb) * .25;
    vec3 amb = texture2D(uBgTex, clamp(.5 + w.xy * .45, .001, .999)).rgb;
    c = mix(amb * .3, bk, smoothstep(-.3, .5, -w.z));
  }
  vec3 wl = uLightRot * w;                 // the light rig can be moved around the object
  vec3 L = vec3(0.);
  L += 6. * softbox(wl, normalize(vec3(-.55, .55, .62)), vec2(.4, .4));                    // key
  L += uRim * 6. * softbox(wl, normalize(vec3(.95, .05, -.25)), vec2(.12, .7)) * vec3(1., .86, .93); // warm strip
  L += uRim * 5. * softbox(wl, normalize(vec3(-.95, -.05, -.25)), vec2(.12, .7)) * vec3(.86, .92, 1.);// cool strip
  L += 3. * softbox(wl, vec3(0., 1., 0.), vec2(.6, .2));                                     // top
  // fill: a big soft dome of light from above and in front, like a light tent
  L += uFill * 1.6 * smoothstep(-.35, 1., wl.y * .75 + wl.z * .45) * (.75 + .25 * wl.y);
  c += L * uLight;
  // holographic sheet behind the crystal
  float back = smoothstep(.0, .5, -w.z);
  float k = w.x * 1.4 + w.y * 1.1 + .25 * sin(w.y * 5. + uTime * .25) + .2 * sin(w.x * 6. - uTime * .2);
  float gap = smoothstep(.05, .8 + gR, abs(sin(k * 1.5 + .6)));
  c += back * spectrum(fract(k * .6)) * gap * 2.6 * uRainbow * (uBg > 0 ? .45 : 1.);
  return c;
}

float fres(float cosi, float f0){ return f0 + (1. - f0) * pow(1. - clamp(cosi, 0., 1.), 5.); }

// thin oily film on the surface: its thickness wanders, so the sheen color does too
vec3 film(float cosv, vec3 p){
  float th = mix(250., 900., .5 + .5 * sin(dot(p, vec3(1.7, 2.3, 1.1)) * 1.3 + sin(p.y * 2.1 + 1.)));
  float nf = 1.35;
  float cosT = sqrt(1. - (1. - cosv * cosv) / (nf * nf));
  vec3 i = .5 + .5 * cos(4. * PI * nf * th * cosT / vec3(650., 532., 450.));
  return mix(vec3(1.), i * 1.7, uSheen);
}

// glowing rainbow ribbons floating inside the stone (holographic)
vec3 ribbons(vec3 o, vec3 d, float t){
  vec3 sum = vec3(0.);
  for (int k = 0; k < 5; k++){
    vec3 q = o + d * t * (float(k) + .5) / 5.;
    vec3 wq = q * vec3(.5, .75, .5) + vec3(0., uTime * .04, 0.);
    float f = snoise3(wq + .55 * snoise3(wq * .7 + 11.));
    float sheet = exp(-abs(f) * 15.);
    sum += spectrum(fract(q.y * .2 + f * .6 + uTime * .02)) * sheet;
  }
  return sum * t * .2;
}

// round shapes: a true sphere, or a sphere cut into facets of different sizes. Each facet is one
// entry of uPlanes (its direction + a weight that makes it bigger or smaller); its tilt is uTilt.
vec3 roundN(vec3 p){
  vec3 q = normalize(p);
  if (uShape == 1) return q;
  float best = -1e5; vec3 f = q;
  for (int i = 0; i < MAXP; i++){
    if (i >= uCount) break;
    float sc = dot(q, uPlanes[i].xyz) + uPlanes[i].w;
    if (sc > best){ best = sc; f = uPlanes[i].xyz; }
  }
  return normalize(mix(q, f, uTilt));
}
// letters (shape 3): how far a point is from their surface (negative inside), from a flat map pushed into depth with rounded edges
float sdText(vec3 p){
  float d2 = texture2D(uSdf, p.xy * uSdfBox.xz + uSdfBox.yw).r;
  vec2 w = vec2(d2, abs(p.z) - uSdfZ.x);
  return length(max(w, 0.)) + min(max(w.x, w.y), 0.) - uSdfZ.y;
}
vec3 textN(vec3 p){
  const vec2 e = vec2(.006, -.006);
  vec3 g = e.xyy * sdText(p + e.xyy) + e.yyx * sdText(p + e.yyx) + e.yxy * sdText(p + e.yxy) + e.xxx * sdText(p + e.xxx);
  return dot(g, g) > 1e-12 ? normalize(g) : vec3(0., 0., 1.);   // flat spot: any direction will do
}
// march through the letter until the ray steps out, then pin down the exit point
float exitText(vec3 o, vec3 d, out vec3 n){
  float t = 0., tp = 0., s = 0.; bool inside = false, out_ = false;
  for (int i = 0; i < 48; i++){
    s = sdText(o + d * t);
    if (s < 0.) inside = true; else if (inside){ out_ = true; break; }
    tp = t; t += max(abs(s), .008);
  }
  if (out_) for (int i = 0; i < 5; i++){ float m = (tp + t) * .5; if (sdText(o + d * m) < 0.) tp = m; else t = m; }
  n = textN(o + d * t);
  if (dot(n, d) < .05) n = normalize(n + d * (.05 - dot(n, d)) * 2.);
  return t;
}
// mid-morph (shape 4): trace the ray out through the old cut and the new one (both have flat faces or are
// balls, so that's exact and cheap), then blend where it leaves and which way that surface faces
float exitCut(vec3 o, vec3 d, int row, int cnt, float R, out vec3 n){
  if (cnt <= 0){                          // a ball; below zero: one with that many facets
    float b = dot(o, d), c = dot(o, o) - R * R, t = -b + sqrt(max(b * b - c, 0.)); vec3 q = normalize(o + d * t); n = q;
    if (cnt < 0){
      float best = -1e5; vec3 f = q;
      for (int i = 0; i < MAXP; i++){
        if (i >= -cnt) break;
        vec4 pl = row == 0 ? uPlanes[i] : texelFetch(uMorphPl, ivec2(i, 1), 0);
        float sc = dot(q, pl.xyz) + pl.w; if (sc > best){ best = sc; f = pl.xyz; }
      }
      n = normalize(mix(q, f, row == 0 ? uMorphK.z : uMorphK.w));
      if (dot(n, d) < .05) n = q;
    }
    return max(t, 0.);
  }
  float tMin = 1e5; n = d;
  for (int i = 0; i < MAXP; i++){
    if (i >= cnt) break;
    vec4 pl = row == 0 ? uPlanes[i] : texelFetch(uMorphPl, ivec2(i, 1), 0);
    float dn = dot(pl.xyz, d);
    if (dn > 1e-5){ float t = (pl.w - dot(pl.xyz, o)) / dn; if (t < tMin){ tMin = t; n = pl.xyz; } }
  }
  return max(tMin, 0.);
}
float exitMorph(vec3 o, vec3 d, out vec3 n){
  vec3 na, nb, ns;
  float ta = exitCut(o, d, 0, int(uMorphK.x), uMorphR.x, na), tb = exitCut(o, d, 1, int(uMorphK.y), uMorphR.y, nb);
  float ts = exitCut(o, d, 0, 0, uMorph.z, ns);
  float k = uMorph.x, w = uMorph.y;
  n = normalize((1. - w) * mix(na, nb, k) + w * ns + 1e-5);
  if (dot(n, d) < .05) n = normalize(n + d * (.05 - dot(n, d)) * 2.);
  return max((1. - w) * mix(ta, tb, k) + w * ts, 0.);
}
// distance from a point inside the crystal to where the ray leaves it, and that face's normal
float exitT(vec3 o, vec3 d, out vec3 n){
  if (uShape == 4) return exitMorph(o, d, n);
  if (uShape == 3) return exitText(o, d, n);
  if (uShape > 0){
    float b = dot(o, d), c = dot(o, o) - uR * uR, t = -b + sqrt(max(b * b - c, 0.));
    n = roundN(o + d * t);
    if (dot(n, d) < .05) n = normalize(o + d * t);   // keep a usable exit even where a facet leans away
    return max(t, 0.);
  }
  float tMin = 1e5; n = vec3(0., 1., 0.);
  for (int i = 0; i < MAXP; i++){
    if (i >= uCount) break;
    vec4 pl = uPlanes[i];
    float dn = dot(pl.xyz, d);
    if (dn > 1e-5){
      float t = (pl.w - dot(pl.xyz, o)) / dn;
      if (t < tMin){ tMin = t; n = pl.xyz; }
    }
  }
  return max(tMin, 0.);
}

void main(){
  vec3 p = vP;
  vec3 v = normalize(p - uCam);
  vec3 n = uShape == 4 ? normalize(vN) : uShape == 3 ? textN(p) : uShape > 0 ? roundN(p) : normalize(cross(dFdx(p), dFdy(p)));
  if (dot(n, v) > 0.) n = -n;
  float cosv = clamp(dot(n, -v), 0., 1.);
  float f0 = pow((uIor - 1.) / (uIor + 1.), 2.);
  float Fv = fres(cosv, f0);
  vec3 sheen = film(cosv, p);

  // light reflected straight off the surface
  gR = uRough + uSmudge * smoothstep(.15, .75, fbm3(p * 1.4 + 3.) * .5 + .5);   // faint handling marks
  vec3 col = Fv * sheen * env(reflect(v, n));
  gR = uRough;

  // light that goes in, bounces around inside, and comes back out; one pass per color
  vec3 iors = vec3(uIor - uSplit, uIor, uIor + uSplit);
  float path = 0.;
  vec3 glow = vec3(0.), trans = vec3(0.);
  for (int ch = 0; ch < 3; ch++){
    float ior = iors[ch];
    vec3 d = refract(v, n, 1. / ior);
    vec3 o = p;
    float thr = 1. - Fv, acc = 0.;
    for (int b = 0; b < BOUNCES; b++){
      vec3 nk;
      float t = exitT(o + d * 1e-4, d, nk);
      if (ch == 1 && uRibbon > 0.) glow += thr * ribbons(o, d, t);
      o += d * t;
      if (ch == 1) path += t;
      float ci = dot(d, nk);
      float s2 = ior * ior * (1. - ci * ci);
      vec3 dr = reflect(d, -nk);
      if (s2 < 1.){                      // not trapped: part of the light escapes here
        float F = fres(sqrt(1. - s2), f0);
        acc += thr * (1. - F) * env(refract(d, -nk, ior))[ch];
        thr *= F;
      }                                  // otherwise total internal reflection: all of it bounces
      d = dr;
      if (thr < .01) break;
    }
    trans[ch] = acc;
  }
  // colored glass soaks up the other colors the further light travels inside (one shared path, so no fringes)
  col += trans * exp(-uAbs * path * .5);
  col += glow * uRibbon * .9;
  // milky haze inside the stone
  col += uHaze * vec3(.55, .56, .66) * (1. - exp(-path * .5));
  col *= mix(vec3(1.), sheen, .35);
  col = min(max(col, vec3(0.)), vec3(64.));   // one bad pixel would smear across the whole glow (max() also drops NaN)
  gl_FragColor = vec4(col, 1.);
}`;

function glassMaterial(o, rig = APP_RIG){
  const {BGU, LIGHTU, MORPHU, TEXTU} = rig;
  const planes = Array.from({length:MAXP}, () => new THREE.Vector4());
  const m = new THREE.ShaderMaterial({
    vertexShader:GLASS_VERT, fragmentShader:GLASS_FRAG,
    uniforms:{
      uPlanes:{value:planes}, uCount:{value:0}, uShape:{value:0}, uR:{value:1}, uTilt:{value:0},
      uCam:{value:new THREE.Vector3()}, uToView:{value:new THREE.Matrix3()}, uTime:{value:0},
      uIor:{value:o.ior}, uSplit:{value:o.split}, uRough:{value:o.rough}, uSheen:{value:o.sheen},
      uHaze:{value:o.haze}, uRainbow:{value:o.rainbow}, uSmudge:{value:o.smudge ?? 0.04},
      uRibbon:{value:o.ribbon ?? 0}, uAbs:{value:new THREE.Vector3()}, ...TEXTU, ...MORPHU, uBg:BGU.uBg, uRes:BGU.uRes, uBgTex:BGU.uBgTex, ...LIGHTU,
    }});
  setPlanes(m.uniforms, rig.shape);
  return m;
}
function setPlanes(u, shape = APP_RIG.shape){
  u.uPlanes.value.forEach((v, i) => v.set(...(shape.activePlanes[i] || [0, 1, 0, 0])));
  u.uCount.value = Math.min(shape.activePlanes.length, MAXP);
  u.uShape.value = shape.activeRound.kind; u.uR.value = shape.activeRound.r; u.uTilt.value = shape.activeRound.tilt;
  if (u.uSpan) u.uSpan.value.set(shape.activeSpan[0], shape.activeSpan[1]);
}

export {GLASS_FRAG, glassMaterial, setPlanes};
