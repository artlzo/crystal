import * as THREE from 'three';
import {NOISE_GLSL} from './noise.js';
import {MORPHU} from '../core/uniforms.js';

// ---------- solid materials: standard physically based surfaces, lit by the same
// studio as the glass (softboxes baked into an environment map)
const P = (id, label, min, max, step) => ({id, label, min, max, step,
  get:m => m[id], set:(m, v) => m[id] = v});
const phys = (o, kind = 0, set = {}) => procMaterial(o, kind, set);
// uniform-backed slider (pattern settings live in the shader)
const Q = (id, label, min, max, step) => ({id, label, min, max, step,
  get:m => m.userData.u[id].value, set:(m, v) => m.userData.u[id].value = v});

// 3D patterns, computed for every point inside the crystal, so veins and cracks run
// continuously across facets and never repeat. 0 = plain (smudges only).
const PATTERNS = {
  0: `vec3 proc(vec3 p, inout float r, inout float h){ return vec3(1.); }`,
  // white marble: soft clouds, long sweeping veins that thicken, thin and fade along
  // their length, plus a second set of finer veins crossing in some areas
  1: `vec3 proc(vec3 p, inout float r, inout float h){
    p = p * uScale + uSeed;
    vec3 w = p + 1.4 * vec3(fbm3(p * .45), fbm3(p * .45 + 5.2), fbm3(p * .45 + 9.7));
    float cloud = fbm3(w * 1.1) * .5 + .5;
    float b1 = sin(dot(w, normalize(vec3(.8, .45, .35))) * 4.2 + 2.2 * (snoise3(w * .55 + 3.) + .35 * snoise3(w * 1.3 + 6.)));
    float thick = .05 + .12 * pow(snoise3(p * .7 + 40.) * .5 + .5, 2.);
    float m1 = .35 + .65 * smoothstep(-.6, .2, snoise3(p * .35 + 12.));
    float v1 = (1. - smoothstep(0., thick, abs(b1))) * m1;
    float halo = (1. - smoothstep(0., thick * 5., abs(b1))) * m1;
    float b2 = sin(dot(w, normalize(vec3(-.3, .9, .4))) * 7. + 2.5 * (snoise3(w * 1.1 + 7.) + .3 * snoise3(w * 2.6 + 1.)));
    float v2 = (1. - smoothstep(0., .07, abs(b2))) * smoothstep(.45, .75, fbm3(p * .5 + 20.) * .5 + .5);
    vec3 col = mix(vec3(.76, .755, .75), vec3(.95, .945, .94), cloud);
    col = mix(col, vec3(.62, .61, .62), halo * .5 * uVein);
    col = mix(col, vec3(.30, .29, .31), v1 * uVein);
    col = mix(col, vec3(.52, .51, .53), v2 * .8 * uVein);
    r = 1. + (v1 + v2) * .4 * uVein;
    h = cloud * .15 - (v1 + v2 * .5) * .4 * uVein;
    return col;
  }`,
  // obsidian: near-black glass, faint flow bands, a few long fractures and finer hairlines
  2: `vec3 proc(vec3 p, inout float r, inout float h){
    p = p * uScale + uSeed;
    vec3 w = p + 1.2 * vec3(fbm3(p * .5), fbm3(p * .5 + 7.), fbm3(p * .5 + 13.));
    float flow = sin(w.y * 5. + w.x * 1.5 + fbm3(w * 1.3) * 5.) * .5 + .5;
    vec3 col = vec3(.004, .004, .005) + vec3(.010, .010, .013) * flow * uFlow;
    float b1 = sin(dot(w, normalize(vec3(.3, .9, .2))) * 1.6 + 3. * fbm3(w * .9 + 4.));
    float c1 = (1. - smoothstep(0., .015 + .025 * (snoise3(p * 2. + 9.) * .5 + .5), abs(b1))) * smoothstep(.05, .5, snoise3(p * .5 + 31.));
    float b2 = sin(dot(w, normalize(vec3(.9, -.2, .4))) * 4. + 2.5 * fbm3(w * 2. + 1.));
    float c2 = (1. - smoothstep(0., .025, abs(b2))) * smoothstep(.6, .85, snoise3(p * .9 + 51.) * .5 + .5) * .6;
    float crack = max(c1, c2);
    col = mix(col, vec3(.42, .42, .45), crack * uVein);
    r = 1. + crack * uVein * 7.;
    h = -crack * uVein * .5;
    return col;
  }`,
  // concrete: mottled cement, warm and cool stains, sand speckles, clustered air pockets
  3: `vec3 proc(vec3 p, inout float r, inout float h){
    p = p * uScale + uSeed;
    float big = fbm3(p * .35) * .5 + .5;
    float mid = fbm3(p * 1.7 + 3.) * .5 + .5;
    float fine = snoise3(p * 22.) * .5 + .5;
    vec3 col = mix(vec3(.11, .107, .103), vec3(.30, .292, .28), big);
    col *= .8 + .4 * mid;
    col *= mix(vec3(1.04, 1., .95), vec3(.95, .99, 1.05), smoothstep(.3, .7, fbm3(p * .7 + 9.) * .5 + .5));
    col *= .92 + .16 * fine;
    float light = smoothstep(.70, .78, snoise3(p * 34. + 5.) * .5 + .5);
    float dark = smoothstep(.72, .80, snoise3(p * 28. + 41.) * .5 + .5);
    col = mix(col, col * 1.45, light * .7);
    col = mix(col, col * .55, dark * .7);
    float cluster = smoothstep(-.5, .35, snoise3(p * .8 + 70.));
    float pore = max(pores3(p * 3.), pores3(p * 7. + 13.) * .8) * cluster;
    col = mix(col, vec3(.02), pore * uVein * .92);
    h = mid * .35 + fine * .3 - pore * uVein * 1.4;
    return col;
  }`,
  // pearl / mother-of-pearl: wavy growth layers, and pastel colors that slide as it turns
  4: `float pT;
  vec3 proc(vec3 p, inout float r, inout float h){
    p = p * uScale + uSeed;
    vec3 w = p + .7 * vec3(fbm3(p * .7), fbm3(p * .7 + 4.), fbm3(p * .7 + 8.));
    float bands = sin(w.y * 7. + w.x * 2. + fbm3(w * 1.4) * 4.);
    float fine = sin(w.y * 34. + w.x * 6. + snoise3(w * 2.5) * 7.);
    pT = bands * .5 + .5 + .15 * fine;
    h = (bands * .3 + fine * .04) * uVein;
    r = 1. - .2 * pT * uVein;
    return vec3(.74 + .14 * pT * uVein);
  }
  void procLate(inout vec3 c, vec3 n, vec3 v){
    float ndv = clamp(dot(n, v), 0., 1.);
    float t = pT * .7 * uVein + (1. - ndv) * .9 + .05;
    vec3 tint = .5 + .5 * cos(6.2832 * (t + vec3(0., .33, .67)));
    c *= mix(vec3(1.), .55 + .6 * tint, .7 * uFlow);
  }`,
  // glazed stoneware: warm off-white glaze, iron speckles, fine crazing, orange-peel gloss
  5: `vec3 proc(vec3 p, inout float r, inout float h){
    p = p * uScale + uSeed;
    float mott = fbm3(p * .9) * .5 + .5;
    vec3 col = mix(vec3(.34, .26, .18), vec3(.52, .43, .31), mott);
    col = mix(col, vec3(.22, .16, .11), smoothstep(.5, .85, fbm3(p * .5 + 30.) * .5 + .5) * .6);
    float sp = smoothstep(.80, .86, snoise3(p * 24.) * .5 + .5);
    float sp2 = smoothstep(.82, .88, snoise3(p * 52. + 7.) * .5 + .5) * .8;
    float speck = max(sp, sp2) * (.4 + .6 * smoothstep(-.5, .5, snoise3(p * .7 + 3.)));
    col = mix(col, vec3(.07, .045, .03), speck * uVein);
    vec3 q = p * 5.5 + .3 * vec3(snoise3(p * 3.), snoise3(p * 3. + 5.), snoise3(p * 3. + 9.));
    float craze = (1. - smoothstep(0., .05, crackle3(q))) * smoothstep(-.3, .4, snoise3(p * .6 + 44.));
    col = mix(col, col * vec3(.62, .58, .55), craze * uFlow * .8);
    h = snoise3(p * 11.) * .5 + snoise3(p * 23.) * .25;
    r = 1. + craze * uFlow * .4;
    return col;
  }`,
  // brushed metal: fine grain running along the crystal, so highlights smear sideways
  6: `vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale;
    float g = snoise3(vec3(q.x * 55., q.y * 1.1 + uSeed, q.z * 55.)) * .5
            + snoise3(vec3(q.x * 150., q.y * 2.5 + uSeed, q.z * 150.)) * .35
            + snoise3(vec3(q.x * 18., q.y * .5, q.z * 18.) + 7.) * .3;
    h = g * uVein;
    r = 1. + g * .3 * uVein;
    return vec3(1. + g * .06 * uVein);
  }`,
  // titanium: cool grey, fine machining, and a heat tint whose color drifts up the crystal
  7: `vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale + uSeed;
    float band = fbm3(vec3(q.x * .35, q.y * .8, q.z * .35)) + p.y * .12;
    pFilm = 180. + 160. * smoothstep(-.5, .9, band);
    float fine = snoise3(vec3(q.x * 120., q.y * 1.5, q.z * 120.));
    h = fine * .6;
    r = 1. + fine * .12;
    return vec3(1. + fine * .03);
  }`,
  // iridescent: holographic foil, pastel colors flowing in liquid, satin-like folds
  8: `float pT;
  // holographic foil colors in the order they run: blue, lilac, pink, lilac, blue, mint, peach
  vec3 foil(float t){
    t = fract(t) * 7.;
    vec3 B = vec3(.32, .58, 1.), L = vec3(.62, .44, 1.), P = vec3(1., .44, .8), M = vec3(.38, .95, .8), A = vec3(1., .7, .48);
    float k = fract(t); k = k * k * (3. - 2. * k);
    return t < 1. ? mix(B, L, k) : t < 2. ? mix(L, P, k) : t < 3. ? mix(P, L, k) : t < 4. ? mix(L, B, k)
         : t < 5. ? mix(B, M, k) : t < 6. ? mix(M, A, k) : mix(A, B, k);
  }
  vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale + uSeed;
    // smooth, two-layer warp only: broad liquid bands, no crinkles
    vec3 w = q + 1.1 * vec3(snoise3(q * .4), snoise3(q * .4 + 3.), snoise3(q * .4 + 7.));
    w += .45 * vec3(snoise3(w * .8 + 1.), snoise3(w * .8 + 4.), snoise3(w * .8 + 9.));
    float f = sin(w.x * 1.9 + w.y * 1.3 + w.z * .9 + 1.8 * snoise3(w * .55));
    float g = sin(w.y * 2.8 - w.x * 1.1 + 1.4 * snoise3(w * .7 + 5.));
    pT = f * .55 + g * .25 + snoise3(w * .5 + 11.) * .15;
    pFilm = 260. + 300. * (.5 + .5 * f);
    h = f * .6 + g * .25;                       // the folds of the foil
    r = 1. - .25 * (.5 + .5 * f);
    return vec3(1.);
  }
  void procLate(inout vec3 c, vec3 n, vec3 v){
    float ndv = clamp(dot(n, v), 0., 1.);
    float t = pT * .85 + (1. - ndv) * .45 + n.x * .15 + n.y * .1 + .55;   // run through the whole foil palette
    vec3 pastel = mix(foil(t), vec3(.86, .86, 1.), .08);
    c = pastel * mix(.6, .82, uFlow);
    pEmit = pastel * .07 * uFlow;                                  // foil glows a little under any light
  }`,
  // gold: liquid satin folds with sharp crests, and a fine sandblasted sparkle
  9: `vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale + uSeed;
    vec3 w = q + .55 * vec3(snoise3(q * .45), snoise3(q * .45 + 3.), snoise3(q * .45 + 7.));
    float ph = w.y * 3.6 + w.x * .6 + 1.4 * snoise3(w * .55 + 2.);
    float wave = sin(ph);
    float crease = 1. - abs(cos(ph * .5));                     // thin folded edges between waves
    float grain = snoise3(p * 90.) * .6 + snoise3(p * 35. + 4.) * .4;
    h = (wave * .7 + crease * .45) * uVein + grain * .004;
    r = 1. + grain * .12 - crease * .3 * uVein;
    float warm = snoise3(q * .7 + 9.);
    return vec3(1. + grain * .05) * mix(vec3(1.), vec3(1.03, .94, .8), .5 + .5 * warm);
  }`,
  // wood: the crystal carved from a log. Growth rings are cylinders around a wavy axis,
  // so facets show flame and cathedral grain; fine pores run along the grain.
  10: `vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale;
    vec3 a = q - vec3(1.5 + sin(uSeed) * .7, 0., .9 + cos(uSeed) * .7);       // the log's heart, off to one side
    float tilt = .22 + .1 * sin(uSeed * 1.7);
    a.xy = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * a.xy;
    vec3 sq = q * vec3(.55, .14, .55) + uSeed;
    vec3 d = a + .45 * vec3(snoise3(sq), 0., snoise3(sq + 5.));               // grain that wanders
    float rad = length(d.xz) + .05 * snoise3(q * vec3(1.6, .35, 1.6) + 2.);
    float ring = fract(rad * 7.5 + .35 * snoise3(vec3(rad * 3., a.y * .3, uSeed)));   // uneven ring widths
    float late = pow(ring, 3.2);                                                // dark latewood at each ring's edge
    float pores = smoothstep(.5, .85, snoise3(vec3(d.x * 70., a.y * 2.5, d.z * 70.)));
    float figure = fbm3(q * vec3(1.2, .25, 1.2) + 7.) * .5 + .5;
    vec3 honey = vec3(.42, .18, .06), amber = vec3(.2, .078, .026), walnut = vec3(.075, .03, .013), ebony = vec3(.02, .008, .004);
    vec3 lightW = uFlow < 1. ? mix(honey, amber, uFlow) : mix(amber, walnut * 1.4, uFlow - 1.);
    vec3 darkW  = uFlow < 1. ? mix(amber * .7, walnut, uFlow) : mix(walnut, ebony, uFlow - 1.);
    vec3 col = mix(lightW, darkW, clamp(late * .9 * uVein + (1. - figure) * .25, 0., 1.));
    col *= .85 + .3 * figure;
    col = mix(col, darkW * .6, pores * .4);
    h = -late * .35 * uVein - pores * .12;
    r = 1. + pores * .25 + late * .15;
    return col;
  }`,
  // statement marble: thick branching veins from warped ridged noise, cloudy body,
  // and three stones: Calacatta (white, gray and gold), Nero Marquina (black, white), Verde (green, white)
  11: `float ridge(vec3 p){ return 1. - abs(snoise3(p)); }
  vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale + uSeed;
    // a few long rivers: diagonal bands bent by slow noise, of varying width
    float d = q.x * .7 + q.y * .45 - q.z * .3 + 1.5 * fbm3(q * .3) + .25 * snoise3(q * 1.4);
    float band = abs(sin(d * 3.4));
    float wid = mix(2.5, 14., smoothstep(-.5, .7, snoise3(q * .45 + 3.)));     // thick in places, thin in others
    float main = smoothstep(.25, .75, pow(1. - band, wid)) * smoothstep(-.8, .1, snoise3(q * .6 + 7.));
    main *= .75 + .25 * snoise3(q * 3. + 2.);                                   // mottled inside, not flat paint
    float d2 = q.y * .9 - q.x * .5 + q.z * .4 + 1.2 * fbm3(q * .45 + 5.);
    float near = smoothstep(.6, .1, band);                                     // branches only grow near a river
    float side = pow(1. - abs(sin(d2 * 5.5)), 40.) * near * .9;
    float hair = pow(1. - abs(snoise3(q * vec3(1.6, 2.4, 1.6) + 9.)), 40.) * .45 * smoothstep(0., .5, snoise3(q * .5 + 1.));
    float halo = pow(1. - band, 2.5) * .5 * (.6 + .4 * fbm3(q * 2. + 4.));   // smoky drift around the rivers
    vec3 w = q;
    float v = clamp((main + side + hair) * uVein, 0., 1.);
    float cloud = fbm3(q * 1.3 + 13.) * .5 + .5;
    float kind = floor(uFlow + .5);
    vec3 body, vein, tint;
    if (kind < .5) {          // Calacatta
      body = mix(vec3(.80, .78, .75), vec3(.9, .89, .87), cloud);
      vein = mix(vec3(.09, .09, .1), vec3(.36, .22, .07), smoothstep(.2, .8, snoise3(w * .7 + 2.) * .5 + .5));
      tint = vec3(.6, .58, .56);
    } else if (kind < 1.5) {  // Nero Marquina
      body = mix(vec3(.012, .012, .014), vec3(.035, .034, .036), cloud);
      vein = vec3(.85, .84, .82);
      tint = vec3(.06, .06, .065);
    } else {                  // Verde
      body = mix(vec3(.012, .06, .035), vec3(.04, .14, .08), cloud);
      vein = mix(vec3(.75, .8, .74), vec3(.2, .45, .3), hair / max(main + side + hair, .001));
      tint = vec3(.05, .16, .09);
    }
    vec3 col = mix(body, tint, halo * uVein);
    col = mix(col, vein, v);
    h = -v * .3;
    r = 1. + v * .3;
    return col;
  }`,
  // leather: rounded pebbles of mixed sizes, parted by fine creases that come and go, over soft folds.
  // The cells also return their slope, so the relief stays smooth up close, and fades before it gets too fine to draw.
  12: `vec4 cells(vec3 p){                        // x: distance to the crease, yzw: its slope
    vec3 i = floor(p), f = fract(p), r1 = vec3(1.), r2 = vec3(1.);
    float d1 = 8., d2 = 8.;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++){
      vec3 g = vec3(float(x), float(y), float(z));
      vec3 r = g + .15 + .7 * n_hash33(i + g) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; } else if (d < d2) { d2 = d; r2 = r; }
    }
    d1 = sqrt(d1); d2 = sqrt(d2);
    return vec4(d2 - d1, r1 / max(d1, 1e-3) - r2 / max(d2, 1e-3));
  }
  // a pebble's profile: x: height (0 in the crease, 1 on top), y: how steep it is there
  vec2 pebble(float d, float w){
    float e = sqrt(d * d + .0016), t = clamp(e / w, 0., 1.), k = 1. - t;
    return vec2(1. - k * k * k, 3. * k * k / w * d / e);
  }
  vec3 proc(vec3 p, inout float r, inout float h){
    vec3 s = p * uScale + uSeed;
    // folds: round ridges with tight valleys, bent by slow noise and flattening out in places
    vec3 w = s * 1.05 + .7 * vec3(snoise3(s * .4), snoise3(s * .4 + 3.), snoise3(s * .4 + 7.));
    float a = sin(w.y * 1.7 + w.x * 2.3 + 1.3 * snoise3(w * .5 + 2.));
    float ridge = sqrt(a * a + .02), calm = smoothstep(-.5, .5, snoise3(s * .45 + 20.));
    float fold = ridge * calm * uFold;
    float valley = (1. - smoothstep(.14, .65, ridge)) * calm * min(uFold, 1.);
    pFold = fold * .32;

    vec3 q = p * uScale * 38.;
    float px = length(fwidth(q));                                  // pebbles per pixel
    q += uSeed;
    q += .26 * vec3(snoise3(q * .75), snoise3(q * .75 + 3.), snoise3(q * .75 + 6.));   // curved outlines, not shards
    vec3 st = vec3(1., 1.25, 1.);                                  // a little wider than tall, as hide stretches
    vec4 c1 = cells(q * st), c2 = cells(q * st * 2.1 + 7.);
    vec2 big = pebble(c1.x, .5), small = pebble(c2.x, .5);
    float deep = .4 + .6 * smoothstep(-.6, .5, snoise3(s * 2.6 + 11.));   // creases fade, so neighbours run together
    float mix2 = .22 + .3 * smoothstep(-.1, .7, snoise3(s * 1.5 + 31.));  // patches of finer grain
    float f1 = 1. - smoothstep(.28, .75, px), f2 = 1. - smoothstep(.12, .35, px);
    pGrad = (big.y * c1.yzw * deep * f1 + small.y * c2.yzw * mix2 * f2) * st * 38. * uScale;
    float crease = (1. - big.x) * deep * f1, fine = (1. - small.x) * mix2 * f2;

    float mott = fbm3(s * 1.3 + 5.);
    vec3 tan = vec3(.25, .125, .062), brown = vec3(.052, .0245, .015), dark = vec3(.014, .0095, .008);
    vec3 col = uFlow < 1. ? mix(tan, brown, uFlow) : mix(brown, dark, uFlow - 1.);
    col *= 1. + .3 * mott;
    col = mix(col, col * vec3(1.75, 1.55, 1.3), clamp(crease * .8 + fine * .5, 0., 1.) * uVein * .7);   // the dye is thinner in the creases
    col = mix(col, col * vec3(1.35, 1.3, 1.25), smoothstep(.75, 1., ridge) * calm * min(uFold, 1.) * uVein * .5);   // rubbed lighter on the ridges
    col *= 1. - .6 * valley;
    r = 1. + crease * .5 + fine * .25 + .12 * mott + valley * .4 + .3 * smoothstep(.15, .6, px);   // grain too fine to draw still dulls the shine
    return col;
  }`,
  // rubble pavement: irregular stones set in glossy mortar. Stones are 3D cells with chipped,
  // noisy outlines; each stone gets its own tone; the mortar is smooth and wet-looking.
  // soap bar: soft marbled swirls, gentle water-worn ridges, a few tiny pits; it glows a little like wax
  15: `vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale + uSeed;
    vec3 w = q + 1.2 * vec3(snoise3(q * .35), snoise3(q * .35 + 4.), snoise3(q * .35 + 8.));
    float m = sin(w.x * 1.1 + w.y * .7 + 2.4 * snoise3(w * .35));
    float marb = smoothstep(.15, .85, m) * uVein, vein = (1. - smoothstep(0., .1, abs(m + .1))) * uVein;
    vec3 rq = q * 3.2 + 1.4 * vec3(snoise3(q * .5 + 2.), snoise3(q * .5 + 6.), snoise3(q * .5 + 9.));
    float rid = sin(rq.y * 3. + rq.x * 1.1 + 2.6 * snoise3(rq * .22));
    rid = rid * (1. - .4 * abs(rid));                          // rounded crests, like melted soap
    float grain = snoise3(q * 30.) * .5 + snoise3(q * 70. + 3.) * .25;
    float pit = pores3(q * 6. + 21.) * smoothstep(.1, .6, snoise3(q * .6 + 50.));
    vec3 col = vec3(.93 + .07 * snoise3(q * 1.7 + 12.));
    col = mix(col, vec3(1.7, 1.66, 1.62), clamp(marb * .75, 0., 1.));   // creamy swirls folded through the soap
    col = mix(col, col * .7, clamp(vein * .5, 0., 1.));
    col *= 1. - pit * .25;
    h = rid * .8 + grain * .012 - pit * .5;
    r = 1. + grain * .06 + pit * .15;
    return col;
  }
  void procLate(inout vec3 c, vec3 n, vec3 v){
    float g = 1. - clamp(dot(n, v), 0., 1.);
    pEmit = c * (.06 + .12 * g * g);                            // light glowing through the soft edges
  }`,
  // a rainbow film whose thickness swirls and drains thin toward the top (the devices page's oil)
  14: `float pD;
  vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale * .6 + uSeed;
    q += vec3(snoise3(q * .7), snoise3(q * .7 + 5.2), snoise3(q * .7 + 9.1)) * 1.5 * uVein;
    float sw = snoise3(q * .9) * .8 + snoise3(q * 2.2 + 4.) * .2;
    float hgt = clamp(p.y / 2.2, -1., 1.);
    pD = uFlow * mix(1.3, .12, smoothstep(-1.1, 1.1, hgt + sw * .45 * uVein)) * (1. + .5 * sw * uVein);
    return vec3(1.);
  }
  // the colors a soap film pD nanometres thick reflects, painted over a dark glossy body
  void procLate(inout vec3 c, vec3 n, vec3 v){
    float cosi = clamp(dot(n, v), 0., 1.), cosT = sqrt(1. - (1. - cosi * cosi) / 1.769);
    float F = .02 + .98 * pow(1. - cosi, 5.);
    vec3 acc = vec3(0.), ws = vec3(0.);
    for (int i = 0; i < 9; i++){
      float lam = 400. + float(i) * 37.5, cd = cos(16.713 * pD * cosT / lam);
      float R = 2. * F * (1. - cd) / (1. + F * F - 2. * F * cd);
      vec3 w = vec3(exp(-pow((lam - 600.) / 42., 2.)) + .3 * exp(-pow((lam - 440.) / 24., 2.)),
                    exp(-pow((lam - 545.) / 40., 2.)), exp(-pow((lam - 452.) / 30., 2.)));
      acc += R * w; ws += w;
    }
    vec3 f = acc / ws; float l = dot(f, vec3(.3333)); f = max(l + (f - l) * 1.8, 0.);
    f = 1. - exp(-f * 9.);
    c = vec3(.02) + f * .55 * uCoatBump;
    pEmit = f * .1 * uCoatBump;
  }`,
  13: `vec4 stones(vec3 p){                       // x: distance to the border, yzw: the stone's id
    vec3 i = floor(p), f = fract(p);
    float d1 = 8., d2 = 8.; vec3 id = vec3(0.);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++){
      vec3 g = vec3(float(x), float(y), float(z));
      vec3 o = i + g;
      vec3 rr = g + .15 + .7 * n_hash33(o) - f;
      float d = dot(rr, rr);
      if (d < d1) { d2 = d1; d1 = d; id = n_hash33(o + 31.); } else if (d < d2) d2 = d;
    }
    return vec4(sqrt(d2) - sqrt(d1), id);
  }
  vec3 proc(vec3 p, inout float r, inout float h){
    vec3 q = p * uScale * 2.3 + uSeed;
    vec3 qw = q + .14 * vec3(snoise3(q * 2.2), snoise3(q * 2.2 + 3.), snoise3(q * 2.2 + 6.));
    vec4 st = stones(qw);
    float chip = .5 * snoise3(q * 9.) + .3 * snoise3(q * 22. + 4.);           // ragged, chipped outlines
    float gw = (.02 + .05 * uVein) * (1. + .6 * st.w);                        // each joint a different width
    float stone = smoothstep(gw, gw + .035, st.x + chip * .05);
    float ruff = fbm3(q * 7. + st.yzw * 9.) * .6 + snoise3(q * 30.) * .25 + snoise3(q * 70.) * .15;
    float dome = smoothstep(0., .4, st.x);
    vec3 sand = vec3(.36, .27, .15), ochre = vec3(.28, .19, .09), grey = vec3(.22, .2, .17);
    vec3 sc = mix(mix(sand, ochre, st.y), grey, st.z * .6) * (.7 + .45 * st.w);
    sc *= .7 + .55 * (ruff * .5 + .5);                                       // pitted, sandy face
    vec3 mortar = vec3(.05, .036, .022) * (.8 + .3 * fbm3(q * 1.5 + 9.));
    float grit = smoothstep(.72, .9, snoise3(q * 26. + 2.)) * (1. - stone); // loose sand in the joints
    mortar = mix(mortar, sand * .8, grit);
    vec3 col = mix(mortar, sc, stone);
    h = stone * (.55 + .25 * dome + ruff * .35) + grit * .15;
    r = mix(mix(.55, .2, uFlow), 1.5, stone);
    return col;
  }`,
};

