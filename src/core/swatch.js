import * as THREE from 'three';
import {renderer, scene} from './renderer.js';

// a flat strip of the material, rendered once, for the swatch
function renderSwatch(mat){
  const w = 512, h = 128, t = new THREE.WebGLRenderTarget(w, h);
  t.texture.colorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.environment = scene.environment;
  const cam = new THREE.OrthographicCamera(-2, 2, 0.5, -0.5, 0.1, 10); cam.position.z = 5;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), mat); sc.add(strip);
  renderer.setRenderTarget(t); renderer.render(sc, cam);
  const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(t, 0, 0, w, h, px);
  renderer.setRenderTarget(null); t.dispose(); strip.geometry.dispose();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

export {renderSwatch};
