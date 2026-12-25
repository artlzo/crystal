// The front page: every material, live, in any of the shapes.
import './grid.css';
import {MATERIALS, slug} from '../materials/library.js';
import {SHAPES} from '../crystal/shapes.js';
import {createSheet} from './sheet.js';

const $ = id => document.getElementById(id), grid = $('grid'), picks = $('shapes');
const cuts = SHAPES.filter(S => !S.text), nameOf = Object.fromEntries(cuts.map(S => [slug(S), S.name]));
const turns = cuts.filter(S => !S.random).map(slug);   // the mix, and what a click goes through

picks.innerHTML = [['mix', 'All shapes'], ...Object.entries(nameOf)]
  .map(([v, name], i) => `<label><input type="radio" name="shape" value="${v}"${i ? '' : ' checked'}><span>${name}</span></label>`).join('');

let sheet = null;
try { sheet = createSheet(); } catch (err) { console.error(err); $('sorry').hidden = false; }
const cells = sheet ? MATERIALS.map((m, i) => {
  const el = document.createElement('figure');
  el.innerHTML = `<button><canvas></canvas></button><figcaption><b>${m.name}</b><span></span><a>Edit</a></figcaption>`;
  grid.append(el);
  const [button, canvas, word, edit] = ['button', 'canvas', 'span', 'a'].map(s => el.querySelector(s));
  edit.setAttribute('aria-label', `Edit ${m.name}`);
  const cell = {start:turns[i % turns.length], at:'', show(shape, now){
    cell.at = shape; word.textContent = nameOf[shape];
    button.setAttribute('aria-label', `${m.name}, ${nameOf[shape]}. Change shape`);
    edit.href = `editor.html?shape=${shape}#${slug(m)}`;
    if (!now) crystal.setShape(shape);
  }};
  const crystal = sheet.add(canvas, slug(m), cell.start);
  crystal.onReady = () => canvas.classList.add('up');
  cell.show(cell.start, true);
  button.addEventListener('click', e => { if (e.detail && crystal.dragged > 6) return; cell.show(turns[(turns.indexOf(cell.at) + 1) % turns.length]); });
  return cell;
}) : [];
picks.addEventListener('change', e => {
  const want = e.target.value;
  cells.forEach((cell, i) => setTimeout(() => { if (picks.querySelector(':checked').value === want) cell.show(want === 'mix' ? cell.start : want); }, i * 25));
  e.target.parentElement.scrollIntoView({block:'nearest', inline:'center', behavior:'smooth'});
});
