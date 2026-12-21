// Export PNG: render once at high resolution, centered, optionally on a transparent background.
import {$} from '../core/util.js';
import {canvas, renderer, stage} from '../core/renderer.js';
import {dissolve} from '../core/transition.js';
import {composer} from '../core/post.js';
import {renderStill} from '../core/still.js';
import {slug} from '../materials/library.js';
import {page, state} from '../core/state.js';
import {fit} from '../core/loop.js';
import {save, seeThrough} from '../core/save.js';
import {device} from './devices.js';

page.fileName = () => `${device.name}-${slug(state.current)}`.toLowerCase();
$('clearbg').addEventListener('change', e => { page.clear = e.target.checked; });
$('export').addEventListener('click', () => {
  const pr = renderer.getPixelRatio(), w = stage.clientWidth, h = stage.clientHeight;
  const k = Math.min(3, 4096 / Math.max(w, h));
  dissolve.enabled = false;
  const restore = page.clear ? seeThrough() : null;
  renderer.setPixelRatio(k); composer.setPixelRatio(k); fit(true);
  renderStill();
  restore?.();
  const filename = `${page.fileName()}${page.clear ? '-transparent' : ''}.png`;
  canvas.toBlob(blob => save(filename, blob, 'PNG'), 'image/png');   // the snapshot is taken now, before the next frame
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr); fit();
});
