// ---------- devices: rounded bodies built in code. Sizes are in the same units as the
// crystal's, so every material's 3D pattern keeps its scale.
import * as THREE from 'three';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {$, wake} from '../core/util.js';
import {page, state} from '../core/state.js';
import {scene} from '../core/renderer.js';
import {HOME, goal, stopFling, view} from '../core/turntable.js';
import {BURST, transition} from '../core/transition.js';
import {bloom} from '../core/post.js';
import {fromHash, show} from '../core/library-ui.js';
import {MATERIALS} from '../materials/library.js';
import {scaleReflections} from '../materials/solid.js';
import {warmUp} from '../core/loop.js';

let device, bodies = [];
const devBox = new THREE.Box3(), NO_TURN = new THREE.Matrix4();
page.paint = mat => { for (const b of bodies) b.material = mat; };
page.tags = m => `${device.name} · ${m.tags.replace(/<br>| \/ /g, ' · ')}`;
page.caustic = () => state.current?.mat?.transmission > 0 ? 1 : 0;   // only see-through materials focus light
page.shadowBox = () => [devBox.setFromObject(state.wrap), NO_TURN];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const seeded = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// a rounded rectangle outline, centered
function rrect(w, h, r){
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  return s;
}
// a rounded slab: w x h, d thick (along z), corner radius r, edges rounded all the way round.
// warp(p, n) can bend it afterwards (watch straps).
function slab(w, h, d, r, o = {}){
  const b = o.bevel ?? Math.min(d * .48, r * .95), seg = o.seg ?? 10;
  const core = d - 2 * b;
  const g = new THREE.ExtrudeGeometry(rrect(w - 2 * b, h - 2 * b, Math.max(r - b, .002)),
    {depth:Math.max(core, 1e-4), bevelEnabled:true, bevelThickness:b, bevelSize:b, bevelSegments:seg, curveSegments:o.curve ?? 14});
  g.translate(0, 0, -Math.max(core, 1e-4) / 2);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4); g.dispose();
  m.computeVertexNormals();
  // the flat faces stay perfectly flat (the fan triangles would otherwise lean)
  const p = m.attributes.position, n = m.attributes.normal, zc = d / 2 - 1e-4;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) >= zc) n.setXYZ(i, 0, 0, Math.sign(p.getZ(i)));
  if (o.warp) { const P = V(0, 0, 0), N = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i); N.fromBufferAttribute(n, i); o.warp(P, N); p.setXYZ(i, P.x, P.y, P.z); n.setXYZ(i, N.x, N.y, N.z); } }
  boxUV(m); m.computeBoundingBox();
  return m;
}
// texture coordinates projected from the nearest side (for woven / carbon textures)
function boxUV(g){
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = az >= ax && az >= ay ? [p.getX(i), p.getY(i)] : ax >= ay ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getZ(i)];
    uv[i * 2] = u * .5; uv[i * 2 + 1] = v * .5;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// a flat rounded panel facing +z, with 0..1 texture coordinates
function panel(w, h, r){
  const g = new THREE.ShapeGeometry(rrect(w, h, r), 24), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
  return g;
}

// fixed parts: screen glass, camera glass, keys
const screenTex = new THREE.CanvasTexture(document.createElement('canvas'));
screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 16;
const screenMat = new THREE.MeshPhysicalMaterial({color:0x000000, emissive:0xffffff, emissiveMap:screenTex, emissiveIntensity:1,
  roughness:.05, metalness:0, clearcoat:1, clearcoatRoughness:.02});
