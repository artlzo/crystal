// The gallery, the site's front page: the pieces as pictures on a wall. One comes alive when pointed at, and opening it fills
// the window with it. three.js loads only then, and at most one piece is live at a time.
import './gallery.css';
import '../core/icons.js';                         // draws the icons in the page's markup
import {write} from '../core/code.js';
import {PIECES} from './pieces.js';

const $ = id => document.getElementById(id), wall = $('wall'), room = $('room');
const PICTURES = import.meta.glob('./pictures/*.webp', {eager:true, query:'?url', import:'default'});
const picture = p => PICTURES[`./pictures/${p.id}.webp`];
const calm = matchMedia('(prefers-reduced-motion: reduce)'), hovers = matchMedia('(hover: hover) and (pointer: fine)');
const CLOCK = new Date(2027, 0, 4, 9, 41);            // what the devices' screens say, in the pictures too (tools/pictures.mjs)

const kind = p => p.name === 'Device' ? 'devices' : p.props.text ? 'letters' : 'crystals';
// "Raw crystal, marble"
function about({props}){
  const plain = s => s.replaceAll('-', ' '), cut = /^(classic|stubby|broken|raw)$/.test(props.shape) ? ' crystal' : '';
  const what = props.text ? 'Letters' : plain(props.shape || props.type) + cut;
  return `${what[0].toUpperCase()}${what.slice(1)}, ${plain(props.material)}`;
}

// ---------- the wall
for (const p of PIECES) {
  p.el = document.createElement('figure');
  p.el.className = 'piece'; p.el.style.setProperty('--ratio', p.ratio);
  p.el.innerHTML = `<a href="#/${p.id}"><span class="frame"><img src="${picture(p)}" alt="" decoding="async"${PIECES.indexOf(p) > 3 ? ' loading="lazy"' : ''}></span>
    <span class="label"><b>${p.title}</b><span>${about(p)}</span></span></a>`;
  p.frame = p.el.querySelector('.frame');
  p.el.querySelector('a').addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); history.pushState({fromWall:true}, '', '#/' + p.id); route();
  });
  p.el.addEventListener('pointerenter', () => { if (hovers.matches && !calm.matches) wakeSoon(p); });
  p.el.addEventListener('pointerleave', () => { clearTimeout(waking); if (!room.open) sleep(); });
  wall.append(p.el);
}
let shown = PIECES;
// rows as wide as the wall, some tall and some short: fill each with pieces until it is wide enough for its height
function hang(){
  const w = wall.clientWidth, WIDTHS = w < 620 ? [1.15] : w < 1000 ? [1.9, 2.2] : [2.2, 3.4, 2.6];
  const rows = [];
  let row = null, sum = 0;
  for (const p of shown) {
    const want = WIDTHS[(rows.length - 1 + WIDTHS.length) % WIDTHS.length];
    if (!row || sum >= want) { rows.push(row = []); sum = 0; }
    row.push(p); sum += p.ratio;
  }
  // a last row that would be mostly empty joins the one before
  if (rows.length > 3 && w >= 620 && sum < .6 * WIDTHS[(rows.length - 1) % WIDTHS.length]) rows.at(-2).push(...rows.pop());
  rows.forEach((row, i) => {
    const sum = Math.max(row.reduce((s, p) => s + p.ratio, 0), i === rows.length - 1 ? WIDTHS[i % WIDTHS.length] : 0);   // a short last row stays as low as the rest
    for (const p of row) { p.el.style.setProperty('--share', p.ratio / sum); p.el.style.setProperty('--gaps', row.length - 1); }
  });
}
new ResizeObserver(hang).observe(wall);
$('kinds').addEventListener('change', e => {
  shown = PIECES.filter(p => e.target.value === 'all' || kind(p) === e.target.value);
  for (const p of PIECES) p.el.hidden = !shown.includes(p);
  hang();
});

