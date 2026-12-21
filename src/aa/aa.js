// aa-controls helper. Optional for most controls. Needed for slider and fader fills, knobs, XY pad, waveform region,
// custom select, command palette, popovers, toasts and the drop zone list. Dialogs open and close on their own with showModal().
// Also: resize handles, drag to reorder, context menus, inline confirm and the text area counter.
// Load once with a script tag (src="aa.js", defer) or paste it inline, or call AA.init(root) after you add controls.
(function () {
  function paint(el) {
    var min = +el.min || 0, max = el.max === '' ? 100 : +el.max, v = +el.value;
    el.style.setProperty('--p', ((v - min) / (max - min || 1)) * 100 + '%');
    var out = el.id && document.querySelector('[data-aa-for="' + el.id + '"]');
    if (out) out.textContent = v + (out.dataset.aaUnit || '');
  }

  // Knob: drag up or down, arrow keys, Shift for bigger steps, double-click to reset.
  function knobSet(k, v) {
    var min = +k.getAttribute('aria-valuemin') || 0, max = +(k.getAttribute('aria-valuemax') || 100);
    v = Math.round(Math.min(max, Math.max(min, v)));
    k.setAttribute('aria-valuenow', v);
    k.style.setProperty('--p', (v - min) / (max - min || 1));
    var out = k.parentElement && k.parentElement.querySelector('.aa-knob-value');
    if (out) out.textContent = v + (k.dataset.unit || '');
    k.dispatchEvent(new CustomEvent('aa-change', { bubbles: true, detail: v }));
  }
  function knobVal(k) { return +k.getAttribute('aria-valuenow') || 0; }
  function knobRange(k) { return (+(k.getAttribute('aria-valuemax') || 100)) - (+k.getAttribute('aria-valuemin') || 0); }
  document.addEventListener('pointerdown', function (e) {
    var k = e.target.closest && e.target.closest('.aa-knob'); if (!k) return;
    e.preventDefault(); k.focus(); if (k.setPointerCapture) k.setPointerCapture(e.pointerId);
    var y = e.clientY, start = knobVal(k);
    function move(ev) { knobSet(k, start + (y - ev.clientY) * knobRange(k) / (ev.shiftKey ? 600 : 150)); }
    function up() { k.removeEventListener('pointermove', move); k.removeEventListener('pointerup', up); }
    k.addEventListener('pointermove', move); k.addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', function (e) {
    var k = e.target.closest && e.target.closest('.aa-knob'); if (!k) return;
    var step = Math.max(1, knobRange(k) / (e.shiftKey ? 10 : 100));
    var d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, Home: -1e9, End: 1e9 }[e.key];
    if (d === undefined) return;
    e.preventDefault(); knobSet(k, knobVal(k) + d);
  });
  document.addEventListener('dblclick', function (e) {
    var k = e.target.closest && e.target.closest('.aa-knob'); if (k && k.dataset.default != null) knobSet(k, +k.dataset.default);
  });

  // Scrub: drag a field's label sideways to change its number. Shift for steps of 10.
  document.addEventListener('pointerdown', function (e) {
    var h = e.target.closest && e.target.closest('[data-scrub]'); if (!h) return;
    var inp = h.parentElement.querySelector('input'); if (!inp) return;
    e.preventDefault(); if (h.setPointerCapture) h.setPointerCapture(e.pointerId);
    var x = e.clientX, start = parseFloat(inp.value) || 0;
    var min = inp.dataset.min != null ? +inp.dataset.min : -Infinity, max = inp.dataset.max != null ? +inp.dataset.max : Infinity;
    function move(ev) { var v = Math.round(start + (ev.clientX - x) / 2 * (ev.shiftKey ? 10 : 1)); inp.value = Math.min(max, Math.max(min, v)); inp.dispatchEvent(new Event('input', { bubbles: true })); }
    function up() { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); inp.dispatchEvent(new Event('change', { bubbles: true })); }
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
  });

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function out(el, text) { var o = el.id && document.querySelector('[data-aa-for="' + el.id + '"]'); if (o) o.textContent = text; }
  function fire(el, name, detail) { el.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: detail })); }
  var X_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  // XY pad: drag anywhere, arrow keys nudge, Shift for 10.
  function xySet(p, x, y, quiet) {
    x = Math.round(clamp(x, 0, 100)); y = Math.round(clamp(y, 0, 100));
    p.dataset.x = x; p.dataset.y = y;
    p.style.setProperty('--x', x + '%'); p.style.setProperty('--y', (100 - y) + '%');
    p.setAttribute('aria-valuetext', (p.dataset.xLabel || 'X') + ' ' + x + ', ' + (p.dataset.yLabel || 'Y') + ' ' + y);
    out(p, x + ' · ' + y);
    if (!quiet) fire(p, 'aa-change', { x: x, y: y });
  }
  document.addEventListener('pointerdown', function (e) {
    var p = e.target.closest && e.target.closest('.aa-xy'); if (!p) return;
    e.preventDefault(); p.focus(); if (p.setPointerCapture) p.setPointerCapture(e.pointerId);
    function at(ev) { var r = p.getBoundingClientRect(); xySet(p, (ev.clientX - r.left) / (r.width || 1) * 100, 100 - (ev.clientY - r.top) / (r.height || 1) * 100); }
    function up() { p.removeEventListener('pointermove', at); p.removeEventListener('pointerup', up); }
    at(e); p.addEventListener('pointermove', at); p.addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', function (e) {
    var p = e.target.closest && e.target.closest('.aa-xy'); if (!p) return;
    var s = e.shiftKey ? 10 : 1, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (!d) return;
    e.preventDefault(); xySet(p, +p.dataset.x + d[0], +p.dataset.y + d[1]);
  });

  // Waveform region: trim with the handles, move the region, or draw a new one.
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
  function waveSet(w, a, b, quiet) {
    var min = .02; a = clamp(a, 0, 1); b = clamp(b, 0, 1); if (b - a < min) { if (b >= 1) a = b - min; else b = a + min; }
    w.dataset.a = a.toFixed(3); w.dataset.b = b.toFixed(3);
    w.style.setProperty('--a', a); w.style.setProperty('--b', b);
    var h = w.querySelectorAll('.aa-region-handle');
    h.forEach(function (x) { var v = x.dataset.edge === 'a' ? a : b; x.setAttribute('aria-valuenow', Math.round(v * 100)); x.setAttribute('aria-valuemin', 0); x.setAttribute('aria-valuemax', 100); });
    var dur = +w.dataset.duration; if (dur) { out(w, fmt(a * dur) + ' to ' + fmt(b * dur)); h.forEach(function (x) { x.setAttribute('aria-valuetext', fmt((x.dataset.edge === 'a' ? a : b) * dur)); }); }
    if (!quiet) fire(w, 'aa-change', { a: +a.toFixed(3), b: +b.toFixed(3) });
  }
  function waveInit(w) {
    var bars = w.querySelector('.aa-wave-bars');
    if (bars && !w.querySelector('.aa-wave-bars[data-on]')) { var c = bars.cloneNode(true); c.dataset.on = ''; c.setAttribute('aria-hidden', 'true'); bars.after(c); }
    waveSet(w, +(w.dataset.a || .2), +(w.dataset.b || .6), true);
  }
  document.addEventListener('pointerdown', function (e) {
    var w = e.target.closest && e.target.closest('.aa-wave'); if (!w) return;
    e.preventDefault(); if (w.setPointerCapture) w.setPointerCapture(e.pointerId);
    var r = w.getBoundingClientRect(), pos = function (ev) { return (ev.clientX - r.left) / (r.width || 1); };
    var a0 = +w.dataset.a, b0 = +w.dataset.b, x0 = pos(e), hd = e.target.closest('.aa-region-handle'), mode;
    if (hd) { mode = hd.dataset.edge; hd.focus(); }
    else if (e.target.closest('.aa-region')) mode = 'move';
    else { mode = 'draw'; waveSet(w, x0, x0 + .02); }
    function move(ev) {
      var x = pos(ev);
      if (mode === 'a') waveSet(w, Math.min(x, b0 - .02), b0);
      else if (mode === 'b') waveSet(w, a0, Math.max(x, a0 + .02));
      else if (mode === 'move') { var d = clamp(x - x0, -a0, 1 - b0); waveSet(w, a0 + d, b0 + d); }
      else waveSet(w, Math.min(x0, x), Math.max(x0, x));
    }
    function up() { w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); }
    w.addEventListener('pointermove', move); w.addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', function (e) {
    var hd = e.target.closest && e.target.closest('.aa-region-handle'); if (!hd) return;
    var s = e.shiftKey ? .05 : .01, d = { ArrowLeft: -s, ArrowDown: -s, ArrowRight: s, ArrowUp: s }[e.key]; if (d === undefined) return;
    e.preventDefault(); var w = hd.closest('.aa-wave'), a = +w.dataset.a, b = +w.dataset.b;
    if (hd.dataset.edge === 'a') waveSet(w, Math.min(a + d, b - .02), b); else waveSet(w, a, Math.max(b + d, a + .02));
  });

  // Listbox, shared by the custom select and the command palette.
  var uid = 0;
  function opts(s, all) { return Array.prototype.filter.call(s.querySelectorAll('[role="option"]'), function (o) { return all || !o.hidden; }); }
  function setActive(s, o) {
    opts(s, true).forEach(function (x) { x.classList.toggle('is-active', x === o); });
    var lb = s.querySelector('[role="listbox"]'), inp = s.querySelector('.aa-combo-search input, .aa-cmd-search input');
    [lb, inp].forEach(function (el) { if (el) { if (o) el.setAttribute('aria-activedescendant', o.id); else el.removeAttribute('aria-activedescendant'); } });
    if (o && o.scrollIntoView) o.scrollIntoView({ block: 'nearest' });
  }
  function filter(s, q) {
    q = (q || '').trim().toLowerCase();
    opts(s, true).forEach(function (o) { o.hidden = !!q && o.textContent.toLowerCase().indexOf(q) < 0; });
    s.querySelectorAll('.aa-listbox-label').forEach(function (l) {
      var n = l.nextElementSibling, any = false;
      while (n && !n.classList.contains('aa-listbox-label')) { if (n.getAttribute('role') === 'option' && !n.hidden) any = true; n = n.nextElementSibling; }
      l.hidden = !any;
    });
    var v = opts(s), empty = s.querySelector('.aa-listbox-empty'); if (empty) empty.hidden = v.length > 0;
    setActive(s, v[0] || null);
  }
  function step(s, d) { var v = opts(s), i = v.indexOf(s.querySelector('[role="option"].is-active')); if (v.length) setActive(s, v[(i + d + v.length) % v.length]); }
  function prep(s) { opts(s, true).forEach(function (o) { if (!o.id) o.id = 'aa-opt-' + (++uid); }); }

  // Custom select
  function comboOpen(c, open) {
    var pop = c.querySelector('.aa-combo-pop'), btn = c.querySelector('.aa-combo-btn'); if (!pop) return;
    pop.hidden = !open; if (btn) btn.setAttribute('aria-expanded', open);
    if (!open) return;
    prep(c); var inp = pop.querySelector('.aa-combo-search input');
    if (inp) { inp.value = ''; filter(c, ''); }
    setActive(c, c.querySelector('[role="option"][aria-selected="true"]') || opts(c)[0]);
    (inp || pop.querySelector('[role="listbox"]')).focus();
  }
  function comboPick(c, o) {
    opts(c, true).forEach(function (x) { x.setAttribute('aria-selected', x === o); });
    var val = c.querySelector('.aa-combo-value'); if (val) { val.innerHTML = ''; Array.prototype.forEach.call(o.childNodes, function (n) { if (!(n.nodeName === 'KBD' || n.nodeName === 'SMALL')) val.appendChild(n.cloneNode(true)); }); val.removeAttribute('data-empty'); }
    var v = o.dataset.value != null ? o.dataset.value : o.textContent.trim(); c.dataset.value = v;
    var hid = c.querySelector('input[type="hidden"]'); if (hid) hid.value = v;
    comboOpen(c, false); var btn = c.querySelector('.aa-combo-btn'); if (btn) btn.focus();
    fire(c, 'aa-change', v);
  }

  // Command palette
  function cmdOpen(d) { prep(d); var inp = d.querySelector('.aa-cmd-search input'); if (!d.open) d.showModal(); if (inp) { inp.value = ''; inp.focus(); } filter(d, ''); }
  function cmdRun(d, o) { if (!o) return; fire(d, 'aa-command', o.dataset.value != null ? o.dataset.value : o.textContent.trim()); d.close(); }

  function closePops(except) {
    document.querySelectorAll('.aa-popover:not([hidden])').forEach(function (p) { if (except && p.closest('.aa-pop-wrap') === except) return; p.hidden = true; var b = p.parentElement.querySelector('[data-aa-pop]'); if (b) b.setAttribute('aria-expanded', 'false'); });
    document.querySelectorAll('.aa-combo').forEach(function (c) { if (c !== except && c.querySelector('.aa-combo-pop:not([hidden])')) comboOpen(c, false); });
  }

  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest) return;
    var o = t.closest('[data-aa-open]');
    if (o) { var d = document.getElementById(o.dataset.aaOpen); if (d) { if (d.classList.contains('aa-cmd')) cmdOpen(d); else if (d.showModal) { d.showModal(); if (!d.querySelector('[autofocus]')) { d.tabIndex = -1; d.focus(); } } } return; }
    var cl = t.closest('[data-aa-close]');
    if (cl) { var dd = cl.closest('dialog'); if (dd) dd.close(cl.dataset.aaClose || ''); return; }
    if (t.matches('dialog.aa-dialog')) { var r = t.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) t.close(); return; }
    var ts = t.closest('[data-aa-toast]'); if (ts) toast(ts.dataset.aaToast, ts.dataset.aaToastAction ? { action: ts.dataset.aaToastAction } : {});
    var pb = t.closest('[data-aa-pop]');
    if (pb) { var wrap = pb.closest('.aa-pop-wrap'), pop = wrap && wrap.querySelector('.aa-popover'); if (pop) { var show = pop.hidden; closePops(wrap); pop.hidden = !show; pb.setAttribute('aria-expanded', show); } return; }
    var cb = t.closest('.aa-combo-btn');
    if (cb) { var c = cb.closest('.aa-combo'), isOpen = !c.querySelector('.aa-combo-pop').hidden; closePops(c); comboOpen(c, !isOpen); return; }
    var op = t.closest('.aa-listbox [role="option"]');
    if (op) { var cc = op.closest('.aa-combo'); if (cc) { comboPick(cc, op); return; } var cd = op.closest('dialog.aa-cmd'); if (cd) { cmdRun(cd, op); return; } }
    if (!t.closest('.aa-popover, .aa-combo-pop')) closePops(null);
  });
  document.addEventListener('mousemove', function (e) {
    var op = e.target.closest && e.target.closest('.aa-listbox [role="option"]'); if (!op || op.classList.contains('is-active')) return;
    var s = op.closest('.aa-combo, dialog.aa-cmd'); if (s) setActive(s, op);
  });
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t.closest) return;
    var s = t.closest('.aa-combo-search, .aa-cmd-search'); if (s) filter(s.closest('.aa-combo, dialog.aa-cmd'), t.value);
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { var hk = document.querySelector('dialog.aa-cmd[data-aa-hotkey="k"]'); if (hk) { e.preventDefault(); if (hk.open) hk.close(); else cmdOpen(hk); return; } }
    if (!t.closest) return;
    var cmd = t.closest('dialog.aa-cmd');
    if (cmd) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); step(cmd, e.key === 'ArrowDown' ? 1 : -1); } else if (e.key === 'Enter') { e.preventDefault(); cmdRun(cmd, cmd.querySelector('[role="option"].is-active:not([hidden])')); } return; }
    var c = t.closest('.aa-combo'); if (!c) { if (e.key === 'Escape') closePops(null); return; }
    var open = !c.querySelector('.aa-combo-pop').hidden;
    if (!open) { if (t.closest('.aa-combo-btn') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); comboOpen(c, true); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); step(c, e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Home' || e.key === 'End') { if (t.tagName !== 'INPUT') { e.preventDefault(); var v = opts(c); setActive(c, e.key === 'Home' ? v[0] : v[v.length - 1]); } }
    else if (e.key === 'Enter') { e.preventDefault(); var a = c.querySelector('[role="option"].is-active:not([hidden])'); if (a) comboPick(c, a); }
    else if (e.key === 'Escape') { e.preventDefault(); comboOpen(c, false); c.querySelector('.aa-combo-btn').focus(); }
    else if (e.key === 'Tab') comboOpen(c, false);
  });

  // Toast
  function toast(msg, opt) {
    opt = opt || {};
    var host = document.querySelector('.aa-toasts:not([data-static])');
    if (!host) { host = document.createElement('div'); host.className = 'aa-toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    var t = document.createElement('div'); t.className = 'aa-toast';
    var s = document.createElement('span'); s.className = 'aa-toast-text'; s.textContent = msg; t.appendChild(s);
    if (opt.action) { var b = document.createElement('button'); b.className = 'aa-btn'; b.dataset.size = 'sm'; b.textContent = opt.action; b.onclick = function () { if (opt.onAction) opt.onAction(); close(); }; t.appendChild(b); }
    var x = document.createElement('button'); x.className = 'aa-icon-btn'; x.dataset.size = 'sm'; x.setAttribute('aria-label', 'Dismiss'); x.innerHTML = X_ICON; x.onclick = close; t.appendChild(x);
    host.appendChild(t);
    while (host.children.length > 3) host.firstElementChild.remove();
    var timer = setTimeout(close, opt.duration || 4000);
    function close() { clearTimeout(timer); if (t.hasAttribute('data-leaving')) return; t.setAttribute('data-leaving', ''); setTimeout(function () { t.remove(); }, 200); }
    return close;
  }

  // Progress
  function progress(el, pct) { pct = clamp(+pct || 0, 0, 100); el.style.setProperty('--p', el.classList.contains('aa-ring') ? pct : pct + '%'); el.setAttribute('aria-valuenow', Math.round(pct)); }

  // Drop zone
  function size(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function dropList(z, files) {
    var list = z.dataset.aaList ? document.getElementById(z.dataset.aaList) : z.nextElementSibling;
    if (list && list.classList.contains('aa-files')) {
      list.innerHTML = '';
      Array.prototype.forEach.call(files, function (f) {
        var li = document.createElement('li'), n = document.createElement('span'), sm = document.createElement('small'), x = document.createElement('button');
        n.textContent = f.name; sm.textContent = size(f.size);
        x.className = 'aa-icon-btn'; x.dataset.variant = 'ghost'; x.dataset.size = 'sm'; x.setAttribute('aria-label', 'Remove ' + f.name); x.innerHTML = X_ICON; x.onclick = function () { li.remove(); };
        li.append(n, sm, x); list.appendChild(li);
      });
    }
    fire(z, 'aa-change', files);
  }
  document.addEventListener('dragover', function (e) { var z = e.target.closest && e.target.closest('.aa-drop'); if (!z) return; e.preventDefault(); z.setAttribute('data-over', ''); });
  document.addEventListener('dragleave', function (e) { var z = e.target.closest && e.target.closest('.aa-drop'); if (z && !z.contains(e.relatedTarget)) z.removeAttribute('data-over'); });
  document.addEventListener('drop', function (e) {
    var z = e.target.closest && e.target.closest('.aa-drop'); if (!z) return;
    e.preventDefault(); z.removeAttribute('data-over');
    var files = e.dataTransfer && e.dataTransfer.files; if (!files || !files.length) return;
    var inp = z.querySelector('input[type="file"]'); try { if (inp) inp.files = files; } catch (err) {}
    dropList(z, files);
  });
  document.addEventListener('change', function (e) { var z = e.target.closest && e.target.closest('.aa-drop'); if (z && e.target.files) dropList(z, e.target.files); });

  // Resize handle: drag the line between two panes, or arrow keys (Shift for 10%). The first pane takes the size.
  function splitSet(h, pct, quiet) {
    var sp = h.parentElement, pane = h.previousElementSibling; if (!pane) return;
    pct = clamp(pct, +(h.dataset.min || 15), +(h.dataset.max || 85));
    pane.style.flexBasis = pct + '%'; h.setAttribute('aria-valuenow', Math.round(pct)); h.setAttribute('aria-valuemin', h.dataset.min || 15); h.setAttribute('aria-valuemax', h.dataset.max || 85);
    if (!quiet) fire(h, 'aa-change', Math.round(pct));
  }
  function splitCol(h) { return h.parentElement.getAttribute('data-dir') === 'column'; }
  document.addEventListener('pointerdown', function (e) {
    var h = e.target.closest && e.target.closest('.aa-resize'); if (!h) return;
    e.preventDefault(); h.setPointerCapture(e.pointerId); h.classList.add('is-dragging');
    var r = h.parentElement.getBoundingClientRect(), col = splitCol(h);
    function move(ev) { splitSet(h, col ? (ev.clientY - r.top) / (r.height || 1) * 100 : (ev.clientX - r.left) / (r.width || 1) * 100); }
    function up() { h.classList.remove('is-dragging'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); }
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', function (e) {
    var h = e.target.closest && e.target.closest('.aa-resize'); if (!h) return;
    var col = splitCol(h), d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (d == null || (col !== (e.key === 'ArrowUp' || e.key === 'ArrowDown'))) return;
    e.preventDefault(); splitSet(h, (+h.getAttribute('aria-valuenow') || 50) + d * (e.shiftKey ? 10 : 2));
  });

  // Drag to reorder: drag a .aa-drag handle inside [data-aa-sortable], or Alt + arrow keys on the handle.
  function sorted(list, item) { fire(list, 'aa-sort', Array.prototype.indexOf.call(list.children, item)); }
  document.addEventListener('pointerdown', function (e) {
    var g = e.target.closest && e.target.closest('[data-aa-sortable] .aa-drag'); if (!g) return;
    var list = g.closest('[data-aa-sortable]'), item = g.closest('[data-aa-sortable] > *'); if (!item || item.parentElement !== list) return;
    e.preventDefault(); g.setPointerCapture(e.pointerId); item.classList.add('is-dragging');
    function move(ev) {
      var sib = Array.prototype.filter.call(list.children, function (c) { return c !== item; });
      var after = sib.find(function (c) { var b = c.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
      if (after) { if (item.nextElementSibling !== after) list.insertBefore(item, after); } else if (list.lastElementChild !== item) list.appendChild(item);
    }
    function up() { item.classList.remove('is-dragging'); g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); sorted(list, item); g.focus(); }
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', function (e) {
    var g = e.target.closest && e.target.closest('[data-aa-sortable] .aa-drag'); if (!g || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    var list = g.closest('[data-aa-sortable]'), item = g.closest('[data-aa-sortable] > *'); e.preventDefault();
    if (e.key === 'ArrowUp' && item.previousElementSibling) list.insertBefore(item, item.previousElementSibling);
    else if (e.key === 'ArrowDown' && item.nextElementSibling) list.insertBefore(item.nextElementSibling, item);
    g.focus(); sorted(list, item);
  });

  // Context menu: [data-aa-context="menuId"] opens .aa-menu[data-context] at the pointer, or at the element for Shift+F10 / the menu key.
  var ctxOpen = null;
  function ctxClose() { if (!ctxOpen) return; ctxOpen.hidden = true; var t = ctxOpen._from; ctxOpen = null; if (t && t.focus) t.focus(); }
  function ctxShow(t, x, y) {
    var m = document.getElementById(t.getAttribute('data-aa-context')); if (!m) return;
    ctxClose(); m.hidden = false; m._from = t; ctxOpen = m;
    var w = m.offsetWidth, h = m.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    m.style.left = clamp(x, 8, vw - w - 8) + 'px'; m.style.top = (y + h > vh - 8 ? Math.max(8, y - h) : y) + 'px';
    var first = m.querySelector('button:not([disabled])'); if (first) first.focus();
  }
  document.addEventListener('contextmenu', function (e) {
    var t = e.target.closest && e.target.closest('[data-aa-context]'); if (!t) return;
    e.preventDefault(); ctxShow(t, e.clientX, e.clientY);
  });
  document.addEventListener('keydown', function (e) {
    if (ctxOpen) {
      if (e.key === 'Escape') { e.preventDefault(); ctxClose(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var b = Array.prototype.slice.call(ctxOpen.querySelectorAll('button:not([disabled])')), i = b.indexOf(document.activeElement); if (b.length) b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); return; }
      if (e.key === 'Tab') ctxClose();
    }
    var t = e.target.closest && e.target.closest('[data-aa-context]');
    if (t && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); var r = t.getBoundingClientRect(); ctxShow(t, r.left + 8, r.top + 8); }
  });
  document.addEventListener('pointerdown', function (e) { if (ctxOpen && !ctxOpen.contains(e.target)) ctxClose(); });
  document.addEventListener('click', function (e) { var b = ctxOpen && e.target.closest && e.target.closest('.aa-menu[data-context] button'); if (b) { fire(ctxOpen, 'aa-command', b.dataset.value || b.textContent.trim()); ctxClose(); } });
  window.addEventListener('scroll', ctxClose, true); window.addEventListener('resize', ctxClose);

  // Inline confirm: the button swaps for a short ask in place. Yes fires aa-confirm on .aa-confirm; Cancel or Escape puts the button back.
  function confirmShow(c, on) {
    var btn = c.querySelector('[data-aa-confirm]'), ask = c.querySelector('.aa-confirm-ask'); if (!btn || !ask) return;
    btn.hidden = on; ask.hidden = !on; (on ? ask.querySelector('[data-aa-confirm-no]') : btn).focus();
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('.aa-confirm'); if (!c) return;
    if (e.target.closest('[data-aa-confirm]')) confirmShow(c, true);
    else if (e.target.closest('[data-aa-confirm-no]')) confirmShow(c, false);
    else if (e.target.closest('[data-aa-confirm-yes]')) { fire(c, 'aa-confirm'); confirmShow(c, false); }
  });
  document.addEventListener('keydown', function (e) { var c = e.key === 'Escape' && e.target.closest && e.target.closest('.aa-confirm-ask'); if (c) { e.preventDefault(); confirmShow(c.parentElement, false); } });

  // Text area counter: data-count="200" on the textarea, and an element with data-aa-count beside it.
  function countSet(t) {
    var max = +t.dataset.count, o = t.parentElement && t.parentElement.querySelector('[data-aa-count]'); if (!max || !o) return;
    o.textContent = t.value.length + ' / ' + max; o.toggleAttribute('data-over', t.value.length > max);
  }
  document.addEventListener('input', function (e) { if (e.target.matches && e.target.matches('textarea[data-count]')) countSet(e.target); });

  function init(root) {
    root = root || document;
    root.querySelectorAll('input.aa-slider, input.aa-fader').forEach(paint);
    root.querySelectorAll('.aa-knob').forEach(function (k) { knobSet(k, knobVal(k)); });
    root.querySelectorAll('.aa-xy').forEach(function (p) { xySet(p, +(p.dataset.x || 50), +(p.dataset.y || 50), true); });
    root.querySelectorAll('.aa-wave').forEach(waveInit);
    root.querySelectorAll('.aa-resize').forEach(function (h) { splitSet(h, +(h.getAttribute('aria-valuenow') || 40), true); });
    root.querySelectorAll('textarea[data-count]').forEach(countSet);
  }
  document.addEventListener('input', function (e) {
    if (e.target.matches && e.target.matches('input.aa-slider, input.aa-fader')) paint(e.target);
  });
  window.AA = { init: init, paint: paint, knob: knobSet, xy: xySet, region: waveSet, toast: toast, progress: progress, openCommand: cmdOpen };
  if (document.readyState !== 'loading') init(); else document.addEventListener('DOMContentLoaded', function () { init(); });
})();