// alpha 2 marks the screen's pixels for the final pass, which then leaves their colors alone (see post.js)
// (reflections are turned down: a real screen outshines them, and they would grey out its blacks)
screenMat.onBeforeCompile = sh => { sh.fragmentShader = scaleReflections(sh.fragmentShader, '.35').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.a = 2.;'); };
// a camera lens seen from outside: black glass with a blue-violet coating and a bright inner ring
const lensTex = (() => { const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), m = N / 2;
  const r = g.createRadialGradient(m, m, 0, m, m, m);
  r.addColorStop(0, '#010103'); r.addColorStop(.18, '#03040a'); r.addColorStop(.26, '#16204a'); r.addColorStop(.31, '#04050b');
  r.addColorStop(.5, '#07080f'); r.addColorStop(.58, '#1a1f33'); r.addColorStop(.62, '#05060a'); r.addColorStop(.78, '#0a0b12');
  r.addColorStop(.84, '#3a3e4a'); r.addColorStop(.87, '#08090c'); r.addColorStop(1, '#101115');
  g.fillStyle = r; g.fillRect(0, 0, N, N);
  // coated elements catch the light as faint colored crescents
  for (const [rad, col, a0] of [[.22, 'rgba(90,120,255,.55)', 3.6], [.42, 'rgba(120,255,190,.25)', .6], [.55, 'rgba(255,120,220,.22)', 2.2]]) {
    g.strokeStyle = col; g.lineWidth = N * .018; g.beginPath(); g.arc(m, m, rad * m, a0, a0 + 1.1); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
const polish = new THREE.MeshPhysicalMaterial({color:0xd4d6db, metalness:1, roughness:.12, envMapIntensity:1.4});
const lensMat = new THREE.MeshPhysicalMaterial({color:0xffffff, map:lensTex, roughness:.08, metalness:.1, clearcoat:1, clearcoatRoughness:.01,
  iridescence:.5, iridescenceIOR:1.7, iridescenceThicknessRange:[250, 550]});
const darkMat = new THREE.MeshPhysicalMaterial({color:0x08080a, roughness:.5, metalness:0, clearcoat:.25, clearcoatRoughness:.4});
const backMat = new THREE.MeshPhysicalMaterial({color:0x2a2c31, roughness:.45, metalness:.6});
const glassDark = new THREE.MeshPhysicalMaterial({color:0x0d0e12, roughness:.12, metalness:.2, clearcoat:1, clearcoatRoughness:.03});
const flashMat = new THREE.MeshPhysicalMaterial({color:0xe9e2cf, roughness:.35, metalness:0, clearcoat:1, clearcoatRoughness:.05});
const grilleMat = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#fff'; for (let y = 4; y < 256; y += 8) for (let x = 4 + (y / 8 % 2) * 4; x < 64; x += 8) { g.beginPath(); g.arc(x, y, 1.7, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); return new THREE.MeshBasicMaterial({color:0x000000, alphaMap:t, transparent:true, opacity:.85}); })();

function body(geo, x = 0, y = 0, z = 0){ const m = new THREE.Mesh(geo); m.position.set(x, y, z); bodies.push(m); return m; }
function part(geo, mat, x = 0, y = 0, z = 0){ const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; }
const disc = (r, h, seg = 64) => { const g = new THREE.CylinderGeometry(r, r, h, seg); g.rotateX(Math.PI / 2); return g; };   // a puck facing z
// a lens on the back (-z): a raised ring in the body's material, then the glass, set slightly in
function lens(g, x, y, z, r){
  const ring = body(disc(r * 1.3, .05), x, y, z - .025); boxUV(ring.geometry); g.add(ring);
  g.add(part(disc(r * 1.16, .054), polish, x, y, z - .027));         // a thin polished bezel inside the ring
  g.add(part(disc(r * 1.08, .056), darkMat, x, y, z - .028));
  const glass = part(new THREE.CircleGeometry(r * 1.04, 64), lensMat, x, y, z - .0565); glass.rotation.y = Math.PI; g.add(glass);
}
// a side button: a slim bar standing just proud of a flat edge
function button(g, len, x, y, z = 0, along = 'y', mat){
  const geo = slab(len, .045, .075, .022, {bevel:.012, seg:3, curve:6});
  const b = mat ? part(geo, mat, x, y, z) : body(geo, x, y, z);
  if (along === 'y') b.rotation.z = Math.PI / 2;
  g.add(b); return b;
}
// a dark detail lying on a face: n = which way the face looks
function inlay(g, geo, mat, x, y, z, n){
  const m = part(geo, mat, x, y, z);
  if (n === '-y') m.rotation.x = Math.PI / 2; else if (n === '+y') m.rotation.x = -Math.PI / 2; else if (n === '-z') m.rotation.y = Math.PI;
  else if (n === '+x') m.rotation.y = Math.PI / 2; else if (n === '-x') m.rotation.y = -Math.PI / 2;
  g.add(m); return m;
}

// flat sides, crisp edges, tight corners. screen = the front glass (edge to edge); bezel = black
// border drawn into the screen image
const DEVICES = [
  {name:'Phone', turns:true, size:.88, pitch:0, yaw:-.35,
   screen:{w:1.94, h:4.11, r:.24, bezel:.045, island:true, kind:'phone'},
   build(g){
     const W = 2, H = 4.17, d = .2, r = .27, b = .028;
     g.add(body(slab(W, H, d, r, {bevel:b, seg:5, curve:20})));
     // buttons on the flat band: action + volume on the left, power + a flush glass control on the right
     button(g, .22, -W / 2 - .004, 1.28); button(g, .4, -W / 2 - .004, .8); button(g, .4, -W / 2 - .004, .3);
     button(g, .6, W / 2 + .004, .85); button(g, .34, W / 2 + .001, -.42, 0, 'y', glassDark);
     // bottom edge: port and speaker holes
     inlay(g, panel(.3, .055, .027), darkMat, 0, -H / 2 - .001, 0, '-y');
     for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) inlay(g, new THREE.CircleGeometry(.014, 16), darkMat, sx * (.34 + k * .06), -H / 2 - .001, 0, '-y');
     // antenna lines: thin dark breaks across the metal band
     for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
       g.add(part(new THREE.BoxGeometry(.012, .026, .13), darkMat, sx * (W / 2 - .004), sy * 1.62, 0));
       g.add(part(new THREE.BoxGeometry(.026, .012, .13), darkMat, sx * .6, sy * (H / 2 - .004), 0));
     }
     // camera bar across the top of the back, three lenses, flash and sensor
     const by = H / 2 - .62, bz = -d / 2;
     g.add(body(slab(W - .1, 1.1, .1, r - .05, {bevel:.03, seg:4, curve:16}), 0, by, bz - .015));
     const z = bz - .065;
     lens(g, -.56, by + .26, z, .165); lens(g, -.56, by - .26, z, .165); lens(g, -.12, by, z, .165);
     g.add(part(disc(.07, .02), flashMat, .58, by + .22, z - .008));
     g.add(part(disc(.05, .02), glassDark, .58, by - .2, z - .008));
     g.add(part(disc(.018, .02), darkMat, .3, by + .3, z - .008));
     return d;
   }},
  {name:'Tablet', turns:true, size:.76, pitch:0, yaw:-.3,
   screen:{w:3.46, h:4.56, r:.2, bezel:.12, side:true, kind:'tablet'},
   build(g){
     const W = 3.5, H = 4.6, d = .1, r = .22, b = .02;
     g.add(body(slab(W, H, d, r, {bevel:b, seg:4, curve:20})));
     button(g, .42, 1.15, H / 2 + .003, 0, 'x'); button(g, .3, W / 2 + .003, 1.75); button(g, .3, W / 2 + .003, 1.38);
     const bz = -d / 2;
     g.add(body(slab(.5, .92, .045, .2, {bevel:.02, seg:3, curve:14}), 1.3, 1.85, bz - .01));
     lens(g, 1.3, 2.05, bz - .033, .12); lens(g, 1.3, 1.67, bz - .033, .1);
     g.add(part(disc(.04, .016), flashMat, 1.48, 1.86, bz - .035));
     return d;
   }},
  {name:'Laptop', size:.64, pitch:.34, yaw:-.28,
   screen:{w:5.55, h:3.6, r:.17, bezel:.1, cam:true, kind:'laptop'},
   build(g){
     const W = 5.6, D = 3.95, t = .14, lt = .07, r = .2;
     const base = body(slab(W, D, t, r, {bevel:.035, seg:5, curve:16})); base.rotation.x = -Math.PI / 2; g.add(base);
     const top = t / 2 + .0015;
     // keyboard well with black keys, the speaker grilles beside it, a big trackpad below
     inlay(g, panel(4.5, 1.72, .09), darkMat, 0, top, -.78, '+y');
     const cols = 14, rows = 6, kw = 4.36 / cols, keyGeo = slab(kw - .05, .24, .04, .04, {bevel:.012, seg:2, curve:3});
     const fnGeo = slab(kw - .05, .12, .04, .03, {bevel:.012, seg:2, curve:3});
     const keys = new THREE.InstancedMesh(keyGeo, darkMat, cols * (rows - 1)), fns = new THREE.InstancedMesh(fnGeo, darkMat, cols);
     const M = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2), one = V(1, 1, 1);
     let k = 0;
     for (let c = 0; c < cols; c++) { M.compose(V(-2.18 + kw / 2 + c * kw, top + .006, -1.55), Q, one); fns.setMatrixAt(c, M); }
     for (let rr = 1; rr < rows; rr++) for (let c = 0; c < cols; c++) { M.compose(V(-2.18 + kw / 2 + c * kw, top + .006, -1.62 + rr * .29), Q, one); keys.setMatrixAt(k++, M); }
     g.add(keys, fns);
     for (const sx of [-1, 1]) inlay(g, panel(.36, 1.7, .05), grilleMat, sx * 2.52, top + .001, -.78, '+y');
     inlay(g, panel(2.62, 1.62, .1), darkMat, 0, top, .98, '+y');
     const pad = body(slab(2.6, 1.6, .01, .09, {bevel:.004, seg:2, curve:10}), 0, top + .001, .98); pad.rotation.x = -Math.PI / 2; g.add(pad);
     // ports: two USB-C and a magnetic charger on the left; HDMI, card slot and USB-C on the right
     const port = (w, h, r) => panel(w, h, r);
     for (const z of [-1.0, -.72]) inlay(g, port(.17, .045, .022), darkMat, -W / 2 - .001, 0, z, '-x');
     inlay(g, port(.3, .045, .022), darkMat, -W / 2 - .001, 0, -1.42, '-x');
     inlay(g, new THREE.CircleGeometry(.024, 24), darkMat, -W / 2 - .001, 0, -.38, '-x');
     inlay(g, port(.22, .05, .008), darkMat, W / 2 + .001, 0, -1.38, '+x');
     inlay(g, port(.3, .018, .006), darkMat, W / 2 + .001, 0, -.95, '+x');
     inlay(g, port(.17, .045, .022), darkMat, W / 2 + .001, 0, -.62, '+x');
     inlay(g, panel(.7, .03, .015), darkMat, 0, 0, D / 2 + .001, '+z');   // finger lip
     // hinge and lid
     const hinge = new THREE.Group(); hinge.position.set(0, t / 2, -D / 2 + .07); hinge.rotation.x = -.3; g.add(hinge);
     const bar = part(new THREE.CylinderGeometry(.045, .045, 4.4, 24), darkMat, 0, .02, -.01); bar.rotation.z = Math.PI / 2; hinge.add(bar);
     const lid = body(slab(W, 3.65, lt, r, {bevel:.022, seg:4, curve:16}), 0, 3.65 / 2 + .015, lt / 2); hinge.add(lid);
     device.screenParent = lid;
     return lt;
   }},
];

