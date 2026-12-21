// What every export shares: a see-through background, saving the file, and the small message at the bottom.
import * as THREE from 'three';
import {$} from './util.js';
import {renderer, scene} from './renderer.js';
import {bloom, grain} from './post.js';

let toastTimer;
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 1800); }

// Take the background away (glow and vignette would paint over the empty part). Returns the way back.
function seeThrough(){
  const bg = scene.background, vig = grain.uniforms.uVig.value, color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  scene.background = null; renderer.setClearColor(0x000000, 0); bloom.enabled = false; grain.uniforms.uVig.value = 0;
  return () => { scene.background = bg; renderer.setClearColor(color, alpha); bloom.enabled = true; grain.uniforms.uVig.value = vig; };
}

async function save(filename, blob, what){
  try {
    const dl = window.claude?.use ? await window.claude.use('downloads') : null;
    if (dl) await dl.save({filename, data:blob});
    else if (window.claude?.use) { toast('Saving is not available here'); return; }
    else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    toast(`${what} saved`);
  } catch (err) { if (err?.code !== 'declined') toast(err?.code === 'rate_limited' ? 'One moment, then try again' : `The ${what} could not be saved`); }
}

export {save, seeThrough, toast};
