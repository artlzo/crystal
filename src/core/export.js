// Export: a still (PNG, JPG) or something moving (MP4, WebM, GIF), all from the same settings.
// Moving ones are drawn one frame at a time on a clock of their own, so every frame is there and evenly
// spaced however slow the machine is.
import {$, holdTime, now, releaseTime} from './util.js';
import {page, state} from './state.js';
import {canvas, renderer, stage} from './renderer.js';
import {composer, setSamples} from './post.js';
import {renderStill} from './still.js';
import {dissolve, motion} from './transition.js';
import {goal, pointers, stopFling, view} from './turntable.js';
import {cycleAt, startCycle} from './library-ui.js';
import {onSeg, onSlider, showSeg, showSlider, sliderRow} from './rows.js';
import {drawFrame, fit} from './loop.js';
import {save, seeThrough, toast} from './save.js';

// ---------- what can be made. sizes: the frame's short side; clear: can have a see-through background
const STILL = {sizes:[['1080p', 1080], ['4K', 2160]]}, VIDEO = {...STILL, moving:true, rates:[30, 60]};
const FORMATS = {
  png:{name:'PNG', group:'Image', ...STILL, clear:true, make:still('image/png')},
  jpg:{name:'JPG', group:'Image', ...STILL, make:still('image/jpeg', .95)},
  mp4:{name:'MP4', group:'Video', ...VIDEO, make:video([['avc', 'mp4'], ['vp9', 'webm'], ['vp8', 'webm']])},   // WebM where the browser can't make an MP4
  webm:{name:'WebM', group:'Video', ...VIDEO, clear:true, make:video([['vp9', 'webm'], ['vp8', 'webm']])},
  gif:{name:'GIF', group:'Video', moving:true, sizes:[['480p', 480], ['720p', 720]], rates:[10, 20], make:gif},   // GIF times frames in hundredths of a second
};
const FRAMES = [['window', 'Window', 0], ['wide', '16:9', 16 / 9], ['square', '1:1', 1], ['portrait', '4:5', 4 / 5], ['story', '9:16', 9 / 16]];
const LEN = {min:2, max:20, step:.5, def:6};

// ---------- settings (Export tab), remembered between visits
const SET = Object.assign({format:'png', frame:'wide', big:false, clear:false, turn:true, length:LEN.def, fast:false},
  (() => { try { return JSON.parse(localStorage.getItem('export')) || {}; } catch { return {}; } })());
if (!FORMATS[SET.format]) SET.format = 'png';
if (!FRAMES.some(f => f[0] === SET.frame)) SET.frame = 'wide';
const button = $('export'), label = $('exportv');
const setLabels = (seg, names) => seg.querySelectorAll('span').forEach((el, i) => { el.textContent = names[i]; });
function change(k, v){
  SET[k] = v; try { localStorage.setItem('export', JSON.stringify(SET)); } catch {}
  const F = FORMATS[SET.format];
  $('xformat').value = SET.format; $('xframe').value = SET.frame; $('xclear').checked = SET.clear;
  for (const s of ['big', 'turn', 'fast']) showSeg($('x' + s), SET[s] ? 'on' : 'off');
  setLabels($('xbig'), F.sizes.map(s => s[0])); if (F.rates) setLabels($('xfast'), F.rates);
  showSlider($('x-length'), SET.length, SET.length.toFixed(1) + ' s');
  $('xclearrow').hidden = !F.clear; $('xmoving').hidden = !F.moving;      // only what this format can use
  label.textContent = 'Export ' + F.name;
}
$('xformat').innerHTML = ['Image', 'Video'].map(g => `<optgroup label="${g}">${Object.entries(FORMATS).filter(([, F]) => F.group === g)
  .map(([k, F]) => `<option value="${k}">${F.name}</option>`).join('')}</optgroup>`).join('');
$('xframe').innerHTML = FRAMES.map(([k, name]) => `<option value="${k}">${name}</option>`).join('');
$('xlength').innerHTML = sliderRow({id:'x-length', label:'Length', ...LEN});
$('xformat').addEventListener('change', e => change('format', e.target.value));
$('xframe').addEventListener('change', e => change('frame', e.target.value));
$('xclear').addEventListener('change', e => change('clear', e.target.checked));
for (const s of ['big', 'turn', 'fast']) onSeg($('x' + s), v => change(s, v === 'on'));
onSlider($('x-length'), v => change('length', v), () => change('length', LEN.def));
change('format', SET.format);