function wallpaper(g, w, h, R){
  // silky color: a deep base, soft blobs blurred together, a glossy ribbon of light, darker toward the top for the clock
  const hue = R() * 360, pal = [hue, hue + 35 + R() * 35, hue + 150 + R() * 60, hue - 45];
  const base = g.createLinearGradient(0, 0, w * .3, h);
  base.addColorStop(0, `hsl(${pal[0]} 70% 14%)`); base.addColorStop(1, `hsl(${pal[3]} 75% 22%)`);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.save(); g.filter = `blur(${Math.round(Math.max(w, h) * .05)}px) saturate(2) brightness(1.25)`;
  for (let i = 0; i < 7; i++) {
    const x = R() * w, y = (.25 + R() * .85) * h, r = (.3 + R() * .4) * Math.max(w, h);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `hsl(${pal[i % 4]} ${80 + R() * 20}% ${48 + R() * 16}% / .9)`); gr.addColorStop(1, `hsl(${pal[i % 4]} 90% 50% / 0)`);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  g.globalCompositeOperation = 'screen'; g.strokeStyle = `hsl(${pal[1]} 100% 80% / .35)`; g.lineWidth = Math.min(w, h) * .09; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-w * .1, h * (.55 + R() * .2)); g.bezierCurveTo(w * .3, h * .35, w * .6, h * .95, w * 1.1, h * (.5 + R() * .2)); g.stroke();
  g.restore();
  const top = g.createLinearGradient(0, 0, 0, h * .45);
  top.addColorStop(0, 'rgba(0,0,0,.32)'); top.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = top; g.fillRect(0, 0, w, h * .45);
}
// status bar: time on the left, signal, wifi and battery on the right
function statusBar(g, iw, y, s, time){
  g.save(); g.fillStyle = '#fff'; g.font = `600 ${s}px Inter, system-ui`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(time, s * 1.6, y);
  let x = iw - s * 1.5;
  g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = s * .08;
  g.beginPath(); g.roundRect(x - s * 1.85, y - s * .42, s * 1.7, s * .84, s * .24); g.stroke();
  g.beginPath(); g.roundRect(x - s * 1.75, y - s * .32, s * 1.3, s * .64, s * .16); g.fill();
  g.beginPath(); g.roundRect(x - s * .1, y - s * .16, s * .1, s * .32, s * .05); g.fill();
  x -= s * 2.6;
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x, y + s * .38, s * (.25 + i * .25), -Math.PI * .75, -Math.PI * .25); g.lineWidth = s * .13; g.strokeStyle = '#fff'; g.stroke(); }
  x -= s * 1.7;
  for (let i = 0; i < 4; i++) g.fillRect(x + i * s * .3, y + s * .35 - s * (.2 + i * .18), s * .2, s * (.2 + i * .18));
  g.restore();
}
let userImage = null, imgFill = true, wallSeed = 7;
let landscape = false;
const turned = () => landscape && device.turns;
function drawScreen(){
  wake();
  const S = device.screen, px = 2800 / Math.max(S.w, S.h), W = Math.round(S.w * px), H = Math.round(S.h * px);
  const c = screenTex.image;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; screenTex.dispose(); }   // new size: upload a fresh texture
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  const b = S.bezel * px, rr = Math.max(S.r * px - b * .6, 6);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.save();
  const rot = turned(), LW = rot ? H : W, LH = rot ? W : H;
  if (rot) g.setTransform(0, 1, -1, 0, W, 0);       // the device lies on its side: draw the picture upright
  g.beginPath(); g.roundRect(b, b, LW - 2 * b, LH - 2 * b, rr); g.clip();
  const iw = LW - 2 * b, ih = LH - 2 * b;
  if (userImage) {
    const k = (imgFill ? Math.max : Math.min)(iw / userImage.width, ih / userImage.height);
    const dw = userImage.width * k, dh = userImage.height * k;
    g.fillStyle = '#000'; g.fillRect(b, b, iw, ih);
    g.drawImage(userImage, b + (iw - dw) / 2, b + (ih - dh) / 2, dw, dh);
  } else {
    g.translate(b, b); wallpaper(g, iw, ih, seeded(wallSeed));
    g.fillStyle = 'rgba(255,255,255,.96)'; g.textAlign = 'center';
    const now = new Date(), time = now.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}).replace(/\s?[AP]M/i, '');
    const day = now.toLocaleDateString([], {weekday:'long', month:'long', day:'numeric'});
    if (S.kind === 'laptop') {
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, iw, ih * .032);
      g.fillStyle = 'rgba(255,255,255,.92)'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = `500 ${ih * .019}px Inter, system-ui`;
      g.fillText(`${day.split(',')[0].slice(0, 3)} ${time}`, iw - ih * .03, ih * .016);
      // dock: a frosted shelf with a row of colorful app tiles
      const n = 9, t = ih * .062, gap = t * .28, dw = n * t + (n + 1) * gap, dx = (iw - dw) / 2, dy = ih * .9;
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.roundRect(dx, dy, dw, t + gap * 2, t * .38); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = ih * .0012; g.stroke();
      for (let i = 0; i < n; i++) {
        const R = seeded(wallSeed * 7 + i), x = dx + gap + i * (t + gap), hh = R() * 360, grd = g.createLinearGradient(0, dy + gap, 0, dy + gap + t);
        grd.addColorStop(0, `hsl(${hh} 85% 66%)`); grd.addColorStop(1, `hsl(${hh + 20} 80% 46%)`);
        g.fillStyle = grd; g.beginPath(); g.roundRect(x, dy + gap, t, t, t * .23); g.fill();
      }
    } else {
      const top = rot ? .3 : S.kind === 'phone' ? .2 : .16, u = rot ? Math.min(iw, ih * 1.25) : iw;
      if (!rot || S.kind === 'tablet') statusBar(g, iw, S.kind === 'phone' && !rot ? ih * .03 : ih * .022, (S.kind === 'phone' && !rot ? iw * .036 : Math.min(iw, ih) * .019), time);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `600 ${u * .042}px Inter, system-ui`; g.fillStyle = 'rgba(255,255,255,.82)'; g.fillText(day, iw / 2, ih * top - u * .11);
      g.letterSpacing = `${-u * .006}px`;
      g.font = `700 ${u * (S.kind === 'phone' && !rot ? .25 : .17)}px Inter, system-ui`; g.fillStyle = 'rgba(255,255,255,.94)'; g.fillText(time, iw / 2, ih * top + u * .1);
      g.letterSpacing = '0px';
      // home indicator; on the phone, two round shortcuts as well
      g.fillStyle = 'rgba(255,255,255,.9)'; const hw = Math.min(iw, ih) * (S.kind === 'phone' ? .36 : .2);
      g.beginPath(); g.roundRect((iw - hw) / 2, ih - Math.min(iw, ih) * .03, hw, Math.min(iw, ih) * .012, 99); g.fill();
      if (S.kind === 'phone' && !rot) for (const x of [iw * .16, iw * .84]) {
        g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(x, ih * .9, iw * .07, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(x, ih * .9, iw * .018, 0, Math.PI * 2); g.fill();
      }
    }
  }
  g.restore();
  if (S.island) { g.fillStyle = '#000'; const pw = W * .26, ph = W * .074; g.beginPath(); g.roundRect((W - pw) / 2, b + W * .03, pw, ph, ph / 2); g.fill();
    g.fillStyle = '#141518'; g.beginPath(); g.roundRect(W * .44, b * .3, W * .12, b * .28, 99); g.fill(); }   // earpiece slit in the top edge
  if (S.side) { g.fillStyle = '#0d0d10'; g.beginPath(); g.arc(W - b * .5, H / 2, b * .14, 0, Math.PI * 2); g.fill(); }
  if (S.cam) { g.fillStyle = '#0d0d10'; g.beginPath(); g.arc(W / 2, b * .5, b * .14, 0, Math.PI * 2); g.fill(); }
  screenTex.needsUpdate = true;
}

