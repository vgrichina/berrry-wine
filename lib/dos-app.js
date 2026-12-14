// DOS programs on the desktop, run by the toy VM (tools/toyvm/).
//
// A registry entry with `dos: {...}` (lib/apps.js) is not a Win32 guest: it
// never touches WineAssembly, the shared renderer or the 512MB guest memory.
// It gets its own Win98-style window holding one canvas, and inside that the
// toy VM's LiveRun -- the same class the DOS corpus page runs, loaded from the
// same browser bundle (docs/dos-corpus/live/toyvm-bundle.js), so there is no
// second copy of the emulator here. This file is only the window and the
// wiring: fetch the program's files, mount them as C:, start the run, route
// keyboard/mouse to it, and hand its timings to the perf HUD when that is on.
//
// The entry:
//   exe:   'binaries/dos-games/keen1/game/KEEN1.EXE'   (under dos.root)
//   files: ['binaries/dos-games/keen1/game/LEVEL01.CK1', ...]  (under dos.root)
//   dos:   { root: 'binaries/dos-games/keen1/game', args: '', mips: 10,
//            cpu: 386, env: [], card: 'full', mouse: 'lock', vcpi: false,
//            uop: 'loopfn' }
// uop: the toy VM's µop loop tier for this program (uopSpec below); off
// unless named, since it only pays where long hot loops run (Tyrian).
// mouse: 'lock' captures the pointer on a click and sends only motion, for a
// program that steers its own cursor from mickeys (live.bindInput); the
// default maps the host pointer's absolute position.
// vcpi: the machine runs an EMM386-style VCPI server (tools/toyvm/vcpi.js),
// for an extender that only enters protected mode through one.
// Each file is mounted at its path relative to `root`, which is DOS's C:\ and
// the current directory. `tools/toyvm/dos-app-run.js --app=ID` runs the same
// entry headless through the same LiveRun entry points.

