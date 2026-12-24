import * as THREE from 'three';

// ---------- crystal shapes. "Classic" is the one modelled in Blender (embedded in this
// page); the others are built here as convex hulls of a few points, so the glass engine
// can trace them exactly too.
// (the mesh, its holder and the current material live in state.js)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const seeded = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// n points around a circle: one band of a crystal. jit roughens it; slant tilts it (a broken base)
function ring(pts, R, n, r, y, rot = 0, jit = 0.04, slant = 0){
  for (let i = 0; i < n; i++) {
    const a = rot + i / n * Math.PI * 2 + (R() - .5) * jit, rr = r * (1 + (R() - .5) * jit * 2);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    pts.push(V(x, y + x * slant + (R() - .5) * jit * .5, z));
  }
  return pts;
}
const D30 = Math.PI / 6;
function rawPts(R){                      // an uncut chunk: a few random points around a long core
  const p = [];
  for (let i = 0; i < 13; i++) {
    const y = (R() * 2 - 1) * 1.7, a = R() * Math.PI * 2, r = (.8 + R() * .5) * (1 - Math.abs(y) / 2.8);
    p.push(V(Math.cos(a) * r, y, Math.sin(a) * r * .85));
  }
  p.push(V(.12 + R() * .2, 2.2, 0), V(-.1, -1.9 - R() * .3, .1));
  return p;
}
function randomPts(R){                   // a new crystal every time: sides, girth, points, lean
  const n = 4 + Math.floor(R() * 5), r = .5 + R() * .65, h = .3 + R() * 1.5;
  const capR = r * (.35 + R() * .35), capY = h + .25 + R() * .5, tipY = capY + .25 + R() * .9;
  const p = [];
  const broken = R() < .3;
  ring(p, R, n, r, -h, 0, .06, broken ? (R() - .5) * .9 : 0);
  ring(p, R, n, r * (.85 + R() * .3), h, 0, .06);
  if (!broken) { ring(p, R, n, capR, -capY, Math.PI / n, .06); p.push(V((R() - .5) * .3, -tipY, (R() - .5) * .3)); }
  ring(p, R, n, capR, capY, Math.PI / n, .06);
  p.push(V((R() - .5) * .5, tipY + R() * .4, (R() - .5) * .5));
  return p;
}
// round shapes, built from a sphere instead of a hull
const ORB_R = 1;
function sphereData(){
  const g = new THREE.SphereGeometry(ORB_R, 192, 128);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 3);
  g.computeBoundingBox();
  return {geo:g, planes:[], round:{kind:1, r:ORB_R, tilt:0}};
}
// a ball cut into facets of different sizes: the outline stays perfectly round, the light breaks into pieces
function orbData(R){
  const n = 128, ga = Math.PI * (3 - Math.sqrt(5)), cells = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), a = i * ga;
    const d = V(Math.cos(a) * r + (R() - .5) * .3, y + (R() - .5) * .3, Math.sin(a) * r + (R() - .5) * .3).normalize();
    cells.push([d.x, d.y, d.z, (R() - .5) * .07 + (R() < .15 ? .03 : 0)]);
  }
  const tilt = .6, src = new THREE.IcosahedronGeometry(ORB_R, 40).attributes.position;
  const score = (p, j) => p.x * cells[j][0] + p.y * cells[j][1] + p.z * cells[j][2] + cells[j][3];
  const cellOf = p => { const q = p.clone().normalize(); let best = -1e9, k = 0; for (let j = 0; j < n; j++) { const sc = score(q, j); if (sc > best) { best = sc; k = j; } } return k; };
  // cut a triangle down to the part that belongs to facet k (straight cuts, so neighbours meet exactly)
  const clip = (poly, k, js) => {
    for (const j of js) {
      if (j === k) continue;
      const f = p => score(p, k) - score(p, j), out = [];
      for (let i = 0; i < poly.length; i++) {
        const A = poly[i], B = poly[(i + 1) % poly.length], fa = f(A), fb = f(B);
        if (fa >= 0) out.push(A);
        if ((fa >= 0) !== (fb >= 0)) out.push(A.clone().lerp(B, fa / (fa - fb)));
      }
      poly = out; if (poly.length < 3) return [];
    }
    return poly;
  };
  const P = [], N = [], UV = [], a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0);
  const emit = (poly, k) => {
    const f = V(cells[k][0], cells[k][1], cells[k][2]);
    t1.crossVectors(Math.abs(f.y) < .9 ? V(0, 1, 0) : V(1, 0, 0), f).normalize(); t2.crossVectors(f, t1);
    for (let i = 1; i + 1 < poly.length; i++) for (const pv of [poly[0], poly[i], poly[i + 1]]) {
      // each facet has flat lighting and its own patch of texture
      const nn = pv.clone().normalize().lerp(f, tilt).normalize();
      P.push(pv.x, pv.y, pv.z); N.push(nn.x, nn.y, nn.z);
      UV.push(pv.dot(t1) * .9 + k * 1.37, pv.dot(t2) * .9 + k * 2.11);
    }
  };
  for (let i = 0; i < src.count; i += 3) {
    a.fromBufferAttribute(src, i); b.fromBufferAttribute(src, i + 1); c.fromBufferAttribute(src, i + 2);
    const ks = [...new Set([cellOf(a), cellOf(b), cellOf(c), cellOf(a.clone().add(b).add(c))])];
    const tri = [a.clone(), b.clone(), c.clone()];
    if (ks.length === 1) emit(tri, ks[0]);
    else for (const k of ks) emit(clip(tri, k, ks), k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.computeBoundingBox();
  return {geo:g, planes:cells, round:{kind:2, r:ORB_R, tilt}};
}
const SHAPES = [
  {name:'Classic'},
  {name:'Shard', pts:R => { const p = []; ring(p, R, 6, .6, -1.3); ring(p, R, 6, .62, 1.4); ring(p, R, 6, .36, -1.72, D30); ring(p, R, 6, .36, 1.9, D30); p.push(V(.04, -2.15, 0), V(.08, 2.6, .04)); return p; }},
  {name:'Stubby', pts:R => { const p = []; ring(p, R, 6, 1.15, -.45); ring(p, R, 6, 1.15, .45); ring(p, R, 6, .7, -.95, D30); ring(p, R, 6, .7, .95, D30); p.push(V(0, -1.3, 0), V(0, 1.35, 0)); return p; }},
  {name:'Spindle', pts:R => { const p = []; ring(p, R, 6, 1, -.18); ring(p, R, 6, 1, .18); p.push(V(0, -2.1, 0), V(.03, 2.2, 0)); return p; }},
  {name:'Octahedron', pts:R => { const p = []; ring(p, R, 4, 1.5, 0, 0, .02); ring(p, R, 4, .14, -1.85, Math.PI / 4, .02); ring(p, R, 4, .14, 1.85, Math.PI / 4, .02); return p; }},
  {name:'Broken', pts:R => { const p = []; ring(p, R, 6, .9, -1.7, 0, .05, .35); ring(p, R, 6, .92, 1.0); ring(p, R, 6, .5, 1.6, D30); p.push(V(.05, 2.15, 0)); return p; }},
  {name:'Raw', pts:rawPts},
  {name:'Sphere', round:1},
  {name:'Faceted sphere', round:2},
  {name:'Random', random:true, pts:randomPts},
  {name:'Your text', text:true},
  {name:'Your SVG', text:true, svg:true},          // text: a flat drawing pushed into 3D, as letters are
];

export {SHAPES, V, orbData, seeded, sphereData};
