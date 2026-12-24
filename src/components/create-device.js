// One live phone, tablet or laptop in any element, with your own picture on its screen.
//   const d = createDevice(el, {type:'phone', material:'titanium', screenshot:'/home.png'});
//   d.update({material:'gold'});  d.dispose();
import * as THREE from 'three';
import {slug} from '../materials/library.js';
import {DEVICES, createWorkshop} from '../devices/model.js';
import {DEVICE_MATERIALS} from '../devices/finishes.js';
import {BACKGROUND_NAMES, DEFAULTS as SHARED, EFFECT_NAMES, LOOK_NAMES, createFinish, createViewer, effectSettings, find, kindsOf, takeProps} from './viewer.js';

// these, and everything in viewer.js's DEFAULTS
const DEFAULTS = {
  ...SHARED,
  type:'phone',           // a name from DEVICE_NAMES
  material:'titanium',    // a name from MATERIAL_NAMES
  settings:{},            // the material's own sliders, by label or id: {Color:'#446', Roughness:.3}
  screenshot:null,        // the address of a picture, or an <img> or <canvas>; without one, a wallpaper and the time (seed picks which)
  fit:'cover',            // cover: fill the screen; contain: show all of the picture
  clearScreen:false,      // a hole where the screen's picture goes, to put something of your own behind
  clock:null,             // a Date for the wallpaper to show; left out, the time it is
  landscape:false,        // phone and tablet: on its side
  yaw:null, pitch:null,   // the angle, in radians; left out, one that suits the device
};
const DEVICE_NAMES = DEVICES.map(slug), MATERIAL_NAMES = DEVICE_MATERIALS.map(slug);
// a material's settings with their ranges, for building your own controls
const settingsOf = name => kindsOf(find(DEVICE_MATERIALS, name, 'material')?.controls || []);

// A see-through body is drawn over a picture of what's behind it. three.js fills the empty part of that picture with half-clear
// white; take the white out, so the body looks as it does in the dark studio, and keep it solid against the page.
const CLEAR = THREE.ShaderChunk.transmission_pars_fragment.replace('return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );',
  'vec4 seen = textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );\n\t\tseen.rgb = max( seen.rgb - 2. * max( 1. - seen.a, 0. ), 0. );\n\t\treturn seen;');
function solidEdges(mat){
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <transmission_pars_fragment>', CLEAR)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.a = 1.;');
  };
}

function createDevice(host, first = {}){
  const given = {...DEFAULTS}, P = {...DEFAULTS};   // given: the props as asked; P: with the device's own angle filled in
  const shop = createWorkshop(), box = new THREE.Box3(), size = new THREE.Vector3(), NO_TURN = new THREE.Matrix4();
  let D = null, built = null, picture = null, source = null, job = 0, waiting = false, posed = '', drawn = '', finish = null;
  const view = createViewer(host, P, {
    kind:'devices', cameraY:0, threshold:1.02,
    ready:() => !!built && !waiting,
    shadow:() => [box.setFromObject(view.wrap), NO_TURN],
    caustic:() => built.bodies[0].material.transmission > 0 ? 1 : 0,
    wide:() => size.x + size.z * .22,   // a laptop's keyboard sticks out when it turns
    dispose(){ job++; clearInterval(minute); scrap(); finish.drop(); shop.dispose(); },
  });
  const {api, rig, wrap} = view;
  finish = createFinish(DEVICE_MATERIALS, rig, solidEdges);
  function scrap(){ if (!built) return; wrap.remove(built.group); built.group.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); }

  function setDevice(){
    const next = find(DEVICES, P.type, 'device') || D || DEVICES[0];
    if (next !== D) { scrap(); D = next; built = shop.build(D); wrap.add(built.group); posed = ''; }
    P.yaw = given.yaw ?? D.yaw; P.pitch = given.pitch ?? D.pitch;
    const side = P.landscape && !!D.turns, key = D.name + side;
    if (key === posed) return;
    posed = key;
    // turn it on its side if asked, center it, then scale it to the frame
    const g = built.group, k = D.size * (side ? .9 : 1);
    wrap.rotation.set(0, 0, 0); wrap.scale.setScalar(1);
    g.rotation.z = side ? Math.PI / 2 : 0; g.position.set(0, 0, 0); wrap.updateMatrixWorld(true);
    box.setFromObject(g); g.position.sub(box.getCenter(new THREE.Vector3())); box.getSize(size).multiplyScalar(k);
    wrap.scale.setScalar(k);
  }
  function setScreen(){
    if (P.screenshot !== source) {
      source = P.screenshot; const mine = ++job;
      waiting = false; picture = null; drawn = '';
      if (typeof source === 'string' && source) {
        const img = new Image(); waiting = true;
        img.crossOrigin = 'anonymous';           // without the other site's leave, a browser won't let it into a 3D scene
        img.onload = () => { if (mine !== job) return; picture = img; waiting = false; drawn = ''; setScreen(); view.wake(); };
        img.onerror = () => { if (mine !== job) return; waiting = false; setScreen(); view.wake();
          console.error(`Device: the screenshot ${source} could not load. If it is on another site, that site has to allow it (CORS).`); };
        img.src = source;
      } else picture = source || null;
    }
    const want = [D.name, P.fit, P.seed, P.landscape, P.clearScreen, +P.clock].join();
    if (want === drawn || waiting) return;
    drawn = want;
    shop.draw(D, {image:picture, fill:P.fit !== 'contain', seed:P.seed + 6, landscape:P.landscape, clear:P.clearScreen, now:P.clock || new Date()});
  }
  // keep the wallpaper's clock right
  const minute = setInterval(() => { if (!picture && !P.clock && !P.clearScreen && view.isSeen()) { drawn = ''; setScreen(); view.wake(); } }, 30000);
  function update(next = {}){
    if (view.isDead()) return;
    takeProps(given, next, DEFAULTS); Object.assign(P, given);
    setDevice(); setScreen();
    const mat = finish.set(P.material, P.settings, P.seed);
    for (const b of built.bodies) b.material = mat;
    view.apply();
  }
  api.update = update;
  // where the screen's picture is in a snapshot of this size, in its pixels: {x, y, width, height, radius}. Exact when the
  // screen faces the camera: yaw 0, and pitch 0 for a phone or tablet or .3 for a laptop
  api.screenBox = ({width = 1024, height = width} = {}) => view.asPicture(width, height, () => {
    const S = D.screen, b = S.bezel, m = built.glass.matrixWorld, at = (x, y) => new THREE.Vector3(x, y, 0).applyMatrix4(m).project(view.camera);
    const p = at(-S.w / 2 + b, -S.h / 2 + b), q = at(S.w / 2 - b, S.h / 2 - b);
    const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
    const w = (x1 - x0) * width / 2, side = P.landscape && D.turns;
    return {x:(x0 + 1) * width / 2, y:(1 - y1) * height / 2, width:w, height:(y1 - y0) * height / 2, radius:w / ((side ? S.h : S.w) - 2 * b) * Math.max(S.r - b * .6, 0)};
  });
  update(first);
  return api;
}

export {BACKGROUND_NAMES, DEVICE_NAMES, EFFECT_NAMES, LOOK_NAMES, MATERIAL_NAMES, createDevice, effectSettings, settingsOf};
