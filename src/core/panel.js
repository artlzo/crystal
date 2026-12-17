import {$} from './util.js';

// ---------- panel sections start closed; each remembers how you left it
{
  const OPEN = (() => { try { return JSON.parse(localStorage.getItem('open')) || {}; } catch { return {}; } })();
  for (const d of document.querySelectorAll('#panel details')) {
    const k = d.querySelector('summary').textContent.trim();
    d.open = !!OPEN[k];
    d.addEventListener('toggle', () => { OPEN[k] = d.open; try { localStorage.setItem('open', JSON.stringify(OPEN)); } catch {} });
  }
}
// ---------- panel tabs: Design / Motion / Effects
for (const t of ['design', 'motion', 'fx']) $('tab-' + t).addEventListener('click', () => {
  if ($('panel').classList.contains('min')) $('collapse').click();
  for (const u of ['design', 'motion', 'fx']) { $('tab-' + u).setAttribute('aria-selected', u === t); $('pane-' + u).hidden = u !== t; }
  $('fxmenu').hidden = true;
});