function buildDevice(D){                    // once per device; switching back reuses it
  bodies = []; D.screenParent = null;
  const g = new THREE.Group(), d = D.build(g);
  const S = D.screen, scr = part(panel(S.w, S.h, S.r), screenMat, 0, 0, d / 2 + .0015);
  // the back of the display: what you see inside a see-through body
  const back = part(panel(S.w - .06, S.h - .06, S.r), backMat, 0, 0, d / 2 - .012); back.rotation.y = Math.PI;
  (D.screenParent || g).add(scr, back);
  D.group = g; D.bodies = bodies;
}
function setDevice(D){
  wake();
  device = D;
  if (!D.group) buildDevice(D);
  bodies = D.bodies; state.mesh = bodies[0];
  if (state.wrap) scene.remove(state.wrap);
  state.wrap = new THREE.Group(); scene.add(state.wrap); state.wrap.add(D.group);
  if (state.current) for (const b of bodies) b.material = state.current.mat;
  // turn it on its side if asked, center it, then scale it to the frame
  const g = D.group;
  g.rotation.z = turned() ? Math.PI / 2 : 0; g.position.set(0, 0, 0);
  state.wrap.updateMatrixWorld(true);
  g.position.sub(new THREE.Box3().setFromObject(g).getCenter(V(0, 0, 0)));
  state.wrap.scale.setScalar(D.size * (turned() ? .9 : 1));
  $('orient').hidden = !D.turns; $('orient').setAttribute('aria-pressed', turned());
  Object.assign(HOME, {pitch:D.pitch, yaw:D.yaw}); Object.assign(goal, HOME); Object.assign(view, {pitch:D.pitch, yaw:D.yaw}); stopFling();
  drawScreen();
  $('devs').value = DEVICES.indexOf(D); $('devsv').textContent = D.name;
  if (state.current) $('mtags').textContent = `${D.name} · ${state.current.tags.replace(/<br>| \/ /g, ' · ')}`;
}
$('devs').innerHTML = DEVICES.map((x, i) => `<option value="${i}">${x.name}</option>`).join('');
$('devs').addEventListener('change', e => { const D = DEVICES[+e.target.value]; $('devsv').textContent = D.name; transition(BURST, () => setDevice(D)); });
$('orient').addEventListener('click', () => transition(BURST, () => { landscape = !landscape; setDevice(device); }));