// three.js ignores a material's envMapIntensity when the light comes from the scene's environment, so the
// shader scales reflections itself. expr: a GLSL number to multiply them by
const scaleReflections = (frag, expr) => frag.replace('#include <envmap_physical_pars_fragment>',
  THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('* envMapIntensity', `* envMapIntensity * ${expr}`));

function procMaterial(o, kind, set){
  const m = new THREE.MeshPhysicalMaterial(o);
  const u = m.userData.u = {uVein:{value:1}, uScale:{value:1}, uSeed:{value:Math.random() * 60}, uBump:{value:0}, uSmudge:{value:0.06}, uFlow:{value:1}, uCoatBump:{value:0}, uFold:{value:0}};
  for (const k in set) u[k].value = set[k];
  const env0 = m.envMapIntensity;                       // the Reflection slider, relative to the preset
  u.uEnv = {get value(){ return m.envMapIntensity / env0; }};
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, {uMorph:(m.userData.morph || MORPHU).uMorph});   // a component sets its own
    // mid-morph, the texture slides from its place on the old shape (uv) to its place on the new one (uvB)
    sh.vertexShader = 'varying vec3 vObjPos;\nattribute vec2 uvB;\nuniform vec4 uMorph;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', 'vec2 uvMid = mix(uv, uvB, uMorph.x);\n#define uv uvMid\n#include <uv_vertex>\n#undef uv')
      .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n  vObjPos = transformed;');
    sh.fragmentShader = 'varying vec3 vObjPos;\nuniform float uVein, uScale, uSeed, uBump, uSmudge, uFlow, uCoatBump, uFold, uEnv;\nfloat pFilm = -1., pFold = 0.;\nvec3 pGrad = vec3(0.);\nvec3 pEmit = vec3(0.);\n' + NOISE_GLSL + '\n' + PATTERNS[kind] +
      (PATTERNS[kind].includes('procLate') ? '' : '\nvoid procLate(inout vec3 c, vec3 n, vec3 v){}') + '\n' +
      scaleReflections(sh.fragmentShader, 'uEnv')
      .replace('#include <map_fragment>', `#include <map_fragment>
  float pR = 1., pH = 0.;
  diffuseColor.rgb *= proc(vObjPos, pR, pH);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += pEmit;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef USE_IRIDESCENCE
    if (pFilm >= 0.) material.iridescenceThickness = pFilm;   // film thickness that wanders
  #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor * pR + uSmudge * smoothstep(.15, .75, fbm3(vObjPos * 1.4 + uSeed) * .5 + .5), .02, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (uBump + uFold > 0.) {               // relief from the pattern's height; pGrad: the slope, from patterns that know it
    vec2 dH = vec2(dFdx(pH) + dot(pGrad, dFdx(vObjPos)), dFdy(pH) + dot(pGrad, dFdy(vObjPos))) * uBump + vec2(dFdx(pFold), dFdy(pFold));
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 R1 = cross(sy, normal), R2 = cross(normal, sx);
    float det = dot(sx, R1) * faceDirection;
    normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2));
  }
  procLate(diffuseColor.rgb, normal, normalize(vViewPosition));`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
  #ifdef USE_CLEARCOAT
    clearcoatNormal = normalize(mix(clearcoatNormal, normal, uCoatBump));   // ripples in the glaze
  #endif`);
  };
  m.customProgramCacheKey = () => 'proc' + kind;
  return m;
}

export {P, Q, phys, scaleReflections};
