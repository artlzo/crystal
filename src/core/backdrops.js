import * as THREE from 'three';
import {NOISE_GLSL} from '../materials/noise.js';

// ---------- backgrounds: living scenes, painted every frame by a shader. The glass looks
// through them, the crystal drops a soft shadow onto them, and the studio picks up their color.
const BG_FRAG = `
precision highp float;
uniform int uBg;
uniform float uAspect, uTime, uSeed, uShadow, uCaustic;
uniform vec3 uColor;
uniform vec4 uObj;          // where the crystal sits on screen: center, half size
varying vec2 vUv;
${NOISE_GLSL}
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 hue(vec3 c, float a){               // turn a color around the color wheel
  const mat3 toYIQ = mat3(.299, .596, .211, .587, -.274, -.523, .114, -.322, .312);
  const mat3 toRGB = mat3(1., 1., 1., .956, -.272, -1.106, .621, -.647, 1.703);
  vec3 y = toYIQ * c; float h = atan(y.z, y.y) + a, k = length(y.yz);
  return max(toRGB * vec3(y.x, k * cos(h), k * sin(h)), 0.);
}
vec3 lift(vec3 c, float k){ return mix(c, vec3(1.), k); }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }

// ---- glacial light: thick, palette-knife ice. Cyan paint dragged in steep diagonal strokes,
// with white highlights, chips of deep blue, and the raised paint catching the light.
float knife(vec2 q, float t){                    // the paint's height: long, steep strokes, chipped edges
  vec2 d = vec2(.42, .91);                       // stroke direction: steep, leaning right
  vec2 r = vec2(dot(q, vec2(d.y, -d.x)), dot(q, d));
  vec2 a = r * vec2(17., 3.6) + uSeed;            // stretched along the stroke
  float h = fbm3(vec3(a, t * .015)) * .65 + fbm3(vec3(a * vec2(2.6, 1.8) + 7., 2. + t * .02)) * .35;
  return h * 1.7 + .15 * snoise3(vec3(q * 90., 4.));   // fine flakes
}
vec3 glacial(vec2 uv, vec2 q, float t){
  vec3 C = uColor;
  vec3 sat = C * C * 1.6;                                   // a more saturated take on the chosen color
  vec3 light = mix(C, sat, .2) * 1.25 + .06, white = mix(vec3(1.35), C * 1.5, .12);
  vec3 cyan = mix(C, sat, .55) * .95, teal = hue(cyan, -.3), deep = C * C * C * .8 + vec3(0., .02, .3);
  float e = .0025, h = knife(q, t);
  vec2 g = vec2(knife(q + vec2(e, 0.), t) - h, knife(q + vec2(0., e), t) - h) / e;
  // big regions: a band of deeper blue running diagonally, whiter upper right and left edge
  vec2 drift = vec2(.02 * sin(t * .05), .015 * cos(t * .04));
  float band = fbm3(vec3((q + drift) * vec2(1.4, .9) + uSeed * .3, 9.)) + (q.x * .5 - q.y * .25) * .6;
  float bright = fbm3(vec3((q - drift) * 1.1 + 4. + uSeed * .2, 3.)) + q.y * .5 - q.x * .1;
  vec3 c = mix(cyan, light, smoothstep(-.3, .4, bright));
  c = mix(c, teal, smoothstep(.15, .45, -band) * .35);
  // the strokes: thresholds of the height make crisp, flaky patches of paint
  float hn = h + band * .35;
  c = mix(c, mix(cyan * .75, deep, smoothstep(.1, .5, band)), smoothstep(.0, .1, hn) * smoothstep(-.1, .35, band));
  float hw = h + bright * .4;
  float streak = smoothstep(.12, .32, hw + .1 * snoise3(vec3(q * vec2(6., 1.6), 8.)));
  c = mix(c, white, streak * smoothstep(-.35, .35, bright) * .9);
  c = mix(c, deep * 1.2, smoothstep(.22, .3, h) * smoothstep(.1, .5, band) * .9);   // dark blue chips
  // the paint's relief, lit from the upper left
  vec3 n = normalize(vec3(-g * .004, 1.));
  float sh = dot(n, normalize(vec3(-.5, .6, .65)));
  c *= .74 + .4 * sh;
  float gl = pow(max(dot(reflect(vec3(0., 0., -1.), n), normalize(vec3(-.4, .5, .8))), 0.), 40.);
  c += white * gl * .25;
  vec2 cell = floor(q * 110.);                                                  // the odd fleck of ice catching light
  float hh = hash12(cell + floor(uSeed));
  c += vec3(.6) * step(.997, hh) * pow(.5 + .5 * sin(t * (1. + hh * 2.) + hh * 50.), 8.) * smoothstep(.45, .0, length(fract(q * 110.) - .5));
  return c;
}
// ---- mineral suede: draped suede cloth, soft folds, nap that changes shade where brushed
float drape(vec2 q){                     // big soft folds, no fine noise
  return .55 * snoise3(vec3(q * vec2(.8, 1.5) + uSeed, 3.)) + .2 * snoise3(vec3(q * vec2(1.7, 3.) + uSeed, 9.))
       + .4 * sin(q.x * 2.4 + q.y * .9 + 1.6 * snoise3(vec3(q * .6, 7.)));
}
vec3 suede(vec2 uv, vec2 q, float t){
  vec3 C = uColor;
  float e = .012, h = drape(q);
  vec3 n = normalize(vec3(-(drape(q + vec2(e, 0.)) - h) / e * .3, -(drape(q + vec2(0., e)) - h) / e * .3, 1.));
  vec3 L = normalize(vec3(-.55 + .1 * sin(t * .1), .6, .7));
  float dif = max(dot(n, L), 0.);
  float nap = smoothstep(-.35, .35, snoise3(vec3(q * 1.6 + uSeed, 11.)) + .4 * snoise3(vec3(q * vec2(4., 1.5), 2.)));   // brushed one way or the other
  float sheen = pow(1. - n.z, 2.) * 1.6 + pow(max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.), 4.) * .12;
  vec3 S = mix(C, C * C * 2.3, .55);                                          // a richer, more saturated dye
  vec3 c = S * (.05 + 1.05 * pow(dif, 1.4)) * mix(.84, 1.12, nap);
  c += hue(S, -.25) * .035 * (1. - dif);                                       // colored shadows, not grey
  c += lift(S, .25) * sheen * mix(.7, 1.2, nap) * .34;
  c *= 1. + snoise3(vec3(q * vec2(170., 75.), 5.)) * .05;                     // the fibres
  return c * smoothstep(1.7, .2, length(q - vec2(-.3, .35)));
}
// ---- silver grain: a brushed silver sheet, its light smeared into long streaks
vec3 silver(vec2 uv, vec2 q, float t){
  vec3 C = uColor;
  float g = snoise3(vec3(q.x * 1.6, q.y * 230., uSeed)) * .55 + snoise3(vec3(q.x * 4., q.y * 520., uSeed + 2.)) * .35;
  float scr = smoothstep(.93, 1., snoise3(vec3(q.x * .3, q.y * 140., uSeed + 9.))) * .6;   // long scratches
  float x1 = .38 + .08 * sin(t * .18), x2 = -.55 + .06 * sin(t * .13 + 1.);
  float s = exp(-pow((q.x - x1) / .05, 2.)) * 1.3 + exp(-pow((q.x - x2) / .13, 2.)) * .55
          + exp(-pow(q.x / .7, 2.)) * .35 + exp(-pow((q.x - x1) / .22, 2.)) * .35;
  float fall = smoothstep(1.3, .1, abs(q.y + .05));
  vec3 c = C * (.05 + .14 * fall) * (1. + g * .25);
  c += C * s * fall * (.7 + .55 * g + scr);
  return c;
}
// ---- frosted glass: colored lights drifting behind a reeded, frosted pane
// ---- frosted glass: a pebbled, stippled pane with a soft, out-of-focus room behind it
vec3 behindFrost(vec2 s, float t){
  vec3 C = uColor;
  vec3 dark = C * C * .22, mid = C * .4, bright = mix(vec3(2.6), C * 2.8, .12);
  vec3 c = mix(dark, mid, smoothstep(-.55, .05, s.y));
  c = mix(c, bright, smoothstep(-.05, .42, s.y + .08 * sin(s.x * 2.3 + uSeed)));   // window light up top
  for (int i = 0; i < 6; i++) {                                                        // blurred shapes behind
    float fi = float(i);
    vec2 o = vec2(hash12(vec2(fi, uSeed)) - .5, hash12(vec2(uSeed, fi + 3.)) * .9 - .55) * vec2(uAspect, 1.);
    o += .05 * vec2(sin(t * (.05 + fi * .01) + fi * 2.1), cos(t * (.04 + fi * .008) + fi));
    vec2 d = (s - o) / vec2(.16 + .14 * hash12(vec2(fi, 5.)), .2 + .16 * hash12(vec2(fi, 8.)));
    float k = smoothstep(1.15, .35, length(d));                 // firmer edges, so the bumps break them up
    c = mix(c, hash12(vec2(fi, uSeed + 2.)) > .4 ? dark * .6 : bright * .8, k * .7);
  }
  return c;
}
float stipple(vec2 q){                     // the pebbled surface: rounded bumps of mixed sizes
  vec3 p = vec3(q * 240., uSeed);
  return snoise3(p) * .65 + snoise3(p * 2.1 + 4.) * .35;
}
vec3 frosted(vec2 uv, vec2 q, float t){
  float e = .0008, h = stipple(q);
  vec2 g = vec2(stipple(q + vec2(e, 0.)) - h, stipple(q + vec2(0., e)) - h) / e;
  vec2 s = q - g * .00007;                                      // bumps bend the light by a few pixels                                        // each bump bends the light a little
  vec3 c = behindFrost(s, t);
  vec3 n = normalize(vec3(-g * .0032, 1.));
  float shade = dot(n, normalize(vec3(-.4, .6, .7)));
  float L = lum(c);
  c *= mix(1., .45 + .7 * shade, .35 + .65 * (1. - smoothstep(.2, 1.8, L)));   // texture shows most in the darker areas
  float glint = pow(max(dot(reflect(vec3(0., 0., -1.), n), normalize(vec3(-.3, .5, .8))), 0.), 60.);
  c += vec3(1.) * glint * .6 * smoothstep(.1, .8, L);            // tiny sparkles where it's bright
  return c;
}
// ---- mineral wash: watercolor pigments spreading on cold-press paper
vec3 wash(vec3 c, vec2 q, float i, vec3 pig, float bias, float t){
  vec2 o = q * .62 + vec2(i * 3.1 + uSeed, i * 1.7);
  vec2 wq = o + .65 * vec2(fbm3(vec3(o, i * 5. + t * .012)), fbm3(vec3(o + 4., i * 5. + t * .012)));
  float f = fbm3(vec3(wq * 1.15, i * 7. + 1. + t * .01)) + bias;
  float m = smoothstep(0., .22, f);
  float edge = smoothstep(-.01, .02, f) * (1. - smoothstep(.02, .16, f));      // pigment piles up at the rim
  float bloomRing = smoothstep(.24, .27, f) * (1. - smoothstep(.27, .36, f));   // a back-run inside the wash
  float gran = snoise3(vec3(q * 55., i * 3.)) * .6 + snoise3(vec3(q * 18., i * 3. + 1.)) * .4;
  c *= mix(vec3(1.), pig, clamp(.85 * m * (1. + gran * .14), 0., 1.));
  return c * (1. - edge * .25) * (1. + bloomRing * .1);
}
vec3 mineral(vec2 uv, vec2 q, float t){
  vec3 C = uColor, g = vec3(lum(C));
  vec3 c = vec3(1.06, 1.01, .92);
  c = wash(c, q, 0., C, -.03, t);
  c = wash(c, q, 1., mix(hue(C, 1.3), g, .35), -.1, t);
  c = wash(c, q, 2., mix(hue(C, -2.4), g, .25), -.18, t);
  return c * (1. + snoise3(vec3(q * 60., 2.)) * .03 + snoise3(vec3(q * 14., 8.)) * .025);
}
// ---- mesh gradient: soft color points that drift and melt into each other
vec3 mesh(vec2 uv, vec2 q, float t){
  vec3 C = uColor;
  vec2 w = q + .2 * vec2(snoise3(vec3(q * 1.1, t * .05 + uSeed)), snoise3(vec3(q * 1.1 + 5., t * .05 + uSeed)));
  vec3 sum = vec3(0.); float tot = 0.;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 o = vec2(hash12(vec2(fi * 3., uSeed)) - .5, hash12(vec2(uSeed, fi * 5. + 1.)) - .5) * vec2(uAspect * 1.1, 1.1);
    o += .14 * vec2(sin(t * (.09 + fi * .02) + fi), cos(t * (.08 + fi * .017) + fi * 2.));
    vec3 col = fi == 0. ? C : fi == 1. ? hue(C, .8) : fi == 2. ? hue(C, -.7) * 1.2 : fi == 3. ? lift(hue(C, 2.8), .25) * .8
             : fi == 4. ? lift(C, .7) : C * .3;
    float k = 1. / (pow(length(w - o), 2.4) + .015);
    sum += sqrt(col) * k; tot += k;
  }
  vec3 c = sum / tot; c *= c;
  return c * 1.25 + vec3(.06) * smoothstep(.6, -.4, q.y - q.x * .4);
}

void main(){
  vec2 uv = vUv, q = (uv - .5) * vec2(uAspect, 1.);
  float t = uTime;
  vec3 c = uBg == 1 ? glacial(uv, q, t) : uBg == 2 ? suede(uv, q, t) : uBg == 3 ? silver(uv, q, t)
         : uBg == 4 ? frosted(uv, q, t) : uBg == 5 ? mineral(uv, q, t) : mesh(uv, q, t);
  // the crystal's soft shadow on the backdrop, light from the upper left; glass also throws a little color
  vec2 d = (uv - uObj.xy - vec2(.03, -.045)) / (uObj.zw * vec2(1.25, 1.05) + .04);
  float sh = exp(-dot(d, d) * 1.4);
  c *= 1. - uShadow * sh * (1. - .45 * uCaustic);
  vec2 dc = (uv - uObj.xy - vec2(.045, -.06)) / (uObj.zw * vec2(.5, .35) + .01);
  c += uCaustic * uShadow * exp(-dot(dc, dc) * 2.) * (.5 + .5 * cos(6.2832 * (dc.y * .35 + vec3(0., .33, .67)))) * lift(lum(c) * vec3(1.), .3) * .9;
  gl_FragColor = vec4(max(c, 0.), 1.);
}`;
const BACKDROPS = [
  {name:'Studio black', id:0, bloom:[0.22, 0.85]},
  {name:'Glacial light', id:1, color:'#5cc6e8', scale:.75, shadow:.3, bloom:[0.16, 3.5]},
  {name:'Mineral suede', id:2, color:'#a8532c', scale:.6, shadow:.55, bloom:[0.2, 1.5]},
  {name:'Silver grain', id:3, color:'#c9ced8', scale:1, shadow:.5, bloom:[0.18, 2.2]},
  {name:'Frosted glass', id:4, color:'#aca594', scale:1, shadow:.3, bloom:[0.12, 3.5]},
  {name:'Mineral wash', id:5, color:'#4b7692', scale:.5, shadow:.35, bloom:[0.14, 3.2], every:2},
  {name:'Mesh gradient', id:6, color:'#ff5c9d', scale:.5, shadow:.3, bloom:[0.15, 3]},
];
// one scene's background: painted into a texture the scene, the glass and the studio all read
function createBackdrop(renderer, bgu){
  const BGP = {uBg:bgu.uBg, uAspect:{value:1}, uTime:{value:0}, uSeed:{value:3.7}, uShadow:{value:.4}, uCaustic:{value:0},
    uColor:{value:new THREE.Color()}, uObj:{value:new THREE.Vector4(.5, .5, .1, .2)}};
  const bgRT = new THREE.WebGLRenderTarget(1, 1, {type:THREE.HalfFloatType});
  bgu.uBgTex.value = bgRT.texture;
  const bgScene = new THREE.Scene(), bgCam = new THREE.Camera();
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader:BG_FRAG, uniforms:BGP, depthTest:false, depthWrite:false}));
  bgScene.add(sheet);
  function size(B){
    const k = B.scale || .5, r = bgu.uRes.value;
    bgRT.setSize(Math.max(2, Math.round(r.x * k)), Math.max(2, Math.round(r.y * k)));
    BGP.uAspect.value = r.x / r.y;
  }
  function paint(target = bgRT){
    if (!bgu.uBg.value) return;
    renderer.setRenderTarget(target); renderer.render(bgScene, bgCam); renderer.setRenderTarget(null);
  }
  // the backdrop's average color, so the room around the crystal glows the same way
  const probe = new THREE.WebGLRenderTarget(16, 9), probePx = new Uint8Array(16 * 9 * 4);
  function average(){
    paint(probe);
    renderer.readRenderTargetPixels(probe, 0, 0, 16, 9, probePx);
    const c = [0, 0, 0];
    for (let i = 0; i < probePx.length; i += 4) for (let k = 0; k < 3; k++) c[k] += probePx[i + k];
    return new THREE.Color(c[0] / 144 / 255, c[1] / 144 / 255, c[2] / 144 / 255);
  }
  // where the object is on screen, for its shadow. box: its bounds, in the space of matrix
  const corner = new THREE.Vector3();
  function shade(box, matrix, camera){
    let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z)
        .applyMatrix4(matrix).project(camera);
      const sx = corner.x * .5 + .5, sy = corner.y * .5 + .5;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    BGP.uObj.value.set((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 * .62, (y1 - y0) / 2 * .8);
  }
  const dispose = () => { bgRT.dispose(); probe.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); };
  return {BGP, average, bgRT, dispose, paint, shade, size};
}

export {BACKDROPS, createBackdrop};
