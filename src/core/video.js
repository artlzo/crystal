// Export video: the scene is drawn one frame at a time on a clock of its own, so every frame is there
// and evenly spaced however slow the machine is. The browser's encoder turns the frames into an MP4
// (or a WebM, for a see-through background or a browser that can't make MP4s).
import {$, holdTime, now, releaseTime} from './util.js';
import {page, state} from './state.js';
import {canvas, renderer, stage} from './renderer.js';
import {composer, setSamples} from './post.js';
import {motion} from './transition.js';
import {goal, pointers, stopFling, view} from './turntable.js';
import {cycleAt, startCycle} from './library-ui.js';
import {sliderPos} from './effects.js';
import {drawFrame, fit} from './loop.js';
import {save, seeThrough, toast} from './save.js';

const SHAPES = [['window', 'Window', 0], ['wide', '16:9', 16 / 9], ['square', '1:1', 1], ['portrait', '4:5', 4 / 5], ['story', '9:16', 9 / 16]];
const VIDEO = Object.assign({turn:true, shape:'wide', length:6, k4:false, fps60:false},
  (() => { try { return JSON.parse(localStorage.getItem('video')) || {}; } catch { return {}; } })());
const saveVideo = () => { try { localStorage.setItem('video', JSON.stringify(VIDEO)); } catch {} };

// ---------- settings (Motion tab)
for (const [id, k] of [['vturn', 'turn'], ['v4k', 'k4'], ['v60', 'fps60']]) {
  $(id).setAttribute('aria-pressed', VIDEO[k]);
  $(id).addEventListener('click', () => { VIDEO[k] = !VIDEO[k]; $(id).setAttribute('aria-pressed', VIDEO[k]); saveVideo(); });
}
$('vshape').innerHTML = SHAPES.map(([k, name]) => `<option value="${k}">${name}</option>`).join('');
const setShape = k => { VIDEO.shape = k; $('vshape').value = k; $('vshapev').textContent = SHAPES.find(s => s[0] === k)[1]; saveVideo(); };
$('vshape').addEventListener('change', e => setShape(e.target.value));
setShape(SHAPES.some(s => s[0] === VIDEO.shape) ? VIDEO.shape : 'wide');
const LEN = {min:2, max:20, step:.5, def:6};
$('videorows').innerHTML = `<label class="dk" id="v-length"><span class="fill"></span><span class="ticks"></span>
  <span class="lab">Length</span><output class="val"></output><input type="range" min="${LEN.min}" max="${LEN.max}" step="${LEN.step}" aria-label="Video length"></label>`;
const lenRow = $('v-length');
function setLength(v){
  VIDEO.length = +v; lenRow.querySelector('input').value = v; lenRow.querySelector('.val').textContent = (+v).toFixed(1) + ' s';
  sliderPos(lenRow, LEN, v); saveVideo();
}
lenRow.querySelector('input').addEventListener('input', e => setLength(e.target.value));
lenRow.addEventListener('dblclick', () => setLength(LEN.def));
setLength(VIDEO.length);

// ---------- the export
const SHORT = 720;                               // the frame's short side in screen points: grain and glow are sized by it
const even = v => Math.round(v / 2) * 2;         // video sizes must be even
function frameSize(){
  const a = SHAPES.find(s => s[0] === VIDEO.shape)[2] || stage.clientWidth / stage.clientHeight;
  let short = VIDEO.k4 ? 2160 : 1080;
  short = Math.min(short, 3840 / Math.max(a, 1 / a));                    // a very wide window: hold the long side at 3840
  const W = even(a >= 1 ? short * a : short), H = even(a >= 1 ? short : short / a), k = Math.min(W, H) / SHORT;
  return {W, H, k, w:W / k, h:H / k};
}
// let clicks and the page's own drawing in between frames (unlike a timer, this isn't slowed in a hidden tab)
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

let job = null;
const button = $('exportvideo'), label = $('exportvideov');
const others = () => [...$('panel').querySelectorAll('.phead, .toolbar, .scroll, .foot button')].filter(el => el !== button);
function progress(p){ button.style.setProperty('--p', p); label.textContent = `Stop ${Math.round(p * 100)}%`; }

