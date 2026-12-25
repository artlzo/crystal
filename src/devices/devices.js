// ---------- the devices page: which device is up and what is on its screen (model.js builds them)
import * as THREE from 'three';
import {$, wake} from '../core/util.js';
import {page, state} from '../core/state.js';
import {toast} from '../core/save.js';
import {scene} from '../core/renderer.js';
import {HOME, goal, stopFling, view} from '../core/turntable.js';
import {BURST, transition} from '../core/transition.js';
import {bloom} from '../core/post.js';
import {fromHash, show} from '../core/library-ui.js';
import {MATERIALS, slug} from '../materials/library.js';
import {DEVICES, createWorkshop} from './model.js';
import {warmUp} from '../core/loop.js';
import {onSeg, showSeg} from '../core/rows.js';
import {openPiece} from '../core/open-piece.js';

let device, bodies = [];
const devBox = new THREE.Box3(), NO_TURN = new THREE.Matrix4();
page.paint = mat => { for (const b of bodies) b.material = mat; };
page.tags = m => `${device.name} · ${m.tags.replace(/<br>| \/ /g, ' · ')}`;
page.caustic = () => state.current?.mat?.transmission > 0 ? 1 : 0;   // only see-through materials focus light
page.shadowBox = () => [devBox.setFromObject(state.wrap), NO_TURN];
const shop = createWorkshop();
let userImage = null, imgFill = true, wallSeed = 7;
let landscape = false;
const turned = () => landscape && device.turns;
function drawScreen(){
  wake();
  shop.draw(device, {image:userImage, fill:imgFill, seed:wallSeed, landscape});
}
function setDevice(D){
  wake();
  device = D;
  if (!D.group) Object.assign(D, shop.build(D));   // once per device; switching back reuses it
  bodies = D.bodies; state.mesh = bodies[0];
  if (state.wrap) scene.remove(state.wrap);
  state.wrap = new THREE.Group(); scene.add(state.wrap); state.wrap.add(D.group);
  if (state.current) for (const b of bodies) b.material = state.current.mat;
  // turn it on its side if asked, center it, then scale it to the frame
  const g = D.group;
  g.rotation.z = turned() ? Math.PI / 2 : 0; g.position.set(0, 0, 0);
  state.wrap.updateMatrixWorld(true);
  g.position.sub(new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()));
  state.wrap.scale.setScalar(D.size * (turned() ? .9 : 1));
  $('orientrow').hidden = !D.turns; showSeg($('orient'), turned() ? 'landscape' : 'portrait');
  Object.assign(HOME, {pitch:D.pitch, yaw:D.yaw}); Object.assign(goal, HOME); Object.assign(view, {pitch:D.pitch, yaw:D.yaw}); stopFling();
  drawScreen();
  $('devs').value = DEVICES.indexOf(D);
  if (state.current) $('mtags').textContent = `${D.name} · ${state.current.tags.replace(/<br>| \/ /g, ' · ')}`;
}
$('devs').innerHTML = DEVICES.map((x, i) => `<option value="${i}">${x.name}</option>`).join('');
$('devs').addEventListener('change', e => { const D = DEVICES[+e.target.value]; transition(BURST, () => setDevice(D)); });
onSeg($('orient'), v => transition(BURST, () => { landscape = v === 'landscape'; setDevice(device); }));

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
function syncScreenRows(){ $('fitrow').hidden = $('clearimg').hidden = !userImage; $('wall').hidden = !!userImage; }
$('upload').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', e => { takeImage(e.target.files[0]); e.target.value = ''; });
$('clearimg').addEventListener('click', () => { userImage = null; drawScreen(); syncScreenRows(); });
$('wall').addEventListener('click', () => { wallSeed = Math.random() * 1e9 | 0; drawScreen(); });
showSeg($('fitmode'), imgFill ? 'fill' : 'fit');
onSeg($('fitmode'), v => { imgFill = v === 'fill'; drawScreen(); });
let dragDepth = 0;
addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')) { dragDepth++; document.body.classList.add('dragging'); } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging'); takeImage(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f) takeImage(f); });
document.fonts?.load('600 80px Inter').then(() => device && !userImage && drawScreen());


page.piece = () => ({
  name:'Device',
  props:{type:slug(device), ...(turned() && {landscape:true}),
    ...(userImage && {screenshot:'/your-screenshot.png', ...(!imgFill && {fit:'contain'})})},
  seed:!userImage && wallSeed !== 7 ? {wallpaper:wallSeed} : {},
  note:userImage ? 'Put your screenshot in the public folder and use its name below' : '',
});
page.fileName = () => `${device.name}-${slug(state.current)}`.toLowerCase();

// ---------- start
bloom.threshold = 1.02;
setDevice(DEVICES[0]);
$('load').remove();
if (!openPiece((P, seed) => {
  landscape = !!P.landscape; if (seed.wallpaper != null) wallSeed = seed.wallpaper;
  setDevice(DEVICES.find(D => slug(D) === P.type));
})) show(fromHash() || MATERIALS[15]);
setTimeout(warmUp, 1500);
setInterval(() => { if (!userImage) drawScreen(); }, 30000);   // keep the clock on the wallpaper current
