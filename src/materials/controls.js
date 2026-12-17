import * as THREE from 'three';

// color picker: the picked color replaces the pattern's own base tone (ref = that tone), so what you pick is what you see
const C = (label, hex, ref = null) => ({id:'col', label, color:true, def:hex,
  get:m => m.userData.hex || hex,
  set:(m, h) => { m.userData.hex = h; const a = new THREE.Color(h);
    if (!ref) { m.color.copy(a); return; }
    const b = new THREE.Color(ref); m.color.setRGB(a.r / Math.max(b.r, 1e-3), a.g / Math.max(b.g, 1e-3), a.b / Math.max(b.b, 1e-3)); }});
// glass tint: light loses the other colors the further it travels inside, like real colored glass
const CG = (label = 'Tint', hex = '#ffffff') => ({id:'col', label, color:true, def:hex,
  get:m => m.userData.hex || hex,
  set:(m, h) => { m.userData.hex = h; const a = new THREE.Color(h);
    m.uniforms.uAbs.value.set(-Math.log(Math.max(a.r, .004)), -Math.log(Math.max(a.g, .004)), -Math.log(Math.max(a.b, .004))).multiplyScalar(.22); }});
const U = (id, label, min, max, step) => ({id, label, min, max, step,
  get:m => m.uniforms[id].value, set:(m, v) => m.uniforms[id].value = v});
const GLASS_CONTROLS = [
  CG(),
  U('uRough', 'Roughness', 0, 0.5, 0.01),
  U('uSheen', 'Rainbow sheen', 0, 1, 0.01),
  U('uSplit', 'Color split', 0, 0.12, 0.002),
  U('uIor', 'IOR', 1.1, 2.4, 0.01),
  U('uHaze', 'Haze', 0, 1, 0.01),
  U('uRainbow', 'Inner rainbow', 0, 2, 0.01),
];

export {C, GLASS_CONTROLS, U};
