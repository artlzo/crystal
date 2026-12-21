import * as THREE from 'three';

// ---------- the mesh a morph is drawn with. Every shape is described from its middle outward: in each
// direction, how far away its surface is and which way it faces. A ball of directions is cut exactly along
// the edges of both shapes, so every facet of either one keeps straight, sharp edges the whole way through.
const MN = 48;                                   // grid per side of the cube the ball is made from
let DIRS, IDX, NV;
function grid(){                                 // a ball made of six curved squares
  if (DIRS) return;
  const F = [[[1,0,0],[0,0,-1],[0,1,0]], [[-1,0,0],[0,0,1],[0,1,0]], [[0,1,0],[1,0,0],[0,0,-1]],
             [[0,-1,0],[1,0,0],[0,0,1]], [[0,0,1],[1,0,0],[0,1,0]], [[0,0,-1],[-1,0,0],[0,1,0]]];
  const row = MN + 1; NV = row * row * 6;
  DIRS = new Float32Array(NV * 3); IDX = new Uint16Array(MN * MN * 6 * 6);
  let v = 0, k = 0;
  F.forEach(([N, U, W], f) => {
    for (let j = 0; j <= MN; j++) for (let i = 0; i <= MN; i++, v++) {
      const a = Math.tan((i / MN * 2 - 1) * Math.PI / 4), b = Math.tan((j / MN * 2 - 1) * Math.PI / 4);
      const x = N[0] + U[0] * a + W[0] * b, y = N[1] + U[1] * a + W[1] * b, z = N[2] + U[2] * a + W[2] * b, l = Math.hypot(x, y, z);
      DIRS[v * 3] = x / l; DIRS[v * 3 + 1] = y / l; DIRS[v * 3 + 2] = z / l;
    }
    const o = f * row * row;
    for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) {
      const a = o + j * row + i, b = a + 1, c = a + row + 1, d = a + row;
      IDX[k++] = a; IDX[k++] = b; IDX[k++] = c; IDX[k++] = a; IDX[k++] = c; IDX[k++] = d;
    }
  });
}

// The facets of one shape as scores: in any direction, the facet with the highest score is the one you hit.
// Scores are straight-line functions of the direction, which is what makes the cuts exact.
function* facetSteps(d){
  grid();
  const kind = d.round?.kind || 0, n = kind === 1 ? 0 : d.planes.length, s = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const p = d.planes[i], k = kind ? 1 : 1 / Math.max(p[3], 1e-3);
    s[i * 4] = p[0] * k; s[i * 4 + 1] = p[1] * k; s[i * 4 + 2] = p[2] * k; s[i * 4 + 3] = kind ? p[3] : 0; }
  const at = new Uint8Array(NV);                 // the facet each grid direction hits
  if (n) for (let v = 0; v < NV; v++) { if (v % 3000 === 2999) yield; at[v] = best(s, n, DIRS[v * 3], DIRS[v * 3 + 1], DIRS[v * 3 + 2]); }
  return {n, s, at};
}
function best(s, n, x, y, z){
  let hi = -1e9, k = 0;
  for (let i = 0, q = 0; i < n; i++, q += 4) { const c = s[q] * x + s[q + 1] * y + s[q + 2] * z + s[q + 3]; if (c > hi) { hi = c; k = i; } }
  return k;
}

