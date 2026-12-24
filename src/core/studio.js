import * as THREE from 'three';

// the studio for solid materials: the same softboxes the glass shader draws.
// The camera never moves; the crystal turns, like a gem on a turntable.
// Returns relight(avg): bakes the room under the lights as they are now. avg: the background's average color, if there is one.
function createStudio(renderer, {kind, lights, backMap = null}){
  const env = new THREE.Scene();
  const room = new THREE.MeshBasicMaterial({color:0x020203, side:THREE.BackSide});
  env.add(new THREE.Mesh(new THREE.BoxGeometry(40, 40, 40), room));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(34, 22), new THREE.MeshBasicMaterial({map:backMap}));
  back.position.z = -12; env.add(back);          // the background, behind the crystal
  // a soft gradient for big panels: bright through the middle, falling off to the edges
  const gc = document.createElement('canvas'); gc.width = 4; gc.height = 256;
  const gg = gc.getContext('2d'), gr = gg.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.35, '#fff'); gr.addColorStop(0.6, '#bbb'); gr.addColorStop(1, '#000');
  gg.fillStyle = gr; gg.fillRect(0, 0, 4, 256);
  const soft = new THREE.CanvasTexture(gc);
  const box = (dir, sx, sy, k, color = 0xffffff, map = null) => {
    const d = new THREE.Vector3(...dir).normalize().multiplyScalar(10);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sx * 20, sy * 20),
      new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(k), map, side:THREE.DoubleSide}));
    m.position.copy(d); m.lookAt(0, 0, 0); env.add(m); m.userData.k = new THREE.Color(color).multiplyScalar(k); return m;
  };
  box([-.55, .55, .62], .4, .4, 6);              // key
  const rims = [box([.95, .05, -.25], .12, .7, 6, 0xffdbed),   // warm strip
                box([-.95, -.05, -.25], .12, .7, 5, 0xdbeaff)]; // cool strip
  box([0, 1, 0.001], .6, .2, 3);                 // top
  // extra studio detail so mirror-like metals have something to reflect
  box([.5, .35, .8], .06, .5, 3);                // thin strip, front right
  box([-.35, -.25, .9], .5, .05, 1.6);           // low bar, front
  rims.push(box([.45, .5, -.75], .05, .45, 4), box([-.45, .5, -.75], .05, .45, 4));   // back rim strips
  const fills = [box([0, .55, .85], 1.3, .7, 1, 0xffffff, soft), box([0, 1, .2], 1.2, .9, 1)];   // the light tent (Fill)
  if (kind === 'devices') {
    box([0, .32, 1], 1.05, .42, 0.75, 0xffffff, soft);   // a big soft gradient behind the camera: the product-shot sheen on flat faces
    box([0, .95, -.3], .8, .06, 2.2);                    // a thin top strip: crisp highlights along the edges
  } else box([0, .15, 1], .9, .35, 0.15);                // big soft fill from the camera side
  box([.85, .1, .5], .18, .9, 0.9, 0xffffff, soft);   // big gradient panels left and right of the camera
  box([-.85, .1, .5], .18, .9, 0.75, 0xf0f4ff, soft);
  box([.3, -.4, 1], .3, .08, 2.5);               // small bar under the camera
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 1.2, 64, 1, true),
    new THREE.MeshBasicMaterial({color:new THREE.Color(0xffffff).multiplyScalar(0.22), side:THREE.BackSide}));
  env.add(ring);                                 // soft horizon band
  const floorMat = new THREE.MeshBasicMaterial({color:new THREE.Color(0x45454c)});
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = -6; env.add(floor);   // dim floor bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT;
  const relight = (avg = null) => {
    room.color.copy(avg ? avg.clone().multiplyScalar(.5) : new THREE.Color(0x020203));
    floorMat.color.copy(avg ? avg.clone().multiplyScalar(.85) : new THREE.Color(0x45454c));
    back.visible = !!avg;
    for (const m of rims) m.material.color.copy(m.userData.k).multiplyScalar(lights.uRim.value);
    for (const m of fills) m.material.color.copy(m.userData.k).multiplyScalar(lights.uFill.value * .9);
    envRT?.dispose(); envRT = pmrem.fromScene(env, Math.min(.1, .02 + (lights.uSoft.value - .12) * .09));
    return envRT.texture;
  };
  relight.dispose = () => {
    envRT?.dispose(); pmrem.dispose(); soft.dispose();
    env.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  };
  return relight;
}

export {createStudio};
