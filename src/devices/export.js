// Export PNG: render once at high resolution, centered, optionally on a transparent background.
import {$} from '../core/util.js';
import {canvas, renderer, scene, stage} from '../core/renderer.js';
import {dissolve} from '../core/transition.js';
import {bloom, composer, grain} from '../core/post.js';
import {renderStill} from '../core/still.js';
import {slug} from '../materials/library.js';
import {state} from '../core/state.js';
import {fit} from '../core/loop.js';
import {device, toast} from './devices.js';

let clearBg = false;
$('clearbg').addEventListener('click', e => { clearBg = !clearBg; e.currentTarget.setAttribute('aria-pressed', clearBg); });
$('export').addEventListener('click', () => {
  const pr = renderer.getPixelRatio(), w = stage.clientWidth, h = stage.clientHeight;
  const k = Math.min(3, 4096 / Math.max(w, h));
  dissolve.enabled = false;
  const amt = grain.uniforms.uAmt.value, vig = grain.uniforms.uVig.value, bg = scene.background, clear = clearBg;
  if (clear) { scene.background = null; renderer.setClearColor(0x000000, 0); bloom.enabled = false; grain.uniforms.uVig.value = 0; }
  renderer.setPixelRatio(k); composer.setPixelRatio(k); fit(true);
  renderStill();
  if (clear) { scene.background = bg; renderer.setClearColor(0x000000, 1); bloom.enabled = true; grain.uniforms.uVig.value = vig; }
  const filename = `${device.name}-${slug(state.current)}${clear ? '-transparent' : ''}.png`.toLowerCase();
  canvas.toBlob(async blob => {
    try {
      const dl = window.claude?.use ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({filename, data:blob}); toast('PNG saved'); }
      else if (window.claude?.use) toast('Saving is not available here');
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); toast('PNG saved'); }
    } catch (err) { if (err?.code !== 'declined') toast(err?.code === 'rate_limited' ? 'One moment, then try again' : 'The PNG could not be saved'); }
  }, 'image/png');   // the snapshot is taken now, before the next frame
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr); grain.uniforms.uAmt.value = amt; fit();
});
