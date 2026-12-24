// Devices have rounded edges the crystal's glass engine can't trace, so the glass-like materials,
// oil and see-through plastic use three.js's own transmission here instead.
// CHANGED: by name, what differs from the crystal's; DEVICE_MATERIALS: the whole list with those in place
import {MATERIALS} from '../materials/library.js';
import {C} from '../materials/controls.js';
import {PLASTIC_CONTROLS} from '../materials/plastic.js';
import {P, Q, phys} from '../materials/solid.js';

const CHANGED = {
  'Glass': {
    make:() => phys({color:0xffffff, metalness:0, roughness:0.02, transmission:1, thickness:0.2, ior:1.5, dispersion:0.6, envMapIntensity:1.2}, 0, {uSmudge:0.02}),
    controls:[C('Tint', '#ffffff'), P('roughness', 'Roughness', 0, 0.6, 0.01), P('thickness', 'Thickness', 0, 3, 0.01), P('ior', 'IOR', 1, 2.33, 0.01)]},
  'Frosted glass': {
    make:() => phys({color:0xf4f6f8, metalness:0, roughness:0.42, transmission:1, thickness:0.25, ior:1.5, envMapIntensity:1.1}, 0, {uSmudge:0.05}),
    controls:[C('Tint', '#f4f6f8'), P('roughness', 'Frost', 0.1, 0.8, 0.01), P('thickness', 'Thickness', 0, 3, 0.01), P('transmission', 'Clarity', 0, 1, 0.01)]},
  'Acrylic': {
    make:() => phys({color:0xffffff, metalness:0, roughness:0.04, transmission:1, thickness:0.3, ior:1.49, dispersion:6, envMapIntensity:1.2}, 0, {uSmudge:0.03}),
    controls:[C('Tint', '#ffffff'), P('dispersion', 'Color split', 0, 12, 0.1), P('thickness', 'Thickness', 0, 3, 0.01), P('roughness', 'Roughness', 0, 0.6, 0.01)]},
  'Holographic': {
    make:() => phys({color:0xffffff, metalness:0, roughness:0.05, transmission:1, thickness:0.3, ior:1.6, dispersion:4,
      iridescence:1, iridescenceIOR:1.8, iridescenceThicknessRange:[200, 900], envMapIntensity:1.3}, 0, {uSmudge:0.02}),
    controls:[P('iridescence', 'Rainbow film', 0, 1, 0.01), P('dispersion', 'Color split', 0, 10, 0.1), P('roughness', 'Roughness', 0, 0.6, 0.01)]},
  // oil: a thin clear shell with a rainbow film (pattern 14) instead of the crystal's traced hollow film
  'Oil': {
    make:() => phys({color:0xffffff, metalness:0, roughness:0.03, clearcoat:1, clearcoatRoughness:0.02, envMapIntensity:1.3},
      14, {uScale:1, uVein:1, uFlow:560, uCoatBump:1, uSmudge:0}),
    controls:[Q('uVein', 'Swirl', 0, 2, 0.01), Q('uFlow', 'Film thickness', 150, 1400, 1), Q('uScale', 'Swirl size', 0.3, 2.5, 0.01), Q('uCoatBump', 'Color strength', 0, 2, 0.01)]},
  // plastic: its see-through version is three's transmission (devices aren't simple solids)
  'Plastic': {
    make:() => { const s = phys({color:0xff3d1f, metalness:0, roughness:0.14, specularIntensity:0.8, clearcoat:1, clearcoatRoughness:0.03,
      sheen:0, sheenColor:0xffffff, sheenRoughness:0.5, envMapIntensity:1.3}, 0, {uSmudge:0.03});
      s.ior = 1.49; s.thickness = .6; s.attenuationDistance = 2; return s; },
    controls:[C('Color', '#ff3d1f'), P('transmission', 'Translucency', 0, 1, 0.01), PLASTIC_CONTROLS[3], P('clearcoat', 'Gloss coat', 0, 1, 0.01), P('sheen', 'Soft touch', 0, 1, 0.01)]},
};
const DEVICE_MATERIALS = MATERIALS.map(m => CHANGED[m.name] ? {...m, ...CHANGED[m.name]} : m);

export {CHANGED, DEVICE_MATERIALS};
