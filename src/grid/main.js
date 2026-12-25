// The front page: every material, live. A click gives a crystal its next shape.
import './grid.css';
import {MATERIALS, slug} from '../materials/library.js';
import {SHAPES} from '../crystal/shapes.js';
import {createSheet} from './sheet.js';
import newTab from 'lucide-static/icons/external-link.svg?raw';   // not from core/icons.js, which would bring the whole app along

const $ = id => document.getElementById(id), grid = $('grid');
const cuts = SHAPES.filter(S => !S.text && !S.random), nameOf = Object.fromEntries(cuts.map(S => [slug(S), S.name]));
const turns = cuts.map(slug);                            // what the grid starts with, and what a click goes through

let sheet = null;
try { sheet = createSheet(); } catch (err) { console.error(err); $('sorry').hidden = false; }
if (sheet) MATERIALS.forEach((m, i) => {
  const el = document.createElement('figure');
  el.innerHTML = `<button><canvas></canvas></button><figcaption><b>${m.name}</b><span></span><a target="_blank" rel="noopener">Edit${newTab}</a></figcaption>`;
  grid.append(el);
  const [button, canvas, word, edit] = ['button', 'canvas', 'span', 'a'].map(s => el.querySelector(s));
  edit.setAttribute('aria-label', `Edit ${m.name}, opens a new tab`);
  let at = turns[i % turns.length];
  const say = () => {
    word.textContent = nameOf[at];
    button.setAttribute('aria-label', `${m.name}, ${nameOf[at]}. Change shape`);
    edit.href = `editor.html?shape=${at}#${slug(m)}`;
  };
  const crystal = sheet.add(canvas, slug(m), at);
  crystal.onReady = () => canvas.classList.add('up');
  say();
  button.addEventListener('click', e => { if (e.detail && crystal.dragged > 6) return; at = turns[(turns.indexOf(at) + 1) % turns.length]; say(); crystal.setShape(at); });
});