// where the texture sits on each flat facet: two directions along it and an offset, read off the finished shape,
// so a facet wears the same texture during the morph as after it. 8 numbers a facet
function facetTexture(d){
  const n = d.planes.length, fr = new Float32Array(n * 8), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const f = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), orb = d.round?.kind === 2, k = orb ? .9 : .5;
  const {position:pos, normal:nor, uv} = d.geo.attributes;
  d.planes.forEach((p, i) => {
    f.set(p[0], p[1], p[2]); t1.crossVectors(Math.abs(p[1]) < .9 ? Y : X, f).normalize(); t2.crossVectors(f, t1);
    let u = i * 1.37, v = i * 2.11;
    if (!orb) {
      let hi = -1e9, at = 0;
      for (let j = 0; j < pos.count; j += 3) {
        const c = p[0] * nor.getX(j) + p[1] * nor.getY(j) + p[2] * nor.getZ(j) - Math.abs(p[0] * pos.getX(j) + p[1] * pos.getY(j) + p[2] * pos.getZ(j) - p[3]);
        if (c > hi) { hi = c; at = j; }
      }
      f.fromBufferAttribute(pos, at); u = uv.getX(at) - f.dot(t1) * k; v = uv.getY(at) - f.dot(t2) * k;
    }
    fr.set([t1.x * k, t1.y * k, t1.z * k, u, t2.x * k, t2.y * k, t2.z * k, v], i * 8);
  });
  return fr;
}

// A form: `parts` are the facet sets to cut along; at(x, y, z, ks, j, out) gives the distance (out[0]), facing
// (out[1..3]) and texture position (out[4..5]) in a direction, where ks[j], ks[j + 1]... are the facets hit in this form's own parts.
const FORMS = new WeakMap(), TAU = Math.PI * 2;
function* formSteps(d){
  if (FORMS.has(d)) return FORMS.get(d);
  const part = yield* facetSteps(d), kind = d.round?.kind || 0, R = d.round?.r || 1, tilt = d.round?.tilt || 0, pl = d.planes;
  const fr = kind === 1 ? null : facetTexture(d);
  const paint = (k, x, y, z, r, o) => { const q = k * 8; o[4] = (fr[q] * x + fr[q + 1] * y + fr[q + 2] * z) * r + fr[q + 3]; o[5] = (fr[q + 4] * x + fr[q + 5] * y + fr[q + 6] * z) * r + fr[q + 7]; };
  const at = kind === 0 ? (x, y, z, ks, j, o) => { const p = pl[ks[j]]; o[0] = p[3] / Math.max(p[0] * x + p[1] * y + p[2] * z, 1e-4); o[1] = p[0]; o[2] = p[1]; o[3] = p[2]; paint(ks[j], x, y, z, o[0], o); }
    : kind === 1 ? (x, y, z, ks, j, o) => { o[0] = R; o[1] = x; o[2] = y; o[3] = z;       // the same map as the finished sphere, which wraps around at -x
        let u = x < 0 && Math.abs(z) < 1e-6 ? o[6] : Math.atan2(z, -x) / TAU; if (u < 0) u++;
        o[4] = u * 6; o[5] = (1 - Math.acos(Math.min(Math.max(y, -1), 1)) / Math.PI) * 3; }
    : (x, y, z, ks, j, o) => { const p = pl[ks[j]], a = x + (p[0] - x) * tilt, b = y + (p[1] - y) * tilt, c = z + (p[2] - z) * tilt, l = Math.hypot(a, b, c);
        o[0] = R; o[1] = a / l; o[2] = b / l; o[3] = c / l; paint(ks[j], x, y, z, R, o); };
  const f = {parts:[part], at, mean:0}, ks = [0], o = new Float64Array(7);
  for (let v = 0; v < NV; v++) { ks[0] = part.at[v]; at(DIRS[v * 3], DIRS[v * 3 + 1], DIRS[v * 3 + 2], ks, 0, o); f.mean += o[0] / NV; }
  FORMS.set(d, f);
  return f;
}
function formOf(d){ const it = formSteps(d); let x; while (!(x = it.next()).done); return x.value; }   // all at once
async function formIdle(d, idle){ if (FORMS.has(d)) return; const it = formSteps(d); while (!it.next().done) await idle(); }   // in small pieces, between frames