async function exportVideo(){
  if (!state.mesh || !state.current) return;
  const mine = job = {stop:false};
  const fps = VIDEO.fps60 ? 60 : 30, seconds = VIDEO.length, frames = Math.round(seconds * fps), turn = VIDEO.turn, clear = page.clear;
  const {W, H, k, w, h} = frameSize(), pr = renderer.getPixelRatio();
  let output, undo = () => {}, failed = 'The video could not be made';
  document.body.classList.add('exporting'); button.classList.add('busy'); progress(0);
  for (const el of others()) el.inert = true;
  try {
    const {BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat, canEncodeVideo} = await import('./encode.js');
    const quality = new Quality({bitrate:Math.round(W * H * fps * .2)});       // generous: grain and fine glass need it
    let pick = null;
    for (const [codec, type] of clear ? [['vp9', 'webm']] : [['avc', 'mp4'], ['vp9', 'webm'], ['vp8', 'webm']])
      if (await canEncodeVideo(codec, {width:W, height:H, quality})) { pick = {codec, type}; break; }
    if (!pick) { failed = VIDEO.k4 ? 'This browser can’t export at this size. Try 1080p' : 'This browser can’t export video'; throw new Error(failed); }
    output = new Output({format:pick.type === 'mp4' ? new Mp4OutputFormat({fastStart:'in-memory'}) : new WebMOutputFormat(), target:new BufferTarget()});
    const source = new CanvasSource(canvas, {codec:pick.codec, quality, alpha:clear ? 'keep' : 'discard'});
    output.addVideoTrack(source, {frameRate:fps});
    await output.start();

    // from here to the end of the loop the scene belongs to the export
    const t0 = now(), yaw = view.yaw, spin = view.spin, dir = motion.rpm < 0 ? -1 : 1;
    const restore = clear ? seeThrough() : null;
    undo = () => {
      releaseTime(); state.output = null; restore?.();
      view.spin = spin; if (turn) view.yaw = goal.yaw = yaw;
      renderer.setPixelRatio(pr); composer.setPixelRatio(pr); setSamples(); fit();
    };
    holdTime(t0); state.output = {w, h};
    pointers.clear(); stopFling(); if (turn) { view.spin = false; goal.yaw = yaw; }
    if (cycleAt) startCycle();                                               // a full wait before the first change
    renderer.setPixelRatio(k); composer.setPixelRatio(k); setSamples(4); fit();
    for (let i = 0; i < frames && !mine.stop; i++) {
      holdTime(t0 + i / fps);
      if (turn) view.yaw = goal.yaw = yaw + dir * i / frames * Math.PI * 2;  // the last frame stops one step short of the first
      drawFrame(now(), i ? 1 / fps : 0);
      await source.add(i / fps, 1 / fps);                                    // reads the canvas right away, then waits for the encoder
      progress((i + 1) / frames);
      await breathe();
    }
    undo(); undo = () => {};
    if (mine.stop) { await output.cancel(); toast('Export stopped'); return; }
    await output.finalize();
    await save(`${page.fileName()}${clear ? '-transparent' : ''}.${pick.type}`, new Blob([output.target.buffer], {type:`video/${pick.type}`}), 'Video');
  } catch (err) {
    console.error(err); undo();
    if (output && output.state !== 'finalized') await output.cancel().catch(() => {});
    toast(failed);
  } finally {
    job = null;
    for (const el of others()) el.inert = false;
    document.body.classList.remove('exporting'); button.classList.remove('busy'); label.textContent = 'Export video';
  }
}
button.addEventListener('click', () => { if (job) job.stop = true; else exportVideo(); });
// the scene shouldn't change under a running export: no shortcuts, drops or pastes, and Escape stops it
for (const ev of ['keydown', 'drop', 'paste']) addEventListener(ev, e => {
  if (!job) return;
  if (e.key === 'Escape') job.stop = true;
  if (ev === 'drop') { e.preventDefault(); document.body.classList.remove('dragging'); }
  if (e.target !== button || ev !== 'keydown') e.stopImmediatePropagation();
}, {capture:true});