// ---------- the file makers. Each gets the job and returns {blob, type}, or null if it was stopped
class CantExport extends Error {}                 // its message is for the person
function still(mime, quality){
  return async () => {
    dissolve.enabled = false;                                               // a still shows where a switch ends up
    drawFrame(now(), 0); renderStill();
    const blob = await new Promise(r => canvas.toBlob(r, mime, quality));   // the snapshot is taken right away
    if (!blob) throw new CantExport('The image was too large for this browser. Try 1080p');
    return {blob};
  };
}
function video(codecs){
  return async job => {
    const {BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat, canEncodeVideo} = await import('./encode.js');
    const {W, H, fps, clear} = job, quality = new Quality({bitrate:Math.round(W * H * fps * .2)});   // generous: grain and fine glass need it
    let pick = null;
    for (const [codec, type] of clear ? [['vp9', 'webm']] : codecs)
      if (await canEncodeVideo(codec, {width:W, height:H, quality})) { pick = {codec, type}; break; }
    if (!pick) throw new CantExport(SET.big ? 'This browser can’t export at this size. Try 1080p' : 'This browser can’t export video');
    const output = new Output({format:pick.type === 'mp4' ? new Mp4OutputFormat({fastStart:'in-memory'}) : new WebMOutputFormat(), target:new BufferTarget()});
    try {
      const source = new CanvasSource(canvas, {codec:pick.codec, quality, alpha:clear ? 'keep' : 'discard'});
      output.addVideoTrack(source, {frameRate:fps});
      await output.start();
      const done = await drawFrames(job, i => source.add(i / fps, 1 / fps));   // reads the canvas right away, then waits for the encoder
      if (!done) { await output.cancel(); return null; }
      await output.finalize();
    } catch (err) { await output.cancel().catch(() => {}); throw err; }
    return {blob:new Blob([output.target.buffer], {type:'video/' + pick.type}), type:pick.type};
  };
}
async function gif(job){
  const {GIFEncoder, applyPalette, quantize} = await import('gifenc');
  const {W, H, fps} = job, file = GIFEncoder(), flat = new OffscreenCanvas(W, H).getContext('2d', {willReadFrequently:true});
  const done = await drawFrames(job, () => {
    flat.drawImage(canvas, 0, 0);
    const px = flat.getImageData(0, 0, W, H).data, palette = quantize(px, 256);   // each frame gets its own 256 colors
    file.writeFrame(applyPalette(px, palette), W, H, {palette, delay:1000 / fps});
  });
  if (!done) return null;
  file.finish();
  return {blob:new Blob([file.bytes()], {type:'image/gif'})};
}

// let clicks and the page's own drawing in between frames (unlike a timer, this isn't slowed in a hidden tab)
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
async function drawFrames(job, add){
  const {fps, turn} = job, frames = Math.round(SET.length * fps), t0 = now(), yaw = view.yaw, dir = motion.rpm < 0 ? -1 : 1;
  if (turn) view.spin = false;
  if (cycleAt) startCycle();                                                 // a full wait before the first change
  for (let i = 0; i < frames; i++) {
    if (job.stop) return false;
    holdTime(t0 + i / fps);
    if (turn) view.yaw = goal.yaw = yaw + dir * i / frames * Math.PI * 2;    // the last frame stops one step short of the first
    drawFrame(now(), i ? 1 / fps : 0);
    await add(i);
    progress((i + 1) / frames);
    await breathe();
  }
  return true;
}

// ---------- running one
const SHORT = 720;                               // the frame's short side in screen points: grain and glow are sized by it
const even = v => Math.round(v / 2) * 2;         // video sizes must be even
function frameSize(F){
  const a = FRAMES.find(f => f[0] === SET.frame)[2] || stage.clientWidth / stage.clientHeight;
  const short = Math.min(F.sizes[SET.big ? 1 : 0][1], 3840 / Math.max(a, 1 / a));   // a very wide window: hold the long side at 3840
  const W = even(a >= 1 ? short * a : short), H = even(a >= 1 ? short : short / a), k = Math.min(W, H) / SHORT;
  return {W, H, k, w:W / k, h:H / k};
}
// hand the scene over to the export, at its size and on its clock. Returns the way back.
function takeScene({w, h, k, clear, turn}){
  const pr = renderer.getPixelRatio(), yaw = view.yaw, spin = view.spin, restore = clear ? seeThrough() : null;
  holdTime(now()); state.output = {w, h};
  pointers.clear(); stopFling(); goal.yaw = yaw;
  renderer.setPixelRatio(k); composer.setPixelRatio(k); setSamples(4); fit();
  return () => {
    releaseTime(); state.output = null; restore?.();
    view.spin = spin; if (turn) view.yaw = goal.yaw = yaw;
    renderer.setPixelRatio(pr); composer.setPixelRatio(pr); setSamples(); fit();
  };
}

let job = null;
const others = () => $('panel').querySelectorAll('.phead, .picker, .scroll, #copycode');
function progress(p){ window.AA.progress($('exportbar'), p * 100); label.textContent = `Stop ${Math.round(p * 100)}%`; }
async function run(){
  if (!state.mesh || !state.current) return;
  const F = FORMATS[SET.format], clear = !!F.clear && SET.clear, turn = !!F.moving && SET.turn;
  const mine = job = {...frameSize(F), clear, turn, fps:F.rates?.[SET.fast ? 1 : 0], stop:false};
  document.body.classList.add('exporting');
  for (const el of others()) el.inert = true;
  if (F.moving) { $('exportbar').hidden = false; progress(0); } else label.textContent = 'Exporting';
  try {
    const giveBack = takeScene(mine);
    let made; try { made = await F.make(mine); } finally { giveBack(); }
    if (!made) { toast('Export stopped'); return; }
    const type = made.type || SET.format;
    await save(`${page.fileName()}${clear ? '-transparent' : ''}.${type}`, made.blob,
      type === SET.format ? F.name : `This browser can’t make an ${F.name}. ${FORMATS[type].name}`);
  } catch (err) {
    console.error(err);
    toast(err instanceof CantExport ? err.message : `The ${F.name} could not be made`);
  } finally {
    job = null;
    for (const el of others()) el.inert = false;
    document.body.classList.remove('exporting'); $('exportbar').hidden = true; label.textContent = 'Export ' + F.name;
  }
}
button.addEventListener('click', () => { if (job) job.stop = true; else run(); });
// the scene shouldn't change under a running export: no shortcuts, drops or pastes, and Escape stops it
for (const ev of ['keydown', 'drop', 'paste']) addEventListener(ev, e => {
  if (!job) return;
  if (e.key === 'Escape') job.stop = true;
  if (ev === 'drop') { e.preventDefault(); document.body.classList.remove('dragging'); }
  if (e.target !== button || ev !== 'keydown') e.stopImmediatePropagation();
}, {capture:true});