// ---------- the one live piece
let live = null, waking = 0;                          // live: {box, piece}; piece comes once it has loaded
function sleep(){
  if (!live) return;
  const {box, piece} = live; live = null;
  box.classList.remove('up');
  setTimeout(() => { piece?.dispose(); box.remove(); }, room.open ? 0 : 450);
}
async function wakeUp(p, host, more){
  sleep();
  const box = document.createElement('div'), mine = live = {box, piece:null};
  box.className = 'live'; host.append(box);
  try {
    const create = p.name === 'Device' ? (await import('../components/create-device.js')).createDevice : (await import('../components/create-crystal.js')).createCrystal;
    if (live !== mine) return;
    mine.piece = create(box, {...p.props, ...(p.name === 'Device' && {clock:CLOCK}), ...more, onReady:() => box.classList.add('up')});
  } catch (err) { console.error('This piece stays a picture:', err); }   // no WebGL, or no connection
}
function wakeSoon(p){ clearTimeout(waking); waking = setTimeout(() => { if (!room.open) wakeUp(p, p.frame, {drag:false}); }, 180); }

// ---------- the room: #/its-id in the address, so a piece can be linked to and Back returns to the wall
let on = null;
const asked = () => PIECES.find(p => location.hash === '#/' + p.id) || null;
function fill(p){
  on = p;
  room.classList.toggle('light', p.ground === 'light');
  room.dataset.aaTheme = p.ground === 'light' ? 'light' : 'dark';
  $('rtitle').textContent = p.title; $('rabout').textContent = about(p);
  $('redit').href = `${p.name === 'Device' ? 'devices' : 'editor'}.html?piece=${p.id}`;
  const img = new Image(); img.src = picture(p); img.alt = '';
  $('scene').replaceChildren(img);
}
// change what is on the page, with the picture growing out of its frame or back into it where the browser can
async function change(from, to, fn){
  if (!document.startViewTransition || calm.matches || document.hidden) { fn(); return; }
  if (from) from.style.viewTransitionName = 'piece';
  const move = document.startViewTransition(() => {
    if (from) from.style.viewTransitionName = '';
    fn();
    const el = to(); if (el) el.style.viewTransitionName = 'piece';
  });
  try { await move.finished; } finally { const el = to(); if (el) el.style.viewTransitionName = ''; }
}
async function route(){
  const p = asked(), was = on;
  if (p === was) return;
  clearTimeout(waking); document.title = p ? `${p.title} · Crystal` : 'Crystal';
  if (!p) {
    on = null;
    const seen = !was.el.hidden;
    if (seen) was.el.scrollIntoView({block:'nearest'});
    await change($('scene'), () => seen && was.frame, () => { sleep(); room.close(); $('scene').replaceChildren(); });
    return;
  }
  if (was) { sleep(); fill(p); }
  else { sleep(); await change(p.frame, () => $('scene'), () => { fill(p); room.showModal(); }); }
  // words are framed to fit a narrow window; the rest may come a little closer
  if (on === p) wakeUp(p, $('scene'), {zoom:Math.min(p.props.zoom || 1, p.props.text ? 1.1 : 1.3)});
}
function leave(){
  if (history.state?.fromWall) history.back();
  else { history.replaceState(null, '', location.pathname + location.search); route(); }
}
function step(d){
  const list = shown.includes(on) ? shown : PIECES, p = list[(list.indexOf(on) + d + list.length) % list.length];
  history.replaceState(history.state, '', '#/' + p.id); route();
}
$('rclose').addEventListener('click', leave);
$('rprev').addEventListener('click', () => step(-1));
$('rnext').addEventListener('click', () => step(1));
room.addEventListener('cancel', e => { e.preventDefault(); leave(); });
room.addEventListener('keydown', e => { const d = {ArrowLeft:-1, ArrowRight:1}[e.key]; if (d && !e.metaKey && !e.altKey) { e.preventDefault(); step(d); } });
$('rcopy').addEventListener('click', async e => {
  const b = e.currentTarget, say = text => { b.lastChild.textContent = text; setTimeout(() => { b.lastChild.textContent = 'Copy code'; }, 2000); };
  try { await navigator.clipboard.writeText(write(on)); say('Copied'); } catch { say('Not allowed'); }
});
addEventListener('popstate', route);
hang(); route();