// A texture repeats every whole step, so where two facets meet in a morph the second one's texture is moved by whole
// steps to start as near the first one's as it can: it then slides a little instead of racing across.
function shifts(A, B){
  const nA = A.parts.length, np = nA + B.parts.length, seen = new Map(), a = new Float64Array(7), b = new Float64Array(7);
  return (x, y, z, ks, j) => {
    let key = 0; for (let i = 0; i < np; i++) key = key * 128 + ks[j + i];
    let s = seen.get(key);
    if (!s) { A.at(x, y, z, ks, j, a); B.at(x, y, z, ks, j + nA, b); seen.set(key, s = [Math.round(a[4] - b[4]), Math.round(a[5] - b[5])]); }
    return s;
  };
}

// the in-between of two forms, frozen: where a morph starts from when it interrupts another one
function blend({A, B, t, w, Rs, geo}){
  const ka = (1 - w) * (1 - t), kb = (1 - w) * t, nA = A.parts.length, a = new Float64Array(7), b = new Float64Array(7), shift = geo.userData.shift;
  return {parts:[...A.parts, ...B.parts], mean:ka * A.mean + kb * B.mean + w * Rs, at(x, y, z, ks, j, o){
    a[6] = b[6] = o[6]; A.at(x, y, z, ks, j, a); B.at(x, y, z, ks, j + nA, b);
    const nx = ka * a[1] + kb * b[1] + w * x, ny = ka * a[2] + kb * b[2] + w * y, nz = ka * a[3] + kb * b[3] + w * z, l = Math.hypot(nx, ny, nz) || 1, s = shift(x, y, z, ks, j);
    o[0] = ka * a[0] + kb * b[0] + w * Rs; o[1] = nx / l; o[2] = ny / l; o[3] = nz / l;
    o[4] = a[4] + (b[4] + s[0] - a[4]) * t; o[5] = a[5] + (b[5] + s[1] - a[5]) * t; }};
}

