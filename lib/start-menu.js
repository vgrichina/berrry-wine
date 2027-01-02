// The Start menu's Programs folders (lib/apps.js PROGRAM_GROUPS): every
// program on the site, while the desktop keeps icons only for DESKTOP_ICONS.
// A mouse gets Windows' cascading flyouts; a phone has no room beside the
// menu, so there each folder replaces the one before it, with a Back row.
(function () {
  'use strict';
  const HOVER_MS = 250;

  // { root, groups: [{title, apps: [[id, label, glyph]]}], launch(id),
  //   loadIcon(box, id), compact() }
  function install(options) {
    const { root, groups, launch, loadIcon, compact } = options;
    const doc = root.ownerDocument;
    const main = root.querySelector('.items');
    const trigger = doc.createElement('a');
    let panels = [], timer = 0;

    function row(label, glyph, more) {
      const a = doc.createElement('a');
      a.className = 'item' + (more ? ' folder' : '');
      a.href = '#';
      const ico = doc.createElement('span');
      ico.className = 'ico';
      ico.textContent = glyph;
      const text = doc.createElement('span');
      text.textContent = label;
      a.append(ico, text);
      return a;
    }
    function closeFrom(depth) {
      clearTimeout(timer);
      for (const p of panels.splice(depth)) { p.opener.classList.remove('open'); p.el.remove(); }
      main.hidden = false;
      if (panels.length && compact()) {
        main.hidden = true;
        panels.forEach((p, i) => { p.el.hidden = i !== panels.length - 1; });
      }
    }
    function place(el, opener) {
      const view = doc.defaultView, r = opener.getBoundingClientRect();
      const floor = root.getBoundingClientRect().bottom;
      el.style.maxHeight = Math.max(80, floor - 8) + 'px';
      const w = el.offsetWidth, h = el.offsetHeight;
      const right = r.right - 2;
      el.style.left = Math.max(0, right + w <= view.innerWidth ? right : r.left - w + 2) + 'px';
      el.style.top = Math.max(4, Math.min(r.top - 3, floor - h)) + 'px';
    }
    function openPanel(depth, opener, title, rows) {
      if (panels[depth] && panels[depth].opener === opener) { closeFrom(depth + 1); return; }
      closeFrom(depth);
      const el = doc.createElement('div');
      el.className = 'start-sub';
      if (compact()) {
        el.classList.add('inline');
        const back = row(title, '\u25C2', false);
        back.classList.add('back');
        back.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); closeFrom(depth); });
        el.appendChild(back);
      }
      el.append(...rows(depth + 1));
      opener.classList.add('open');
      panels.push({ el, opener });
      root.appendChild(el);
      if (compact()) closeFrom(panels.length);
      else place(el, opener);
    }
    function folder(a, depth, title, rows) {
      a.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        openPanel(depth, a, title, rows);
      });
      a.addEventListener('pointerenter', e => {
        if (e.pointerType !== 'mouse' || compact()) return;
        clearTimeout(timer);
        timer = setTimeout(() => openPanel(depth, a, title, rows), HOVER_MS);
      });
      return a;
    }
    function program([id, label, glyph], depth) {
      const a = row(label, glyph, false);
      a.dataset.app = id;
      if (loadIcon) loadIcon(a.querySelector('.ico'), id);
      a.addEventListener('click', e => { e.preventDefault(); launch(id); });
      a.addEventListener('pointerenter', e => {
        if (e.pointerType !== 'mouse' || compact()) return;
        clearTimeout(timer);
        timer = setTimeout(() => closeFrom(depth), HOVER_MS);
      });
      return a;
    }
    const folders = depth => groups.filter(g => g.apps.length).map(g => {
      const a = folder(row(g.title, '\u{1F4C1}', true), depth, g.title,
        d => g.apps.map(app => program(app, d)));
      a.dataset.group = g.title;
      return a;
    });

    trigger.className = 'item folder';
    trigger.id = 'start-programs-item';
    trigger.href = '#';
    trigger.innerHTML = '<span class="ico">\u{1F4C1}</span><span>Programs</span>';
    folder(trigger, 0, 'Programs', folders);
    const sep = doc.createElement('div');
    sep.className = 'sep';
    main.prepend(trigger, sep);
    main.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse' || compact() || e.target.closest('#start-programs-item')) return;
      clearTimeout(timer);
      if (panels.length) timer = setTimeout(() => closeFrom(0), HOVER_MS);
    });
    return { close: () => closeFrom(0) };
  }

  const api = { install };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.wineStartMenu = api;
})();
