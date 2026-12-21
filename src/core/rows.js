import '../aa/aa.js';

// The panel's rows, in aa-controls markup: label on the left, control on the right.
const AA = window.AA;

// ---------- slider: showSlider keeps the thumb, fill and readout together
const sliderRow = ({id, label, min, max, step, aria = label}) => `<div class="aa-row" data-stretch${id ? ` id="${id}"` : ''}><span class="aa-label">${label}</span>
  <div class="slide"><input type="range" class="aa-slider" min="${min}" max="${max}" step="${step}" aria-label="${aria}"><output class="aa-value"></output></div></div>`;
function showSlider(row, v, text){
  const el = row.querySelector('input');
  el.value = v; AA.paint(el); row.querySelector('output').textContent = text;
}
function onSlider(row, set, reset){
  row.querySelector('input').addEventListener('input', e => set(+e.target.value));
  row.addEventListener('dblclick', reset);                  // double-click: back to default
}

// ---------- color: a swatch that opens the picker, joined to a hex field you can type in
const colorRow = ({id, label, aria = label}) => `<div class="aa-row"${id ? ` id="${id}"` : ''}><span class="aa-label">${label}</span>
  <div class="aa-group" role="group" aria-label="${aria}"><label class="aa-color-chip"><input type="color" aria-label="Pick ${aria.toLowerCase()}"></label>
    <div class="aa-field"><input class="aa-input" data-mono maxlength="7" spellcheck="false" autocomplete="off" aria-label="${aria} hex"></div></div></div>`;
function showColor(row, hex){
  row.querySelector('[type=color]').value = hex;
  row.querySelector('.aa-color-chip').style.setProperty('--c', hex);
  row.querySelector('.aa-input').value = hex.toUpperCase();
}
function onColor(row, set, done = () => {}){
  const pick = row.querySelector('[type=color]'), hex = row.querySelector('.aa-input');
  pick.addEventListener('input', () => { showColor(row, pick.value); set(pick.value); });
  pick.addEventListener('change', () => done());
  hex.addEventListener('keydown', e => { if (e.key === 'Enter') hex.blur(); });
  hex.addEventListener('change', () => {
    let h = hex.value.trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(h)) h = [...h].map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/.test(h)) { showColor(row, pick.value); return; }   // not a color: put the last one back
    showColor(row, '#' + h); set('#' + h); done();
  });
}

// ---------- segmented control: one of a few, by value
const showSeg = (seg, v) => { for (const r of seg.querySelectorAll('input')) r.checked = r.value === v; };
const onSeg = (seg, set) => seg.addEventListener('change', e => set(e.target.value));

const toast = text => AA.toast(text, {duration:2400});

export {colorRow, onColor, onSeg, onSlider, showColor, showSeg, showSlider, sliderRow, toast};