// keep the part of a polygon where facet k beats the others in ks. Points are [x, y, z]
function clip(poly, s, k, ks){
  for (const j of ks) {
    if (j === k) continue;
    const a = s[k * 4] - s[j * 4], b = s[k * 4 + 1] - s[j * 4 + 1], c = s[k * 4 + 2] - s[j * 4 + 2], e = s[k * 4 + 3] - s[j * 4 + 3], out = [];
    for (let i = 0; i < poly.length; i++) {
      const P = poly[i], Q = poly[(i + 1) % poly.length], fp = a * P[0] + b * P[1] + c * P[2] + e, fq = a * Q[0] + b * Q[1] + c * Q[2] + e;
      if (fp >= 0) out.push(P);
      if ((fp >= 0) !== (fq >= 0)) { const m = fp / (fp - fq); out.push([P[0] + (Q[0] - P[0]) * m, P[1] + (Q[1] - P[1]) * m, P[2] + (Q[2] - P[2]) * m]); }
    }
    poly = out; if (poly.length < 3) return poly;
  }
  return poly;
}
// the mesh between two forms: position = the first, morph targets = the second and a ball of radius Rs.
// uv is the first form's texture position, uvB the second's (solid.js blends them)
let BUF, CAP = 0;                                // work space, kept between morphs
function room(n){
  if (n <= CAP) return;
  const old = BUF; CAP = Math.max(n, CAP * 2, 30000); BUF = [3, 3, 3, 3, 3, 3, 2, 2].map(k => new Float32Array(CAP * k));
  if (old) BUF.forEach((b, i) => b.set(old[i]));
}
function overlay(A, B, Rs){
  const parts = [...A.parts, ...B.parts], np = parts.length, nA = A.parts.length, shift = shifts(A, B);
  const idx = [], ks = new Array(np), sets = new Array(np), o = new Float64Array(7), corners = [new Int32Array(NV), new Int32Array(NV)];
  let big = 0, count = 0;
  const point = (x, y, z) => {
    room(count + 1);
    const [pa, na, pb, nb, ps, ns, ua, ub] = BUF, i = count++, q = i * 3, l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
    A.at(x, y, z, ks, 0, o); const r = o[0]; big = Math.max(big, r);
    pa[q] = x * r; pa[q + 1] = y * r; pa[q + 2] = z * r; na[q] = o[1]; na[q + 1] = o[2]; na[q + 2] = o[3]; ua[i * 2] = o[4]; ua[i * 2 + 1] = o[5];
    B.at(x, y, z, ks, nA, o); const h = o[0], s = shift(x, y, z, ks, 0); big = Math.max(big, h);
    pb[q] = x * h; pb[q + 1] = y * h; pb[q + 2] = z * h; nb[q] = o[1]; nb[q + 1] = o[2]; nb[q + 2] = o[3]; ub[i * 2] = o[4] + s[0]; ub[i * 2 + 1] = o[5] + s[1];
    ps[q] = x * Rs; ps[q + 1] = y * Rs; ps[q + 2] = z * Rs; ns[q] = x; ns[q + 1] = y; ns[q + 2] = z;
    return i;
  };
  const corner = v => {                          // a grid point, shared by the uncut triangles around it
    const c = corners[o[6]]; if (!c[v]) c[v] = point(DIRS[v * 3], DIRS[v * 3 + 1], DIRS[v * 3 + 2]) + 1;
    return c[v] - 1;
  };
  const pt = v => [DIRS[v * 3], DIRS[v * 3 + 1], DIRS[v * 3 + 2]];
  const cut = (poly, i) => {
    if (i === np) { const f = poly.map(p => point(p[0], p[1], p[2])); for (let h = 1; h + 1 < f.length; h++) idx.push(f[0], f[h], f[h + 1]); return; }
    if (sets[i].length === 1) { ks[i] = sets[i][0]; cut(poly, i + 1); return; }
    for (const k of sets[i]) { const q = clip(poly, parts[i].s, k, sets[i]); if (q.length > 2) { ks[i] = k; cut(q, i + 1); } }
  };
  for (let t = 0; t < IDX.length; t += 3) {
    const a = IDX[t], b = IDX[t + 1], c = IDX[t + 2]; let whole = true;
    o[6] = Math.min(DIRS[a * 3 + 2], DIRS[b * 3 + 2], DIRS[c * 3 + 2]) < -1e-6 ? 1 : 0;   // which side of the line where a sphere's texture wraps
    for (let i = 0; i < np; i++) {
      const P = parts[i], ka = P.at[a], kb = P.at[b], kc = P.at[c];
      if (ka === kb && kb === kc) { ks[i] = ka; sets[i] = [ka]; continue; }
      whole = false;
      const mid = best(P.s, P.n, (DIRS[a * 3] + DIRS[b * 3] + DIRS[c * 3]) / 3, (DIRS[a * 3 + 1] + DIRS[b * 3 + 1] + DIRS[c * 3 + 1]) / 3, (DIRS[a * 3 + 2] + DIRS[b * 3 + 2] + DIRS[c * 3 + 2]) / 3);
      sets[i] = [...new Set([ka, kb, kc, mid])];
    }
    if (whole) idx.push(corner(a), corner(b), corner(c)); else cut([pt(a), pt(b), pt(c)], 0);
  }
  const g = new THREE.BufferGeometry(), F = (i, n = 3) => new THREE.BufferAttribute(BUF[i].slice(0, count * n), n);
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.setAttribute('uv', F(6, 2)); g.setAttribute('uvB', F(7, 2));
  g.setAttribute('position', F(0)); g.setAttribute('normal', F(1)); g.userData.shift = shift;
  g.morphAttributes.position = [F(2), F(4)]; g.morphAttributes.normal = [F(3), F(5)];
  big *= 1.4; g.boundingBox = new THREE.Box3(new THREE.Vector3(-big, -big, -big), new THREE.Vector3(big, big, big));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), big);
  return g;
}

export {blend, formIdle, formOf, overlay};