(function () {
  'use strict';

  const BUNDLE_URL = 'docs/dos-corpus/live/toyvm-bundle.js';

  // What a launch needs, from a registry entry. Shared with the headless
  // driver so both mount exactly the same list.
  function dosLaunchSpec(app, overrides) {
    const d = app && app.dos;
    if (!d || typeof d.root !== 'string' || !d.root) throw new Error('not a DOS app');
    const root = d.root.replace(/\/+$/, '');
    const under = url => {
      const u = typeof url === 'string' ? url : url && url.url;
      if (!u || !u.startsWith(root + '/')) throw new Error(`DOS file outside ${root}: ${u}`);
      return u;
    };
    const exeUrl = under(app.exe);
    const files = [exeUrl, ...(app.files || []).map(under)]
      .filter((u, i, all) => all.indexOf(u) === i)
      // `href` is what is fetched: a DOS name may hold `#`, `%` or `$` (Tyrian's
      // NEWSH#.SHP, NEWSH%.SHP), which in a raw URL is a fragment or an escape.
      .map(url => ({ url, href: url.split('/').map(encodeURIComponent).join('/'), name: url.slice(root.length + 1) }));
    const args = overrides && overrides.args !== undefined && overrides.args !== null
      ? overrides.args : (d.args || '');
    return {
      root, exe: exeUrl.slice(root.length + 1), files,
      args,                         // installEnvironment adds the tail's space
      mips: d.mips || 10, cpu: d.cpu || 386, env: d.env || [], card: d.card || 'full',
      mouse: d.mouse === 'lock' ? 'lock' : 'absolute', mouseScale: Number(d.mouseScale) > 0 ? Number(d.mouseScale) : 1,
      vcpi: !!d.vcpi,
      // The toy VM's µop loop tier (tools/toyvm/uop-live.js), per program:
      // null (off, the default) or the UopLive options. `dos.uop: 'loopfn'`
      // is the arm docs/toyvm-jit-levers.md (sixth round) measured: every
      // optimizer pass ('all'), one small wasm function per hot loop, the
      // cold-head gate at its default; top 8 of 16 heads, windows of 2M
      // dispatches from 2M on. An object overrides any of those fields.
      uop: uopSpec(d.uop),
      // Configuration files the program's SETUP would have written, seeded
      // into the guest's writable C: layer (LiveRun seedFiles). A string is
      // the file's bytes, one per character (latin1). An object
      // { from: NAME, patch: { OFFSET: [bytes] } } is a copy of an install file
      // with those bytes changed: a sound driver SETUP patched its port, IRQ
      // and DMA into (Jazz Jackrabbit's MDRV004D.MUS). See configBytes.
      config: Object.entries(d.config || {}).map(([name, v]) => {
        if (v && typeof v === 'object') {
          const from = String(v.from || '');
          if (!files.some(f => f.name === from)) throw new Error(`dos.config ${name}: ${from} is not an install file`);
          const patch = Object.entries(v.patch || {}).map(([at, bytes]) => [Number(at), [].concat(bytes).map(Number)]);
          return { name, from, patch };
        }
        return { name, text: String(v) };
      }),
    };
  }

  // `dos.uop` as LiveRun's `uop` option: null, or { engine, passes, ... }.
  const UOP_ENGINES = ['e1', 'straight', 'loopfn'];
  function uopSpec(u) {
    if (u === undefined || u === null || u === false || u === 'off') return null;
    const o = typeof u === 'string' ? { engine: u } : { ...u };
    const spec = { engine: 'loopfn', passes: 'all', top: 8, maxHeads: 16, sampleAfter: 2e6, profileFor: 2e6, ...o };
    if (!UOP_ENGINES.includes(spec.engine)) throw new Error(`dos.uop: unknown engine ${spec.engine}`);
    return spec;
  }

  // A config entry's bytes. `installFile(name)` returns an install file's
  // bytes (the fetched copy in the page, the disk in the headless driver).
  function configBytes(c, installFile) {
    if (c.text !== undefined) return Uint8Array.from(c.text, ch => ch.charCodeAt(0) & 0xFF);
    const out = Uint8Array.from(installFile(c.from));
    for (const [at, bytes] of c.patch) {
      if (at < 0 || at + bytes.length > out.length) throw new Error(`dos.config ${c.name}: patch at ${at} outside ${c.from}`);
      out.set(bytes, at);
    }
    return out;
  }

  // The canvas's displayed size in a WxH box: 4:3 whatever the mode (a DOS
  // monitor was 4:3 for 320x200, 640x480 and 360x480 alike), and in a window
  // the largest whole multiple of 320x240 that fits, which keeps pixels even.
  function fitSize(w, h, fullscreen) {
    if (!(w > 0 && h > 0)) return null;
    let cw = w, ch = Math.round(w * 3 / 4);
    if (ch > h) { ch = h; cw = Math.round(h * 4 / 3); }
    if (!fullscreen && cw >= 320) { const k = Math.floor(cw / 320); cw = k * 320; ch = k * 240; }
    return { width: cw, height: ch };
  }

  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  if (!isBrowser) {
    if (typeof module !== 'undefined' && module.exports) module.exports = { dosLaunchSpec, configBytes, fitSize, uopSpec };
    return;
  }

  let bundlePromise = null;
  function loadBundle() {
    if (window.ToyVM) return Promise.resolve(window.ToyVM);
    if (bundlePromise) return bundlePromise;
    bundlePromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = window.wineVersionedUrl ? window.wineVersionedUrl(BUNDLE_URL) : BUNDLE_URL;
      s.onload = () => (window.ToyVM ? resolve(window.ToyVM) : reject(new Error('toyvm bundle loaded without ToyVM')));
      s.onerror = () => { bundlePromise = null; reject(new Error(`could not load ${BUNDLE_URL}`)); };
      document.head.appendChild(s);
    });
    return bundlePromise;
  }

  const CSS = `
  .dos-win { position: fixed; z-index: 4000; left: 50%; top: 46%; transform: translate(-50%, -50%);
    background: #c0c0c0; color: #000; border: 1px solid; border-color: #dfdfdf #000 #000 #dfdfdf;
    box-shadow: inset 1px 1px #fff, inset -1px -1px #808080, 2px 2px 0 rgba(0,0,0,.35);
    font: 11px "MS Sans Serif", Tahoma, Arial, sans-serif; user-select: none; -webkit-user-select: none;
    display: flex; flex-direction: column; padding: 2px; }
  .dos-win-title { display: flex; align-items: center; gap: 4px; padding: 2px 3px; height: 18px;
    background: linear-gradient(90deg, #000080, #1084d0); color: #fff; font-weight: bold;
    white-space: nowrap; overflow: hidden; touch-action: none; cursor: default; flex: none; }
  .dos-win:not(.dos-active) .dos-win-title { background: linear-gradient(90deg, #808080, #b5b5b5); color: #c0c0c0; }
  .dos-win-ico { width: 16px; text-align: center; flex: none; font-weight: normal; }
  .dos-win-text { overflow: hidden; text-overflow: ellipsis; }
  .dos-win-btns { margin-left: auto; display: flex; gap: 2px; flex: none; }
  .dos-win-btn { width: 16px; height: 14px; padding: 0; background: #c0c0c0; color: #000;
    border: 1px solid; border-color: #fff #000 #000 #fff; box-shadow: inset -1px -1px #808080;
    font: bold 9px/12px Tahoma, Arial, sans-serif; text-align: center; cursor: default; }
  .dos-win-screen { background: #000; margin-top: 2px; display: flex; align-items: center; justify-content: center;
    border: 1px solid; border-color: #808080 #fff #fff #808080; flex: none; overflow: hidden;
    box-sizing: content-box; }
  .dos-win.dos-fs .dos-win-screen { flex: 1 1 auto; min-height: 0; }
  /* The page styles every canvas as the absolute, full-size guest screen
     (index.html); this one sits in the flow of its own window. */
  .dos-win .dos-win-canvas { display: block; position: static; top: auto; left: auto; z-index: auto;
    background: #000; image-rendering: pixelated; image-rendering: crisp-edges; outline: none;
    touch-action: none; cursor: default; }
  .dos-win-status { margin-top: 2px; padding: 1px 4px; border: 1px solid; border-color: #808080 #fff #fff #808080;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; height: 14px; flex: none; }
  .dos-win.dos-fs { left: 0; top: 0; transform: none; width: 100vw !important; height: 100dvh !important;
    padding: 0; border: 0; box-shadow: none; background: #000; }
  .dos-win.dos-fs .dos-win-title, .dos-win.dos-fs .dos-win-status { display: none; }
  .dos-win.dos-fs .dos-win-screen { margin: 0; border: 0; }
  `;
  function ensureCss() {
    if (document.getElementById('dos-win-css')) return;
    const st = document.createElement('style');
    st.id = 'dos-win-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // A DOS monitor is 4:3 whatever the mode: 320x200, 640x350, 360x480 and
  // 720x400 text all filled the same glass. The canvas keeps the guest's own
  // resolution as its backing store; this sizes the element.
  function fitCanvas(canvas, box) {
    const size = fitSize(box.clientWidth, box.clientHeight, !!box.closest('.dos-fs'));
    if (!size) return;
    canvas.style.width = size.width + 'px';
    canvas.style.height = size.height + 'px';
  }

  let current = null;

  // Launch a DOS registry entry. Resolves once the program is running.
  async function launch(id, app, opts) {
    opts = opts || {};
    if (current) current.close();
    ensureCss();
    const spec = dosLaunchSpec(app, { args: opts.args });
    const title = opts.label || app.title || id;
    // Made inside the click that launched, where browsers allow it; resumed
    // again on the first key or click in the window for a direct ?app= link,
    // which has no gesture. iOS: claim the playback session as the page does.
    let audioContext = null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioContext = new AC();
      if (window.claimAudioSession) window.claimAudioSession();
    } catch (_) { audioContext = null; }

    const el = document.createElement('div');
    el.className = 'dos-win dos-active';
    el.dataset.dosApp = id;
    el.setAttribute('role', 'dialog');
    el.innerHTML =
      '<div class="dos-win-title"><span class="dos-win-ico"></span><span class="dos-win-text"></span>' +
      '<span class="dos-win-btns"><button type="button" class="dos-win-btn dos-win-max" aria-label="Full screen">□</button>' +
      '<button type="button" class="dos-win-btn dos-win-x" aria-label="Close">✕</button></span></div>' +
      '<div class="dos-win-screen"><canvas class="dos-win-canvas" tabindex="0" width="320" height="200"></canvas></div>' +
      '<div class="dos-win-status"></div>';
    const q = s => el.querySelector(s);
    // The desktop lists' emoji, as the icon the app was launched from.
    const listed = window.wineApps && [].concat(window.wineApps.DESKTOP_APPS || [], window.wineApps.LOCAL_CANDIDATE_APPS || [])
      .find(row => row[0] === id);
    q('.dos-win-ico').textContent = opts.emoji || (listed && listed[2]) || '';
    q('.dos-win-text').textContent = title;
    const canvas = q('.dos-win-canvas'), screen = q('.dos-win-screen'), status = q('.dos-win-status');
    const say = t => { status.textContent = t; };
    document.body.appendChild(el);

    const sizeWindow = () => {
      if (el.classList.contains('dos-fs')) { screen.style.width = ''; screen.style.height = ''; fitCanvas(canvas, screen); return; }
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      // 640x480 of screen when there is room, else what is left, at 4:3.
      // The screen box is sized and the window wraps it, so the title and
      // status bars never eat into the picture.
      const maxW = Math.max(240, Math.min(640, vw - 16)), maxH = Math.max(180, Math.min(480, vh - 90));
      const sw = Math.min(maxW, Math.round(maxH * 4 / 3));
      screen.style.width = sw + 'px';
      screen.style.height = Math.round(sw * 3 / 4) + 'px';
      fitCanvas(canvas, screen);
    };
    sizeWindow();

    let run = null, detachInput = null, closed = false, hudLast = 0;
    const onResize = () => sizeWindow();
    window.addEventListener('resize', onResize);
    const wakeAudio = () => {
      if (audioContext && audioContext.state === 'suspended') { try { audioContext.resume(); } catch (_) {} }
    };
    el.addEventListener('pointerdown', () => { wakeAudio(); el.classList.add('dos-active'); });
    el.addEventListener('keydown', wakeAudio);
    canvas.addEventListener('pointerdown', () => { try { canvas.focus({ preventScroll: true }); } catch (_) {} });
    // A program waiting on a key, on a device without one: a tap is Enter.
    canvas.addEventListener('touchend', (e) => { if (run) { e.preventDefault(); run.tap(); } }, { passive: false });

    const fsToggle = () => {
      const on = !el.classList.contains('dos-fs');
      el.classList.toggle('dos-fs', on);
      try {
        if (on && el.requestFullscreen) el.requestFullscreen().catch(() => {});
        else if (!on && document.fullscreenElement === el) document.exitFullscreen().catch(() => {});
      } catch (_) {}
      sizeWindow();
      try { canvas.focus({ preventScroll: true }); } catch (_) {}
    };
    const onFsChange = () => {
      if (document.fullscreenElement !== el && el.classList.contains('dos-fs')) { el.classList.remove('dos-fs'); sizeWindow(); }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    q('.dos-win-max').addEventListener('click', fsToggle);
    q('.dos-win-title').addEventListener('dblclick', fsToggle);
    // Alt+Enter, the DOS-box convention, toggles full screen and is never
    // sent to the program.
    canvas.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); fsToggle(); }
    }, true);
    wireDrag(el, q('.dos-win-title'));

    const handle = {
      id, el, canvas,
      get run() { return run; },
      close() {
        if (closed) return;
        closed = true;
        if (detachInput) detachInput();
        if (run) run.stop();
        run = null;
        window.removeEventListener('resize', onResize);
        document.removeEventListener('fullscreenchange', onFsChange);
        if (document.fullscreenElement === el) { try { document.exitFullscreen(); } catch (_) {} }
        if (audioContext) { try { audioContext.close(); } catch (_) {} }
        el.remove();
        if (current === handle) current = null;
        if (window.ToyVM) window.ToyVM.unmountAll();
        if (opts.onClose) opts.onClose();
      },
    };
    q('.dos-win-x').addEventListener('click', () => handle.close());
    current = handle;

    try {
      say('Loading the DOS machine...');
      const ToyVM = await loadBundle();
      let done = 0;
      const bytes = await Promise.all(spec.files.map(async (f) => {
        const res = await fetch(f.href);
        if (!res.ok) throw new Error(`${f.name}: HTTP ${res.status}`);
        const buf = new Uint8Array(await res.arrayBuffer());
        done++;
        if (!closed) say(`Loading ${title}: ${done}/${spec.files.length} files`);
        return buf;
      }));
      if (closed) return handle;
      ToyVM.unmountAll();
      const files = {};
      spec.files.forEach((f, i) => { ToyVM.mount(f.name, bytes[i]); files[f.name] = bytes[i]; });
      const live = ToyVM.require('tools/toyvm/live.js');
      const perf = window.WinePerf;
      let lastHash = 0;
      run = new live.LiveRun({
        canvas, exe: spec.exe, files, args: spec.args, cpu: spec.cpu, mips: spec.mips, paced: true,
        audioContext, sound: true, soundPref: 'sb', env: spec.env, card: spec.card, vcpi: spec.vcpi, uop: spec.uop,
        seedFiles: Object.fromEntries(spec.config.map(c => [c.name, configBytes(c, name => files[name])])),
        onStatus: (s) => {
          // Lock mode: Esc goes to the game (live.bindInput). Where Keyboard
          // Lock exists, full screen keeps the mouse captured through it and
          // holding Esc leaves; elsewhere one Esc frees the mouse as well.
          if (s.state === 'running') say(spec.mouse === 'lock'
            ? `${title} - click the picture to capture the mouse. ` + (navigator.keyboard && navigator.keyboard.lock
              ? 'Esc reaches the game and, in a window, frees the mouse. In full screen (Alt+Enter) the mouse stays captured; hold Esc to leave.'
              : 'Esc reaches the game and frees the mouse; click to capture it again. Alt+Enter: full screen')
            : `${title} - click the picture, then play. Alt+Enter: full screen`);
          else if (s.state === 'waiting') say('Waiting for a key');
          else if (s.state === 'exited') { say('The program has ended.'); if (opts.closeOnExit !== false) setTimeout(() => handle.close(), 600); }
        },
        onFrame: (f) => {
          // The canvas' backing store follows the guest mode; the element does not.
          if (f.width !== handle._w || f.height !== handle._h) { handle._w = f.width; handle._h = f.height; fitCanvas(canvas, screen); }
        },
        onTick: (t) => {
          if (!perf || !perf.enabled) return;
          perf.stepBegin();
          perf.mark('main', t.guestMs);
          perf.mark('present', t.paintMs);
          perf.stepEnd();
          perf.countBlocks(t.dispatched);
          // A guest frame is a picture that changed: sampled every third word
          // of the canvas, which is cheap next to the paint that produced it.
          const now = performance.now();
          if (now - hudLast < 5) return;
          hudLast = now;
          const img = run && run.imageData;
          if (!img) return;
          const v = new Uint32Array(img.data.buffer);
          let h = 0x811C9DC5;
          for (let i = 0; i < v.length; i += 3) h = Math.imul(h ^ v[i], 0x01000193);
          if ((h >>> 0) !== lastHash) { lastHash = h >>> 0; perf.guestFrame(); }
        },
      });
      detachInput = live.bindInput(canvas, () => run, window, document, { mouse: spec.mouse, mouseScale: spec.mouseScale });
      await run.start();
      try { canvas.focus({ preventScroll: true }); } catch (_) {}
      // Reachable from the console and from tests, as on the corpus page.
      window.dosRun = run;
      return handle;
    } catch (e) {
      say(`Could not start ${title}: ${e && e.message ? e.message : e}`);
      throw e;
    }
  }

  function wireDrag(el, bar) {
    let drag = null;
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || el.classList.contains('dos-fs')) return;
      const r = el.getBoundingClientRect();
      drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    bar.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
      el.style.left = Math.round(Math.min(Math.max(0, e.clientX - drag.dx), Math.max(0, vw - el.offsetWidth))) + 'px';
      el.style.top = Math.round(Math.min(Math.max(0, e.clientY - drag.dy), Math.max(0, vh - 24))) + 'px';
      el.style.transform = 'none';
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) { drag = null; try { bar.releasePointerCapture(e.pointerId); } catch (_) {} } };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }

  window.wineDos = { fitSize, launch, dosLaunchSpec, configBytes, get current() { return current; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = { dosLaunchSpec, configBytes, launch };
})();