// screenshots: upload, drop or paste
function takeImage(file){
  if (!file || !file.type.startsWith('image/')) return;
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    userImage = img; syncScreenRows();
    // pick the device whose screen matches the picture's shape
    const r = img.width / img.height, by = n => DEVICES.find(x => x.name === n);
    const [D, side] = r < .62 ? [by('Phone'), false] : r < 1.15 ? [by('Tablet'), false] : r < 1.52 ? [by('Tablet'), true]
      : r > 1.95 && r < 2.4 ? [by('Phone'), true] : [by('Laptop'), false];
    if (D !== device || (D.turns && side !== landscape)) {
      transition(BURST, () => { landscape = side; setDevice(D); });
      toast(`${D.name}${D.turns && side ? ' (landscape)' : ''}, to fit your screenshot`);
    } else { drawScreen(); toast('Screenshot added'); }
  };
  img.onerror = () => toast('That image could not be read');
  img.src = url;
}
function syncScreenRows(){ $('fitmode').hidden = $('clearimg').hidden = !userImage; $('wall').hidden = !!userImage; }
$('upload').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', e => { takeImage(e.target.files[0]); e.target.value = ''; });
$('clearimg').addEventListener('click', () => { userImage = null; drawScreen(); syncScreenRows(); });
$('wall').addEventListener('click', () => { wallSeed = Math.random() * 1e9 | 0; drawScreen(); });
$('fitmode').addEventListener('click', e => { imgFill = !imgFill; e.currentTarget.setAttribute('aria-pressed', imgFill); drawScreen(); });
let dragDepth = 0;
addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')) { dragDepth++; document.body.classList.add('dragging'); } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging'); takeImage(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f) takeImage(f); });
let toastTimer;
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 1800); }
document.fonts?.load('600 80px Inter').then(() => device && !userImage && drawScreen());


// ---------- start
bloom.threshold = 1.02;
setDevice(DEVICES[0]);
$('load').remove();
show(fromHash() || MATERIALS[15]);
setTimeout(warmUp, 1500);
setInterval(() => { if (!userImage) drawScreen(); }, 30000);   // keep the clock on the wallpaper current

export {device, toast};
