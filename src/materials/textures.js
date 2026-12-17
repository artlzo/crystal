import * as THREE from 'three';

// ---------- procedural textures, drawn once into tileable canvases
let seed = 7;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const CANVAS = {};
function paint(key, size, draw){
  if (CANVAS[key]) return CANVAS[key];
  const c = document.createElement('canvas'); c.width = c.height = size;
  seed = key.length * 977; draw(c.getContext('2d'), size);
  return CANVAS[key] = c;
}
function tex(canvas, color, repeat = 1){
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}
const TEXTURES = {
  carbonAniso: () => paint('carbonAniso', 256, (g, s) => {  // which way each tow's highlight runs
    const c = 16;
    for (let i = 0; i < s / c; i++) for (let j = 0; j < s / c; j++) {
      g.fillStyle = ((i + j) % 4) < 2 ? 'rgb(128,255,255)' : 'rgb(255,128,255)';
      g.fillRect(i * c, j * c, c, c);
    }
  }),
  weave: () => paint('weave', 256, (g, s) => {             // plain weave: over one, under one
    const c = 16;
    g.fillStyle = '#2a2a2c'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s / c; i++) for (let j = 0; j < s / c; j++) {
      const hor = (i + j) % 2 === 0, x = i * c, y = j * c;
      const gr = hor ? g.createLinearGradient(x, y, x, y + c) : g.createLinearGradient(x, y, x + c, y);
      gr.addColorStop(0, '#1a1a1b'); gr.addColorStop(0.5, '#8c8c90'); gr.addColorStop(1, '#1a1a1b');
      g.fillStyle = gr; g.fillRect(x + 1, y + 1, c - 2, c - 2);
    }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(190,190,196,${rnd() * 0.25})`; g.fillRect(rnd() * s, rnd() * s, 1.5, 1.5); }   // fuzz
  }),
  carbon: () => paint('carbon', 256, (g, s) => {            // 2x2 twill
    const c = 16;
    for (let i = 0; i < s / c; i++) for (let j = 0; j < s / c; j++) {
      const hor = ((i + j) % 4) < 2, x = i * c, y = j * c;
      const gr = hor ? g.createLinearGradient(x, y, x, y + c) : g.createLinearGradient(x, y, x + c, y);
      gr.addColorStop(0, '#060607'); gr.addColorStop(0.5, '#3c3c42'); gr.addColorStop(1, '#060607');
      g.fillStyle = gr; g.fillRect(x, y, c, c);
      g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;   // individual fibres
      for (let k = 2; k < c; k += 3) { g.beginPath(); hor ? (g.moveTo(x, y + k), g.lineTo(x + c, y + k)) : (g.moveTo(x + k, y), g.lineTo(x + k, y + c)); g.stroke(); }
    }
  }),
};

export {TEXTURES, tex};
