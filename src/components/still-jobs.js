// Every picture in public/stills and the component and props that draw it. Only scripts/render-stills.mjs uses this:
// jobs() runs in Node, draw() in a browser with nothing moving (reduced motion).
import {BACKGROUNDS, CRYSTALS, DEVICES, LETTERS} from './stills.js';

const square = {width:1024, height:1024};
function jobs(){
  const list = [];
  for (const shape of CRYSTALS.shape) for (const material of CRYSTALS.material) for (const [angle, yaw] of Object.entries(CRYSTALS.angle)) for (const glow of [true, false])
    list.push({name:`${shape}-${material}-${angle}${glow ? '' : '-plain'}`, kind:'crystal', size:square, props:{shape, material, yaw, glow}});
  for (const [type, angles] of Object.entries(DEVICES.type)) for (const material of DEVICES.material) for (const [angle, view] of Object.entries(angles))
    list.push({name:`devices/${type}-${material}-${angle}`, kind:'device', size:square, props:{type:type.split('-')[0], landscape:type.endsWith('-landscape'),
      material, clearScreen:angle === 'front', glow:false, clock:new Date(2027, 0, 1, 9, 41), ...view}});
  for (const letter of LETTERS.letter) for (const material of LETTERS.material)
    list.push({name:`letters/${letter.toLowerCase()}-${material}`, kind:'crystal', size:LETTERS.frame, props:{text:letter, material, ...LETTERS.view}});
  for (const name of BACKGROUNDS) list.push({name:`backgrounds/${name}`, kind:'background', size:{width:2400, height:1500}, props:{name}});
  return list;
}
async function draw(name, box){
  const {kind, size, props} = jobs().find(j => j.name === name);
  const create = kind === 'device' ? (await import('./create-device.js')).createDevice : kind === 'background' ? (await import('./create-background.js')).createBackground
    : (await import('./create-crystal.js')).createCrystal;
  const c = await new Promise(done => create(box, {...props, onReady:done}));
  try { return await c.snapshot({...size, type:'image/webp', quality:.85}); } finally { c.dispose(); }
}

export {draw, jobs};
