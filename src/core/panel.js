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
// ---------- panel tabs: Design / Motion / Effects / Export
const TABS = ['design', 'motion', 'fx', 'export'];
for (const t of TABS) $('tab-' + t).addEventListener('click', () => {
  if ($('panel').classList.contains('min')) $('collapse').click();
  for (const u of TABS) { $('tab-' + u).setAttribute('aria-selected', u === t); $('tab-' + u).tabIndex = u === t ? 0 : -1; $('pane-' + u).hidden = u !== t; }
  $('fxmenu').hidden = true;
});
document.querySelector('#panel [role=tablist]').addEventListener('keydown', e => {
  const d = {ArrowLeft:-1, ArrowRight:1}[e.key]; if (!d) return;
  e.preventDefault(); e.stopPropagation();                  // move between tabs, not between materials
  const i = TABS.findIndex(t => 'tab-' + t === e.target.id), next = $('tab-' + TABS[(i + d + TABS.length) % TABS.length]);
  next.click(); next.focus();
});
