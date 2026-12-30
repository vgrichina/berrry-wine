// Berrry Wine: JS host for the WASM x86 interpreter
// Win98Renderer is loaded from lib/renderer.js (included via <script> in index.html)

// The boot steps this host shares with the CLI harness: staging the EXE,
// load_pe, the exe-name/cmdline pokes, and the DLL dependency walk.
// lib/process-boot.js is a classic script loaded ahead of this one.
const ProcessBoot = (typeof window !== 'undefined' && window.processBoot) || null;
const HostMemUtils = (typeof window !== 'undefined' && window.memUtils) ||
  (typeof require !== 'undefined' ? require('./lib/mem-utils') : null);

// lib/browser-native-input.js publishes it on globalThis when loaded as a
// classic script (page or Worker); Node requires it. A script context with
// neither (the vm sandboxes unit tests load host.js into) gets null and only
// fails if it reaches the native-input path.
const createBrowserNativeInput = globalThis.createBrowserNativeInput ||
  (typeof require === 'function' ? require('./lib/browser-native-input').createBrowserNativeInput : null);

// Private provenance, populated only at the actual compile boundary. A public
// Module or a caller-provided buffer cannot authenticate one another.
const drakanCompiledBytes = new WeakMap();
const drakanBrowserOwners = new WeakMap();
// No hash allowlist here (issue #43): the owning guest Worker admits these
// bytes structurally (lib/drakan-observer-worker.js verifyModuleShape) at init,
// before it instantiates anything, so a build missing an observer export or
// with the wrong signature fails Worker start and the page runs unthreaded.

function drakanCompileSnapshot(bytes) {
  if (typeof window === 'undefined' || window.WINE_DRAKAN_OBSERVER !== true) return null;
  const buffer = ArrayBuffer.isView(bytes) ? bytes.buffer : bytes;
  if (!(buffer instanceof ArrayBuffer)) throw new Error('Drakan compile bytes must be unshared');
  return new Uint8Array(ArrayBuffer.isView(bytes)
    ? new Uint8Array(buffer, bytes.byteOffset, bytes.byteLength) : buffer).slice();
}

// iOS decides whether a page may be heard at all, and WebAudio alone does not
// get a say. A page that only ever makes sound through an AudioContext lands
// in the ambient-style session the ringer switch mutes: the context is
// running, samples are scheduled, currentTime advances, every level meter
// reads healthy -- and the phone plays nothing, with no error anywhere. A
// visitor with the switch flipped (or the volume rocker at its media zero,
// which is the same thing) hears silence from an emulator that looks fine.
//
// Declaring the session 'playback' is the one thing that opts a page out of
// it. Safari 16.4+; everywhere else the property is absent and this is a
// no-op. Idempotent because it is called from every launch and every unlock.
function claimAudioSession(type = 'playback') {
  try {
    const session = (typeof navigator !== 'undefined') && navigator.audioSession;
    const wanted = type === 'play-and-record' ? type : 'playback';
    if (session && session.type !== wanted) session.type = wanted;
  } catch (_) { /* a browser that has the property but refuses the value */ }
}
if (typeof window !== 'undefined') window.claimAudioSession = claimAudioSession;

// ShellExecute receives lpFile and lpParameters separately, while WinExec's
// one string contains an image name followed by arguments. WinExec delegates
// to CreateProcess: unquoted whitespace boundaries are tried in order until an
// image exists. ShellExecute's separately supplied lpFile keeps its own rules.
function parseShellLaunchCommand(rawFile, explicitParams, operation, vfs, search = {}) {
  const source = String(rawFile || '');
  const isWinExec = /^winexec$/i.test(String(operation || ''));
  const s = source.trim();
  let file = source;
  let parsedParams = '';

  if (isWinExec) {
    if (s.startsWith('"')) {
      const close = s.indexOf('"', 1);
      if (close >= 0) {
        file = s.slice(1, close);
        parsedParams = s.slice(close + 1).trimStart();
      } else {
        file = '';
      }
    } else {
      const token = /^(\S+)(?:\s+([\s\S]*))?$/.exec(s);
      file = token ? token[1] : '';
      parsedParams = token && token[2] || '';
      if (vfs && vfs.files && typeof vfs._resolvePath === 'function') {
        // Period MSDN CreateProcess contract (also used by WinExec):
        // C:\Program Files\Sub Dir\Tool tries Program.exe before the longer
        // image names. An absent first candidate does not end the search.
        // Probe only file identities, without reading/starting any candidate;
        // the normal loader owns invalid-image and other execution failures.
        for (const boundary of s.matchAll(/\s+|$/g)) {
          const candidate = s.slice(0, boundary.index);
          if (!candidate) continue;
          const resolved = resolveShellLaunchPath(candidate, vfs, true, search);
          const entry = vfs.files.get(vfs._resolvePath(resolved));
          if (!entry || (entry.attrs & 0x10)) continue;
          file = candidate;
          parsedParams = s.slice(boundary.index).trimStart();
          break;
        }
      }
    }
  } else {
    const quoted = /^"([^"]+)"(?:\s+(.*))?$/.exec(s);
    if (quoted) {
      file = quoted[1];
      parsedParams = quoted[2] || '';
      // InstallShield 11 passes one quoted lpFile containing both the EXE and
      // its arguments ("C:\\Setup Name.exe -deleter") instead of quoting
      // argv[0] alone. The Win9x shell accepts that legacy shape. Split only
      // when an executable suffix is followed by whitespace, so an ordinary
      // quoted path containing spaces remains intact.
      if (!parsedParams) {
        const embedded = /^(.*\.(?:exe|com|bat|cmd))\s+([\s\S]+)$/i.exec(file);
        if (embedded) {
          file = embedded[1];
          parsedParams = embedded[2];
        }
      }
    } else {
      const embedded = /^(.*\.(?:exe|com|bat|cmd))\s+([\s\S]+)$/i.exec(s);
      if (embedded) {
        file = embedded[1];
        parsedParams = embedded[2];
      }
    }
  }

  return {
    file,
    params: explicitParams || parsedParams,
    isWinExec,
  };
}

// Host-private tickets never escape WinExec's suspended stdcall frame.
function createWinExecReadiness({ now = () => performance.now(), timeoutMs = 10000, onEvent = () => {} } = {}) {
  const tickets = new Map(), frames = new Map(), callers = new Map();
  let serial = 0;
  function poll(frame) {
    const wait = frames.get(frame >>> 0);
    if (!wait) return -1;
    if (!wait.process.ready && !wait.process.exited && now() - wait.started < timeoutMs) return 0;
    frames.delete(frame >>> 0);
    onEvent({ event: 'complete', frame: frame >>> 0, reason: wait.process.ready ? 'GetMessage' : wait.process.exited ? 'exit' : 'timeout', elapsedMs: now() - wait.started });
    return 33;
  }
  return {
    issue(process) {
      // Reuse only after a ticket has been consumed, never a live identity.
      let ticket, attempts = 0;
      do {
        if (++attempts > 65536) throw new Error('WinExec startup tickets exhausted');
        ticket = 0x57450000 + (++serial & 0xffff);
      } while (tickets.has(ticket));
      tickets.set(ticket, { process, started: now() });
      onEvent({ event: 'accepted', ticket, timeoutMs });
      return ticket;
    },
    control(op, frame, ticket) {
      if (op === 9) {
        const wait = frames.get(frame >>> 0);
        if (wait && wait.threadId !== (ticket >>> 0)) frames.delete(frame >>> 0);
        if (!frames.has(frame >>> 0)) callers.set(frame >>> 0, ticket >>> 0);
        return poll(frame);
      }
      if (op === 12) { callers.delete(frame >>> 0); return 1; }
      if (op !== 10) return -1;
      const threadId = callers.get(frame >>> 0);
      callers.delete(frame >>> 0);
      const wait = tickets.get(ticket >>> 0);
      if (!wait) return ticket; // legacy/custom host success code
      tickets.delete(ticket >>> 0);
      wait.threadId = threadId ?? 0;
      frames.set(frame >>> 0, wait);
      onEvent({ event: 'waiting', frame: frame >>> 0, ticket: ticket >>> 0 });
      return poll(frame);
    },
    retire(threadId) {
      for (const [frame, wait] of frames) if (wait.threadId === (threadId >>> 0)) frames.delete(frame);
      for (const [frame, owner] of callers) if (owner === (threadId >>> 0)) callers.delete(frame);
    },
  };
}


function resolveShellLaunchPath(file, vfs, isWinExec, search = {}) {
  if (!isWinExec || !file) return file;
  // A supplied directory (including drive-relative paths) is used literally.
  // Only a bare image name participates in WinExec's executable search.
  const leaf = file.split(/[\\/]/).pop();
  if (leaf && !leaf.includes('.')) file += '.exe';
  if (!vfs || typeof vfs._resolvePath !== 'function') return file;
  if (/[\\/:]/.test(file)) {
    return /^[a-z]:[\\/]/i.test(file) ? file : vfs._resolvePath(file);
  }
  const applicationDir = String(search.applicationPath || '').replace(/[^\\/]*$/, '');
  const directories = [...(applicationDir ? [applicationDir] : []), '', 'C:\\WINDOWS\\SYSTEM', 'C:\\WINDOWS',
    ...String(search.path || '').split(';').map(p => p.trim().replace(/^"(.*)"$/, '$1'))];
  const seen = new Set();
  for (const directory of directories) {
    const candidate = vfs._resolvePath(directory ? directory.replace(/[\\/]$/, '') + '\\' + file : file);
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    const entry = vfs.files && vfs.files.get(candidate);
    if (entry && !(entry.attrs & 0x10)) return candidate;
  }
  // Retain a concrete missing path so production consumers report FNF and
  // never replace a requested WinExec image with a registered-app basename.
  return vfs._resolvePath(file);
}

// Cooperative-scheduler timing arms on by default; see _schedArm. Arm f
// (free-running worker threads, worker mode only) measured level with w on
// MH2's audio, HUD on and off (2026-09-22), and is on for throughput: a
// thread no longer waits for the page's next step to get its next slice.
// Arm p (worker mode only): a guest main thread parked in GetMessage parks the
// host step until its next WM_TIMER, as the cooperative loop does, instead of
// re-polling every step (~30K blocks/s on every idle app, 2026-09-23).
const SCHED_ARMS_DEFAULT = 'b,e,g,w,f,p,m';
// Arm w: a safety bound on how long a guest thread's Worker holds its slice
// through local Sleeps — the step epoch normally ends it first, when the main
// slice returns (measured on Moorhuhn 2: ~64ms per main slice) — and the
// longest a sleeping main thread holds a step open for its threads.
const WORKER_LOCAL_SLEEP_MAX_MS = 250;
const WORKER_MAIN_ASLEEP_HOLD_MS = 16;
// Arm f: a free-running thread's slice (it does not wait for the host step)
// ends after this long at the latest, so per-instance state that is only
// synced at slice boundaries -- the loaded-DLL count -- is never staler.
const WORKER_FREE_RUN_SLICE_MS = 50;
// The guest main thread's Worker slice is sized by time: each completed slice
// re-learns how many blocks fill WORKER_SLICE_TARGET_MS. Every slice is a
// round trip through the page (post, the page's step work, reply), which
// leaves the Worker idle for it, so the app's configured block count may only
// start the controller off, not cap it -- an auto budget may grow up to
// WORKER_SLICE_GROWTH times it. UT2003 on x86-64 Chrome (2026-12-11): 100k
// blocks was 5-8 ms, 127-196 round trips/s, the Worker idle 5.8-13.8% of
// wall; growing to 12 ms halved the trips and cut the benchmark's median
// span 18% (docs/re-notes/ut2003-browser-frame-20261211.md). An explicitly
// chosen slice size stays a hard cap.
const WORKER_SLICE_TARGET_MS = 12;
const WORKER_SLICE_GROWTH = 8;
// A boundary that finds a frame waiting publishes it at once, instead of
// arming a rAF, when nothing has been uploaded for this long: the display is
// idle, so there is nothing to coalesce with, and the rAF would only add up
// to a display frame plus (Worker mode) the rest of whichever slice it lands
// in. Longer than one 60 Hz frame, so a guest presenting every display frame
// stays on the rAF path and keeps one upload per frame.
const PRESENT_IDLE_DISPLAY_MS = 20;

// ---------------------------------------------------------------------------
// Frozen (agent-stepped) mode — docs/design-agent-control.md
// ---------------------------------------------------------------------------
//
// The browser twin of the headless CLI: while frozen, the run loop schedules
// NOTHING. No slice runs, no frame is presented, and the guest clock does not
// move, so a screenshot an agent took cannot change under it. Work happens
// only when somebody asks for it — `WineFrozen.step(n)`, which runs exactly n
// slices and then parks again.
//
// The clock is the part that has to be got right. `_guestTickMs` derives guest
// time from the wall (`now - wallStartMs`), and a wall clock that keeps running
// while nothing executes is worse than useless: every WM_TIMER the app owns is
// instantly overdue when it resumes, and a `timeGetTime`-paced animation sees
// one enormous delta per step. So a frozen host stops reading the wall and
// charges `tickMs` of guest time per executed step instead — the browser's
// answer to `--tick-ms-per-batch` (lib/batch-clock.js is the CLI's, and is a
// different object over a different unit; nothing is shared but the idea).
// Unfreezing slides `wallStartMs` forward so the guest never sees a jump,
// exactly the way `_resumeFromHidden` does for a backgrounded tab.
//
// This bus is page-level rather than per-instance because the toolbar
// checkbox, the `?frozen` param and the agent channel all mean "this page",
// and a page may be running more than one guest (WRITE.EXE -> WordPad). Hosts
// register as they start running and inherit whatever the page has decided.
const frozenBus = {
  enabled: false,
  tickMs: 16,
  hosts: new Set(),

  status() {
    const hosts = [...frozenBus.hosts];
    return {
      frozen: frozenBus.enabled,
      tickMs: frozenBus.tickMs,
      hosts: hosts.length,
      steps: hosts.reduce((n, h) => n + (h._frozenSteps | 0), 0),
      // Total steps this page's guests have retired, frozen or live. The
      // number a watcher checks to answer "is anything running at all".
      ticks: hosts.reduce((n, h) => n + (h._stepTicks | 0), 0),
      guestMs: hosts.length ? Math.max(...hosts.map(h => h.frozenGuestMs())) : 0,
    };
  },

  // `manual` marks the ?debug checkbox (or an agent command) as the source, so
  // the page chrome can tell an echo of its own click from a change it must
  // mirror. Announced the same way agent-remote announces input exclusivity.
  setEnabled(on, opts) {
    const next = !!on;
    const changed = frozenBus.enabled !== next;
    frozenBus.enabled = next;
    for (const host of frozenBus.hosts) host.setFrozen(next);
    if (changed || (opts && opts.force)) frozenBus.announce();
    return frozenBus.status();
  },

  setTickMs(ms) {
    const value = Number(ms);
    if (Number.isFinite(value) && value >= 0) {
      frozenBus.tickMs = Math.min(60000, Math.floor(value));
      for (const host of frozenBus.hosts) host._frozenTickMs = frozenBus.tickMs;
      frozenBus.announce();
    }
    return frozenBus.status();
  },

  // Run n slices on every live guest in this page, then park again. Resolves
  // once they have all come back to rest, so the caller's next screenshot is
  // of a machine that has stopped.
  async step(n, tickMs) {
    if (!frozenBus.enabled) throw new Error('not frozen — check "Frozen" in the ?debug toolbar, load ?frozen, or send {action:"frozen",mode:"on"}');
    if (Number.isFinite(Number(tickMs))) frozenBus.setTickMs(tickMs);
    const hosts = [...frozenBus.hosts];
    if (!hosts.length) {
      return Object.assign(frozenBus.status(), { requested: n | 0, ran: 0, note: 'no app is running yet — launch one first' });
    }
    const each = await Promise.all(hosts.map(h => h.stepFrozen(n, frozenBus.tickMs)));
    frozenBus.announce();
    return Object.assign(frozenBus.status(), {
      requested: n | 0,
      ran: Math.max(...each.map(r => r.ran | 0)),
      timedOut: each.some(r => r.timedOut) || undefined,
      guests: each,
    });
  },

  announce() {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(new CustomEvent('wine-frozen', { detail: frozenBus.status() }));
    } catch (_) { /* no CustomEvent in this host */ }
  },
};
// ---------------------------------------------------------------------------
// Frozen session recorder  (docs/design-frozen-recording.md)
// ---------------------------------------------------------------------------
//
// An agent driving a frozen session produces a wall-clock profile nothing can
// be made of: ~450 steps a second in bursts, separated by 30-90s of the agent
// thinking. lib/recorder.js records the wall clock, so it would record the
// thinking. This records the GUEST clock instead, and the two invariants that
// make an exact offline reconstruction possible are the frozen contract:
//
//   * pixels change only inside a step, and step k sits at a guest time this
//     recorder is told exactly (tickMs may change per `step` call, so the
//     actual per-step tickMs is written down rather than assumed);
//   * every sound is guest PCM arriving at a submit seam in lib/host-audio.js,
//     stamped off the same step-driven clock.
//
// So: sample the composited screen every k-th step as a JPEG tagged with
// {stepIndex, guestMs}, tap the PCM with its guestStartMs, ship both to the
// dev-server, and let tools/frozen-video.js lay them back down on the guest
// timeline. Hours of deliberation between steps collapse to nothing and the
// clip plays as continuous realtime gameplay.
//
// Nothing here may block stepping: frames are encoded off-thread by toBlob and
// posted from a queue that drains on its own, and a sink that falls behind
// drops frames rather than throttling the guest.
const frozenRecorder = {
  active: false,
  sink: '',
  session: '',
  everyNSteps: 2,
  quality: 0.85,
  frames: 0,
  framesDropped: 0,
  audioChunks: 0,
  audioBytes: 0,
  events: 0,
  startedAtGuestMs: 0,
  lastGuestMs: 0,
  _frames: [],
  _audio: [],
  _events: [],
  _inFlight: 0,
  _lastStep: -1,
  _postChain: Promise.resolve(),
  _capture: null,
  _pumps: new Set(),
  // A queue this deep already means the sink cannot keep up; holding more
  // just converts a network problem into a memory problem.
  MAX_QUEUED_FRAMES: 240,

  status() {
    return {
      recording: frozenRecorder.active,
      session: frozenRecorder.session || null,
      sink: frozenRecorder.sink || null,
      everyNSteps: frozenRecorder.everyNSteps,
      frames: frozenRecorder.frames,
      framesDropped: frozenRecorder.framesDropped,
      audioChunks: frozenRecorder.audioChunks,
      audioBytes: frozenRecorder.audioBytes,
      events: frozenRecorder.events,
      guestMs: Math.max(0, frozenRecorder.lastGuestMs - frozenRecorder.startedAtGuestMs),
      queued: frozenRecorder._frames.length + frozenRecorder._audio.length,
    };
  },

  async start(opts) {
    const o = opts || {};
    if (frozenRecorder.active) return frozenRecorder.status();
    frozenRecorder.sink = String(o.sink || (typeof location !== 'undefined' ? location.origin : ''))
      .replace(/\/+$/, '');
    frozenRecorder.everyNSteps = Math.max(1, parseInt(o.everyNSteps || o.k || 2, 10) || 2);
    frozenRecorder.quality = Number.isFinite(Number(o.quality)) ? Number(o.quality) : 0.85;
    frozenRecorder.frames = 0;
    frozenRecorder.framesDropped = 0;
    frozenRecorder.audioChunks = 0;
    frozenRecorder.audioBytes = 0;
    frozenRecorder.events = 0;
    frozenRecorder._frames.length = 0;
    frozenRecorder._audio.length = 0;
    frozenRecorder._events.length = 0;
    const guestMs = frozenBus.status().guestMs | 0;
    frozenRecorder.startedAtGuestMs = guestMs;
    frozenRecorder.lastGuestMs = guestMs;
    const meta = {
      name: String(o.name || '') || null,
      everyNSteps: frozenRecorder.everyNSteps,
      tickMs: frozenBus.tickMs,
      startGuestMs: guestMs,
      href: typeof location !== 'undefined' ? location.href : null,
      startedAt: new Date().toISOString(),
    };
    const reply = await frozenRecorder._post('start', meta);
    frozenRecorder.session = String((reply && reply.session) || meta.name || 'session');
    frozenRecorder.active = true;
    // One frame of the machine as it stands, so a recording that is stopped
    // after very few steps still has a first picture to start from. Tagged
    // with the step the page is actually AT, not zero: a recording armed
    // mid-session must keep the frame stream monotonic in guest time.
    frozenRecorder._lastStep = -1;
    frozenRecorder._postChain = Promise.resolve();
    frozenRecorder.capture(frozenBus.status().steps, guestMs, frozenBus.tickMs);
    return frozenRecorder.status();
  },

  async stop() {
    if (!frozenRecorder.active) return frozenRecorder.status();
    // The audio still owed by a looping buffer nobody touched belongs to this
    // recording, not to the next one.
    frozenRecorder.pumpAudio();
    frozenRecorder.active = false;
    await frozenRecorder.drain(true);
    const summary = frozenRecorder.status();
    await frozenRecorder._post('stop', {
      session: frozenRecorder.session,
      endGuestMs: frozenRecorder.lastGuestMs,
      frames: summary.frames,
      audioChunks: summary.audioChunks,
    });
    return summary;
  },

  // Returns the unregister. The set is page-lifetime and each pump closes over
  // its host's audio scope, which reaches the guest memory: a pump left behind
  // by a closed app pinned that app's whole 512MB.
  registerPump(fn) {
    if (typeof fn !== 'function') return () => {};
    frozenRecorder._pumps.add(fn);
    return () => { frozenRecorder._pumps.delete(fn); };
  },

  pumpAudio() {
    for (const fn of frozenRecorder._pumps) { try { fn(); } catch (_) {} }
  },

  // Called from _frozenPump with the state the step just produced.
  capture(stepIndex, guestMs, tickMs) {
    if (!frozenRecorder.active) return;
    frozenRecorder.lastGuestMs = guestMs;
    // The arming frame and the first pump frame can name the same step (a
    // recording armed on a k-boundary), and two frames at one guest time is
    // a zero-duration entry the assembler would have to invent a length for.
    if (stepIndex === frozenRecorder._lastStep) return;
    frozenRecorder._lastStep = stepIndex;
    if (frozenRecorder._frames.length >= frozenRecorder.MAX_QUEUED_FRAMES) {
      frozenRecorder.framesDropped++;
      return;
    }
    const canvas = frozenRecorder._sourceCanvas();
    if (!canvas) return;
    const header = {
      stepIndex: stepIndex | 0,
      guestMs: Math.round(guestMs),
      tickMs: Number(tickMs) || frozenBus.tickMs,
      k: frozenRecorder.everyNSteps,
      w: canvas.width, h: canvas.height,
    };
    // Placed in the queue NOW so frames stay in guest order even though
    // toBlob resolves later and out of order.
    // `encoded` rather than a non-null blob: toBlob can hand back null, and
    // a head slot that never becomes non-null would wedge the whole queue.
    const slot = { header, blob: null, encoded: false };
    frozenRecorder._frames.push(slot);
    frozenRecorder.frames++;
    const done = (blob) => { slot.blob = blob; slot.encoded = true; frozenRecorder.drain(); };
    try {
      if (canvas.toBlob) canvas.toBlob(done, 'image/jpeg', frozenRecorder.quality);
      else done(frozenRecorder._dataUrlToBlob(canvas.toDataURL('image/jpeg', frozenRecorder.quality)));
    } catch (_) { done(null); }
  },

  // lib/host-audio.js's tap target. `bytes` is a private copy already.
  pcm(chunk) {
    if (!frozenRecorder.active || !chunk || !chunk.bytes || !chunk.bytes.length) return;
    frozenRecorder.audioChunks++;
    frozenRecorder.audioBytes += chunk.bytes.length;
    frozenRecorder._audio.push({
      guestStartMs: Math.round(chunk.guestStartMs),
      sampleRate: chunk.sampleRate | 0,
      channels: chunk.channels | 0,
      bits: chunk.bits | 0,
      gainL: Number.isFinite(chunk.gainL) ? chunk.gainL : 1,
      gainR: Number.isFinite(chunk.gainR) ? chunk.gainR : 1,
      pcm: frozenRecorder._b64(chunk.bytes),
    });
    if (frozenRecorder._audio.length >= 32) frozenRecorder.drain();
  },

  // Optional sidecar: what the agent did, on the guest clock, so a clip can
  // be annotated with its own inputs later.
  event(kind, detail) {
    if (!frozenRecorder.active) return;
    frozenRecorder.events++;
    frozenRecorder._events.push(Object.assign({
      kind: String(kind), guestMs: Math.round(frozenRecorder.lastGuestMs),
    }, detail || {}));
    if (frozenRecorder._events.length >= 32) frozenRecorder.drain();
  },

  async drain(force) {
    // Frames only leave in order, so a slot still waiting on its encoder
    // holds the ones behind it — which is what keeps the stream monotonic.
    const ready = [];
    while (frozenRecorder._frames.length && frozenRecorder._frames[0].encoded) {
      ready.push(frozenRecorder._frames.shift());
    }
    if (force) {
      // A stop must not lose the tail; give the encoders a turn to land.
      for (let i = 0; i < 40 && frozenRecorder._frames.length; i++) {
        await new Promise(r => setTimeout(r, 25));
        while (frozenRecorder._frames.length && frozenRecorder._frames[0].encoded) {
          ready.push(frozenRecorder._frames.shift());
        }
      }
      frozenRecorder._frames.length = 0;
    }
    const jobs = [];
    if (ready.length) jobs.push(frozenRecorder._postFrames(ready));
    if (frozenRecorder._audio.length && (force || frozenRecorder._audio.length >= 8)) {
      const batch = frozenRecorder._audio.splice(0, frozenRecorder._audio.length);
      jobs.push(frozenRecorder._post('audio', { session: frozenRecorder.session, chunks: batch }));
    }
    if (frozenRecorder._events.length && (force || frozenRecorder._events.length >= 8)) {
      const batch = frozenRecorder._events.splice(0, frozenRecorder._events.length);
      jobs.push(frozenRecorder._post('events', { session: frozenRecorder.session, events: batch }));
    }
    if (jobs.length) await Promise.all(jobs).catch(() => {});
  },

  // The composited screen at guest resolution. In exclusive fullscreen the
  // canvas is the page layout with the picture fitted inside it, so crop the
  // fit box back out — the same rect lib/recorder.js and agent-remote use.
  _sourceCanvas() {
    if (typeof document === 'undefined') return null;
    const canvas = document.getElementById('screen');
    if (!canvas || !canvas.width || !canvas.height) return null;
    const r = (typeof window !== 'undefined' && window.sharedRenderer) || null;
    const t = r && r._exclusiveFullscreen && r._exclusiveTransform;
    const box = (t && (t.dstW | 0) > 0 && (t.dstH | 0) > 0 && (t.srcW | 0) > 0 && (t.srcH | 0) > 0)
      ? { x: t.dstX | 0, y: t.dstY | 0, w: t.dstW | 0, h: t.dstH | 0, sw: t.srcW | 0, sh: t.srcH | 0 }
      : null;
    // H.264 wants even dimensions; rounding here beats making ffmpeg scale.
    const w = ((box ? box.sw : canvas.width) | 0) & ~1;
    const h = ((box ? box.sh : canvas.height) | 0) & ~1;
    if (w < 2 || h < 2) return null;
    let out = frozenRecorder._capture;
    if (!out) out = frozenRecorder._capture = document.createElement('canvas');
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    const cx = out.getContext('2d');
    // Copy synchronously: toBlob resolves later, and by then the guest may
    // have stepped again. The recording must show the step it is tagged with.
    if (box) cx.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, w, h);
    else cx.drawImage(canvas, 0, 0, w, h, 0, 0, w, h);
    return out;
  },

  _b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + 0x8000)));
    }
    return typeof btoa === 'function' ? btoa(s) : Buffer.from(bytes).toString('base64');
  },

  _dataUrlToBlob(url) {
    try {
      const comma = url.indexOf(',');
      const bin = atob(url.slice(comma + 1));
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return new Blob([out], { type: 'image/jpeg' });
    } catch (_) { return null; }
  },

  // Frames go up as one binary container rather than base64 JSON: at 31fps a
  // recording is megabytes a second and a 33% expansion is real cost on a
  // path that must not fall behind the guest.
  //
  //   'WAF1' then, per frame: u32 headerLen, header JSON, u32 jpegLen, jpeg
  async _postFrames(slots) {
    const parts = [new Uint8Array([0x57, 0x41, 0x46, 0x31])];
    const u32 = (n) => {
      const b = new Uint8Array(4);
      new DataView(b.buffer).setUint32(0, n >>> 0, true);
      return b;
    };
    let any = false;
    for (const slot of slots) {
      if (!slot.blob) continue;
      any = true;
      const header = new TextEncoder().encode(JSON.stringify(slot.header));
      parts.push(u32(header.length), header, u32(slot.blob.size), slot.blob);
    }
    if (!any) return;
    const body = new Blob(parts, { type: 'application/octet-stream' });
    // Chained, not parallel. Two batches in flight at once can land at the
    // sink in either order, and the sink numbers frames by arrival — which
    // would leave frames.ndjson out of guest order for no reason at all.
    const send = async () => {
      try {
        await fetch(`${frozenRecorder.sink}/api/record/frames?s=${encodeURIComponent(frozenRecorder.session)}`,
          { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' } });
      } catch (_) { frozenRecorder.framesDropped += slots.length; }
    };
    frozenRecorder._postChain = frozenRecorder._postChain.then(send, send);
    return frozenRecorder._postChain;
  },

  async _post(route, payload) {
    try {
      const response = await fetch(`${frozenRecorder.sink}/api/record/${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return await response.json();
    } catch (error) {
      if (route === 'start') throw new Error(`recording sink unreachable at ${frozenRecorder.sink}/api/record — is tools/dev-server.js serving this page?`);
      return null;
    }
  },
};

if (typeof window !== 'undefined') {
  window.WineFrozen = frozenBus;
  window.WineRecorder = frozenRecorder;
  // `?frozen` (optionally `?frozen=MS`) is a convenience that pre-checks the
  // box: a dashboard tile, or an agent's own tab, can be born stepped rather
  // than having to freeze a machine that already ran its boot.
  try {
    const params = new URLSearchParams(location.search);
    if (params.has('frozen')) {
      const raw = params.get('frozen');
      if (raw && /^\d+$/.test(raw)) frozenBus.tickMs = Math.min(60000, parseInt(raw, 10));
      frozenBus.enabled = true;
    }
  } catch (_) { /* no location (a worker, a test harness) */ }
}

class WineAssembly {
  static SOURCE_VERSION = String(globalThis.WINE_SOURCE_VERSION || 'dev');
  static versionedUrl(source) {
    const separator = source.includes('?') ? '&' : '?';
    return source + separator + 'v=' + encodeURIComponent(WineAssembly.SOURCE_VERSION);
  }
  static ASSET_PART_SIZE = 10 * 1024 * 1024;
  // Ceiling on any sleep the drive loop takes while the guest is parked. Every
  // sleep is bounded by a deadline the guest actually named; this bounds the
  // damage when one of those deadlines is wrong or a wake source is missing,
  // turning a hang into 20Hz polling.
  static MAX_PARK_SLEEP_MS = 50;
  // $yield_reason codes the cooperative browser step (run() → step) resumes,
  // directly or through ThreadManager.checkMainYield. See _failUnservicedYield.
  static COOPERATIVE_MAIN_YIELDS = new Set([1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18]);
  // Wall clock for scheduling deadlines; the vm sandboxes the Worker tests
  // run this file in have no `performance`.
  static _wallNow() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }
  // Worker mode: park the next host step until `park` ms after the slice
  // ended (a deadline, not a delay — the present runs in between, and counting
  // from after it made every WM_TIMER that much late). Runnable guest threads
  // bound it, as in _parkedSleepMs; input cancels it through _wakeStep. The
  // step tail consumes _workerMsgParkUntil. Arm p gates it for an A/B.
  // wakeOnSignal (the spin parks): a guest thread's SetEvent, ReleaseSemaphore
  // or ReleaseMutex ends the park as well, because what a spinning main thread
  // polls for is often that thread's work. Blitz's frame loop spins on
  // PeekMessage until its winmm timer callback bumps a counter and SetEvents;
  // parked until input or a WM_TIMER, Jardinains ran at ~30fps against 62.
  _workerParkMain(park, sliceDoneAt, wakeOnSignal = false) {
    const tm = this.threadManager;
    if (tm && tm.hasActiveThreads && tm.hasActiveThreads()) {
      // Free-running threads do not need the step unless one is idle or
      // sleeping on a page-side deadline; anything else keeps the old bound
      // (parkedThreadDelay is 0 in worker mode, i.e. no park).
      park = Math.min(park, tm.freeRunParkBound
        ? tm.freeRunParkBound(WineAssembly.MAX_PARK_SLEEP_MS)
        : tm.parkedThreadDelay ? tm.parkedThreadDelay(WineAssembly.MAX_PARK_SLEEP_MS) : 0);
      if (park > 0 && !tm.onRunnable) tm.onRunnable = () => this._wakeStep();
      if (park > 0 && !tm.onSignal) tm.onSignal = () => {
        if (this._workerParkSignalWakes) this._wakeStep();
      };
    }
    if (park > 0 && this._schedArm('p')) {
      this._workerMsgParkUntil = sliceDoneAt +
        Math.min(WineAssembly.MAX_PARK_SLEEP_MS, park);
      this._workerMsgParkSignalWakes = !!wakeOnSignal;
    }
  }
  // The live key-down table as 8 words, bit vKey — what host-window's
  // _keyDownState answers when no event snapshot is open. Published to the
  // guest-main Worker so a GetAsyncKeyState sweep reads it locally.
  _workerKeyBitmap() {
    const r = this.renderer;
    const peek = r && (r.peekKeyDownState || r.peekAsyncKeyState);
    const out = this._workerKeyWords || (this._workerKeyWords = new Int32Array(8));
    out.fill(0);
    if (!peek) return out;
    for (let key = 0; key < 256; key++) {
      if (peek.call(r, key) & 0x8000) out[key >>> 5] |= (1 << (key & 31));
    }
    return out;
  }
  static CLOCK_SPIN_PARK_MS = 1;
  // A main thread parked in a blocking socket call (yield 8) re-enters it after
  // this long unless a frame lands first (joinVlan's arrival listener wakes
  // the step). The interval only bounds what is not a frame: the call's own
  // timeout on the guest clock, a pipe peer, a menu's input.
  static NET_WAIT_PARK_MS = 4;
  // Browser performance.now() is much more expensive than the integer-ms
  // result the guest receives. Reuse each within-slice sample for four calls;
  // every run-slice boundary still refreshes unconditionally, so a sparse
  // once-per-frame caller never inherits this coarser polling cadence.
  static GUEST_TICK_POLL_STRIDE = 4;
  // How long an AudioContext may sit 'running' with nothing playing before it
  // is suspended. A running context holds the audio hardware awake.
  static AUDIO_IDLE_SUSPEND_MS = 10000;
  // Frozen mode: the biggest single `step` a caller may ask for, and how long
  // a step request waits for the step count to move before giving up.
  static FROZEN_MAX_STEPS = 2000000;
  static FROZEN_STALL_MS = 5000;
  static _nextProcessId = 1000;

  // A whole-GET provider for `url`, or for the deployer's parts of it
  // (url.part000, url.part001, ...) when the release host stores it split, as
  // fetchAssetBytes already handles for whole-file loads. A part shorter than
  // ASSET_PART_SIZE is the last one. Rejects with the original error when
  // neither form exists, so loadFiles keeps its whole-file fallback.
  static async _openRangeProvider(url, options, providers = window.byteProvider) {
    const notFound = error => /GET .* → 404/.test(String(error && error.message));
    try {
      return await providers.HttpRangeProvider.open(url, options);
    } catch (error) {
      if (!notFound(error)) throw error;
      const parts = [];
      for (let index = 0; ; index++) {
        let part;
        try {
          part = await providers.HttpRangeProvider.open(WineAssembly._assetPartUrl(url, index), options);
        } catch (partError) {
          if (index === 0) throw error;
          if (notFound(partError)) break;
          throw partError;
        }
        parts.push(part);
        if (part.size < WineAssembly.ASSET_PART_SIZE) break;
      }
      return parts.length === 1 ? parts[0]
        : new providers.ConcatProvider(parts, String(url).replace(/^.*\//, ''));
    }
  }

  // Satisfy a guest read parked on a lazy byte range (io_wait), on whichever
  // guest thread parked it. Game data fetched over HTTP ranges (a provider
  // loadFiles marked `gameData`) gets the in-game wait window
  // (lib/game-wait.js): nothing for a wait under 500 ms, a Loading window
  // after that, and on a fetch that still fails after two quiet retries a
  // Retry/Quit question while the guest stays parked on the same call. Any
  // other provider (a dropped File, a mounted ISO) keeps the VFS contract: a
  // failed fill becomes ERROR_READ_FAULT for the guest.
  async _fillParkedRead(vfs, pending) {
    const cache = pending && pending.provider;
    const GW = typeof window !== 'undefined' && window.GameWait;
    if (!cache || !cache.gameData || typeof cache.fill !== 'function') {
      return vfs.fillPendingRead(pending);
    }
    if (!this._gameWait && GW) {
      const doc = typeof document !== 'undefined' ? document : null;
      this._gameWait = GW.createGameWaitController({});
      if (doc) {
        this._gameWait.setView(GW.createDomView(doc, {
          onAction: name => this._gameWait.action(name),
          anchor: () => {
            const canvas = this.renderer && this.renderer.canvas;
            return canvas && canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
          },
        }));
      }
    }
    const wait = this._gameWait || null;
    const chunk = cache.chunkSize || 0;
    const first = chunk ? Math.floor(pending.offset / chunk) : 0;
    const last = chunk ? Math.floor((pending.offset + Math.max(1, pending.length) - 1) / chunk) : 0;
    const total = chunk ? (last - first + 1) * chunk : null;
    const token = wait ? wait.begin({
      label: this._gameDataLabel || 'The game',
      file: String(pending.path || '').replace(/^.*\\/, ''),
      total,
    }) : 0;
    let attempt = 0;
    try {
      for (;;) {
        try {
          await cache.fill(pending.offset, pending.length);
          if (wait) wait.progress(token, total || 0);
          break;
        } catch (error) {
          if (!this.running) throw error;
          if (attempt++ < 2) {
            await new Promise(resolve => setTimeout(resolve, 250 * attempt));
            continue;
          }
          this.logToUI(`[io] ${pending.path}: ${error && error.message}`);
          const answer = wait ? await wait.fail(token, error) : 'quit';
          if (!this.running) return false;
          if (answer === 'retry' && this.running) { attempt = 0; continue; }
          // Quit: leave the guest parked and stop it. The desktop shell's
          // ordinary close path tears the instance down.
          this.logToUI(`--- ${this._gameDataLabel || 'Program'} closed while loading game data ---`);
          if (this._onGameDataQuit) this._onGameDataQuit();
          else this.stop();
          return false;
        }
      }
      // The bytes are resident now; this takes the cache hit and retires the
      // parked request through the VFS's identity checks.
      return this.running ? await vfs.fillPendingRead(pending) : false;
    } finally {
      if (wait) wait.end(token);
    }
  }

  static _assetPartUrl(url, index) {
    const match = String(url).match(/^([^?#]*)(.*)$/);
    return match[1] + '.part' + String(index).padStart(3, '0') + match[2];
  }

  // berrry cannot serve a stored file whose name contains a space: the file is
  // in its manifest and 404s under every encoding (%20, +, %2520). The deployer
  // therefore publishes those under a space-free name; this is the read half of
  // that convention. Only a 404 tries it, so a local dev server -- which serves
  // the real spaced name fine -- always takes the direct path.
  static _spaceFreeUrl(url) {
    const match = String(url).match(/^([^?#]*)(.*)$/);
    if (!/[ ]|%20/i.test(match[1])) return null;
    return match[1].replace(/%20/gi, '_').replace(/ /g, '_') + match[2];
  }

  // Keep split assets a transport detail. Normal files take one request; only
  // a 404 tries the deployer's name.part000, name.part001, ... convention.
  //
  // `options` is the launch window's view of a download (lib/launch-progress.js):
  //   signal      aborts the request (Cancel)
  //   onTransfer  {kind:'start'|'progress'|'done'|'error', id, url, loaded,
  //               total, source} -- total is null unless the server said how
  //               big the body is; source is 'cache' only when Resource Timing
  //               says the browser cache answered
  //   retained    Map url -> bytes: a Retry's already-downloaded files
  // Without options this is the plain one-request path the CLI has always used.
  static async fetchAssetBytes(url, options = {}) {
    WineAssembly._throwIfAssetAborted(options.signal);
    const transfer = WineAssembly._beginTransfer(url, options);
    const kept = options.retained && options.retained.get(url);
    if (kept) {
      transfer.emit('progress', kept.length, kept.length, 'kept');
      WineAssembly._throwIfAssetAborted(options.signal);
      transfer.emit('done', kept.length, kept.length, 'kept');
      // Retention owns source bytes. Callers (notably writable VFS mounts)
      // receive their own storage, including on every retry.
      return kept.slice();
    }
    try {
      let bytes;
      try {
        bytes = await WineAssembly._fetchAssetCandidate(url, options, transfer);
      } catch (e) {
        const alt = WineAssembly._spaceFreeUrl(url);
        if (!alt || !/HTTP 404$/.test(String(e && e.message))) throw e;
        transfer.reset();
        bytes = await WineAssembly._fetchAssetCandidate(alt, options, transfer);
      }
      WineAssembly._throwIfAssetAborted(options.signal);
      if (options.retained) options.retained.set(url, bytes.slice());
      transfer.emit('done', bytes.length, bytes.length, transfer.source);
      return bytes;
    } catch (e) {
      // Tag the failure so a launch can tell "a file did not download" (the
      // launch window's Retry) from everything else (the crash report).
      if (e && typeof e === 'object' && e.name !== 'AbortError') {
        e.isDownloadError = true;
        if (!e.assetUrl) e.assetUrl = url;
      }
      transfer.emit('error', transfer.loaded, null, null, e);
      throw e;
    }
  }

  static _transferSeq = 0;

  static _throwIfAssetAborted(signal) {
    if (!signal || !signal.aborted) return;
    const error = new Error('Asset loading cancelled');
    error.name = 'AbortError';
    throw error;
  }

  // The reader for lib/file-bundle.js: "WAB1", u32 LE header length, a JSON
  // header of {f, size} | {f, status}, then the sized files back to back.
  // Returns Map(name -> Uint8Array) of the files that came, or null for a body
  // that is not a well-formed bundle (a static host answering an unknown path
  // with its index page, say).
  static parseFileBundle(bytes) {
    if (!bytes || bytes.length < 8 || bytes[0] !== 0x57 || bytes[1] !== 0x41 ||
        bytes[2] !== 0x42 || bytes[3] !== 0x31) return null;
    const headerLength = new DataView(bytes.buffer, bytes.byteOffset, 8).getUint32(4, true);
    if (8 + headerLength > bytes.length) return null;
    let header;
    try { header = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(8, 8 + headerLength))); } catch (_) { return null; }
    if (!Array.isArray(header)) return null;
    const out = new Map();
    const names = new Set();
    let at = 8 + headerLength;
    for (const entry of header) {
      // Every descriptor is exactly one of {f, size} or {f, status}.
      // Errors reserve their names too: no descriptor may shadow another.
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
          !Object.prototype.hasOwnProperty.call(entry, 'f') ||
          typeof entry.f !== 'string' || names.has(entry.f)) return null;
      names.add(entry.f);
      const keys = Object.keys(entry);
      if (keys.length !== 2) return null;
      if (Object.prototype.hasOwnProperty.call(entry, 'status')) {
        if (entry.status !== 404 && entry.status !== 413) return null;
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(entry, 'size') ||
          !Number.isSafeInteger(entry.size) || entry.size < 0 ||
          entry.size > bytes.length - at) return null;
      // A view, not a copy: every file of an eager list stays mounted, so the
      // one response buffer lives as long as its files anyway.
      out.set(entry.f, bytes.subarray(at, at + entry.size));
      at += entry.size;
    }
    return at === bytes.length ? out : null;
  }

  // The __bundle name for a file URL: the path relative to the page's own
  // directory, which is what the server resolves. A relative URL is already
  // that; an absolute one (browser-shell resolves manifest entries to hrefs)
  // qualifies only on this origin and under the page directory. null = not
  // bundleable (another origin, a data: URL, a path outside the page dir).
  static bundleName(url, pageHref) {
    if (typeof url !== 'string' || !url) return null;
    if (!/^[a-z][a-z0-9+.-]*:|^\//i.test(url)) {
      return /(?:^|\/)\.\.(?:\/|$)/.test(url) ? null : url;
    }
    if (!pageHref) return null;
    let target, page;
    try { target = new URL(url, pageHref); page = new URL('.', pageHref); } catch (_) { return null; }
    if (target.origin !== page.origin || target.search || target.hash ||
        !target.pathname.startsWith(page.pathname)) return null;
    try { return decodeURIComponent(target.pathname.slice(page.pathname.length)) || null; } catch (_) { return null; }
  }

  // Fetch whole files through the host's __bundle route, a few requests for
  // the whole list instead of one per file. Anything not returned (a static
  // host has no such route; a file past the server's byte cap) is left to
  // the caller's ordinary per-file fetch. The first refusal turns bundling
  // off for the page, so a static host costs one extra request per session.
  // `entries` is [{url, name}]; the result maps each original url to its bytes.
  static async _prefetchBundled(entries, transferOpts = {}) {
    const got = new Map();
    const urlOf = new Map(entries.map(e => [e.name, e.url]));
    const urls = [...urlOf.keys()];
    // What each call's bundling did, for page probes and the debug log.
    const stats = { asked: urls.length, requests: 0, files: 0, bytes: 0, stopped: null };
    (WineAssembly._bundleStats = WineAssembly._bundleStats || []).push(stats);
    if (WineAssembly._bundleUnsupported || typeof fetch !== 'function' || urls.length < 2) {
      stats.stopped = WineAssembly._bundleUnsupported ? 'unsupported' : 'too few';
      return got;
    }
    const groups = [];
    let group = [], length = 0;
    for (const url of urls) {
      const part = 'f=' + encodeURIComponent(url);
      if (group.length && (group.length >= 200 || length + part.length > 6000)) {
        groups.push(group); group = []; length = 0;
      }
      group.push(url); length += part.length + 1;
    }
    if (group.length) groups.push(group);
    // Up to three bundle requests in flight; a refusal stops the rest.
    const fetchGroup = async (names) => {
      if (WineAssembly._bundleUnsupported) return;
      WineAssembly._throwIfAssetAborted(transferOpts.signal);
      const transfer = WineAssembly._beginTransfer(`${names.length} files (bundled)`, transferOpts);
      try {
        const response = await fetch('__bundle?' + names.map(n => 'f=' + encodeURIComponent(n)).join('&'),
          { signal: transferOpts.signal, cache: 'no-store' });
        stats.requests++;
        const bytes = response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
        const files = bytes ? WineAssembly.parseFileBundle(bytes) : null;
        if (!files) {
          WineAssembly._bundleUnsupported = true;
          stats.stopped = 'HTTP ' + response.status + (bytes ? ' (not a bundle)' : '');
          transfer.emit('done', 0, 0, 'network');
          return;
        }
        for (const [name, data] of files) if (urlOf.has(name)) got.set(urlOf.get(name), data);
        stats.files += files.size;
        stats.bytes += bytes.length;
        transfer.emit('done', bytes.length, bytes.length, 'network');
      } catch (error) {
        if (transferOpts.signal && transferOpts.signal.aborted) throw error;
        stats.stopped = String(error && error.message || error);
        // A network failure here is not a verdict on the files: fetch them
        // one by one, with that path's own retries.
        transfer.emit('done', 0, 0, 'network');
      }
    };
    const queue = groups.slice();
    await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) await fetchGroup(queue.shift());
    }));
    return got;
  }

  static _beginTransfer(url, options) {
    const on = options && options.onTransfer;
    const t = {
      id: options && options.transferId ? options.transferId : ++WineAssembly._transferSeq,
      loaded: 0,
      total: null,
      source: null,
      started: false,
      emit(kind, loaded, total, source, error) {
        if (!on) return;
        if (kind !== 'start' && !t.started) t.emit('start', 0, t.total, null);
        if (kind === 'start') t.started = true;
        try {
          on({ kind, id: t.id, url, loaded, total: total === undefined ? t.total : total,
            source: source || null, reason: error ? WineAssembly._downloadReason(error) : null });
        } catch (_) { /* a progress view must never fail a download */ }
      },
      reset() { t.loaded = 0; t.total = null; },
    };
    return t;
  }

  static _downloadReason(error) {
    const message = String(error && error.message || error || '');
    const http = message.match(/HTTP (\d{3})$/);
    if (http) {
      const code = Number(http[1]);
      if (code === 404) return 'not found on the server (HTTP 404)';
      if (code >= 500) return `server error (HTTP ${code})`;
      return `HTTP ${code}`;
    }
    if (/missing .*\.part\d+/.test(message)) return 'part of the file is missing on the server';
    return 'network error';
  }

  // Was this response answered by the browser's HTTP cache? Only claimed when
  // Resource Timing can actually say so: same origin (cross-origin entries
  // report transferSize 0 without Timing-Allow-Origin) and no service worker
  // in between (sw-coi.js answers every fetch, so its entries say nothing
  // about the HTTP cache either).
  static _cacheSource(url) {
    if (typeof performance === 'undefined' || !performance.getEntriesByName ||
        typeof location === 'undefined') return null;
    try {
      const abs = new URL(url, location.href);
      if (abs.origin !== location.origin) return null;
      if (typeof navigator !== 'undefined' && navigator.serviceWorker &&
          navigator.serviceWorker.controller) return null;
      const entries = performance.getEntriesByName(abs.href);
      const entry = entries[entries.length - 1];
      if (!entry || !('transferSize' in entry)) return null;
      if (entry.transferSize === 0 && entry.decodedBodySize > 0) return 'cache';
      return entry.transferSize > 0 ? 'network' : null;
    } catch (_) {
      return null;
    }
  }

  // Debug response metadata is not proof of a browser cache hit. In particular,
  // CF-Cache-Status describes the CDN, not the browser's own cache.
  static async _fetchAssetResponse(url, init) {
    const response = await fetch(url, init);
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug')) {
      const controlled = typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller;
      console.debug('[asset-cache]', {
        path: new URL(url, location.href).pathname,
        method: init?.method || 'GET',
        range: new Headers(init?.headers).get('Range'),
        status: response.status,
        cacheControl: response.headers.get('Cache-Control'),
        etag: response.headers.get('ETag'),
        contentRange: response.headers.get('Content-Range'),
        contentLength: response.headers.get('Content-Length'),
        cdnCache: response.headers.get('CF-Cache-Status'),
        age: response.headers.get('Age'),
        browserCache: controlled ? 'unknown: service worker hides cache attribution' : 'unknown: response body not yet consumed',
      });
    }
    return response;
  }

  // Resource Timing entries can arrive just after the body completes.
  // No entry means "not known", never "network".
  static async _cacheSourceSettled(url) {
    for (const wait of [0, 0, 25]) {
      const source = WineAssembly._cacheSource(url);
      if (source) return source;
      await new Promise(resolve => setTimeout(resolve, wait));
    }
    return WineAssembly._cacheSource(url);
  }

  // Read a response body, reporting bytes as they arrive when a launch window
  // is listening. The size is trusted only when the server sent it for the
  // bytes we will actually read (no content coding in between).
  static async _readBody(response, transfer, partial) {
    if (!response.body || !response.body.getReader) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      transfer.loaded += bytes.length;
      transfer.emit('progress', transfer.loaded, partial ? null : bytes.length, null);
      return bytes;
    }
    const lengthHeader = response.headers.get('content-length');
    const coding = (response.headers.get('content-encoding') || 'identity').toLowerCase();
    const declared = lengthHeader != null && /^\d+$/.test(lengthHeader) && coding === 'identity'
      ? Number(lengthHeader) : null;
    if (!partial) transfer.total = declared;
    transfer.emit('start', transfer.loaded, transfer.total, null);
    const reader = response.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      transfer.loaded += value.length;
      if (transfer.total != null && transfer.loaded > transfer.total) transfer.total = null;
      transfer.emit('progress', transfer.loaded, transfer.total, null);
    }
    const out = new Uint8Array(got);
    let offset = 0;
    for (const c of chunks) { out.set(c, offset); offset += c.length; }
    return out;
  }

  static async _fetchAssetCandidate(url, options = {}, transfer = null) {
    const init = options.signal ? { signal: options.signal } : undefined;
    const listening = !!(options && options.onTransfer);
    const direct = await WineAssembly._fetchAssetResponse(url, init);
    if (direct.ok) {
      const bytes = listening
        ? await WineAssembly._readBody(direct, transfer, false)
        : new Uint8Array(await direct.arrayBuffer());
      if (listening) transfer.source = await WineAssembly._cacheSourceSettled(direct.url || url);
      return bytes;
    }
    if (direct.status !== 404) {
      throw new Error(`Unable to load ${url}: HTTP ${direct.status}`);
    }

    // A split asset's whole size is not known until its last part arrives.
    if (listening) transfer.total = null;
    const parts = [];
    let total = 0;
    for (let index = 0; ; index++) {
      const partUrl = WineAssembly._assetPartUrl(url, index);
      const response = await WineAssembly._fetchAssetResponse(partUrl, init);
      if (response.status === 404) {
        if (index === 0) throw new Error(`Unable to load ${url}: HTTP 404`);
        throw new Error(`Unable to load ${url}: missing ${partUrl}`);
      }
      if (!response.ok) {
        throw new Error(`Unable to load ${partUrl}: HTTP ${response.status}`);
      }
      const bytes = listening
        ? await WineAssembly._readBody(response, transfer, true)
        : new Uint8Array(await response.arrayBuffer());
      parts.push(bytes);
      total += bytes.length;
      if (bytes.length < WineAssembly.ASSET_PART_SIZE) break;
    }

    const joined = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      joined.set(part, offset);
      offset += part.length;
    }
    return joined;
  }

  static hasRemainingAppWindow(destroyed, remainingTopLevel) {
    // A hidden startup/helper window disappearing is not a user-visible app
    // close. Pinball hides and destroys its splash before its main frame is
    // ready; stopping synchronously here prevents the guest from reaching the
    // later ShowWindow call even when no renderer window currently remains.
    if (destroyed && destroyed.visible === false) return true;
    if (!remainingTopLevel || remainingTopLevel.length === 0) return false;
    if (!destroyed || !destroyed.isDialog) return true;

    // A dialog-only application usually leaves one invisible owner behind
    // when its last visible dialog closes. Pinball does the inverse during
    // startup: its independent main frame may exist but not be shown yet.
    // Keep a hidden independent frame, but not the dialog's hidden owner.
    const ownerHwnd = destroyed.ownerHwnd >>> 0;
    return remainingTopLevel.some(w =>
      w && (w.visible || (w.hwnd >>> 0) !== ownerHwnd)
    );
  }

  constructor(processObject) {
    // Conservative page-wide scope: even pending/replaced instances taint
    // completeness until reload. A per-manager list cannot describe siblings.
    if (WineAssembly._threadSnapshotProcessSeen) WineAssembly._threadSnapshotSystemIncomplete = true;
    WineAssembly._threadSnapshotProcessSeen = true;
    // A debug tab is a live-worktree harness. Stop/Launch creates a new
    // process and must see a newly rebuilt module even when the page itself
    // was not reloaded; production keeps sharing one compiled module.
    if (typeof location !== 'undefined' &&
        new URLSearchParams(location.search).has('debug')) {
      WineAssembly._wasmModulePromise = null;
    }
    // One WineAssembly object models one Win32 process. Worker WASM instances
    // created by ThreadManager are threads of this process and share its PID
    // through the process's SharedArrayBuffer-backed memory.
    if (!processObject?.pid && WineAssembly._nextProcessId > 0xFFFFFFFF)
      throw new Error('guest process ID space exhausted');
    this.processId = processObject?.pid ?? WineAssembly._nextProcessId++;
    // A tracked CreateProcess already published this identity with hProcess.
    // Imports capture it during init, before the shell's beforeRun callback.
    this._processObject = processObject || { wine: this, exited: false, exitCode: 259 };
    this._processObject.pid = this.processId;
    // Discovery belongs to this authored guest tree, not the page/renderer or
    // a synchronization namespace. Each caller still owns its typed handles.
    this._processDirectory = processObject?.directory || new Map();
    this._processObject.directory = this._processDirectory;
    this._processDirectory.set(this.processId, this._processObject);
    this._processAliases = new Map();
    this._nextProcessAlias = 1;
    this.instance = null;
    this.memory = null;
    this.running = false;
    this.renderer = null;
    this._lastInputEvent = null;
    this.resourceJson = null;
    this.threadManager = null;
    // Slot 0's focus global lives in the guest Worker. Browser input cannot
    // synchronously call that instance, so the Worker publishes it after each
    // slice and mouse-down routing updates it immediately between slices.
    this._workerFocusHwnd = 0;
    // Keyboard arrival cuts the in-flight Worker slice through INPUT_WAKE.
    // Keep the following few slices short as well so dequeue, dispatch, paint,
    // and presentation cannot disappear inside a fresh 100k-block slice.
    this._workerInputBurstSlices = 0;
    // When _presentNow last moved pixels (see PRESENT_IDLE_DISPLAY_MS).
    this._lastPresentUploadAt = -Infinity;
    // Real-Worker block cost changes drastically between a loader, a menu and
    // gameplay. Learn a presentation-sized budget from completed slices rather
    // than forcing every phase through one app-wide block count.
    this._workerAdaptiveSteps = 0;
    this._workerAdaptiveCeiling = 0;
    // [{ name, base }], every image this process has loaded. A guest thread that
    // traps reports a raw EIP, and a raw EIP in a DLL is unreadable — the load
    // address depends on what loaded before it, so the same crash prints a
    // different number every run and matches nothing in any disassembly. With
    // this, the trap says `in_mp3.dll+0x14564`, which tools/disasm_fn.js can be
    // pointed at directly.
    this.moduleMap = [];
    this._wasmModule = null;
    this.stepsPerSlice = 100000;
    // True when the user chose the slice size (debug toolbar): Worker mode
    // then never grows past it (WORKER_SLICE_GROWTH).
    this.stepsPerSliceFixed = false;
    this.guestTickPollStride = WineAssembly.GUEST_TICK_POLL_STRIDE;
    // Browser-shell may tune cooperative scheduling when a game replaces its
    // renderer in-process. The GL bridge reports context lifetime without
    // making the generic host depend on an app name.
    this.onOpenGLContextCountChange = null;
    this.onGuestFrame = null;
    this.onRegistryValueChanged = null;
    this._perfLogicalFrame = null;
    this._perfCounterPoll = null;
    this._perfCounterPollBusy = false;
    // Most programs replace a destroyed startup window immediately. A few
    // games tear down a warning/splash before doing substantial renderer
    // initialization, so the browser launcher may opt them into a longer
    // no-window interval without weakening normal last-window teardown.
    this.windowlessGraceMs = 750;
    this.verbose = false;
    // Where the sparse VirtualAlloc arena starts handing out reservations
    // (top-down). 0 keeps the default top of user space; an app that masks
    // its heap pointers to 28 bits sets 0x10000000 (lib/apps.js
    // virtualAllocTop).
    this.virtualAllocTop = 0;
    // Some WinMM clients intentionally wait for a timeSetEvent callback while
    // they are not pumping messages. This remains opt-in per app: the normal
    // path still delivers the callback through the guest message loop.
    this.asyncMultimediaTimer = false;
    // Run timeSetEvent callbacks on a winmm timer guest thread of their own,
    // the Windows model, instead of on the application's thread (via its
    // message pump, or asyncMultimediaTimer's injection between slices). On
    // for every app: through the pump, a callback stalls whenever the app is
    // busy (Heroes II's Miles MIDI), and Threads mode never served
    // asyncMultimediaTimer at all (Jardinains' menu froze). An app opts out
    // with `mmTimerThread: false` in lib/apps.js; ?mm-thread=0 for one load.
    this.mmTimerThread = true;
    // `nullPageFaults: true` in lib/apps.js: reads and writes in the 4KB NULL
    // guard page raise an access violation into the guest's own SEH, as on
    // Win98, instead of answering 0 (set_fault_unmapped mode 4; Dark Reign).
    this.nullPageFaults = false;
    // `reservedPageFaults: true`: a touch of a MEM_RESERVE'd page that was never
    // committed runs the guest's exception filters synchronously, as Windows
    // raises an access violation there (set_fault_unmapped mode 5; Serious
    // Sam's CTStream commits stream pages from its filter). Takes precedence.
    this.reservedPageFaults = false;
    // The micro-op tier is on by default too; `uop: false` on an app, the
    // debug toolbar box or ?no-uop turns it off.
    this.uop = true;
    // The tier's aggressive stack elision is opt-in: `aggressiveStack: true`
    // on an app or ?aggressive-stack (docs/uop-tier-design.md).
    this.aggressiveStack = false;
    // Same-block self-modifying-code checkpoints (04-cache $smc_same_block) are
    // opt-in: `smcSameBlock: true` on an app or ?smc-same-block.
    this.smcSameBlock = false;
    // Worker threads follow the page (window.WINE_THREADS, on by default);
    // `threads: false` on an app keeps that app cooperative.
    this.threads = true;
    // CPUID SSE advertisement is opt-in until each app's reachable SIMD path
    // has passed an authentic run against the decoder.
    this.cpuSSE = false;
    // x87 Mode B (docs/uop-tier-design.md §49): f64-only x87, inexact by
    // design; opt-in per app (lib/apps.js `x87Double: true`).
    this.x87Double = false;
    // The µop hot gate's age and a mapped main-thread arena, per app
    // (lib/apps.js `uopGate: { age, arenaMb, strikeRegime }`, docs/uop-tier-design.md §§50–51).
    this.uopGate = null;
    // Explicit frame ends (Flip, D3D Present, SwapBuffers, a full blit to the
    // primary) are paced to at most this many per second; 0 = unpaced. A rate
    // cap, not vsync: see $present_pace. lib/browser-shell.js sets it.
    this.presentCap = 0;
    this.spinParkK = null;
    // How $present_pace spends the cap: 'smooth' (default) or 'deadline'.
    this.presentPace = 'smooth';
    // What the cap paces when the app names its game step (lib/apps.js
    // perf.logicalFrame): 'logical' (default) paces once per step; 'pump'
    // keeps the pump-bounded rule, for the A/B. ?present-at= sets it.
    this.presentAt = 'logical';
    // Arm the HUD's second, checking address (perf.logicalFrame.verifier).
    // ?perf-verify sets it; see configurePerf for what it costs.
    this.perfVerify = false;
  }

  // A Win16 app names its step (and verifier) as { seg, off }: an NE segment
  // number of its own module and an offset, kept as given here and turned
  // into a linear address by _resolvePerfAddress once the task is loaded.
  _normalizePerfLogicalFrame(perf) {
    const metric = perf && perf.logicalFrame;
    if (!metric) return null;
    const segOff = a => a && typeof a === 'object' && Number(a.seg) > 0
      ? { seg: Number(a.seg) | 0, off: Number(a.off) & 0xFFFF } : null;
    const address = segOff(metric.address) || Number(metric.address);
    if (typeof address === 'number' && (!Number.isFinite(address) || address <= 0)) return null;
    const out = {
      label: String(metric.label || 'GAME').slice(0, 12) || 'GAME',
      address: typeof address === 'number' ? address >>> 0 : address,
      verifier: 0,
    };
    const verifier = segOff(metric.verifier) || Number(metric.verifier);
    if (typeof verifier === 'object') out.verifier = verifier;
    else if (Number.isFinite(verifier) && verifier > 0) out.verifier = verifier >>> 0;
    return out;
  }

  // Linear address of a perf address: a number as is, a Win16 { seg, off }
  // through the loader's segment table, 0 if that segment is not loaded.
  _resolvePerfAddress(a) {
    if (typeof a !== 'object' || !a) return a >>> 0;
    const ex = this.instance && this.instance.exports;
    if (!ex || !ex.win16_seg_base || !(ex.is_win16 && ex.is_win16())) return 0;
    const base = ex.win16_seg_base(a.seg) >>> 0;
    return base ? (base + a.off) >>> 0 : 0;
  }

  // lib/apps.js `startupClock` (lib/startup-clock.js): the guest clock runs
  // slow until the app's startup ends. Every guest clock here is derived from
  // `now - wallStartMs` through _startupElapsed, so ticks, the audio clock and
  // thread waits all see the same dilated time.
  configureStartupClock(cfg) {
    const lib = (typeof window !== 'undefined' && window.StartupClock) || null;
    const off = /[?&]no-startup-clock(?:[=&]|$)/.test(
      (typeof location !== 'undefined' && location.search) || '');
    this._startupClock = lib && cfg && !off ? lib.createStartupClock(cfg) : null;
    if (this._startupClock && !this._startupClock.active) this._startupClock = null;
    if (!this._startupClock) return false;
    const c = this._startupClock.config;
    console.log(`[startup-clock] factor=${c.factor} maxMs=${c.maxMs} endOn=${c.endOn}`);
    const ctx = this.hostCtx;
    if (ctx) {
      ctx.startupClockEvent = (name) => {
        const sc = this._startupClock;
        if (!sc || !sc.active || name !== sc.config.endOn) return;
        const st = this._guestTickState(ctx.sharedAudio);
        const raw = this._frozen ? sc.unmap(st.batchMs) :
          (Number.isFinite(st.wallStartMs) ? this._audioSchedulerNow() - st.wallStartMs : 0);
        sc.end(raw, name);
        console.log(`[startup-clock] ended by ${name} at raw ${Math.round(raw)} ms = ` +
          `guest ${Math.round(sc.map(raw))} ms`);
      };
    }
    return true;
  }

  _startupElapsed(raw) {
    return this._startupClock ? this._startupClock.map(raw) : raw;
  }

  async configurePerf(perf) {
    this._stopPerfCounterPoll();
    this._perfLogicalFrame = this._normalizePerfLogicalFrame(perf);
    const hud = (typeof window !== 'undefined' && window.WinePerf) || null;
    if (!this._perfLogicalFrame) {
      this._releasePerfHud(hud);
      return false;
    }

    const metric = this._perfLogicalFrame;
    metric.address = this._resolvePerfAddress(metric.address);
    metric.verifier = this._resolvePerfAddress(metric.verifier);
    if (!metric.address) {
      console.warn('[perf] logical frame step is not a loaded Win16 segment; counter off');
      this._perfLogicalFrame = null;
      this._releasePerfHud(hud);
      return false;
    }
    // The verifier is a second address that should fire at the same rate: a
    // check on the RE, armed through the --count hit counters. Those switch on
    // $dbg_any for the whole session, so arming it makes the HUD measure a
    // different, much slower emulator (Disciples II's map: 16-20 presents/s
    // armed, 43-51 not). Only ?perf-verify pays that; a plain ?perf never does.
    if (!(this.perfVerify && hud && hud.enabled)) metric.verifier = 0;
    this._claimPerfHud(hud, metric);
    try {
      // The step is counted by the decoder's marker ($th_logical_frame), which
      // costs one op on that one block. The --count hit counters this used to
      // arm switch on $dbg_any, which turns off block chaining and the
      // micro-op tier for the whole session -- and this ran for every
      // StarCraft launch, HUD or not. The same marker paces the cap when one
      // is set, unless ?present-at=pump asks for the pump-bounded rule.
      const pace = (this.presentCap | 0) > 0 && this.presentAt !== 'pump' ? 1 : 0;
      await this._setLogicalFrame(metric.address, pace);
      if (metric.verifier) await this._armPerfCounter(1, metric.verifier);
    } catch (err) {
      console.warn('[perf] logical frame counter disabled:', err && err.message || err);
      this._perfLogicalFrame = null;
      this._releasePerfHud(hud);
      return false;
    }
    this._startPerfCounterPoll();
    return true;
  }

  async _armPerfCounter(slot, address) {
    slot |= 0;
    address >>>= 0;
    if (this.guestWorker) {
      await this.guestWorker.callExport('set_count', slot, address);
      return;
    }
    const ex = this.instance && this.instance.exports;
    if (ex && typeof ex.set_count === 'function') ex.set_count(slot, address);
  }

  // Hand the game step to every instance: this one, the guest Worker that owns
  // the main thread in threads mode, and every guest thread spawned later.
  async _setLogicalFrame(address, pace) {
    address >>>= 0;
    pace = pace ? 1 : 0;
    const ex = this.instance && this.instance.exports;
    if (!ex || typeof ex.set_logical_frame !== 'function') throw new Error('set_logical_frame not exported');
    ex.set_logical_frame(address, pace);
    if (this.guestWorker) await this.guestWorker.callExport('set_logical_frame', address, pace);
    if (this.threadManager && this.threadManager.setWasmGlobalAll) {
      this.threadManager.setWasmGlobalAll('set_logical_frame', address, pace);
    }
  }

  // The step counter is a per-instance global, so the total is main's plus
  // every guest thread's: NFS II enters its game step on a worker thread.
  async _readLogicalFrameCount() {
    let total;
    if (this.guestWorker) {
      total = (await this.guestWorker.callExport('get_logical_frame_count')) >>> 0;
    } else {
      const ex = this.instance && this.instance.exports;
      total = ex && typeof ex.get_logical_frame_count === 'function'
        ? ex.get_logical_frame_count() >>> 0 : 0;
    }
    if (this.threadManager && this.threadManager.readWasmExportAll) {
      for (const { value } of await this.threadManager.readWasmExportAll('get_logical_frame_count')) {
        total = (total + value) >>> 0;
      }
    }
    return total;
  }

  async _readPerfCounter(slot) {
    slot |= 0;
    if (this.guestWorker) {
      return (await this.guestWorker.callExport('get_count', slot)) >>> 0;
    }
    const ex = this.instance && this.instance.exports;
    return ex && typeof ex.get_count === 'function' ? ex.get_count(slot) >>> 0 : 0;
  }

  _startPerfCounterPoll() {
    if (typeof window === 'undefined' || this._perfCounterPoll || !this._perfLogicalFrame) return;
    const poll = async () => {
      if (this._perfCounterPollBusy || !this._perfLogicalFrame || this._stopped) return;
      const hud = window.WinePerf;
      if (!hud || !hud.logicalFrameCount) return;
      this._perfCounterPollBusy = true;
      try {
        const primary = await this._readLogicalFrameCount();
        const verifier = this._perfLogicalFrame.verifier ? await this._readPerfCounter(1) : null;
        hud.logicalFrameCount(primary, verifier);
      } catch (_) {
        this._stopPerfCounterPoll();
      } finally {
        this._perfCounterPollBusy = false;
      }
    };
    poll();
    this._perfCounterPoll = setInterval(poll, 500);
  }

  _stopPerfCounterPoll() {
    if (this._perfCounterPoll) clearInterval(this._perfCounterPoll);
    this._perfCounterPoll = null;
    this._perfCounterPollBusy = false;
    this._releasePerfHud(typeof window !== 'undefined' ? window.WinePerf : null);
  }

  // The HUD's game-step metric is page-wide, and more than one host can run on
  // a page: Moorhuhn 3 ShellExecutes a helper exe, which launches as its own
  // app with no perf entry, configures (null) and exits within milliseconds.
  // Unconditional clears from that host wiped the game's metric, so the HUD
  // dropped every count while the game's poll kept running. Only the host that
  // set the metric may clear it.
  _claimPerfHud(hud, metric) {
    if (!hud || !hud.setLogicalFrameMetric) return;
    hud._logicalFrameOwner = this;
    hud.setLogicalFrameMetric(metric);
  }

  _releasePerfHud(hud) {
    if (!hud || !hud.setLogicalFrameMetric || hud._logicalFrameOwner !== this) return;
    hud._logicalFrameOwner = null;
    hud.setLogicalFrameMetric(null);
  }

  async _offerWaveCallback(item) {
    const registration=item.registration, owner=registration && registration.owner;
    if(!this.running || !owner || (registration.retired && !owner.link?._waveOffer)) return {status:'retired'};
    if(item.midiMessage !== undefined && owner.host &&
      (owner.host!==this || owner.processId!==this.processId ||
       owner.document!==(typeof document==='undefined'?null:document))) return {status:'retired'};
    const tm=this.threadManager;
    if(owner.kind==='worker') {
      const midi = item.midiMessage !== undefined;
      const backend=owner.backend;
      if(this.guestWorker!==backend) return {status:'retired'};
      if(owner.generation!==undefined && (backend.broker?.slotGeneration?.(owner.slot) ?? 0)!==owner.generation)
        return {status:'retired'};
      const live=owner.slot===0 ? backend.link : backend.threadLinks.get(owner.slot);
      if(!owner.link) owner.link=live || null;
      if(!owner.link) return {status:'busy'};
      if(live!==owner.link || !live.worker) return {status:'retired'};
      if(midi && (live.worker!==owner.worker || live.endpointIdentity!==owner.endpointIdentity)) return {status:'retired'};
      const stream=(midi ? live.midiRegistrations : live.waveRegistrations).get(registration.handle);
      if(!stream && !live._waveOffer) return owner.stream ? {status:'retired'} : {status:'busy'};
      if(!owner.stream) {
        if(stream.callback!==registration.callback || stream.instance!==registration.instance ||
          (midi && stream.type!==registration.type)) return {status:'retired'};
        owner.stream=stream;
      }
      if(stream!==owner.stream && !live._waveOffer) return {status:'retired'};
      if(owner.slot===0 && (!this._workerLastSlice || tm?.isMainThreadSuspended?.())) return {status:'busy'};
      const thread=owner.slot===0 ? null : [...(tm?.threads?.values() || [])].find(t=>t.link===live);
      if(owner.slot!==0 && !thread) return {status:'busy'};
      if(thread && thread.state!=='active') return {status:'retired'};
      if(thread && thread.suspendCount>0) return {status:'busy'};
      if(thread && (thread.inFlight || thread.freeRunPending || thread.parkedWaitDone)) return {status:'busy'};
      const state=thread || (tm ? (tm._mainWaitState || (tm._mainWaitState={})) : {});
      const saved={waitStartedAt:state.waitStartedAt||0,waitPolls:state.waitPolls||0,lastPollAt:state.lastPollAt||0};
      const result=await live.offerWaveCallback(owner.stream,item.waveHdrGA,1000,registration.retired,item.midiMessage);
      if(midi && registration.type===1) {
        if(result.status==='accepted') this._wakeStep();
        return result;
      }
      if(result.status==='accepted') {
        if(!this.running || !live.worker || (thread && thread.state!=='active')) return {status:'retired'};
        // Only the accepted callback changes run eligibility; original WAT wait
        // stays saved until its real return continuation, never completed here.
        if(thread) {thread.waveWaitSaved=saved;thread.parkedWait=null;thread.parkedWaitDone=null;}
        else {this._waveMainWaitSaved=saved;this._workerMainParkedWait=null;}
        state.waitStartedAt=state.waitPolls=state.lastPollAt=0;
        this._wakeStep();
      }
      return result;
    }
    const ex=owner.exports;
    const thread=owner.tid ? [...(tm?.threads?.values() || [])].find(t=>t.tid===owner.tid && t.instance?.exports===ex) : null;
    if(owner.tid && (!thread || thread.state!=='active')) return {status:'retired'};
    if(!owner.tid && this.instance?.exports!==ex) return {status:'retired'};
    if(!owner.tid && tm?.isMainThreadSuspended?.()) return {status:'busy'};
    if(thread?.suspendCount>0) return {status:'busy'};
    if(!ex.get_eip() || ex.get_yield_reason()===2) return {status:'retired'};
    if(item.midiMessage !== undefined && owner.root !== undefined) {
      try { if(ex.null_diag_root()!==owner.root || !ex.null_diag_token()) return {status:'retired'}; }
      catch (_) { return {status:'retired'}; }
    }
    if(item.midiMessage !== undefined && registration.type===1) {
      return {status:ex.post_message_q(registration.callback,item.midiMessage,registration.handle,item.waveHdrGA) ? 'accepted' : 'busy'};
    }
    const saved=thread ? {waitStartedAt:thread.waitStartedAt||0,waitPolls:thread.waitPolls||0}
      : {waitStartedAt:tm?._mainWaitStartedAt||0,waitPolls:tm?._mainWaitPolls||0};
    const admitted = item.midiMessage === undefined
      ? ex.fire_wave_out_callback_bound(registration.handle,item.waveHdrGA,registration.callback,registration.instance)
      : ex.fire_midi_out_callback_bound(registration.handle,item.waveHdrGA,registration.callback,registration.instance,item.midiMessage);
    if(!admitted) return {status:'busy'};
    if(thread) {thread.waveWaitSaved=saved;thread.waitStartedAt=thread.waitPolls=0;}
    else if(tm) {this._waveMainWaitSaved=saved;tm._mainWaitStartedAt=tm._mainWaitPolls=0;}
    return {status:'accepted'};
  }

  async _pumpWaveCallbacksAtBoundary() {
    if(!this.running) return;
    if(!this.guestWorker && this._waveMainWaitSaved && !this.instance.exports.is_mm_timer_callback_active()) {
      if(this.threadManager) {
        this.threadManager._mainWaitStartedAt=this._waveMainWaitSaved.waitStartedAt;
        this.threadManager._mainWaitPolls=this._waveMainWaitSaved.waitPolls;
      }
      this._waveMainWaitSaved=null;
    }
    this.hostCtx?.pumpAudioCompletions?.();
    await this.hostCtx?.pumpWaveCallbacks?.();
  }

  _pumpMultimediaTimer() {
    const ex = this.instance && this.instance.exports;
    if (!this.asyncMultimediaTimer || !ex || !ex.fire_mm_timer) return 0;
    if (ex.get_eip && !(ex.get_eip() >>> 0)) return 0;
    return ex.fire_mm_timer() | 0;
  }

  _isMainExecutionSuspended() {
    if (!this.threadManager || !this.threadManager.isMainThreadSuspended ||
        !this.threadManager.isMainThreadSuspended()) return false;
    const ex = this.instance && this.instance.exports;
    // timeSetEvent runs on a system timer thread on Win32. The cooperative
    // backend serializes that callback through the main WASM instance, so a
    // callback such as Miles' mixer may suspend the saved application thread
    // while it services audio. Let the borrowed callback context reach its
    // matching ResumeThread; the interrupted application context remains
    // parked until the callback continuation restores it.
    return !(ex && ex.is_mm_timer_callback_active &&
      (ex.is_mm_timer_callback_active() | 0));
  }

  // The guest-main Worker's twin of the cooperative self-SuspendThread park.
  // SuspendThread(GetCurrentThread()) completes the call and leaves the private
  // yield 11 (09a0b $handle_SuspendThread): Windows would not run this thread's
  // next instruction until another thread resumed it. The cooperative loop
  // skips main while _isMainExecutionSuspended(); the Worker-main loop parks
  // the slice here instead, and once the thread manager no longer counts main
  // suspended, consumes the yield so main continues after SuspendThread (as
  // thread-manager does for a resumed worker thread). True while parked.
  async _workerMainSelfSuspendParked() {
    if (!this._workerMainSelfSuspend) return false;
    if (this._isMainExecutionSuspended()) return true;
    this._workerMainSelfSuspend = null;
    await this.guestWorker.callExport('clear_yield');
    return false;
  }

  _closeSyncHandle(handle) {
    return !!(this.threadManager && this.threadManager.closeSyncHandle &&
      this.threadManager.closeSyncHandle(handle >>> 0));
  }

  _guestTickState(sharedAudio) {
    const shared = sharedAudio || this._sharedAudio || (this._sharedAudio = {});
    if (!shared.guestTickState) {
      shared.guestTickState = { wallStartMs: null, batchMs: 0, callsInBatch: 0, lastReturnedMs: 0 };
    }
    return shared.guestTickState;
  }

  // The wall time the guest clock reads. It stands still while a guest thread
  // that may already run is still booting its Worker, and the origin slides
  // past that interval afterwards. On Windows a resumed thread runs within a
  // quantum; here booting it costs hundreds of ms, and a creator that times
  // the new thread saw all of it. NFS II SE starts a multimedia-timer tick
  // thread, gives it 10000/rate ms to tick, and otherwise tears it down and
  // spins forever on a tick counter nothing advances.
  _guestClockNow(st) {
    if (this._browserSnapshotOwner?.clockHeldAt != null) return this._browserSnapshotOwner.clockHeldAt;
    // The publication interval still runs while the slice pump is hidden.
    // Sample the pause boundary until resume slides the origin past it.
    const now = this._hiddenPaused ? this._hiddenPausedAt : this._audioSchedulerNow();
    const tm = this.threadManager;
    if (tm && tm.hasBootingRunnableThread && tm.hasBootingRunnableThread()) {
      if (!Number.isFinite(st.bootHoldAt)) st.bootHoldAt = now;
      return st.bootHoldAt;
    }
    if (Number.isFinite(st.bootHoldAt)) {
      if (Number.isFinite(st.wallStartMs)) st.wallStartMs += Math.max(0, now - st.bootHoldAt);
      st.bootHoldAt = null;
    }
    return now;
  }

  _beginGuestTickBatch(sharedAudio) {
    const st = this._guestTickState(sharedAudio);
    // Frozen mode charges guest time per executed step instead of reading the
    // wall — see the frozen-mode block above `class WineAssembly`.
    if (this._frozen) { st.callsInBatch = 0; return; }
    const now = this._guestClockNow(st);
    if (!Number.isFinite(st.wallStartMs)) st.wallStartMs = now;
    const elapsed = Math.max(0, Math.floor(this._startupElapsed(now - st.wallStartMs)));
    st.batchMs = Math.max(Number.isFinite(st.batchMs) ? st.batchMs : 0, elapsed) & 0x7FFFFFFF;
    st.callsInBatch = 0;
  }

  _guestTickMs(sharedAudio) {
    const st = this._guestTickState(sharedAudio);
    if (this._browserSnapshotOwner?.clockHeldAt != null)
      return Math.max(st.batchMs || 0, st.lastReturnedMs || 0) & 0x7FFFFFFF;
    if (this._frozen) {
      // Whatever the executed steps have charged, and not one millisecond
      // more: a guest polling GetTickCount inside one frozen step must see a
      // clock that is standing still, or a spin-until-the-time-changes loop
      // would burn the step's whole quantum on a clock the agent did not move.
      const batchMs = Number.isFinite(st.batchMs) ? st.batchMs : 0;
      const last = Number.isFinite(st.lastReturnedMs) ? st.lastReturnedMs : 0;
      const tick = Math.max(batchMs, last) & 0x7FFFFFFF;
      st.batchMs = tick;
      st.lastReturnedMs = tick;
      st.callsInBatch = (Number.isFinite(st.callsInBatch) ? st.callsInBatch : 0) + 1;
      return tick;
    }
    const calls = (Number.isFinite(st.callsInBatch) ? st.callsInBatch : 0) + 1;
    st.callsInBatch = calls;
    const stride = Math.max(1, this.guestTickPollStride | 0);
    let elapsed = Number.isFinite(st.batchMs) ? st.batchMs : 0;
    if ((calls % stride) === 0) {
      const now = this._guestClockNow(st);
      if (!Number.isFinite(st.wallStartMs)) st.wallStartMs = now;
      elapsed = Math.max(0, Math.floor(this._startupElapsed(now - st.wallStartMs)));
    }
    const batchMs = Math.max(Number.isFinite(st.batchMs) ? st.batchMs : 0, elapsed);
    const last = Number.isFinite(st.lastReturnedMs) ? st.lastReturnedMs : 0;
    const tick = Math.max(batchMs, last) & 0x7FFFFFFF;
    st.batchMs = tick;
    st.lastReturnedMs = tick;
    const tm = this.threadManager;
    if (tm && tm.deadlineClock) return Math.floor(tm._waitNow()) & 0x7FFFFFFF;
    return tick;
  }

  _advanceGuestTickMs(ms, sharedAudio) {
    const requested = Number(ms);
    const delta = Number.isFinite(requested)
      ? Math.min(0x7FFFFFFF, Math.max(0, Math.floor(requested))) : 0;
    if (!delta) return;
    const st = this._guestTickState(sharedAudio);
    const current = Math.max(Number.isFinite(st.batchMs) ? st.batchMs : 0,
      Number.isFinite(st.lastReturnedMs) ? st.lastReturnedMs : 0);
    const advanced = (current + delta) % 0x80000000;
    st.batchMs = advanced;
    st.lastReturnedMs = advanced;
  }

  _guestAudioClockMs(sharedAudio) {
    const tm = this.threadManager;
    if (tm && tm.deadlineClock) return tm._waitNow();
    return this._guestAudioClockRawMs(sharedAudio);
  }

  // Wall time since the guest clock's origin, unstepped (fractional ms), and
  // never behind what the stepped clock already handed out.
  _guestContinuousMs(sharedAudio) {
    const st = this._guestTickState(sharedAudio);
    const base = Math.max(Number.isFinite(st.batchMs) ? st.batchMs : 0,
      Number.isFinite(st.lastReturnedMs) ? st.lastReturnedMs : 0);
    if (this._frozen || !Number.isFinite(st.wallStartMs)) return base;
    return Math.max(base, this._startupElapsed(this._guestClockNow(st) - st.wallStartMs));
  }

  // The real (host-advanced) guest clock, never held back by the deadline clock.
  _guestAudioClockRawMs(sharedAudio) {
    const st = this._guestTickState(sharedAudio);
    return Number.isFinite(st.batchMs) ? st.batchMs : 0;
  }

  readString(ptr) {
    const bytes = new Uint8Array(this.memory.buffer);
    let str = '';
    for (let i = ptr; bytes[i] !== 0 && i < ptr + 1024; i++) {
      str += String.fromCharCode(bytes[i]);
    }
    return str;
  }

  // The mounted view of a guest path: whatever the launch already put in the
  // VFS, matched by full path, by c:\-rooted path, and finally by basename,
  // because a guest names a file however its own code spelled it.
  _vfsLookup(name, instanceVfs) {
    const baseName = String(name).replace(/^.*[\\\/]/, '');
    const lowerName = String(name).toLowerCase().replace(/\//g, '\\');
    const lowerBase = baseName.toLowerCase();
    const vfs = instanceVfs || (this._helpCtx && this._helpCtx.vfs);
    if (!vfs || !vfs.files) return null;
    const candidates = [
      lowerName,
      'c:\\' + lowerName.replace(/^\\+/, ''),
      'c:\\' + lowerBase,
    ];
    // A streamed entry's `data` getter throws until it is materialized.
    const resident = entry => { try { return entry && entry.data; } catch (_) { return null; } };
    for (const p of candidates) {
      const data = resident(vfs.files.get(p));
      if (data) return data;
    }
    for (const [p, entry] of vfs.files) {
      if (String(p).split('\\').pop() !== lowerBase) continue;
      const data = resident(entry);
      if (data) return data;
    }
    return null;
  }

  // Fetch a file the launch did not mount, off the main thread, and mount it
  // so every later read is a plain VFS hit. Both outcomes are remembered:
  // an app that probes the same missing name in a loop costs one request, not
  // one per probe, and a 404 is remembered as a 404.
  // The async read behind ctx.readFileAsync (MCI open, wallpaper). A streamed
  // (lazy) entry has no `data` until it is materialized, so _vfsLookup misses
  // it and _fetchMissingFile would fetch exeDir + basename -- the wrong URL
  // for c:\game\sounds\crowd\crowd.wav. Resolve the guest path in this
  // instance's VFS first and materialize what is mounted there; only a file
  // nobody mounted falls back to the by-name fetch.
  _readFileAsync(name, instanceVfs) {
    const vfs = instanceVfs || (this._helpCtx && this._helpCtx.vfs);
    if (vfs && vfs.files && typeof vfs._resolvePath === 'function' &&
        typeof vfs.materialize === 'function') {
      let resolved = '';
      try { resolved = vfs._resolvePath(name); } catch (_) {}
      if (resolved && vfs.files.has(resolved)) {
        return Promise.resolve(vfs.materialize(resolved)).catch(() => null);
      }
    }
    const have = this._vfsLookup(name, vfs);
    if (have) return Promise.resolve(have);
    return this._fetchMissingFile(name, vfs);
  }

  _fetchMissingFile(name, instanceVfs) {
    const baseName = String(name).replace(/^.*[\\\/]/, '');
    if (!this._missingFetches) this._missingFetches = new Map();
    const exeDir = this._exeUrl ? this._exeUrl.replace(/[^\/\\]*$/, '') : '';
    const url = exeDir ? exeDir + baseName : 'binaries/' + baseName;
    const pending = this._missingFetches.get(url);
    if (pending) return pending;
    const p = WineAssembly.fetchAssetBytes(url)
      .then(data => {
        const vfs = instanceVfs || (this._helpCtx && this._helpCtx.vfs);
        if (vfs && vfs.files) {
          vfs.files.set('c:\\' + baseName.toLowerCase(), { data, attrs: 0x20 });
        }
        return data;
      })
      .catch(() => null);
    this._missingFetches.set(url, p);
    return p;
  }

  // Per-app thread-exit fixups (Winamp's visualizer bookkeeping) live in
  // lib/app-profiles.js, so the CLI harness runs the same ones.
  _onThreadExit(info) {
    if (this._winexecReadiness) this._winexecReadiness.retire((info.tid | 0) + 1);
    const profiles = (typeof window !== 'undefined' && window.appProfiles) || null;
    if (!profiles || !this.instance || !this.memory) return;
    profiles.onThreadExit(
      this._exeName, info, this.instance.exports, this.memory.buffer);
  }

  // The guest has reached an audio API for the first time. Everything below
  // keys off this: until it happens there is no AudioContext, because a
  // running AudioContext keeps the audio hardware powered whether or not a
  // single sample is ever played, and most apps never play one. Notepad used
  // to open one at launch and hold it 'running' for the whole session.
  markAudioRequested() {
    this._audioRequested = true;
    this._startAudioIdleWatch();
  }

  // Resume a context we suspended for silence. Called from the one place that
  // knows sound is imminent (host-audio's _markWaveOutHot), which is reached
  // on open and on every buffer submit — so the first effect of an app that
  // has been quiet is not swallowed, it just costs a resume.
  wakeAudio() {
    this._audioIdleSince = 0;
    const ac = this._audioCtx;
    if (ac && ac.state === 'suspended') {
      // Same stale-backlog problem the gesture unlock has: whatever was
      // scheduled before the idle watcher suspended is still queued against a
      // clock that stopped, and would be paid out ahead of the sound that
      // just woke us. See _resyncAfterResume in lib/host-audio.js.
      const voices = this.hostCtx && this.hostCtx._voices;
      if (voices && typeof voices._watchSnapshotResume === 'function') voices._watchSnapshotResume(ac);
      const resync = () => {
        if (this._audioCtx !== ac) return;
        const voices = this.hostCtx && this.hostCtx._voices;
        if (voices && typeof voices._resyncAfterResume === 'function') {
          try { voices._resyncAfterResume(ac); } catch (_) {}
        }
      };
      try {
        const resumed = ac.resume();
        if (resumed && typeof resumed.then === 'function') resumed.then(resync, () => {});
        else resync();
      } catch (_) {}
    }
  }

  _startAudioIdleWatch() {
    if (this._audioIdleTimer || typeof setInterval !== 'function') return;
    this._audioIdleTimer = setInterval(() => {
      const ac = this._audioCtx;
      if (!ac || ac.state !== 'running') { this._audioIdleSince = 0; return; }
      if (this._audioNeedsContext()) { this._audioIdleSince = 0; return; }
      const now = this._audioSchedulerNow();
      if (!this._audioIdleSince) { this._audioIdleSince = now; return; }
      if (now - this._audioIdleSince < WineAssembly.AUDIO_IDLE_SUSPEND_MS) return;
      this._audioIdleSince = 0;
      // Suspended, never closed: a closed context cannot be reopened, and
      // wakeAudio() has to be able to bring this one back for the next sound.
      try { ac.suspend(); } catch (_) {}
    }, 2000);
  }

  _stopAudioIdleWatch() {
    if (this._audioIdleTimer) {
      clearInterval(this._audioIdleTimer);
      this._audioIdleTimer = 0;
    }
    this._audioIdleSince = 0;
  }

  primeAudio() {
    // Launch calls this unconditionally, and so does every touch (the iOS
    // gesture unlock). Both are the right moment to *unlock* audio and the
    // wrong moment to *create* it: a gesture is only worth spending on an app
    // that has asked for sound. Once one has, the next gesture primes it —
    // which is the pattern iOS actually needs, since the app's own first
    // waveOut is rarely inside a gesture.
    if (!this._audioCtx && !this._audioRequested) return null;
    const AC = (typeof AudioContext !== 'undefined') ? AudioContext :
               (typeof webkitAudioContext !== 'undefined') ? webkitAudioContext : null;
    if (!AC) return null;
    claimAudioSession();
    if (this._audioCtx && this._audioCtx.state === 'closed') this._audioCtx = null;
    if (!this._audioCtx) {
      try { this._audioCtx = new AC({ sampleRate: 44100 }); }
      catch (_) {
        try { this._audioCtx = new AC(); } catch (_) { this._audioCtx = null; }
      }
    }
    if (this._audioCtx && this._audioCtx.state === 'suspended') {
      try { this._audioCtx.resume(); } catch (_) {}
    }
    return this._audioCtx;
  }

  getImports(options) {
    const self = this;
    const opts = options || {};
    const sharedAudio = opts.sharedAudio || self._sharedAudio || (self._sharedAudio = {});
    const sharedMixer = opts.sharedMixer || self._sharedMixer || null;
    self._guestTickState(sharedAudio);
    const ctx = {
      getMemory: () => self.memory.buffer,
      // Capture this process incarnation, not running/_stopped: imports exist
      // before run(), and reinitializing this host creates a new process object.
      // Detached thread contexts and retained publications share its exit edge.
      windowLookupLifetime: self._processObject,
      cmosRtc: opts.cmosRtc,
      pitTimer: opts.pitTimer,
      pitNowMs: opts.pitNowMs,
      calendarClock: opts.calendarClock,
      d3dCommands: opts.d3dCommands,
      glideBridge: opts.glideBridge,
      // The GPU-stream executors: each API's own query or ?null-gpu, as
      // index.html resolved them into window.WineD3D, else the ?debug
      // toolbar's shared GPU select; unset falls through to the query and
      // then a default inside host-imports.js. In Threads mode these bridges
      // live on the page too (the guest Worker's kicks come here).
      d3d9GpsBackend: self.d3d9Backend || (typeof window !== 'undefined' && window.WineD3D &&
        (window.WineD3D.d3d9Gps || window.WineD3D.renderer)) || null,
      glideBackend: self.d3d9Backend || (typeof window !== 'undefined' && window.WineD3D &&
        (window.WineD3D.glideGps || window.WineD3D.renderer)) || null,
      glGpsBackend: (typeof window !== 'undefined' && window.WineD3D && window.WineD3D.glGps) || null,
      d3dimBackend: (typeof window !== 'undefined' && window.WineD3D && window.WineD3D.d3dimGps) || null,
      d3d9Programmable: self.d3d9Programmable === true,
      // Software-executor quality: the page's ?sw-quality= / toolbar select
      // (window.WineD3D.softwareQuality), else the app's lib/apps.js default.
      softwareQuality: (typeof window !== 'undefined' && window.WineD3D && window.WineD3D.softwareQuality)
        || self.softwareQuality || null,
      // `wallClock` in lib/apps.js: the calendar (GetLocalTime and friends)
      // is moved back a whole number of days onto that date, for demos that
      // refuse to run after an expiry date. Only the date moves: the time of
      // day stays real, because games seed rand() from time() and two players
      // pinned to one instant draw the same network id and drop each other's
      // packets as their own (Atomic Bomberman).
      wallNowMs: Number.isFinite(self.wallClockMs)
        ? (shift => () => Date.now() - shift)(
          Math.floor((Date.now() - self.wallClockMs) / 86400000) * 86400000)
        : undefined,
      createRenderEndpoint: options => self._createRenderWorkerEndpoint(options),
      get sharedRenderWorkerEnabled() { return !!self.guestWorker; },
      get writerObservation() { return self._d3dimWriterObservation || null; },
      get d3dimPublicationJoin() { return self._d3dimPublicationJoin?.synchronous || self._d3dimPublicationJoin || null; },
      apiTable: self.apiTable,
      get renderer() { return self.renderer; },
      get resourceJson() { return self.resourceJson; },
      get dllResources() { return self.dllResources; },
      get instance() {
        if (typeof opts.instance === 'function') return opts.instance();
        return opts.instance || self.instance || null;
      },
      get exports() {
        if (typeof opts.exports === 'function') return opts.exports();
        if (opts.exports) return opts.exports;
        const instance = this.instance;
        return instance ? instance.exports : null;
      },
      get processId() { return self.processId; },
      // CloseHandle is shared by VFS files and process synchronization
      // objects. The CLI installs this scheduler callback explicitly; keep the
      // browser context on the same path so short-lived Storm events release
      // their fixed-table slots instead of leaking until creation fails.
      closeSyncHandle: handle => self._closeSyncHandle(handle),
      isEventHandle: handle => !!(self.threadManager && self.threadManager.isEventHandle(handle)),
      signalSyncHandle: handle => self.threadManager
        ? self.threadManager.setEvent(handle >>> 0) : 0,
      resetSyncHandle: handle => self.threadManager
        ? self.threadManager.resetEvent(handle >>> 0) : 0,
      traceHost: opts.traceHost || (typeof window !== 'undefined' ? window.__waTraceHostNames : null),
      // Trace categories (the browser twin of test/run.js's --trace-dx etc).
      // lib/host-imports.js reads ctx.trace, so setting window.__waTraceCategories
      // before launch turns the same [dx]/[gdi]/[ctrl] logs on in the page —
      // the only way to see which surface the browser actually uploads.
      trace: opts.trace || (typeof window !== 'undefined' ? window.__waTraceCategories : null),
      threadId: opts.threadId | 0,
      vfs: opts.vfs || null,
      // The virtual LAN segment this page is joined to, or null when it is
      // alone in its own room. A worker thread is part of the same process,
      // so it is handed the same wire rather than opening one of its own.
      // A getter, because a wire can be joined after this context exists and
      // after guest threads have been spawned off it (see joinVlan).
      get vlanWire() { return opts.vlanWire || self.vlanWire || null; },
      // Answered by net_link_open when the guest first asks for the room. A
      // getter, not a copy: the shell installs it on the WineAssembly after
      // this context is built, and a wire may be joined later still.
      get openLanLink() { return self.openLanLink || null; },
      get availableDllFiles() { return opts.availableDllFiles || self._availableDllFiles || null; },
      // Live guest thread count, for HKEY_DYN_DATA\PerfStats KERNEL\Threads.
      get threadManager() { return self.threadManager; },
      sharedGdi: opts.sharedGdi || null,
      sharedAudio,
      sharedMixer,
      diKeyboardBuffers: opts.diKeyboardBuffers,
      callbackHost: self,
      get callbackDocument() { return typeof document==='undefined' ? null : document; },
      get waveCallbackOwner() {
        const backend=self.guestWorker;
        if(backend) {
          const slot=backend.audioRpcSlot;
          // generation: RPC slots are reused after retirement (issue #43);
          // a callback owned by the slot's old occupant must never reach the new one.
          return Number.isInteger(slot) ? {kind:'worker',backend,slot,link:null,
            generation:backend.broker?.slotGeneration?.(slot) ?? 0} : null;
        }
        return this.exports ? {kind:'cooperative',exports:this.exports,tid:opts.threadId|0} : null;
      },
      offerWaveCallback:item=>self._offerWaveCallback(item),
      offerMidiCallback:item=>self._offerWaveCallback({
        registration: { handle:item.handle, callback:item.registration.callback,
          instance:item.registration.instance, type:item.registration.type, owner:item.registration.routingOwner },
        waveHdrGA:item.header, midiMessage:item.message,
      }),
      wakeWaveCallback:()=>self._wakeStep(),
      audioClockMs: () => self._guestAudioClockMs(sharedAudio),
      // How far the global deadline clock trails real time (0 when off).
      deadlineLagMs: () => {
        const tm = self.threadManager;
        return tm && tm.deadlineClock ? tm.deadlineLagMs() : 0;
      },
      // Frozen session recorder (docs/design-frozen-recording.md): host-audio
      // asks for a tap on every PCM submit and gets null unless one is armed,
      // so an unrecorded session pays one property read per buffer. The pump
      // is how a looping DirectSound ring nobody touched still gets its swept
      // window emitted once per captured frame.
      audioTap: () => (frozenRecorder.active ? frozenRecorder : null),
      registerAudioTapPump: fn => frozenRecorder.registerPump(fn),
      onOpenGLContextCountChange: count => {
        if (typeof self.onOpenGLContextCountChange === 'function') {
          self.onOpenGLContextCountChange(count | 0);
        }
      },
      onGuestFrame: frame => {
        if (typeof self.onGuestFrame === 'function') self.onGuestFrame(frame);
      },
      onRegistryValueChanged: change => {
        if (typeof self.onRegistryValueChanged === 'function') {
          self.onRegistryValueChanged(change);
        }
      },
      onAudioCaptureError: (message) => {
        self._lastAudioCaptureError = String(message || 'microphone unavailable');
        if (typeof document !== 'undefined') {
          const status = document.getElementById('status');
          if (status) status.textContent = 'Microphone unavailable: ' + self._lastAudioCaptureError;
        }
      },
      get _audioCtx() { return self._audioCtx; },
      set _audioCtx(v) { self._audioCtx = v; },
      // The two seams that make the AudioContext lazy. host-audio owns the
      // context; the host owns the policy about when one should exist.
      markAudioRequested: () => self.markAudioRequested(),
      wakeAudio: () => self.wakeAudio(),
      // A 16-bit LoadLibrary for a module nothing imports statically: the
      // Entertainment Pack's WEPUTIL, or the per-level DLL Stones ships one of
      // per screen. WAT has already given the name a module id and wants the
      // bytes in that id's staging slot before it returns, and the page cannot
      // fetch anything synchronously — so the app's registry entry names these
      // and loadExe has them in hand before the guest runs.
      win16StageModule: (name, id) => self._stageWin16Module(name, id),
      readFile: (name) => self._vfsLookup(name, ctx.vfs),
      // A miss is a file the app's registry entry never listed, so the page
      // never mounted it. It used to be read with a *synchronous*
      // XMLHttpRequest, which froze the tab for a whole network round trip
      // and was invisible to the perf HUD's phase marks. Nothing that reads
      // through here needs the bytes in the same turn: the two callers are a
      // wallpaper set and an MCI open, and MCI is allowed to still be
      // spinning a device up when open returns. So the miss now starts an
      // async fetch and the caller applies the bytes when they land.
      readFileAsync: (name) => self._readFileAsync(name, ctx.vfs),
      onTopLevelWindowDestroyed: (hwnd, destroyed) => {
        if (!self._multiApp || !self.renderer || !self._hwndBase) return;
        const lo = self._hwndBase;
        const hi = lo + 0x10000;
        if (hwnd < lo || hwnd >= hi) return;
        const remainingTopLevel = Object.values(self.renderer.windows).filter(w =>
          w && !w.isChild && w.hwnd >= lo && w.hwnd < hi
        );
        const stillHasTopLevel = WineAssembly.hasRemainingAppWindow(
          destroyed, remainingTopLevel
        );
        // "No windows left" is a guess that the app is finished, not proof:
        // a Win32 app ends when its message loop ends, not when its window
        // count reaches zero. Funtris opens on a modal splash and only builds
        // its game window once that is dismissed, so stopping the instant the
        // splash closed killed it in between. Give the guest a short grace
        // period to put another top-level window up; _checkLastWindowStop
        // finishes the teardown if it does not.
        if (!stillHasTopLevel) {
          const graceMs = Number.isFinite(self.windowlessGraceMs)
            ? Math.max(0, self.windowlessGraceMs)
            : 750;
          self._lastWindowStopAt = Date.now() + graceMs;
        } else self._lastWindowStopAt = 0;
      },
      onExit: (code) => {
        self.stop();
      },
    };
    if (!opts.detached) {
      self._helpCtx = ctx;
      self.hostCtx = ctx;
      // A LoadLibraryA raised inside a nested synchronous send (Diablo's
      // Select Connection dialog loads its *.snp from WM_INITDIALOG) cannot
      // come back to the step loop, so finish it in place when the bytes are
      // resident. Only for a guest running on this thread: with the guest's
      // main thread in a Worker, the instance answering is not this one.
      ctx.serviceLoadLibrary = () => {
        if (self.guestWorker || !self.instance) return false;
        const onLoadLibraryYield = ex => ProcessBoot.serviceLoadLibraryYieldSync({
          exports: ex, memoryBuffer: self.memory.buffer, resourceHost: self, log: console.log,
          advanceGuestTime: ms => self._advanceGuestTickMs(ms, ctx.sharedAudio), onLoadLibraryYield,
          findDllSync: (fileName, fullName) => self._findDllBytesSync(fileName, fullName),
        });
        return onLoadLibraryYield(self.instance.exports);
      };
    }
    if (!opts.detached && self._browserSnapshotOwner) self._browserSnapshotOwner.prepareHost(ctx);
    const base = createHostImports(ctx);
    if (!opts.detached && self._browserSnapshotOwner) self._browserSnapshotOwner.bindHost(ctx, base);
    // One per getImports() call: a Threads launch makes two import scopes.
    (self._importMemoryReleases || (self._importMemoryReleases = [])).push(base.releaseMemoryCaches);
    ctx.sharedGdi = base.gdi;
    const h = base.host;

    // --- DirectDraw presentation: driven by the guest, paced by the display ---
    //
    // Presenting used to be a poll -- one run slice in sixteen called
    // presentBestDxOffscreen(), which then threw the blit away unless a
    // signature of the surface had changed. That signature samples four bytes
    // per row, so on a 640x480 primary it looks at 1920 of 307200 pixels: a
    // small moving sprite (DX-Ball's ball) usually changes none of them and the
    // frame is discarded, and *which* frames survive depends on where the
    // sprite happens to be. That reads as irregular lag rather than as a low
    // frame rate, and no amount of polling faster fixes it.
    //
    // The guest already says when it has finished a frame, so listen instead of
    // guessing. dx_trace kinds, from src/09a8-handlers-directx.wat:
    //   1 = Lock   2 = Unlock   5 = present   6 = Flip
    // Wrapping it here (the way test/run.js does) keeps this whole change out
    // of lib/host-imports.js: presentBestDxOffscreen(true) already bypasses the
    // signature compare, so nothing inside it needs to change.
    const dxLockDepth = new Map();
    const rawDxTrace = h.dx_trace;
    h.dx_trace = (kind, slot, a1, a2, a3) => {
      if (kind === 1) {
        dxLockDepth.set(slot, (dxLockDepth.get(slot) || 0) + 1);
      } else if (kind === 2) {
        const left = (dxLockDepth.get(slot) || 0) - 1;
        if (left > 0) dxLockDepth.set(slot, left); else dxLockDepth.delete(slot);
        self._dxDirty = true;   // a released write is a finished write
      } else if (kind === 5 || kind === 6) {
        self._dxDirty = true;
        // Worker mode presents only at a step's end. A frame finished by a
        // free-running guest thread while the main step is parked (GetMessage,
        // spin or Sleep park) would otherwise wait out the park, up to
        // MAX_PARK_SLEEP_MS. An early step just re-yields; frames are rare.
        if (self.guestWorker && self._stepTimeoutId) self._wakeStep();
        if (typeof self.onGuestFrame === 'function') {
          self.onGuestFrame({ kind: 'directdraw' });
        }
      }
      return rawDxTrace ? rawDxTrace(kind, slot, a1, a2, a3) : undefined;
    };
    // The GDI half of the wake above. A guest thread drawing through GDI
    // (Blobby's SDL game thread) uploads its frame while the main thread is
    // parked in GetMessage; left parked, measured on ascii.dev, that frame
    // reached the screen at 35-38/s against 53-58 cooperative.
    const rawSurfaceUpload = h.gdi_surface_upload;
    if (rawSurfaceUpload) {
      h.gdi_surface_upload = (...args) => {
        const r = rawSurfaceUpload(...args);
        if (self.guestWorker && self._stepTimeoutId) self._wakeStep();
        return r;
      };
    }

    // Run slices are macrotasks and there are far more of them than there are
    // display frames, so a dirty flag alone would upload the surface hundreds
    // of times a second to show sixty. This counter ticks once per repaint
    // opportunity and caps presentation at one canvas upload per frame; using
    // rAF rather than a timer also means it stops while the tab is hidden.
    //
    // It has to stop when the app does. This loop closes over `self`, so as
    // long as it is scheduled the browser holds the whole WineHost alive --
    // and a WineHost owns a 512MB shared WebAssembly.Memory (8192 pages,
    // initial == maximum, so committed at instantiate). Left
    // running, every launch in a session leaked half a gigabyte that nothing
    // could ever collect: measured 3 launch/close cycles = 1536MB still
    // alive, with runningApps empty and the desktop looking perfectly
    // healthy. A phone does not have three of those, so the second or third
    // app a visitor opened failed with "Out of memory" -- which is what
    // "sometimes it closes properly, sometimes it doesn't" actually was.
    // It used to be a bare rAF chain ticking that counter. Two problems with
    // that: it ran for the app's whole life even for a GDI-only program that
    // never creates a DirectDraw surface, and every scheduled frame held the
    // whole WineHost — and its 512MB shared memory — alive (see above; that
    // was the "second app fails with Out of memory" bug).
    //
    // Derive the frame number from the clock instead. It answers the same
    // question ("has a display frame's worth of time passed since the last
    // upload?") with no chain to leak and nothing to tick when the app is not
    // presenting. The hidden-tab check keeps the property the rAF gave for
    // free: a backgrounded tab uploads nothing.
    self._dxFrameSeqNow = () => {
      if (typeof document !== 'undefined' && document.hidden) return null;
      const now = (typeof performance !== 'undefined' && performance.now)
        ? performance.now() : Date.now();
      return Math.floor(now / 16.7);
    };

    // Returns 1 when it uploaded a surface to the canvas, 0 otherwise.
    //
    // `paced` means the caller is already running once per display frame
    // (the requestAnimationFrame present in _presentNow, or a frozen/stop
    // flush that must show the newest frame whatever the clock says), so the
    // wall-clock frame bucket below is skipped. It has to be: rAF callbacks
    // arrive every ~16.67ms and the bucket is 16.7ms wide, so two consecutive
    // display frames can land in the same bucket and the second one would
    // silently skip its upload -- a dropped frame manufactured by the throttle.
    self._presentDxIfDirty = (paced) => {
      // Under Worker dx_trace filtering (guest-rpc dxTraceLocal) Unlocks and
      // lock depth arrive through shared memory instead of dx_trace.
      const broker = self.guestWorker && self.guestWorker.broker;
      const dxShared = broker && broker.dxState ? broker.dxState() : null;
      if (dxShared && dxShared.dirty !== self._dxSharedDirtySeen) {
        self._dxSharedDirtySeen = dxShared.dirty;
        self._dxDirty = true;
      }
      if (!self._dxDirty) return 0;
      const gdi = self.hostCtx && self.hostCtx.sharedGdi;
      if (!gdi || !gdi.presentBestDxOffscreen) return 0;
      // One upload per display frame. A null sequence means "do not present
      // at all" (hidden tab); on a non-DOM host with no clock at all the
      // counter is undefined and every dirty slice presents, which is the old
      // unthrottled behaviour rather than none. Only the unpaced path (a host
      // with no requestAnimationFrame) still needs this.
      const frameSeq = (!paced && self._dxFrameSeqNow) ? self._dxFrameSeqNow() : undefined;
      if (frameSeq === null) return 0;
      if (frameSeq !== undefined) {
        if (frameSeq === self._dxPresentedSeq) return 0;
        self._dxPresentedSeq = frameSeq;
      }
      // Don't upload a surface the guest is part-way through writing. Every
      // Lock measured so far is released inside its own frame (Heroes II
      // gameplay: 140 Locks, 140 Unlocks), and the Unlock re-marks dirty, so
      // waiting costs one frame at most. A lock still held several frames
      // later is a retained pointer into what the guest believes is video
      // memory -- present it anyway, which is what real DirectDraw does.
      if (dxLockDepth.size || (dxShared && dxShared.locks > 0)) {
        self._dxLockHeld = (self._dxLockHeld || 0) + 1;
        if (self._dxLockHeld < 3) {
          // Still dirty; the paced presenter re-arms for the next frame on
          // this flag rather than on _dxDirty alone, which can stay set for
          // good on a host with no DirectDraw surfaces to present.
          self._dxLockDeferred = true;
          return 0;
        }
      } else {
        self._dxLockHeld = 0;
      }
      self._dxDirty = false;
      return gdi.presentBestDxOffscreen(true, {
        source: 'WineAssembly._presentDxIfDirty',
        localLocks: dxLockDepth.size,
        sharedLocks: dxShared ? dxShared.locks : null,
        heldChecks: self._dxLockHeld || 0,
        frozenSteps: Number.isSafeInteger(self._frozenSteps) ? self._frozenSteps : null,
      }) ? 1 : 0;
    };

    const traceApiNames = (typeof window !== 'undefined' && window.__waTraceApiNames)
      ? window.__waTraceApiNames
      : null;
    let lastTraceApi = false;
    let pendingTraceComApiId = -1;

    // --- Browser-specific overrides ---
    // `stack` is present when a guest Worker forwarded the call (lib/guest-rpc.js
    // createWorkerImports): [esp, return address, arg0..arg7] read on that
    // thread at call time. This page's instance runs no guest code then.
    h.log = (ptr, len, ...stack) => {
      let text = '';
      if (self.verbose || (traceApiNames && traceApiNames.size)) {
        const view = new Uint8Array(self.memory.buffer, ptr, Math.min(len, 256));
        text = new TextDecoder().decode(new Uint8Array(view));
      }
      lastTraceApi = false;
      if (traceApiNames && traceApiNames.size) {
        let apiName = text.replace(/\0.*$/, '');
        if (pendingTraceComApiId >= 0) {
          const resolved = self.apiTable && self.apiTable[pendingTraceComApiId];
          if (resolved && resolved.name) apiName = resolved.name;
          pendingTraceComApiId = -1;
        }
        if (traceApiNames.has(apiName)) {
          lastTraceApi = true;
          let suffix = '';
          const ex = self.instance && self.instance.exports;
          const entry = self.apiTable && self.apiTable.find(item => item.name === apiName);
          if (ex && ex.get_esp && ex.guest_read32 && entry) {
            const raw = [];
            const fromWorker = stack.length >= 10;
            const esp = fromWorker ? stack[0] >>> 0 : ex.get_esp() >>> 0;
            for (let i = 0; i < Math.min(entry.nargs || 0, 8); i++) {
              raw.push(fromWorker ? stack[2 + i] >>> 0
                : ex.guest_read32((esp + 4 + i * 4) >>> 0) >>> 0);
            }
            // The word at ESP on entry to a stdcall thunk is the return
            // address, i.e. the instruction after the call. "Which of the 117
            // callers was this one" is the question every API trace ends at,
            // and the answer is already on the guest stack.
            const ret = fromWorker ? stack[1] >>> 0 : ex.guest_read32(esp) >>> 0;
            suffix = `(${raw.map(v => `0x${v.toString(16).padStart(8, '0')}`).join(', ')})`
              + ` ret=0x${ret.toString(16).padStart(8, '0')}`;
            // Browser acceptance tests occasionally need to distinguish two
            // calls whose raw pointers are different but opaque. Keep the
            // normal lightweight trace unchanged; the opt-in detail flag
            // decodes only API-table arguments explicitly typed as LPCSTR.
            if (typeof window !== 'undefined' && window.__waTraceApiDetails &&
                ex.guest_read8 && Array.isArray(entry.args)) {
              const details = [];
              for (let i = 0; i < entry.args.length && i < raw.length; i++) {
                if (entry.args[i] && entry.args[i].type === 'LPCSTR' && raw[i]) {
                  let value = '';
                  for (let j = 0; j < 256; j++) {
                    const ch = ex.guest_read8((raw[i] + j) >>> 0) & 0xFF;
                    if (!ch) break;
                    value += String.fromCharCode(ch);
                  }
                  details.push(`${entry.args[i].name || `arg${i}`}=${JSON.stringify(value)}`);
                }
              }
              if (details.length) suffix += ` ${details.join(' ')}`;
            }
            if (apiName === 'CoCreateInstance' && raw[0]) {
              suffix += ` clsid.d1=0x${(ex.guest_read32(raw[0]) >>> 0).toString(16).padStart(8, '0')}`;
            }
          }
          console.log(`[API] ${apiName}${suffix}`);
        }
      }
      if (self.verbose) {
        console.log('[wine-asm]', text);
        self.logToUI('[wine-asm] ' + text);
      }
    };
    let pendingFarFault = null;
    const captureWin16FarFault = val => {
      // CA165E23 is a failure-only WAT record, not verbose API output. Finish
      // reading its live ownership tables before the import returns to the CS
      // trap. Each getImports context owns its collector, including auxiliaries.
      if ((val >>> 0) === 0xCA165E23 && !pendingFarFault) {
        pendingFarFault = [];
        return true;
      }
      if (pendingFarFault) {
        pendingFarFault.push(val >>> 0);
        if (pendingFarFault.length === 21) {
          const fields = ['operandAddress', 'targetOffset', 'targetSelector', 'returnAddress',
            'blockEip', 'cs', 'csBase', 'ss', 'ssBase', 'esp', 'ds', 'dsBase', 'es', 'esBase',
            'segmentTable', 'segmentCount', 'moduleTable', 'moduleCount',
            'taskNeOffset', 'taskSegments', 'taskImage'];
          const fault = { version: 1, processId: self.processId, threadId: opts.threadId || 0 };
          fields.forEach((name, i) => { fault[name] = pendingFarFault[i]; });
          pendingFarFault = null;
          try {
            const view = new DataView(self.memory.buffer);
            const words = p => [0, 4, 8, 12].map(off => view.getUint32(p + off, true));
            fault.segments = [];
            for (let index = 1; index < fault.segmentCount; index++) {
              const [base, limit, flags, neSegment] = words(fault.segmentTable + index * 16);
              if (base) fault.segments.push({ index, base, limit, flags, neSegment });
            }
            fault.modules = [];
            for (let index = 0; index < fault.moduleCount; index++) {
              const [neOffset, segmentBase, image, segmentCount] = words(fault.moduleTable + index * 16);
              if (segmentCount) fault.modules.push({ id: index + 1, neOffset, segmentBase, image, segmentCount });
            }
            fault.registers = {};
            const ex = ctx.exports;
            for (const name of ['eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'ebp'])
              if (ex && ex['get_' + name]) fault.registers[name] = ex['get_' + name]() >>> 0;
          } catch (error) { fault.captureError = String(error); }
          ctx.lastWin16FarFault = self.lastWin16FarFault = fault;
          // A broken diagnostic sink must not replace the emulator's CS trap.
          try { console.error('[Win16 far fault] ' + JSON.stringify(fault)); }
          catch (error) { fault.logError = String(error); }
        }
        return true;
      }
      return false;
    };
    h.log_i32 = (val) => {
      if (captureWin16FarFault(val)) return;
      if (((val >>> 0) >>> 16) === 0xC0DE) {
        pendingTraceComApiId = (val >>> 0) & 0xFFFF;
        lastTraceApi = false;
        return;
      }
      if (lastTraceApi) console.log(`  => 0x${(val >>> 0).toString(16)}`);
      if (self.verbose) {
        console.log('[wine-asm] i32:', '0x' + (val >>> 0).toString(16));
        self.logToUI('[wine-asm] i32: 0x' + (val >>> 0).toString(16));
      }
    };
    h.log_eip = (eip) => {
      if (typeof window !== 'undefined' && typeof window.__waProfileEipHit === 'function') {
        window.__waProfileEipHit(eip >>> 0, 0);
      }
    };
    h.get_ticks = () => self._guestTickMs(sharedAudio);
    // The renderer stamps queued DirectInput edges with this same clock, so a
    // pause -- which stops _guestTickMs but not Date.now() -- cannot make an
    // edge queued before it look like it happened minutes ago.
    if (self.renderer) self.renderer._guestNowMs = self._rendererGuestNowMs = h.get_ticks;
    // Browser-only Open/Save common-dialog hooks. has_dom returns 1 so
    // $create_open_dialog renders the Upload / Download button.
    h.has_dom = () => 1;
    h.pick_file_upload = (dlgHwnd, destDirWa) => {
      // Native <input type="file"> picker. On selection, write the file
      // bytes into the VFS at "<destDir>\<picked.name>", then call the
      // opendlg_refresh_listbox export so WAT repopulates the listbox.
      const destDir = self.readString(destDirWa) || 'C:\\';
      const input = document.createElement('input');
      input.type = 'file';
      input.style.display = 'none';
      input.onchange = async (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const buf = new Uint8Array(await file.arrayBuffer());
        const vfs = self._helpCtx && self._helpCtx.vfs;
        if (vfs) {
          const fullPath = destDir.replace(/\\$/, '') + '\\' + file.name;
          vfs.files.set(fullPath.toLowerCase(), { data: buf, attrs: 0x20 });
          console.log(`[upload] wrote ${fullPath} (${buf.length} bytes)`);
        }
        if (self.instance.exports.opendlg_refresh_listbox) {
          self.instance.exports.opendlg_refresh_listbox(dlgHwnd);
          if (self.renderer) self.renderer.invalidate(dlgHwnd);
        }
        document.body.removeChild(input);
      };
      document.body.appendChild(input);
      input.click();
    };
    h.file_download = (pathWa) => {
      const path = self.readString(pathWa);
      if (!path) return;
      const vfs = self._helpCtx && self._helpCtx.vfs;
      if (!vfs) return;
      const entry = vfs.files.get(path.toLowerCase());
      if (!entry) {
        console.log(`[download] no file at ${path}`);
        return;
      }
      const blob = new Blob([entry.data], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = path.replace(/^.*\\/, '');
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
      console.log(`[download] ${path} (${entry.data.length} bytes)`);
    };
    // The About dialog is built entirely in WAT by $create_about_dialog
    // (see src/09a-handlers.wat:$handle_ShellAboutA). This host import
    // only logs; matches lib/host-imports.js signature.
    h.shell_about = (dlgHwnd, ownerHwnd, appPtr) => {
      const appName = self.readString(appPtr);
      console.log(`[ShellAbout] dlg=0x${dlgHwnd.toString(16)} owner=0x${ownerHwnd.toString(16)} "${appName}"`);
      self.logToUI(`[ShellAbout] ${appName}`);
      return 1;
    };
    // ShellExecute("open", "wordpad.exe") is a real process launch, not a
    // log line: WRITE.EXE's entire body is that call followed by
    // ExitProcess, so a stub that only returns 33 leaves a blank screen.
    // Resolve the exe against the app registry and boot it as a second
    // guest; anything that is not a registered exe keeps the base behaviour
    // (open http links in a tab, otherwise report success).
    // CreateProcess with redirected std handles (src/09d7-pipes.wat): the
    // child is a second in-page instance launched from this process's VFS,
    // on a private LoopbackSegment shared with this one, its std handles
    // attached before its first slice. Synchronous: the launch is
    // fire-and-forget, and frames sent before the child runs wait in its
    // wire's inbox. 0 = "cannot", and the guest falls back to its old path.
    h.process_spawn = (cmdWa, dirWa, childIp, specWa, count, forceSpawn, showCmd, creationFlags) => {
      // Set before launch/fallback or any asynchronous child initialization.
      WineAssembly._threadSnapshotSystemIncomplete = true;
      // An ordinary CreateProcess (no redirected std handles) is a child too
      // when the app runs children for every CreateProcess (`spawnProcesses`
      // in lib/apps.js, as test/run.js --spawn-processes): a visible instance
      // on a copy of this C:\, whose files come back here when it ends,
      // before a wait on it returns. Otherwise it keeps the old visible chain
      // launch through shell_execute. The registry needs no merge: every
      // instance on the page shares one store.
      const pipes = count > 0;
      if (!pipes && !forceSpawn && !self.spawnProcesses && !(creationFlags & 4)) return 0;
      const shell = window.wineShell;
      const Vlan = window.VlanWire;
      if (!shell || !shell.launchVfsExe) return 0;
      if (pipes && (!Vlan || !Vlan.LoopbackSegment)) return 0;
      if (pipes && self.vlanWire && !self._childSegment) {
        console.log('[process_spawn] this process is already in a room; nested children are not supported');
        return 0;
      }
      const cmd = cmdWa ? self.readString(cmdWa) : '';
      const vfs = self._helpCtx && self._helpCtx.vfs;
      const parsed = parseShellLaunchCommand(cmd, '', 'WinExec', vfs);
      let file = resolveShellLaunchPath(parsed.file.trim(), vfs, false);
      if (vfs && !/\.[a-z0-9]+$/i.test(file)) file += '.exe';
      const dir = dirWa ? self.readString(dirWa) : (vfs && vfs.getCurrentDirectory ? vfs.getCurrentDirectory() : '');
      const parentIp = (self.vlanLocalIp || 0x0A000001) >>> 0;
      const view = new DataView(self.memory.buffer);
      const spec = [];
      for (let i = 0; i < count; i++) {
        const at = specWa + i * 16;
        spec.push({ which: view.getInt32(at, true), end: view.getInt32(at + 4, true),
          lport: view.getInt32(at + 8, true), rport: view.getInt32(at + 12, true) });
      }
      if (!self._children) self._children = new Map();
      if (pipes && !self._childSegment) {
        self._childSegment = new Vlan.LoopbackSegment();
        self.vlanWire = self._childSegment.attach();
      }
      // What C:\ held when the child started, by entry identity: the child's
      // copy shares these entries, so one it replaced or added is its write.
      const before = !pipes && vfs ? new Map(vfs.files) : null;
      // Waits on the child's hProcess are answered by the thread manager.
      if (self.threadManager) self.threadManager.processCtl = (op, p, arg) => h.process_ctl(op, p, arg);
      const ip = childIp >>> 0;
      const ipText = [ip >>> 24, (ip >>> 16) & 255, (ip >>> 8) & 255, ip & 255].join('.');
      // E4/E5 carry a 16-bit index. Allocate globally unique guest PIDs in
      // that representable range; refuse exhaustion rather than truncating.
      const pid = Math.max(WineAssembly._nextProcessId || 1000, 0x4004);
      if (pid > 0xFFFF) return 0;
      WineAssembly._nextProcessId = pid + 4;
      // Publish the process object with hProcess, before asynchronous boot.
      // Aliases must keep this same identity through attachment and failure.
      const rec = { object: { pid, directory: self._processDirectory, processReferences: 1, wine: null, pending: true, exited: false, exitCode: 259 },
        exited: false, exitCode: 259, ip };
      self._children.set(pid, rec);
      self._processDirectory.set(pid, rec.object);
      // PROCESS_INFORMATION's E5 handle names the child's primary thread,
      // independently of the E4 process handle. Retain the same record through
      // attachment and memory release, including after E4 is closed.
      rec.object.mainThread = { tid: 0, win32Tid: 1, state: 'active', isMain: true,
        suspendCount: (creationFlags & 4) ? 1 : 0, childPrimary: true };
      const primaryHandle = 0x00E50000 | (pid & 0xFFFF);
      (self._issuedPrimaryThreadHandles ||= new Set()).add(primaryHandle);
      self.threadManager._threadHandleAliases.set(primaryHandle, rec.object.mainThread);
      const beforeRun = async (child) => {
        child._processObject = rec.object;
        rec.object.pending = false;
        if (rec.object.exited) {
          // Termination of a published but not yet attached process cancels
          // its boot. The shell's failure cleanup still owns launch resources.
          child._exitCode = rec.object.exitCode;
          child.stop();
          throw new Error('process_spawn: process terminated before attachment');
        }
        rec.object.wine = child;
        if (!pipes) return;
        const call = async (...args) => {
          if (rec.object.exited) throw new Error('process_spawn: process terminated during attachment');
          const result = await child.callGuest(...args);
          if (rec.object.exited) throw new Error('process_spawn: process terminated during attachment');
          return result;
        };
        await call('set_vlan_local_ip', ip | 0);
        await call('pipe_detach_console');
        const byPort = new Map();
        for (const e of spec) {
          const known = byPort.get(e.lport);
          if (known) { await call('pipe_set_std', e.which | 0, known | 0); continue; }
          const hnd = (await call('pipe_attach_std', e.which | 0, e.end | 0,
            e.lport | 0, parentIp | 0, e.rport | 0)) >>> 0;
          if (!hnd) throw new Error(`process_spawn: could not attach std ${e.which}`);
          byPort.set(e.lport, hnd);
        }
        console.log(`[process_spawn] ${file} at ${ipText}: std handles attached`);
      };
      // The launch owns this endpoint even before a child host exists.
      const childWire = pipes ? self._childSegment.attach() : null;
      const onExit = (child, outcome) => {
        if (rec.exited) return;
        rec.exited = true;
        if (childWire) childWire.close();
        delete rec.object.complete;
        const childVfs = child && child._helpCtx && child._helpCtx.vfs;
        if (before && childVfs) {
          try {
            const r = vfs.mergeChildFrom(before, childVfs);
            console.log(`[process_spawn] ${file} ended: ${r.written} file(s) written back, ${r.deleted} deleted`);
          } catch (e) {
            console.log(`[process_spawn] merging ${file}'s files back failed: ${e.message}`);
          }
        }
        const object = rec.object;
        if (!object.exited) {
          object.exitCode = (child && child._exitCode != null) ? (child._exitCode >>> 0)
            : (child || outcome === 'already-satisfied' ? 0 : 1);
          object.exited = true;
          object.wine = null;
        }
        object.pending = false;
        if (object.mainThread.state !== 'exited') {
          object.mainThread.state = 'exited';
          object.mainThread.exitCode = object.exitCode;
        }
        rec.exitCode = object.exitCode;
        self._retireProcessObject(object);
        // EOF for the parent's ends of the child's pipes.
        if (pipes && self.vlanWire && self.vlanWire.peerGone) self.vlanWire.peerGone(ip);
      };
      rec.object.complete = onExit;
      let ok;
      try {
        ok = shell.launchVfsExe(file, self, dir, parsed.params.trim(), {
          processObject: rec.object,
          ...(pipes ? { lanLink: { wire: childWire, address: ipText, local: true } } : {}),
          bypassSingleApp: true, hidden: pipes || showCmd === 0, showCmd, beforeRun, onExit,
        });
      } catch (error) {
        onExit(null);
        self._closeProcessHandle(0x00E40000 | pid);
        throw error;
      }
      if (!ok) { onExit(null); self._closeProcessHandle(0x00E40000 | pid); return 0; }
      console.log(`[process_spawn] CreateProcess "${cmd}" -> ${file} at ${ipText}, pid ${pid}`);
      return pid;
    };
    // E4: ops 0/1/2 query/terminate/validity. E4 and E6: 4..8
    // query/terminate/access/close/wait. Status never encodes validity or exit.
    const winexecReadiness = self._winexecReadiness = createWinExecReadiness();
    h.process_ctl = (op, pid, arg) => {
      if (op === 20 || op === 21) {
        const kind = (pid >>> 0) & 0xFFFF0000;
        if (kind !== 0x00E40000 && kind !== 0x00E60000)
          return h.handle_information(op, pid, arg);
        const entry = self._processHandleEntry(pid);
        if (!entry) return -6;
        const reference = entry.reference || entry;
        if (op === 21) {
          const mask = arg >>> 2 & 3;
          if (mask & 1) reference.inherit = !!(arg & 1);
          if (mask & 2) reference.protectFromClose = !!(arg & 2);
        }
        return +!!reference.inherit | (+!!reference.protectFromClose << 1);
      }
      if (op === 19) return performance.now() | 0;
      if (op === 18) {
        const entry = self._processHandleEntry(pid);
        if (!entry) return -6;
        // Use the supported process-wait right; no new ACL/access namespace.
        if (!(entry.access & 0x100000)) return -5;
        const object = entry.object;
        if (object.pending) return 0x102;
        const wine = object.wine;
        const state = wine?.memory ? Atomics.load(new Int32Array(wine.memory.buffer,
          RegionMap.BASE.INPUT_IDLE_STATE, 1), 0) : object.inputIdleState;
        if (state === undefined) return -50;
        if (state & 6) return 0; // console or a guest thread already reached idle
        if (object.exited) return -50; // exited before established GUI idle
        return state & 1 ? 0x102 : 0; // no queue, or still initializing its queue
      }
      if (op === 15 || op === 16) return self._openProcess(pid, arg, op === 16);
      if (op === 17) return self._processHandleEntry(pid)?.object === self._processObject ? 1 : -6;
      if (op === 13 || op === 14) {
        const query = self.threadManager?.queryExitCodeThread(pid, arg);
        return op === 13 ? query?.status ?? -6 : query?.code ?? 0;
      }
      if (op === 9 || op === 10 || op === 12) return winexecReadiness.control(op, pid, arg);
      if (op === 11) {
        self._winexecInputReady = true;
        if (self._winexecStartup) self._winexecStartup.ready = true;
        return 1;
      }
      if (op === 3) return self._duplicateProcessHandle(pid);
      if (op >= 4 && op <= 8) {
        const entry = self._processHandleEntry(pid);
        const kind = (pid >>> 0) & 0xFFFF0000;
        const record = kind === 0x00E40000 && self._children?.get(pid & 0xFFFF);
        if ((!entry && !record) || (kind !== 0x00E40000 && kind !== 0x00E60000))
          return op === 8 ? -1 : -6;
        if (op === 7) {
          return self._closeProcessHandle(pid);
        }
        const object = entry?.object || record;
        const access = entry ? entry.access : 0x1FFFFF;
        if (op === 6) return (access & arg) === arg ? 1 : -5;
        if (op === 4) return object.exited ? object.exitCode >>> 0 : 259;
        if (op === 8) return !(access & 0x100000) ? -1 : object.exited ? 0 : 0x102;
        if (!(access & 1) || object.exited) return -5;
        if (object.pending) {
          object.exitCode = arg >>> 0;
          object.exited = true;
          // The launch closure owns merge/EOF, even if E4 was already closed.
          object.complete(null);
          return 1;
        }
        if (!object.wine) return -6;
        object.wine._exitCode = arg >>> 0;
        object.wine.stop();
        return 1;
      }
      const rec = self._children && self._children.get(pid >>> 0);
      if (!rec) return -1;
      if (op === 2) return 1;
      if (op === 0) return (rec.object || rec).exitCode >>> 0;
      if (op === 1) return h.process_ctl(5, 0x00E40000 | (pid & 0xFFFF), arg) === 1 ? 1 : -1;
      return -1;
    };
    self._processCtl = h.process_ctl;
    h.shell_execute = (hwnd, opWa, fileWa, paramsWa, dirWa, nShow) => {
      // ShellExecute/WinExec can also queue an asynchronous second process.
      WineAssembly._threadSnapshotSystemIncomplete = true;
      const rawFile = fileWa ? self.readString(fileWa) : '';
      const op = opWa ? self.readString(opWa) : 'open';
      const vfs = self._helpCtx && self._helpCtx.vfs;
      // WinExec's private host handoff uses lpDirectory for the calling
      // image path and lpParameters for its PATH, never guest arguments.
      const isWinExec = /^winexec$/i.test(op);
      const dir = dirWa ? self.readString(dirWa) : '';
      const explicitParams = paramsWa ? self.readString(paramsWa) : '';
      const search = { applicationPath: dir, path: isWinExec ? explicitParams : '' };
      const parsedCommand = parseShellLaunchCommand(
        rawFile, isWinExec ? '' : explicitParams, op, vfs, search);
      const file = parsedCommand.file;
      const params = parsedCommand.params;
      // Preserve the show request through queueing. hidden suppresses launch
      // progress UI; guest startup/window-state handling remains separate.
      const startup = { ready: false, exited: false };
      const launchOpts = { hidden: nShow === 0, showCmd: nShow,
        ...(parsedCommand.isWinExec ? {
          beforeRun: child => {
            child._winexecStartup = startup;
            startup.ready = !!child._winexecInputReady;
          },
          onExit: () => { startup.exited = true; },
        } : {}),
      };
      const accepted = () => parsedCommand.isWinExec ? winexecReadiness.issue(startup) : 33;
      console.log(`[ShellExecute] hwnd=0x${hwnd.toString(16)} op="${op}" file="${file}" params="${params}"`);
      const shell = window.wineShell;
      if (shell && file) {
        // An absolute path names a concrete file on the caller's own
        // filesystem (a CD launcher handing off to the game its installer
        // just wrote); that beats the registered-app basename heuristic,
        // which could resolve "diablo.exe" to a different registered build.
        const launchFile = resolveShellLaunchPath(file, vfs, parsedCommand.isWinExec, search);
        const absolute = /^[a-z]:\\/i.test(launchFile);
        const launchDir = parsedCommand.isWinExec && vfs &&
          typeof vfs.getCurrentDirectory === 'function' ? vfs.getCurrentDirectory() : dir;
        if (absolute && shell.launchVfsExe && shell.launchVfsExe(launchFile, self, launchDir, params, launchOpts)) {
          self.logToUI(`[ShellExecute] launching ${launchFile} from the caller's filesystem`);
          return accepted();
        }
        // A relative name the caller's own filesystem has is that file too:
        // Win98's CreateProcess looks in the current directory before any
        // search path. NFS II's AUTORUN.EXE changes into SETUP\ENGLISH and
        // starts a bare "setup.exe", which the basename heuristic below
        // resolved to an unrelated registered app (Moorhuhn 3 Puzzle).
        if (!absolute && shell.launchVfsExe && shell.launchVfsExe(launchFile, self, launchDir, params, launchOpts)) {
          self.logToUI(`[ShellExecute] launching ${launchFile} from the caller's current directory`);
          return accepted();
        }
        if (!parsedCommand.isWinExec && /\.(exe|scr)$/i.test(file) && shell.launchExe(file, launchOpts)) {
          self.logToUI(`[ShellExecute] launching ${file}`);
          return accepted();
        }
        // A path that resolved nowhere is a failure the guest can react to
        // (SE_ERR_FNF). Bare names keep the lenient success return — several
        // apps fire ShellExecute at helpers they can live without.
        if (absolute || parsedCommand.isWinExec) return 2;
      }
      if (/^https?:/i.test(file)) window.open(file, '_blank');
      return parsedCommand.isWinExec ? 2 : 33;
    };
    // The guest asked for the machine to go down (Shut Down Windows dialog,
    // ExitWindowsEx). This is called from inside a guest batch, and the
    // sequence tears every guest down, this one included -- so it is deferred
    // to after the batch returns, and the guest gets to finish its own quit.
    h.exit_windows = (mode) => {
      const names = ['standby', 'shutdown', 'restart', 'logoff'];
      const name = names[mode] || 'unknown';
      console.log(`[ExitWindows] mode=${mode} (${name})`);
      self.logToUI(`[ExitWindows] ${name}`);
      const power = window.wineShutdown;
      if (!power || !power.run) return 0;
      // This instance paints the screens (its GDI is already up) before it
      // is stopped with the rest.
      setTimeout(() => power.run(name, self), 0);
      return 1;
    };
    h.message_box = (hWnd, textPtr, captionPtr, uType) => {
      const text = self.readString(textPtr);
      const caption = self.readString(captionPtr);
      console.log(`[MessageBox] "${caption}": "${text}"`);
      self.logToUI(`[MessageBox] ${caption}: ${text}`);
      return 1;
    };
    h.exit = (code) => {
      console.log('[ExitProcess] code:', code);
      // A parent's GetExitCodeProcess on this process reads it (process_spawn).
      self._exitCode = code >>> 0;
      if (!self._inDllInit) {
        self.logToUI('[ExitProcess] code: ' + code);
        self.logToUI('--- Program exited ---');
        self.stop();
      }
    };
    h.create_window = (hwnd, style, x, y, cx, cy, titlePtr, menuId) => {
      const title = self.readString(titlePtr);
      ctx.recordWindowText(hwnd, title);
      if (self.verbose) console.log(`[CreateWindow] hwnd=0x${hwnd.toString(16)} title="${title}" menu=${menuId} pos=${x},${y} size=${cx}x${cy}`);
      self.logToUI(`[CreateWindow] "${title}"`);
      const ownerInstance = ctx.instance || self.instance;
      if (self.renderer) {
        const owners = self.renderer._pointerProcessOwners ||= new WeakMap();
        if (ownerInstance) owners.set(ownerInstance, ctx.windowLookupLifetime);
        self.renderer.createWindow(hwnd, style, x, y, cx, cy, title, menuId, ownerInstance, self.memory);
        const win = self.renderer.windows && self.renderer.windows[hwnd];
        if (win) {
          win.processId = self.processId;
          win._lookupProcess = ctx.windowLookupLifetime;
        }
      }
      return hwnd;
    };
    h.dialog_loaded = (hwnd, parentHwnd) => {
      if (self.verbose) console.log(`[CreateDialog] hwnd=0x${hwnd.toString(16)} parent=0x${parentHwnd.toString(16)}`);
      const ownerInstance = ctx.instance || self.instance;
      if (self.renderer) {
        const owners = self.renderer._pointerProcessOwners ||= new WeakMap();
        if (ownerInstance) owners.set(ownerInstance, ctx.windowLookupLifetime);
        self.renderer.createDialog(hwnd, parentHwnd, ownerInstance, self.memory);
        const win = self.renderer.windows && self.renderer.windows[hwnd];
        if (win) {
          win.processId = self.processId;
          win._lookupProcess = ctx.windowLookupLifetime;
        }
      }
    };

    h.set_window_text = (hwnd, textPtr) => {
      const text = self.readString(textPtr);
      ctx.recordWindowText(hwnd, text);
      console.log(`[SetWindowText] hwnd=0x${hwnd.toString(16)} "${text}"`);
      if (self.renderer) self.renderer.setWindowText(hwnd, text);
    };
    const installHostMenu = h.set_menu;
    h.set_menu = (hwnd, menuResId) => {
      console.log(`[SetMenu] hwnd=0x${hwnd.toString(16)} menuRes=${menuResId}`);
      installHostMenu(hwnd, menuResId);
    };

    // --- Input ---
    h.check_input = (...nativeContext) => {
      ctx.guardedInput?.observe(nativeContext);
      ctx.guardedInput?.sweep();
      if (!self.renderer) return 0;
      // Retained main/auxiliary imports may still be polled after Stop or
      // reinitialization. Their captured process incarnation is authoritative.
      if (ctx.windowLookupLifetime.exited || ctx.windowLookupLifetime !== self._processObject) return 0;
      const clearInactiveInput = () => {
        self._lastInputEvent = null;
        self.renderer._activeInputEvent = null;
      };
      // Which queued events are this instance's to take. In multi-app mode
      // that is its own hwnd range; otherwise it is any window this WASM
      // instance owns. Legacy CLI events without an owner keep first-poll routing.
      // The dequeue itself, and the async-key/repaint bookkeeping that has to
      // follow it, live in the renderer (renderer-input.js takeInput) -- this
      // used to be a second transcription of them that had already lost the
      // GetAsyncKeyState press bit.
      const ownerInstance = ctx.instance || self.instance;
      const ownsWindow = (self._hwndBase && self._multiApp)
        ? (e) => {
          if (!e || !e.hwnd) return true;
          const win = self.renderer.windows && self.renderer.windows[e.hwnd];
          // The renderer stamps every created window with its WineAssembly
          // process. Prefer that identity over the numeric range: a Worker
          // can create its first window after the browser assigns a newer
          // base than the one captured by this host-import closure.
          if (win && win.processId) return win.processId === self.processId;
          return e.hwnd >= self._hwndBase && e.hwnd < self._hwndBase + 0x10000;
        }
        : (e) => {
          if (!ownerInstance || !e || !e.hwnd) return true;
          const win = self.renderer.windows && self.renderer.windows[e.hwnd];
          // Every real guest thread has its own WASM instance, but all of
          // those instances belong to one Win32 process. A window may create
          // its message pump on a different thread from the one that created
          // it (Dungeon Keeper does this after its intro), so instance
          // identity would leave otherwise valid clicks queued forever.
          if (win && win.processId) return win.processId === self.processId;
          return !win || !win.wasm || win.wasm === ownerInstance;
        };
      const owns = e => {
        if (ctx.guardedInput && !ctx.guardedInput.owns(e)) return false;
        if (e && e.pointerProcess) {
          return e.pointerProcess === ctx.windowLookupLifetime && !e.pointerProcess.exited;
        }
        if (e && e.type === 'key') {
          if (e.keyboardProcess) return e.keyboardProcess === ctx.windowLookupLifetime && !e.keyboardProcess.exited;
          if (e.keyboardProcessId) return e.keyboardProcessId === self.processId;
          if (e.keyboardOwner) return e.keyboardOwner === ownerInstance;
        }
        return ownsWindow(e);
      };
      const evt = self.renderer.takeInput(owns);
      if (!evt) {
        if (self.renderer.inputQueue.length === 0) clearInactiveInput();
        return 0;
      }
      if (ctx.guardedInput?.dequeued(evt) === false) {
        clearInactiveInput();return 0;
      }
      self._lastInputEvent = evt;
      self.renderer._activeInputEvent = evt;
      if (evt.msg !== 0x200) {
        self.logToUI('[input] hwnd=0x' + (evt.hwnd >>> 0).toString(16) + ' msg=0x' + evt.msg.toString(16) + ' wParam=0x' + evt.wParam.toString(16));
      }
      return (evt.wParam << 16) | (evt.msg & 0xFFFF);
    };
    if (typeof window!=='undefined' && window.WINE_BROWSER_NATIVE_INPUT===true && !opts.detached) {
      const guard=self._browserNativeInput || (self._browserNativeInput=createBrowserNativeInput(self));
      ctx.guardedInput=guard;
      ctx.nativeInputActor=()=>guard.snapshot();
      Object.defineProperty(h,'browserInputScope',{value:guard});
      h.check_input_token=()=>guard.token(self._lastInputEvent);
      h.input_validate=(token,...values)=>guard.validate(token,values);
      h.input_consumed=(token,tid,ptr,kind,remove,...values)=>guard.consumed(token,tid,ptr,kind,remove,values);
      h.di_mouse_receipt=(entry,phase,sequence,word,ptr,...values)=>guard.directInput(entry,phase,sequence,word,ptr,values);
    }
    h.check_input_lparam = () => {
      return self._lastInputEvent ? (self._lastInputEvent.lParam | 0) : 0;
    };
    h.check_input_extra_info = () => self._lastInputEvent?.extraInfo | 0;
    h.check_input_wparam = () => {
      return self._lastInputEvent ? (self._lastInputEvent.wParam | 0) : 0;
    };
    // One `_lastInputEvent` serves every guest thread, but a Worker thread
    // reads an event's lParam/wParam/hwnd with RPCs that follow its
    // check_input, and another thread's empty poll in between clears it. The
    // broker (lib/guest-rpc.js) saves each slot's event when its check_input
    // takes one and swaps it back in around that slot's follow-up reads.
    // Moorhuhn with its main thread in a Worker got lParam 0 for every
    // keyup -- a press to its WH_KEYBOARD hook -- so Space never came up.
    Object.defineProperty(h, 'inputEventScope', {
      enumerable: false,
      value: {
        save: () => [self._lastInputEvent || null,
          self.renderer ? self.renderer._activeInputEvent || null : null],
        restore: (saved) => {
          self._lastInputEvent = saved[0];
          if (self.renderer) self.renderer._activeInputEvent = saved[1];
        },
      },
    });
    h.check_input_hwnd = (focusHwnd) => {
      const evt = self._lastInputEvent;
      if (!evt) return 0;
      const ownerInstance = ctx.instance || self.instance;
      // The routing rule itself is shared with the CLI (lib/host-window.js).
      // The polling guest passes its live focus through the import, including
      // across Worker RPC. A previous slice snapshot (or a dequeued mouse
      // candidate) cannot describe a focus callback that just ran this slice.
      const routingExports = { get_focus_hwnd: () => focusHwnd | 0 };
      const keyboardFallback = self.guestWorker ? () => {
        const renderer = self.renderer;
        const windows = Object.values((renderer && renderer.windows) || {})
          .filter(win => win && win.visible && !win.isChild &&
            (win.processId
              ? win.processId === self.processId
              : (!win.wasm || win.wasm === ownerInstance)))
          .sort((a, b) => renderer && renderer._compareTopLevelZ
            ? renderer._compareTopLevelZ(b, a)
            : ((b.zOrder || 0) - (a.zOrder || 0)));
        return windows.length ? (windows[0].hwnd | 0) : 0;
      } : null;
      return inputEventHwnd(evt, routingExports, null, keyboardFallback);
    };

    // Event references are process-owned even when their state is shared by
    // name with descendants. Preserve the existing file duplicate/close path.
    const duplicateFileHandle = h.fs_duplicate_handle;
    h.fs_duplicate_handle = (handle, access, inherit, options, sameProcess) => {
      const result = self.threadManager?.duplicateKernelReference(handle, inherit, options, !!sameProcess);
      return result || duplicateFileHandle(handle, access, inherit, options, sameProcess);
    };
    const closeFileHandle = h.fs_close_handle;
    h.fs_close_handle = handle => (self.threadManager?._issuedTreeEvents?.has(handle >>> 0)
      || self.threadManager?._issuedTreeMutexes?.has(handle >>> 0)
      || self.threadManager?._issuedTreeSemaphores?.has(handle >>> 0))
      ? +self.threadManager.closeSyncHandle(handle) : closeFileHandle(handle);

    self._helpCtx.kernelHandleInformation = (op, handle, packed) =>
      self.threadManager?.handleInformation(op, handle, packed) ?? -6;
    // Wire thread/event imports to ThreadManager
    h.create_thread = (s, p, sz, flags, threadIdWa, creatorTid) => self.threadManager
      ? self.threadManager.createThread(s, p, sz, flags, threadIdWa, creatorTid) : 0;
    // Independent aliases of a child primary use the parent's existing table.
    h.duplicate_primary_thread = (stackWa) => {
      const frame = new DataView(self.memory.buffer, stackWa >>> 0, 32);
      const source = frame.getUint32(8, true);
      const primary = self.threadManager?._resolveThreadHandle(source);
      if (!primary?.childPrimary) return self._issuedPrimaryThreadHandles?.has(source) ? -6 : 0;
      const options = frame.getUint32(28, true);
      const sameProcess = handle => self._processHandleEntry(handle)?.object === self._processObject;
      let result;
      if (!sameProcess(frame.getUint32(4, true)) || !sameProcess(frame.getUint32(12, true))) result = -50;
      else if (options & ~3) result = -87;
      // Thread access-bearing issuance is outside this primary scheduling
      // repair. Qualify SAME_ACCESS rather than guess a Win98 rights policy.
      else if (!(options & 2)) result = -50;
      else {
        result = self.threadManager._allocateThreadHandle();
        self.threadManager._threadHandleAliases.set(result, primary);
        self._issuedPrimaryThreadHandles.add(result);
        self.threadManager.handleInformation(21, result, 12 | +!!frame.getUint32(24, true));
      }
      if (options & 1) self.threadManager.closeSyncHandle(source);
      return result;
    };
    h.duplicate_current_thread = (tid) => self.threadManager ? self.threadManager.duplicateCurrentThread(tid) : 0;
    h.suspend_thread = (handle) => self.threadManager ? self.threadManager.suspendThread(handle) : 0xFFFFFFFF;
    h.resume_thread = (handle) => self.threadManager ? self.threadManager.resumeThread(handle) : 0xFFFFFFFF;
    h.thread_apc_target = (handle, tid) => self.threadManager
      ? self.threadManager.threadApcTarget(handle, tid) : 0;
    h.thread_alert = (tid) => { if (self.threadManager) self.threadManager.alertThread(tid); };
    h.get_thread_priority = (handle, tid) => self.threadManager
      ? self.threadManager.getThreadPriority(handle, tid) : 0x7FFFFFFF;
    h.snapshot_threads = (out, capacity, pid, priorityClass) => self.threadManager
      ? self.threadManager.snapshotThreads(out, capacity, pid, priorityClass) : -120;
    h.set_thread_priority = (handle, priority, tid) => self.threadManager
      ? self.threadManager.setThreadPriority(handle, priority, tid) : 0;
    h.get_thread_locale = (tid) => self.threadManager
      ? self.threadManager.getThreadLocale(tid) : 0x0409;
    h.set_thread_locale = (locale, tid) => self.threadManager
      ? self.threadManager.setThreadLocale(locale, tid) : 0;
    h.com_initialize_thread = (reserved, flags, tid) => self.threadManager
      ? self.threadManager.initializeComApartment(reserved, flags, tid) : 0x8000FFFF;
    h.com_uninitialize_thread = (tid) => self.threadManager
      ? self.threadManager.uninitializeComApartment(tid) : 0;
    h.com_is_initialized = (tid) => self.threadManager
      ? self.threadManager.isComApartmentInitialized(tid) : 0;
    h.exit_thread = (c) => self.threadManager && self.threadManager.exitThread(c);
    h.get_exit_code_thread = (handle) => self.threadManager ? self.threadManager.getExitCodeThread(handle) : 0x103;
    h.terminate_thread = (handle, exitCode) => self.threadManager
      ? self.threadManager.terminateThread(handle, exitCode) : 0;
    const readSyncName = (nameWa, flags) =>
      HostMemUtils ? HostMemUtils.readSyncObjectName(self.memory, nameWa, flags) : '';
    const win32ThreadId = () => self.threadManager.currentWin32ThreadId();
    h.create_event = (m, i, nameWa, wide) => {
      if (!self.threadManager) return 0;
      const name = readSyncName(nameWa, wide);
      return (wide & 2)
        ? self.threadManager.createMutex(i, name, win32ThreadId())
        : self.threadManager.createEvent(m, i, name);
    };
    h.open_event = (nameWa, wide) => {
      if (!self.threadManager) return 0;
      const name = readSyncName(nameWa, wide);
      return (wide & 2) ? self.threadManager.openMutex(name) : self.threadManager.openEvent(name);
    };
    h.close_event = handle => self.threadManager ? self.threadManager.closeEvent(handle) : 0;
    h.set_event = (handle) => {
      if (!self.threadManager) return 1;
      const value = handle >>> 0;
      return (value & 0x80000000)
        ? self.threadManager.releaseMutex(value & 0x7fffffff, win32ThreadId())
        : self.threadManager.setEvent(value);
    };
    h.reset_event = (handle) => self.threadManager ? self.threadManager.resetEvent(handle) : 1;
    // The cooperative variant exists to run OTHER guest threads from inside a
    // nested synchronous callback, on this thread. With the worker backend
    // there is nothing to run here — the other threads are already running,
    // somewhere else — and its runSlice would walk thread records that have a
    // Worker where it expects an instance.
    const nestedSyncMessage = () => {
      if (self.threadManager && self.threadManager.backend === 'worker') return false;
      const e = ctx.exports;
      return !!(e && e.get_sync_msg_depth && (e.get_sync_msg_depth() | 0));
    };
    h.wait_single = (handle, t) => {
      if (!self.threadManager) return 0;
      return nestedSyncMessage()
        ? self.threadManager.waitSingleCooperative(handle, t, win32ThreadId())
        : self.threadManager.waitSingle(handle, t, win32ThreadId());
    };
    h.wait_multiple = (n, ha, wa, t) => {
      if (!self.threadManager) return 0;
      return nestedSyncMessage()
        ? self.threadManager.waitMultipleCooperative(n, ha, wa, t, win32ThreadId())
        : self.threadManager.waitMultiple(n, ha, wa, t, win32ThreadId());
    };
    h.cs_pump = () => self.threadManager ? self.threadManager.pumpThreadsOnce() : 0;
    h.cs_released = cs => self.threadManager ? self.threadManager.criticalSectionReleased(cs) : 0;
    // A guest Worker's nested run (11-seh $seh_fault_sync) parked a ReadFile
    // on a lazy file and cannot yield back to us. The WAT only asks from a
    // guest Worker, whose brokered call stays parked until this Promise
    // settles (lib/guest-rpc.js respond), so fill the read and answer 1; the
    // nested run then re-enters the same ReadFile for the cache hit.
    h.io_fill_sync = (threadKey) => {
      const vfs = self._helpCtx && self._helpCtx.vfs;
      const pending = vfs && vfs.getPendingRead(threadKey | 0);
      if (!pending) return 1;
      return Promise.resolve(self._fillParkedRead(vfs, pending)).then(() => 1, (e) => {
        self.logToUI(`[io] ${pending.path}: ${e && e.message}`);
        return 0;
      });
    };
    h.create_semaphore = (initial, max, nameWa, wide) => {
      if (!self.threadManager) return 0;
      const name = readSyncName(nameWa, wide);
      return self.threadManager.createSemaphore(initial, max, name);
    };
    h.open_semaphore = (nameWa, wide) => {
      if (!self.threadManager) return 0;
      const name = readSyncName(nameWa, wide);
      return self.threadManager.openSemaphore(name);
    };
    h.release_semaphore = (handle, count, prev) => self.threadManager ? self.threadManager.releaseSemaphore(handle, count, prev) : 0;

    // Memory is set later in init()
    h.memory = null;

    this._wrapHostImports(h);
    return { host: h, gdi: base.gdi, __captureWin16FarFault: captureWin16FarFault };
  }

  _wrapHostImports(h) {
    const self = this;
    for (const [name, fn] of Object.entries(h)) if (typeof fn === 'function') {
      // Pure scalar imports cannot reenter the guest or leave a write
      // outstanding. Keep the epoch lookup dynamic: a writer can attach
      // after instantiation, when replacing entries in h has no effect.
      if (name === 'get_ticks') {
        h[name] = function() {
          const epoch = self._d3dimWriterObservation;
          return epoch ? RenderWorker.observeCall(epoch, fn, this, []) : fn();
        };
        continue;
      }
      // Asked on every final LeaveCriticalSection; it only reads which
      // thread waits on the section.
      if (name === 'cs_released') {
        h[name] = function(cs) {
          const epoch = self._d3dimWriterObservation;
          return epoch ? RenderWorker.observeCall(epoch, fn, this, [cs]) : fn(cs);
        };
        continue;
      }
      if (name === 'math_pow' || name === 'math_atan2') {
        h[name] = function(x, y) {
          const epoch = self._d3dimWriterObservation;
          return epoch ? RenderWorker.observeCall(epoch, fn, this, [x, y]) : fn(x, y);
        };
        continue;
      }
      if (name === 'math_sin' || name === 'math_cos' || name === 'math_tan' ||
          name === 'math_log2' || name === 'math_pow2') {
        h[name] = function(x) {
          const epoch = self._d3dimWriterObservation;
          return epoch ? RenderWorker.observeCall(epoch, fn, this, [x]) : fn(x);
        };
        continue;
      }
      // gpu_gl_call can return an asynchronous render bridge request.
      // Count it even before observation starts to exclude a racing attach.
      const surfaceCreate = name === 'gdi_surface_create';
      const writes = !surfaceCreate && name !== 'gpu_gl_call' && name !== 'dx_trace' &&
        name !== 'gdi_surface_upload' && name !== 'gdi_surface_attach' && !name.startsWith('math_');
      h[name] = function(...args) {
        self._d3dimHostWritesInFlight = (self._d3dimHostWritesInFlight || 0) + 1;
        const epoch = self._d3dimWriterObservation;
        const hostWrite = writes || (epoch && surfaceCreate && args[0] >= 0x00610001 && args[0] <= 0x00610100);
        try {
          const result = epoch ? (hostWrite ? RenderWorker.observeHostWrite : RenderWorker.observeCall)(epoch, fn, this, args) : fn.apply(this, args);
          if (result && typeof result.then === 'function') result.then(
            () => { self._d3dimHostWritesInFlight--; },
            () => { self._d3dimHostWritesInFlight--; });
          else self._d3dimHostWritesInFlight--;
          return result;
        } catch (error) {
          self._d3dimHostWritesInFlight--;
          throw error;
        }
      };
      // A constant import (host-window's unarmed check_input_token) writes
      // nothing, so the observation above has nothing to see; keep its mark
      // so a guest Worker can answer it without a round trip.
      if (Number.isInteger(fn.constantResult)) h[name].constantResult = fn.constantResult;
    }
  }

  // Every non-mousemove input event, every CreateWindow/SetWindowText and the
  // per-slice heartbeat come through here. `el.textContent += msg` re-serializes
  // the entire accumulated log and forces a layout on each call, so a long
  // session got steadily slower at exactly the moments the user was interacting.
  // Appending a text node is O(1), and the ring keeps the DOM bounded.
  // The two blocks that ran before EIP went to zero, each named relative to the
  // module it lives in. A raw runtime address is useless against a disassembly
  // -- every DLL is relocated -- and `module+0xVA` is the form every tool here
  // (disasm_fn, xrefs, --count, --break) already takes.
  //
  // With the guest main in a Worker (Threads on), this.instance is the page's
  // idle instance and every register it reports is zero. That Worker's slice
  // reply carries its own registers when it ended at EIP 0 (`slice.regs`), and
  // those are the ones to print; a reply without them says so.
  //
  // A Threads-mode (guest main in a Worker) failure has to reach the same
  // crash report the cooperative loop's catch raises. Those stops used to only
  // logToUI and stop(), and the shell's onStopped then put the desktop back
  // with nothing on screen, which reads as a clean ExitProcess. Spelunky
  // Classic in Safari ended that way three times with no record of why
  // (docs/re-notes/spelunky-classic.md).
  _reportThreadsFatal(message, state = '') {
    const error = new Error(message);
    console.error('[threads] fatal:', message, state);
    if (typeof this.onFatal === 'function') {
      try { this.onFatal({ error, state, tag: ' [threads]' }); }
      catch (reportError) { console.error('Unable to show crash report:', reportError); }
    }
  }

  // A $yield_reason this loop has no host sequence for (lib/guest-rpc.js
  // YIELD_REASONS). The guest is parked waiting for a service nobody will
  // perform, so running on would be a silent hang: stop with the code named.
  _yieldReasonError(code, loop) {
    const Rpc = typeof GuestRpc !== 'undefined' ? GuestRpc
      : (typeof require === 'function' ? require('./lib/guest-rpc.js') : null);
    if (Rpc && Rpc.yieldReasonError) return Rpc.yieldReasonError(code, loop);
    const error = new Error(`yield ${code >>> 0} reached ${loop}, which has no host sequence for it`);
    error.code = 'EYIELD'; error.yieldReason = code >>> 0;
    return error;
  }

  _failUnservicedYield(code, loop, eip = 0) {
    const error = this._yieldReasonError(code, loop);
    this.yieldFailure = error;
    this.logToUI(`[run] ${error.message}; stopping`);
    if (typeof this.onFatal === 'function') {
      try { this.onFatal({ error, state: `EIP=0x${((eip || 0) >>> 0).toString(16)}`, tag: ' [yield]' }); }
      catch (reportError) { console.error('Unable to show crash report:', reportError); }
    }
    this.stop({ repaint: false });
    return error;
  }

  _exitSiteText(slice = null) {
    const hex = v => '0x' + ((v >>> 0).toString(16).padStart(8, '0'));
    const ex = this.instance && this.instance.exports;
    const name = addr => {
      let best = null;
      for (const key of Object.keys(this.moduleBases || {})) {
        if (key.indexOf('.') < 0) continue;     // both spellings map to one entry
        const m = this.moduleBases[key];
        if (addr >= m.loadAddr && (!best || m.loadAddr > best.m.loadAddr)) best = { key, m };
      }
      if (!best) return hex(addr);
      return `${best.key}+${hex(addr - best.m.loadAddr + best.m.origBase)}`;
    };
    if (slice) {
      const g = slice.regs;
      if (!g) return '(the guest Worker reported no registers)';
      return `last block ${hex(g.prevEip)} (${name(g.prevEip >>> 0)})` +
        (g.prev2Eip ? `, before it ${hex(g.prev2Eip)} (${name(g.prev2Eip >>> 0)})` : '') +
        ['eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'ebp', 'esp'].map(n => ` ${n}=${hex(g[n] || 0)}`).join('');
    }
    if (!ex || !ex.get_dbg_prev_eip) return '';
    const prev = ex.get_dbg_prev_eip() >>> 0;
    const prev2 = ex.get_dbg_prev2_eip ? ex.get_dbg_prev2_eip() >>> 0 : 0;
    // The registers as the last block left them. A NULL call is almost always
    // an indirect one, so `this` and the table it was read through are what
    // says WHICH object was not set up -- and they are gone the moment
    // anything else runs.
    const reg = (n, get) => (get ? ` ${n}=${hex(get.call(ex) >>> 0)}` : '');
    // Walk the EBP frame chain for the callers. The last block is usually a
    // two-instruction dispatch thunk shared by a hundred call sites, so it
    // names the mechanism and never the subsystem; the frames do.
    let frames = '';
    if (ex.get_ebp && ex.guest_read32) {
      const seen = [];
      let ebp = ex.get_ebp() >>> 0;
      for (let i = 0; i < 8 && ebp && !seen.includes(ebp); i++) {
        seen.push(ebp);
        const ret = ex.guest_read32((ebp + 4) >>> 0) >>> 0;
        if (!ret) break;
        frames += `\n    frame ${i}: ${hex(ret)} (${name(ret)})`;
        ebp = ex.guest_read32(ebp) >>> 0;
      }
    }
    return `last block ${hex(prev)} (${name(prev)})` +
      (prev2 ? `, before it ${hex(prev2)} (${name(prev2)})` : '') +
      reg('eax', ex.get_eax) + reg('ecx', ex.get_ecx) + reg('edx', ex.get_edx) +
      reg('esi', ex.get_esi) + reg('esp', ex.get_esp) + frames;
  }

  logToUI(msg) {
    if (typeof window !== 'undefined' && window.WINE_RUNTIME_LOGGING === false) return;
    console.log(msg);
    const el = document.getElementById('log');
    if (!el) return;
    // Appending a text node invalidates layout, and reading scrollHeight on
    // the very next line forces the browser to redo that layout before it can
    // answer. Interleaved once per line over this pane's 2000 nodes, that
    // measured 4.3ms A LINE, against the 26us the same three operations cost
    // when they are not interleaved -- 165x, and enough to saturate the main
    // thread at ~230 lines a second. An API-heavy guest passes that without
    // trying: Warcraft III makes ~690k Win32 calls in 40s, and every input
    // event logs a line of its own.
    //
    // Buffer the text and touch the DOM at most every 100ms: one
    // append and one scroll for the whole frame, however many lines arrived
    // in it. Where there is no requestAnimationFrame -- the vm context
    // test-runtime-log-toggle.js runs host.js in -- write through
    // synchronously, so "the line reached the pane" stays observable on the
    // call itself.
    const MAX_LOG_LINES = 2000;
    const queue = this._logQueue || (this._logQueue = []);
    queue.push(msg);
    // The pane never shows more than MAX_LOG_LINES, so text queued beyond
    // that within one frame is work whose result is discarded before anyone
    // could see it.
    if (queue.length > MAX_LOG_LINES) queue.splice(0, queue.length - MAX_LOG_LINES);
    if (this._logFlushQueued) return;
    const flush = () => {
      this._logFlushQueued = false;
      if (typeof requestAnimationFrame === 'function') this._nextLogPaint = performance.now() + 100;
      const pane = document.getElementById('log');
      const lines = this._logQueue;
      this._logQueue = [];
      if (!pane || !lines.length) return;
      const node = document.createTextNode(lines.join('\n') + '\n');
      pane.appendChild(node);
      // Track lines per appended node. The cap is a number of LINES, and one
      // node now holds a whole frame's worth, so trimming by childNodes would
      // drop an unpredictable amount of history instead of one line.
      const chunks = this._logChunks || (this._logChunks = []);
      chunks.push({ node, lines: lines.length });
      let total = 0;
      for (const chunk of chunks) total += chunk.lines;
      while (chunks.length > 1 && total > MAX_LOG_LINES) {
        const oldest = chunks.shift();
        total -= oldest.lines;
        if (oldest.node.parentNode === pane) pane.removeChild(oldest.node);
      }
      pane.scrollTop = pane.scrollHeight;
    };
    if (typeof requestAnimationFrame !== 'function') { flush(); return; }
    this._logFlushQueued = true;
    const delay = (this._nextLogPaint || 0) - performance.now();
    if (delay > 0) setTimeout(() => requestAnimationFrame(flush), delay);
    else requestAnimationFrame(flush);
  }

  async ensureUiFontsReady() {
    if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return;
    const loads = [
      document.fonts.load('11px "W95FA"'),
      document.fonts.load('bold 11px "W95FA"'),
      document.fonts.load('12px "W95FA"'),
    ];
    if (document.fonts.ready) loads.push(document.fonts.ready);
    try {
      await Promise.race([
        Promise.all(loads),
        new Promise(resolve => setTimeout(resolve, 3000)),
      ]);
    } catch (_) {}
  }

  // Startup cancellation (docs/lifecycle.md §4). init() checks this after
  // each await that cannot be aborted -- the same points the WAT applet path
  // always checked -- so a stop during boot ends the boot there instead of
  // running compile, instantiate and Worker start to completion first. The
  // x86 error is an AbortError, which the launcher treats as a cancel.
  _throwIfStartupStopped(stage) {
    if (!this._stopped) return;
    if (this._watAppRequested) throw new Error('Applet startup canceled');
    const error = new Error(`Startup canceled: host stopped during ${stage}`);
    error.name = 'AbortError';
    throw error;
  }

  // Opt in before init: the original bytes must be transformed before the
  // page instance AND every real guest Worker are instantiated.
  enableBrowserSnapshots(options) {
    if (this.instance || this.memory || this._browserSnapshotOwner) throw new Error('browser snapshots must be armed before init');
    if (!globalThis.BrowserSnapshotOwner) throw new Error('browser snapshot modules are not loaded');
    this._browserSnapshotOwner = new globalThis.BrowserSnapshotOwner(this, options);
    return this._browserSnapshotOwner;
  }

  async init(canvas) {
    const bootPerf = typeof window !== 'undefined' && window.WinePerf;
    bootPerf?.markBoot?.('init');
    // An explicitly armed Redline launch cannot drop its admission request
    // across an await or silently continue through cooperative fallback.
    const redlineStartup = typeof window !== 'undefined' && window.WINE_REDLINE_STARTUP;
    if (this._d3dimGpsObservation) await this._d3dimGpsObservation.cancel('process-reinitialized');
    this._d3dimGpsObservation=null;
    this._d3dimPublicationJoin?.retire('process-reinitialized');
    // A published child can be terminated before the shell reaches init.
    // Never replace that identity and boot a second, untracked incarnation.
    if (this._processObject.pending) {
      if (this._processObject.exited) {
        const error = new Error('Startup canceled: child terminated before init');
        error.name = 'AbortError';
        throw error;
      }
      this._processObject.wine = this;
      this._processObject.pending = false;
    }
    if (this._processObject.exited) {
      // Reinitialization is a fresh tree incarnation. Old retained references
      // must never become references to this replacement process.
      this._processDirectory = new Map();
      this._processObject = { pid: this.processId, directory: this._processDirectory,
        wine: this, exited: false, exitCode: 259 };
      this._processDirectory.set(this.processId, this._processObject);
      delete this._exitCode;
    }
    const compileEl = typeof document !== 'undefined' && document.getElementById('compile-status');
    let showTimeout = null;
    const cacheWarm = !!WineAssembly._wasmModulePromise;
    // A launch with a launch window (lib/launch-progress.js) already says
    // "Preparing emulator" -- and only after 500ms; this box would flash at
    // 100ms on top of it.
    const launchUi = typeof globalThis !== 'undefined' ? globalThis.wineLaunchUi : null;
    const launchWindowOwns = !!(launchUi && launchUi.current && launchUi.current.status === 'pending');
    if (compileEl && !cacheWarm && !launchWindowOwns) {
      showTimeout = setTimeout(() => {
        compileEl.style.display = 'block';
      }, 100);
    }
    const fontsReady = this.ensureUiFontsReady();
    const wasmReady = WineAssembly.getWasmModule(this._browserSnapshotOwner);
    const apiTableReady = !this.apiTable ? (async () => {
      try {
        const r = await fetch(WineAssembly.versionedUrl('src/api_table.json'));
        this.apiTable = await r.json();
      } catch (e) {
        console.warn('[host] failed to load api_table.json:', e);
        this.apiTable = [];
      }
    })() : Promise.resolve();
    const [, wasmModule] = await Promise.all([fontsReady, wasmReady, apiTableReady]);
    this._throwIfStartupStopped('compile');
    if (showTimeout) clearTimeout(showTimeout);
    if (compileEl) compileEl.style.display = 'none';
    // Load api_table.json so resolve_ordinal can map ordinal imports (e.g.
    // COMCTL32#17 -> InitCommonControls) to real handler IDs. Without this
    // every ordinal call crashes as "<ord> unimplemented".
    const imports = this.getImports();

    // Make deterministic Wine/ANAKRON bitmap stock fonts available before
    // guest code can issue its first GDI text call. WAT installs each FON lazily.
    await this.loadFiles([
      {
        url: 'fonts/System.fon',
        vfsPath: 'c:\\windows\\fonts\\system.fon',
      },
      {
        url: 'fonts/MSSansSerif.fon',
        vfsPath: 'c:\\windows\\fonts\\mssansserif.fon',
      },
      {
        url: 'fonts/Fixedsys.fon',
        vfsPath: 'c:\\windows\\fonts\\fixedsys.fon',
      },
      {
        url: 'fonts/Courier.fon',
        vfsPath: 'c:\\windows\\fonts\\courier.fon',
      },
      {
        url: 'fonts/Terminal.fon',
        vfsPath: 'c:\\windows\\fonts\\terminal.fon',
      },
    ], { required: true });

    // Scalable faces mount under the filenames a real C:\WINDOWS\FONTS had, so
    // WAT opens ARIAL.TTF the way Win98 GDI did and never learns that
    // Liberation Sans is what answers. Without these the WAT TrueType
    // rasterizer has nothing to rasterize and every scalable face silently
    // falls back to Canvas - which still draws text, in whatever the host
    // machine happens to have, at whatever metrics it happens to use.
    await this.loadSubstituteFonts();
    this._throwIfStartupStopped('fonts');

    // Create shared memory externally. 8192 pages (512MB) is what every device
    // gets; an app that has been measured to exhaust the 316MB sparse backing
    // pool may ask for more with `bigMemory: true` in lib/apps.js, and
    // everything above 0x20000000 becomes the extension backing window. The
    // import is (memory 8192 32768 shared), so the same wasm accepts any of
    // these, and a device that cannot spare the pages simply fails here
    // instead of mysteriously later -- so step down rather than refusing to
    // launch at all, and let the app hit the original ceiling.
    //
    // 2GB rather than 1GB because B&W2's land load was measured needing it:
    // 792MB of backing live when the loader asks for one more 430MB range,
    // against the 828MB a 1GB memory provides.
    const ladder = this.bigMemory ? [32768, 16384, 8192] : [8192];
    let lastError = null;
    for (const pages of ladder) {
      try {
        this.memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
        lastError = null;
        break;
      } catch (e) {
        lastError = e;
        console.warn(`[wine] ${pages / 16}MB guest memory refused (${e && e.message})`);
      }
    }
    if (lastError) throw lastError;
    imports.host.memory = this.memory;
    // Kept so stop() can put it back to null. Every closure in getImports()
    // captures this object, and several of them outlive the app (the audio
    // unlock listener on window, the DX present hook), so `host.memory` is
    // the reference that actually pins the 512MB -- see _releaseGuestMemory.
    this._hostImports = imports.host;

    // THE WASM AND lib/region-map.generated.js ARE ONE MAP IN TWO PLACES.
    // Since wave 3 the bases in both are the region allocator's output, so an
    // artifact built against a different placement than the mirror this page
    // loaded does not fail: every host import reads guest memory at the address
    // the mirror names, the guest wrote it somewhere else, and the app draws a
    // plausible wrong picture. The build stamps the layout fingerprint into a
    // `wine-region-layout` custom section (tools/region-layout-hash.js) for
    // exactly this comparison — the commonest way to get here is a deploy that
    // shipped a rebuilt build/wine-assembly.wasm beside a stale mirror, or the
    // reverse.
    //
    // ABSENT is not a mismatch HERE, and no longer lets `?compile-wat` through
    // unchecked. Worker-compiled bytes carry no section (nothing stamps one
    // there, and hashing in a browser needs crypto.subtle, which plain-http LAN
    // pages do not have), so that path is checked at COMPILE time instead, in
    // _assertSourceBuildLayout, against the placement the Worker sends back
    // with the bytes. What is still reported-and-allowed here is an artifact
    // built before the section landed — refusing those would fail a build that
    // simply predates the check.
    {
      const sections = WebAssembly.Module.customSections(wasmModule, 'wine-region-layout');
      const stamped = sections.length ? new TextDecoder().decode(sections[0]) : null;
      const mirror = (typeof RegionMap !== 'undefined' && RegionMap && RegionMap.LAYOUT_HASH) || null;
      if (stamped && mirror && stamped !== mirror) {
        throw new Error(`[host] region layout MISMATCH: the wasm was built for layout ${stamped}, ` +
          `lib/region-map.generated.js describes ${mirror}. The two halves of the memory map ` +
          `disagree about where the regions are; every host import would read the wrong bytes ` +
          `and the app would draw a plausible wrong picture. Rebuild both ` +
          `(bash tools/build.sh regenerates the mirror and the artifact together).`);
      }
      if (!stamped) {
        console.warn('[host] wasm carries no wine-region-layout section; ' +
          'cannot verify it matches lib/region-map.generated.js');
      }
    }

    bootPerf?.markBoot?.('moduleReady');
    if (bootPerf?.probeOptions) this._perfProbe = GuestRpc.instrumentGuest(imports, bootPerf.probeOptions);
    this.instance = await WebAssembly.instantiate(wasmModule, imports);
    if (this._perfProbe) this._perfProbe.attach(this.instance.exports);
    bootPerf?.markBoot?.('instantiated');
    this.instance = RenderWorker.observeInstance(this.instance, () => this._d3dimWriterObservation);
    if (this.renderer) {
      (this.renderer._pointerProcessOwners ||= new WeakMap()).set(this.instance, this._processObject);
    }
    this._browserSnapshotOwner?.addInstance(this.instance, 'main', 0);
    if (this._stopped) {
      this.stop();
      this._throwIfStartupStopped('instantiate');
    }
    if (this.instance.exports.set_process_id) {
      this.instance.exports.set_process_id(this.processId);
    }
    // App-specific page-index layouts: workerHeavyCodeCache trades main slots
    // for worker slots (256/32); expandedWorkerCodeCache preserves main512
    // and reserves worker code tails for extra indexes (512/32,624KiB code).
    // Expanded takes precedence if both are requested. Shared process-wide,
    // so it must be set
    // here, before the first decode and before any guest thread (or a
    // Worker-hosted main) runs init_thread.
    if ((this.expandedWorkerCodeCache || this.workerHeavyCodeCache) &&
        this.instance.exports.set_page_index_layout) {
      this.instance.exports.set_page_index_layout(this.expandedWorkerCodeCache ? 2 : 1);
    }
    // Decode-time superop switches, applied before the first decode. These are
    // per-instance mut globals, so a worker thread has to be told separately
    // (see thread-manager.js) or an A/B measures the folded build on one side.
    if (window.WineSuperops && this.instance.exports.set_rle_run) {
      this.instance.exports.set_rle_run(window.WineSuperops.rleRun === false ? 0 : 1);
    }
    if ((this.reservedPageFaults || this.nullPageFaults) && this.instance.exports.set_fault_unmapped) {
      this.instance.exports.set_fault_unmapped(this.reservedPageFaults ? 5 : 4);
    }
    // The micro-op tier (07d/07e). Not decode-time: a hot head is compiled on
    // its 256th entry whenever the tier is on, and turning it off flushes every
    // program, so setUop() below can flip it on a running app too.
    const uop = (this.uop !== false &&
      !(window.WineSuperops && window.WineSuperops.uop === false)) ? 1 : 0;
    if (this.instance.exports.set_uop) this.instance.exports.set_uop(uop);
    const aggressiveStack = (uop && (this.aggressiveStack === true ||
      (window.WineSuperops && window.WineSuperops.aggressiveStack === true))) ? 1 : 0;
    if (this.instance.exports.set_aggressive_stack) this.instance.exports.set_aggressive_stack(aggressiveStack);
    // Kind 34, the XMM forms in the tier (compile-time; on by default since
    // 2026-12-12, ?no-uop-sse turns it off: docs/uop-tier-design.md §43).
    const uopSse = (uop && !(window.WineSuperops && window.WineSuperops.uopSse === false)) ? 1 : 0;
    if (this.instance.exports.set_uop_sse) this.instance.exports.set_uop_sse(uopSse);
    // ?uop-mmx=decline (2) / ?no-uop-mmx (0): kind 27, MMX in the tier
    // (compile-time, default 1 = lowered).
    const uopMmxArg = window.WineSuperops && window.WineSuperops.uopMmx;
    const uopMmx = (uop && (uopMmxArg === 0 || uopMmxArg === 2)) ? uopMmxArg : 1;
    if (uopMmx !== 1 && this.instance.exports.set_uop_mmx) this.instance.exports.set_uop_mmx(uopMmx);
    // ?uop-opt=MASK: the stacked optimizer passes (07d $uop_opt, compile-time).
    // Without it the module's default mask stands, and that mask (not 0) is
    // what spawned threads inherit below: recording 0 ran every guest thread
    // with the optimizer off.
    const uopOptArg = (uop && window.WineSuperops && Number.isFinite(window.WineSuperops.uopOpt))
      ? (window.WineSuperops.uopOpt >>> 0) : null;
    if (uopOptArg !== null && this.instance.exports.set_uop_opt) this.instance.exports.set_uop_opt(uopOptArg);
    const uopOpt = uopOptArg !== null ? uopOptArg
      : (this.instance.exports.get_uop_opt ? (this.instance.exports.get_uop_opt() >>> 0) : 0);
    // ?uop-opt2=MASK: the second mask word (07d $uop_opt2), same contract.
    const uopOpt2Arg = (uop && window.WineSuperops && Number.isFinite(window.WineSuperops.uopOpt2))
      ? (window.WineSuperops.uopOpt2 >>> 0) : null;
    if (uopOpt2Arg !== null && this.instance.exports.set_uop_opt2) this.instance.exports.set_uop_opt2(uopOpt2Arg);
    const uopOpt2 = uopOpt2Arg !== null ? uopOpt2Arg
      : (this.instance.exports.get_uop_opt2 ? (this.instance.exports.get_uop_opt2() >>> 0) : 0);
    // The hot XMM forms as native 07d ops (with kind 34; on by default,
    // ?no-uop-sse-native turns it off).
    const uopSseNative = (uopSse && !(window.WineSuperops && window.WineSuperops.uopSseNative === false)) ? 1 : 0;
    if (this.instance.exports.set_uop_sse_native) this.instance.exports.set_uop_sse_native(uopSseNative);
    // The call-indirect retry (07e, on by default; ?no-uop-icall-retry turns
    // it off: docs/uop-tier-design.md §46).
    const uopIcallRetry = (uop && !(window.WineSuperops && window.WineSuperops.uopIcallRetry === false)) ? 1 : 0;
    if (this.instance.exports.set_uop_icall_retry) this.instance.exports.set_uop_icall_retry(uopIcallRetry);
    // The budget clock (05-alu $branch_clock): one block of budget per executed
    // x86 branch instead of per decoded block end. See index.html for why the
    // browser wants it; ?block-clock is the A/B arm.
    const branchClock = (window.WineSuperops && window.WineSuperops.branchClock === true) ? 1 : 0;
    if (this.instance.exports.set_branch_clock) this.instance.exports.set_branch_clock(branchClock);
    const smcSameBlock = (this.smcSameBlock === true ||
      (window.WineSuperops && window.WineSuperops.smcSameBlock === true)) ? 1 : 0;
    if (this.instance.exports.set_smc_same_block) this.instance.exports.set_smc_same_block(smcSameBlock);
    // The Delphi RTTI/LStr helper fold (handler 395): on by default,
    // ?no-delphi-fold turns it off. Decode-time.
    const delphiFold = (window.WineSuperops && window.WineSuperops.delphiFold === false) ? 0 : 1;
    if (this.instance.exports.set_delphi_fold) this.instance.exports.set_delphi_fold(delphiFold);
    const gmFold = window.WineSuperops?.gmFold;
    const setGmFold = Number.isInteger(gmFold) && typeof this.instance.exports.set_gm_fold === 'function';
    if (setGmFold) this.instance.exports.set_gm_fold(gmFold);
    // Trace heads: hot heads with no back edge become forward traces
    // (07e $uc_form_trace) instead of no-backedge declines. On by default;
    // ?no-uop-trace-heads turns them off.
    const uopTraceHeads = (uop && !(window.WineSuperops && window.WineSuperops.uopTraceHeads === false)) ? 1 : 0;
    if (this.instance.exports.set_uop_trace_heads) this.instance.exports.set_uop_trace_heads(uopTraceHeads);
    const cpuSSE = this.cpuSSE === true ? 1 : 0;
    if (this.instance.exports.set_cpu_sse) this.instance.exports.set_cpu_sse(cpuSSE);
    const x87Double = this.x87Double === true ? 1 : 0;
    if (this.instance.exports.set_x87_double) this.instance.exports.set_x87_double(x87Double);
    const presentCap = Math.max(0, this.presentCap | 0);
    if (this.instance.exports.set_present_cap) this.instance.exports.set_present_cap(presentCap);
    const spinParkK = Number.isInteger(this.spinParkK) ? this.spinParkK : null;
    if (spinParkK !== null && this.instance.exports.set_spin_park_k) this.instance.exports.set_spin_park_k(spinParkK);
    const uopHotAge = (this.uopGate && Number.isInteger(this.uopGate.age)) ? this.uopGate.age : null;
    if (uopHotAge !== null && this.instance.exports.set_uop_hot_age) this.instance.exports.set_uop_hot_age(uopHotAge);
    const uopStrikeRegime = Number.isInteger(this.uopGate?.strikeRegime) ? this.uopGate.strikeRegime : null;
    if (uopStrikeRegime !== null && this.instance.exports.set_uop_strike_regime) {
      this.instance.exports.set_uop_strike_regime(uopStrikeRegime);
    }
    const presentPaceMode = this.presentPace === 'deadline' ? 0 : 1;
    if (this.instance.exports.set_present_pace_mode) {
      this.instance.exports.set_present_pace_mode(presentPaceMode);
    }
    // ?mm-thread[=0] and ?async-mm[=0] override the app's timeSetEvent
    // delivery, so the two models can be A/B'd on one app without an edit.
    try {
      const q = new URLSearchParams(location.search);
      if (q.has('mm-thread')) this.mmTimerThread = q.get('mm-thread') !== '0';
      if (q.has('async-mm')) this.asyncMultimediaTimer = q.get('async-mm') !== '0';
    } catch (_) {}
    // Process-wide (shared memory), so the main instance setting it reaches a
    // guest Worker too; set before any guest code can call timeSetEvent.
    if (this.instance.exports.set_mm_timer_thread_mode) {
      this.instance.exports.set_mm_timer_thread_mode(this.mmTimerThread ? 1 : 0);
    }
    // Shared with guest Workers; set once before any guest window is created.
    if (this.instance.exports.set_desktop_color_depth) {
      this.instance.exports.set_desktop_color_depth([8, 16].includes(this.desktopColorDepth) ? this.desktopColorDepth : 32);
    }
    // A registry entry may pin the process ANSI code page (`ansiCodePage`
    // in lib/apps.js): every A-surface conversion — MultiByteToWideChar,
    // the GDI text funnels — keys off this one global, and a DBCS app's
    // text is one-byte-per-character mojibake under the CP1252 default.
    // The WAT setter validates against the supported set, so an unknown
    // page is ignored rather than fatal. init() precedes loadExe, so the
    // PE and everything the loader converts see the pinned page.
    const ansiCodePage = Number.isFinite(this.ansiCodePage) ? this.ansiCodePage | 0 : 0;
    if (ansiCodePage && this.instance.exports.set_ansi_code_page) {
      this.instance.exports.set_ansi_code_page(ansiCodePage);
    }
    this._wasmModule = wasmModule;
    // Kept so an experimental guest worker can be handed the SAME host import
    // table this instance uses — the point of the broker is that there is one
    // implementation of every host call, not two.
    this._mainImports = imports;
    await this._maybeStartGuestWorker(wasmModule);
    if (redlineStartup) {
      try {
        await redlineStartup.park(this);
      } catch (error) {
        const retirement = await this._stopGuestRuntime();
        redlineStartup.retired(retirement);
        if (retirement && !retirement.ok) error.cleanupError = retirement.error;
        throw error;
      }
    }
    this._throwIfStartupStopped('guest worker start');
    // D3DIM (DX2-7) is always GPU stream v2: the WAT producer lowers it and
    // host-imports' gpu_stream_kick builds the bridge on the first kick, on
    // the executor the page's GPU select names (WebGL, falling back to the
    // software executor on a device without it).
    // In real-thread mode slot 0 owns a second WASM instance in a Worker.
    // Configure that live decoder too; the browser-thread instance above is
    // then only an ownership token and host-call mirror.
    if (this.guestWorker) {
      if ((this.reservedPageFaults || this.nullPageFaults) && this.instance.exports.set_fault_unmapped) {
        await this.guestWorker.callExport('set_fault_unmapped', this.reservedPageFaults ? 5 : 4);
      }
      if (this.instance.exports.set_uop) {
        await this.guestWorker.callExport('set_uop', uop);
      }
      if (this.instance.exports.set_aggressive_stack) {
        await this.guestWorker.callExport('set_aggressive_stack', aggressiveStack);
      }
      if (this.instance.exports.set_uop_sse) {
        await this.guestWorker.callExport('set_uop_sse', uopSse);
      }
      if (uopMmx !== 1 && this.instance.exports.set_uop_mmx) {
        await this.guestWorker.callExport('set_uop_mmx', uopMmx);
      }
      if (uopOptArg !== null && this.instance.exports.set_uop_opt) {
        await this.guestWorker.callExport('set_uop_opt', uopOpt);
      }
      if (uopOpt2Arg !== null && this.instance.exports.set_uop_opt2) {
        await this.guestWorker.callExport('set_uop_opt2', uopOpt2);
      }
      if (this.instance.exports.set_uop_sse_native) {
        await this.guestWorker.callExport('set_uop_sse_native', uopSseNative);
      }
      if (this.instance.exports.set_branch_clock) {
        await this.guestWorker.callExport('set_branch_clock', branchClock);
      }
      if (this.instance.exports.set_smc_same_block) {
        await this.guestWorker.callExport('set_smc_same_block', smcSameBlock);
      }
      if (this.instance.exports.set_delphi_fold) {
        await this.guestWorker.callExport('set_delphi_fold', delphiFold);
      }
      if (setGmFold) await this.guestWorker.callExport('set_gm_fold', gmFold);
      if (this.instance.exports.set_uop_trace_heads) {
        await this.guestWorker.callExport('set_uop_trace_heads', uopTraceHeads);
      }
      if (this.instance.exports.set_cpu_sse) {
        await this.guestWorker.callExport('set_cpu_sse', cpuSSE);
      }
      if (this.instance.exports.set_x87_double) {
        await this.guestWorker.callExport('set_x87_double', x87Double);
      }
      if (this.instance.exports.set_present_cap) {
        await this.guestWorker.callExport('set_present_cap', presentCap);
      }
      if (spinParkK !== null && this.instance.exports.set_spin_park_k) {
        await this.guestWorker.callExport('set_spin_park_k', spinParkK);
      }
      if (uopHotAge !== null && this.instance.exports.set_uop_hot_age) {
        await this.guestWorker.callExport('set_uop_hot_age', uopHotAge);
      }
      if (uopStrikeRegime !== null && this.instance.exports.set_uop_strike_regime) {
        await this.guestWorker.callExport('set_uop_strike_regime', uopStrikeRegime);
      }
      if (this.instance.exports.set_present_pace_mode) {
        await this.guestWorker.callExport('set_present_pace_mode', presentPaceMode);
      }
      if (ansiCodePage && this.instance.exports.set_ansi_code_page) {
        await this.guestWorker.callExport('set_ansi_code_page', ansiCodePage);
      }
    }
    if (this.renderer) {
      this.renderer.wasm = this.instance;
      this.renderer.wasmMemory = this.memory;
      this.renderer.mainWasm = this.instance;
      this.renderer.mainWasmMemory = this.memory;
    }

    // Create ThreadManager
    const self = this;
    const makeWorkerImports = (tid) => {
      const mainCtx = self.hostCtx || self._helpCtx || {};
      const traceApiNames = (typeof window !== 'undefined' && window.__waTraceApiNames)
        ? window.__waTraceApiNames
        : null;
      let workerInstance = null;
      // The filesystem, the LAN wire, the GDI table and the audio device all
      // belong to the process rather than to a thread, and which ones those
      // are is stated once in lib/worker-imports.js so this host and the CLI
      // cannot quietly disagree. The rest of the options are per-thread by
      // nature: this worker's own instance, and its id.
      const wi = self.getImports(Object.assign(processSharedCtx(mainCtx), {
        // Cooperative threads share the in-page WebGL D3DIM owner, calling it
        // with their own instance's exports (describe/decode scratch).
        // D3DIM on GPU stream v2 needs no host command object: every
        // instance produces into the one shared ring (src/09abg-d3dim-gps.wat).
        d3dCommands: null,
        detached: true,
        instance: () => workerInstance || self.instance,
        exports: () => workerInstance ? workerInstance.exports : self.instance.exports,
        threadId: tid,
      }));
      wi.__setInstance = (instance) => { workerInstance = instance; self._browserSnapshotOwner?.addInstance(instance, 'coop', tid); };
      wi.__initializeCooperative = () => {
        // Siblings share the ring, so CPU barriers must be global ones.
        self.instance.exports.d3dim_gpu_cooperative_enable();
        workerInstance.exports.d3dim_gpu_cooperative_enable();
      };
      wi.host.memory = self.memory;
      const markAudioThread = () => {
        if (self.threadManager && self.threadManager.markAudioThread) {
          self.threadManager.markAudioThread(tid, 1500);
        }
      };
      for (const name of [
        'wave_out_open', 'wave_out_write', 'wave_out_schedule_done',
        'wave_out_reset', 'wave_out_close',
        'voice_open', 'voice_write_stream', 'voice_play_ring', 'voice_refresh_ring',
        'voice_stop', 'voice_close',
      ]) {
        const orig = wi.host[name];
        if (typeof orig !== 'function') continue;
        wi.host[name] = (...args) => {
          markAudioThread();
          return orig(...args);
        };
      }
      // Shared decode and the "the return belongs to the call just logged"
      // latch; what stays here is this host's own policy — trace only the
      // names the debug toolbar asked for, and print nothing when it asked for
      // none.
      const workerApiLog = makeWorkerApiLogger({
        getBuffer: () => self.memory.buffer,
        threadId: tid,
        shouldLog: (name) => !!(traceApiNames && traceApiNames.size && traceApiNames.has(name)),
        emit: (line) => console.log(line),
      });
      wi.host.log = workerApiLog.log;
      const captureWin16FarFault = wi.__captureWin16FarFault;
      wi.host.log_i32 = value => {
        if (!captureWin16FarFault(value)) workerApiLog.log_i32(value);
      };
      wi.host.log_eip = (eip) => {
        if (typeof window !== 'undefined' && typeof window.__waProfileEipHit === 'function') {
          window.__waProfileEipHit(eip >>> 0, tid | 0);
        }
      };
      wi.host.exit = () => {};
      return wi;
    };
    this.threadManager = new ThreadManager(this._wasmModule, this.memory, this.instance, makeWorkerImports, {
      threadSnapshotSystemComplete: () => !WineAssembly._threadSnapshotSystemIncomplete,
      // Opt-in from the debug toolbar. Passing the guest-worker host is what
      // actually switches schedulers: with it, each CreateThread becomes a real
      // Worker; without it (no isolation, CLI, Safari private) ThreadManager runs
      // the cooperative one and says so.
      workerBackend: this.guestWorker || null,
      // Spawned guest threads take the app's NULL-guard-page rule too.
      faultUnmapped: this.reservedPageFaults ? 5 : this.nullPageFaults ? 4 : 0,
      threadsRequested: !!(typeof window !== 'undefined' && window.WINE_THREADS),
      // So a trapped thread's EIP prints as a module and an offset. In worker
      // mode a DLL's load address depends on load order, so the raw number is
      // different every run and matches nothing in a disassembly.
      describeAddr: (addr) => self.describeAddr(addr),
      // Worker threads take their hwnd slice out of this app's range, so that
      // every window an app owns -- whichever thread put it up -- answers to
      // the one range test that teardown and input routing both use.
      hwndBase: () => self._hwndBase || 0x10001,
      // For servicing a spawned thread's io_wait park (a provider-backed
      // ReadFile off a mounted ISO). Read late: the VFS is attached to the
      // help context after init().
      getVfs: () => (self._helpCtx && self._helpCtx.vfs) || null,
      fillIoRead: (vfs, pending) => self._fillParkedRead(vfs, pending),
      hasMessage: () => !!(self.renderer && self.renderer.inputQueue && self.renderer.inputQueue.length),
      now: () => self.renderer && self.renderer._profileNow ? self.renderer._profileNow() : Date.now(),
      waitNow: () => self._guestAudioClockRawMs(self.hostCtx && self.hostCtx.sharedAudio),
      resolveThreadSendExternalYield: async (link, r, captured, inspectNames) => {
        if (captured) {
          const findDll = r.yield === 3 ? async (fileName, dllName) => {
            for (const p of [`binaries/dlls/${fileName}`, `binaries/plugins/${fileName}`]) {
              try {
                const response = await fetch(p);
                if (response.ok) return new Uint8Array(await response.arrayBuffer());
              } catch (_) {}
            }
            const vfs = self._helpCtx && self._helpCtx.vfs;
            for (const p of [dllName.toLowerCase(), 'c:\\' + fileName, 'c:\\plugins\\' + fileName]) {
              const entry = vfs && vfs.files.get(p);
              if (entry && entry.data) return entry.data;
            }
            return null;
          } : async (_name, fullName) => (await self._resolveDllBytes(fullName)).dllBytes;
          const prepared = await ProcessBoot.prepareScopedLibrary(captured, findDll, self._exeBytes || null, inspectNames);
          prepared.publish = result => {
            ProcessBoot.publishScopedDlls(self, self.instance.exports, self.memory.buffer, result, console.log);
          };
          return prepared;
        }
        if (r.yield === 3) await self._handleComDllLoadThreaded(link);
        else if (r.yield === 5) await self._handleLoadLibraryThreaded(link);
        else return false;
        return true;
      },
      onThreadExit: (info) => self._onThreadExit(info),
      profileThreadRun: (info) => {
        if (typeof window !== 'undefined' && typeof window.__waProfileThreadRun === 'function') {
          window.__waProfileThreadRun(info);
        }
      },
    });
    this.threadManager.bindEventTree(this._eventTreeNamespace);
    this._eventTreeNamespace = null;
    if (this._processObject.mainThread) {
      // Suspend/Resume may already have used the parent's primary handle.
      const suspendCount = this._processObject.mainThread.suspendCount || 0;
      Object.assign(this._processObject.mainThread, this.threadManager._mainThreadState, { suspendCount });
      this.threadManager._mainThreadState = this._processObject.mainThread;
    } else this._processObject.mainThread = this.threadManager._mainThreadState;
    const serviceCooperativeDllYield = ex => ProcessBoot.serviceLoadLibraryYieldSync({
      exports: ex, memoryBuffer: this.memory.buffer, resourceHost: this, log: console.log,
      onLoadLibraryYield: serviceCooperativeDllYield,
      advanceGuestTime: ms => this._advanceGuestTickMs(ms, this.hostCtx && this.hostCtx.sharedAudio),
      findDllSync: (fileName, fullName) => this._findDllBytesSync(fileName, fullName),
    });
    this.threadManager._serviceDllYield = serviceCooperativeDllYield;

    // Arm `g` (default on): one shared clock that stands at the earliest
    // overdue timed-sleep deadline (see ThreadManager). Not in frozen mode,
    // whose clock only moves when the agent steps it.
    this.threadManager.processCtl = this._processCtl;
    this.threadManager.deadlineClock = !this._frozen && this._schedArm('g');
    // Its real time is continuous, not the stepped batch clock: the audible
    // cursor it is compared against moves continuously too, and a stepped
    // base shows a sleeper the cursor as it was at the last step instead.
    if (this.threadManager.deadlineClock) {
      this.threadManager._realWaitNow = () => self._guestContinuousMs(self.hostCtx && self.hostCtx.sharedAudio);
    }
    // Future CreateThread instances need the same decoder configuration. A
    // mutable WASM global is instance-local, including the meaningful OFF=0.
    this.threadManager.recordInheritedWasmGlobal('set_uop', uop);
    this.threadManager.recordInheritedWasmGlobal('set_aggressive_stack', aggressiveStack);
    this.threadManager.recordInheritedWasmGlobal('set_uop_sse', uopSse);
    this.threadManager.recordInheritedWasmGlobal('set_uop_mmx', uopMmx);
    this.threadManager.recordInheritedWasmGlobal('set_uop_opt', uopOpt);
    if (this.instance.exports.set_uop_opt2) this.threadManager.recordInheritedWasmGlobal('set_uop_opt2', uopOpt2);
    this.threadManager.recordInheritedWasmGlobal('set_uop_sse_native', uopSseNative);
    this.threadManager.recordInheritedWasmGlobal('set_branch_clock', branchClock);
    this.threadManager.recordInheritedWasmGlobal('set_smc_same_block', smcSameBlock);
    this.threadManager.recordInheritedWasmGlobal('set_delphi_fold', delphiFold);
    if (setGmFold) this.threadManager.recordInheritedWasmGlobal('set_gm_fold', gmFold);
    this.threadManager.recordInheritedWasmGlobal('set_uop_trace_heads', uopTraceHeads);
    this.threadManager.recordInheritedWasmGlobal('set_cpu_sse', cpuSSE);
    this.threadManager.recordInheritedWasmGlobal('set_x87_double', x87Double);
    this.threadManager.recordInheritedWasmGlobal('set_present_cap', presentCap);
    if (spinParkK !== null) this.threadManager.recordInheritedWasmGlobal('set_spin_park_k', spinParkK);
    if (uopHotAge !== null) this.threadManager.recordInheritedWasmGlobal('set_uop_hot_age', uopHotAge);
    if (uopStrikeRegime !== null) this.threadManager.recordInheritedWasmGlobal('set_uop_strike_regime', uopStrikeRegime);
    this.threadManager.recordInheritedWasmGlobal('set_present_pace_mode',
      this.presentPace === 'deadline' ? 0 : 1);

    // A room address is a property of this whole process, and the guest reads
    // it the moment it opens a socket, so it has to be in place before the
    // program runs rather than when a connection is attempted.
    if (this.vlanLocalIp && this.instance.exports.set_vlan_local_ip) {
      this.instance.exports.set_vlan_local_ip(this.vlanLocalIp | 0);
      if (this.guestWorker) await this.guestWorker.callExport('set_vlan_local_ip', this.vlanLocalIp | 0);
    }
    // Per-app pacing of small virtual-LAN TCP sends (lib/apps.js vlanNagleMs).
    if ((this.vlanNagleMs | 0) > 0 && this.instance.exports.set_vlan_nagle_ms) {
      this.instance.exports.set_vlan_nagle_ms(this.vlanNagleMs | 0);
      if (this.guestWorker) await this.guestWorker.callExport('set_vlan_nagle_ms', this.vlanNagleMs | 0);
    }

    if (canvas && !this.renderer) {
      this.renderer = new Win98Renderer(canvas);
    }
    this._browserSnapshotOwner?.finishInit();
  }

  // Join a virtual LAN room before the guest starts. `wire` is any
  // lib/vlan-wire.js endpoint — a LoopbackWire for two instances in one page,
  // an RtcWire for two people in two browsers. `ip` is this process's address
  // inside the room, as a dotted string.
  //
  // Both have to be set before init(): the wire because host imports capture
  // ctx at instantiate time, the address because the guest may bind a socket
  // on its first slice.
  joinVlan(wire, ip) {
    const address = WineAssembly.parseRoomAddress(ip);
    this._removeVlanWake();
    this.vlanWire = wire || null;
    this.vlanLocalIp = address;
    if (!this._stopped && wire && wire.addArrivalListener) {
      this._vlanWakeUnsubscribe = wire.addArrivalListener(() => {
        if (this._stopped || !this.running || this.vlanWire !== wire) return;
        // A Worker slice may still be in flight, with no delayed step yet.
        // Keep the arrival until its tail schedules; otherwise that tail can
        // install a fresh 50ms park after this wake found nothing to cancel.
        this._vlanWakePending = true;
        this._vlanArrivalEpoch = (this._vlanArrivalEpoch | 0) + 1;
        if (this.threadManager && this.threadManager.netArrived) this.threadManager.netArrived();
        this._wakeStep();
      });
      if (wire.pending && this.running) {
        this._vlanWakePending = true;
        this._wakeStep();
      }
    }
    // hostCtx reads this object's wire through a getter, so every thread that
    // already exists sees the new one; the address is a WASM global and has
    // to be written into each instance.
    if (this.instance && this.instance.exports.set_vlan_local_ip) {
      this.instance.exports.set_vlan_local_ip(this.vlanLocalIp | 0);
    }
    // The guest main worker is not one of ThreadManager's child threads.
    // Keep the browser mirror for future threads, and queue this update on
    // the executing instance before its next slice/network call resumes.
    if (this.guestWorker) {
      this.guestWorker.callExport('set_vlan_local_ip', this.vlanLocalIp | 0)
        .catch(error => this.logToUI('[lan] could not update guest address: ' + error.message));
    }
    if (this.threadManager && this.threadManager.setWasmGlobalAll) {
      this.threadManager.setWasmGlobalAll('set_vlan_local_ip', this.vlanLocalIp | 0);
    }
    // Guest Workers read the inbox depth from shared memory (lib/guest-rpc.js
    // SLOT.NET_*): move that publication to the new wire now, not at the next
    // clock publish.
    for (const broker of new Set([this.guestWorker && this.guestWorker.broker,
      this.threadManager && this.threadManager.workerBackend && this.threadManager.workerBackend.broker])) {
      if (broker && broker.refreshNet) broker.refreshNet();
    }
    return this;
  }

  _removeVlanWake() {
    if (this._vlanWakeUnsubscribe) this._vlanWakeUnsubscribe();
    this._vlanWakeUnsubscribe = null;
    this._vlanWakePending = false;
  }

  static parseRoomAddress(ip) {
    const octets = String(ip || '').split('.').map(Number);
    if (octets.length !== 4 || octets.some(o => !(o >= 0 && o <= 255))) {
      throw new Error(`joinVlan: not an IPv4 address: ${ip}`);
    }
    return octets.reduce((a, o) => ((a << 8) | o) >>> 0, 0) | 0;
  }

  static getWasmModule(snapshotOwner = null) {
    if (snapshotOwner || !WineAssembly._wasmModulePromise) {
      const attempt = (WineAssembly._wasmCompileAttempt || 0) + 1;
      WineAssembly._wasmCompileAttempt = attempt;
      const modulePromise = (async () => {
        const tailCalls = WineAssembly.supportsWasmTailCalls();
        console.log(`[host] wasm tail calls ${tailCalls ? 'enabled' : 'not available; using compatibility dispatch'}`);
        // Debug sessions run directly from a changing worktree. A stable
        // production cache key can otherwise leave Safari executing an older
        // WASM artifact after tools/build.sh replaces the file underneath it.
        const debugFetch = typeof location !== 'undefined' &&
          new URLSearchParams(location.search).has('debug');
        const fetchOptions = debugFetch ? { cache: 'no-store' } : undefined;
        // A LAN phone cannot expose DevTools' network panel here. In an
        // opt-in perf stream, identify the exact bytes this page compiled so
        // a stale artifact/cache can be distinguished from a runtime miss.
        const reportWasmIdentity = typeof location !== 'undefined' &&
          new URLSearchParams(location.search).has('perf-stream');
        if (reportWasmIdentity) globalThis.WINE_WASM_IDENTITY = null;
        const recordWasmIdentity = async (source, bytes) => {
          if (!reportWasmIdentity) return;
          try {
            const hash = await window.watxLauncher.sha256Hex(bytes);
            globalThis.WINE_WASM_IDENTITY = {
              source, sha256: hash, bytes: bytes.byteLength,
            };
            console.log(`[host] wasm ${source} SHA-256 ${hash}`);
          } catch (error) {
            console.warn('[host] unable to hash loaded wasm', error);
          }
        };
        const forceSourceCompile = typeof location !== 'undefined' &&
          new URLSearchParams(location.search).has('compile-wat');
        if (!forceSourceCompile) {
          const artifact = tailCalls
            ? 'build/wine-assembly.wasm'
            : 'build/wine-assembly.compat.wasm';
          try {
            const response = await fetch(WineAssembly.versionedUrl(artifact), fetchOptions);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const bytes = await response.arrayBuffer();
            if (snapshotOwner && (window.WINE_REDLINE_STARTUP || window.WINE_DRAKAN_OBSERVER))
              throw new Error('browser snapshot module selection conflicts with an armed compile observer');
            const snapshotBytes = snapshotOwner ? await snapshotOwner.prepareBytes(bytes) : null;
            const observerBytes = drakanCompileSnapshot(bytes);
            const module = typeof window !== 'undefined' && window.WINE_REDLINE_STARTUP
              ? await window.WINE_REDLINE_STARTUP.compile(bytes)
              : await WebAssembly.compile(snapshotBytes || observerBytes || bytes);
            if (observerBytes) drakanCompiledBytes.set(module, observerBytes);
            await recordWasmIdentity(artifact, bytes);
            return module;
          } catch (error) {
            if (snapshotOwner || (typeof window !== 'undefined' && window.WINE_REDLINE_STARTUP)) throw error;
            console.warn(`[host] unable to load ${artifact}; compiling WAT sources`, error);
          }
        }
        // Source compile goes through the WATX compiler Worker — the
        // Milestone 4 wiring from lib/watx-launcher.js's header. The Worker
        // is already terminated when compile() resolves (it does so in a
        // finally), so its heap is gone BEFORE init() allocates the
        // 8192-page shared memory. Do not move this call later.
        //
        // There is no legacy fallback behind it: the in-page
        // compileWatSnapshot path was retired with the M6 symbolization
        // (commit 24b79256) — the src tree now spells region-symbolic
        // operands that lib/compile-wat.js lowers to `unreachable` traps,
        // so that fallback would compile a module that fails validation, or
        // worse, one that traps mid-app.
        if (typeof window !== 'undefined' && window.watxLauncher) {
          // compileDetailed(mode, options): tailCalls is mode; version/noStore
          // are fetch options — in the first argument they are silently ignored
          // and the source fetch loses its ?v= cache-buster. Detailed rather
          // than compile() because the region placement comes back with the
          // bytes and has to be checked; see below.
          const built = await window.watxLauncher.compileDetailed({ tailCalls }, {
            version: WineAssembly.SOURCE_VERSION,
            workerUrl: WineAssembly.versionedUrl('lib/watx-compile-worker.js'),
            noStore: debugFetch,
            // Diagnostic/low-memory escape hatch: compile cooperatively on the
            // page thread, yielding between compiler stages and function
            // bodies. The default remains a disposable Worker because it can
            // compute in parallel; both paths dispose their compiler realm
            // before Wine allocates shared memory.
            cooperative: typeof location !== 'undefined' &&
              new URLSearchParams(location.search).has('watx-main-thread'),
          });
          WineAssembly._assertSourceBuildLayout(built.layout);
          if (snapshotOwner && (window.WINE_REDLINE_STARTUP || window.WINE_DRAKAN_OBSERVER))
            throw new Error('browser snapshot module selection conflicts with an armed compile observer');
          const snapshotBytes = snapshotOwner ? await snapshotOwner.prepareBytes(built.bytes) : null;
          const observerBytes = drakanCompileSnapshot(built.bytes);
          const module = typeof window !== 'undefined' && window.WINE_REDLINE_STARTUP
            ? await window.WINE_REDLINE_STARTUP.compile(built.bytes)
            : await WebAssembly.compile(snapshotBytes || observerBytes || built.bytes);
          if (observerBytes) drakanCompiledBytes.set(module, observerBytes);
          await recordWasmIdentity('src/main.watx', built.bytes);
          return module;
        }
        throw new Error('wine-assembly artifacts missing and lib/watx-launcher.js is not ' +
          'loaded (in-page legacy source compilation is retired); run `bash tools/build.sh` ' +
          'to produce build/wine-assembly.wasm, or load lib/watx-launcher.js before host.js ' +
          '(see docs/watx-region-safety-design.md §11)');
      })();
      if (snapshotOwner) return modulePromise;
      WineAssembly._wasmModulePromise = modulePromise;
      modulePromise.catch(() => {
        // A transient source update must not poison every later Launch click.
        if (WineAssembly._wasmModulePromise === modulePromise) {
          WineAssembly._wasmModulePromise = null;
        }
      });
    }
    return WineAssembly._wasmModulePromise;
  }

  // ?compile-wat USED TO BE EXEMPT FROM THE MAP CHECK, AND THAT WAS THE WRONG
  // WAY ROUND. The instantiation check below reads a `wine-region-layout`
  // custom section, which only tools/build-compile-wat.js stamps; bytes from
  // the WATX Worker carry none, so `stamped` was null and the host warned and
  // carried on. The exemption landed on the one path where the mismatch is MOST
  // likely: a source build places the regions from whatever src/00-regions.wat
  // says right now, while lib/region-map.generated.js is a committed file that
  // only tools/build.sh regenerates. Editing a region size and hitting reload
  // with ?compile-wat is a two-second round trip that produced a wasm and a
  // mirror describing different maps, and nothing said so — every host import
  // then reads at the mirror's address, the guest wrote at the wasm's, and the
  // app draws a plausible wrong picture rather than failing.
  //
  // It is fixed at the source rather than by relaxing the check: the compile
  // Worker now sends the PLACEMENT back with the bytes. Not a hash of it —
  // hashing needs crypto.subtle, which is undefined outside a secure context,
  // and http://<lan-ip>/?compile-wat is a workflow we use (see the iOS section
  // of CLAUDE.md). Comparing the placement directly is exact, works anywhere,
  // and can name the region that moved.
  //
  // A compiler too old to report regions yields null, which is reported and
  // allowed — same rule as an unstamped artifact.
  static _assertSourceBuildLayout(layout) {
    const mirror = (typeof RegionMap !== 'undefined' && RegionMap && RegionMap.REGIONS) || null;
    if (!layout || !mirror) {
      console.warn('[host] source build did not report its region placement; ' +
        'cannot verify it matches lib/region-map.generated.js');
      return;
    }
    const diffs = [];
    const seen = new Set();
    for (const r of layout) {
      // A span is a transparent named LIMIT containing other regions, owns no
      // bytes and has no mirror entry ($DIRECT_WINDOW). Comparing it would
      // report a missing region on every healthy build.
      if (r.kind === 'span') continue;
      const name = String(r.name).replace(/^\$/, '');
      seen.add(name);
      const m = mirror[name];
      if (!m) { diffs.push(`${name}: compiled at 0x${(r.base >>> 0).toString(16)}, absent from the mirror`); continue; }
      if (m.base !== r.base || m.size !== r.size) {
        diffs.push(`${name}: compiled base 0x${(r.base >>> 0).toString(16)} size 0x${(r.size >>> 0).toString(16)}, ` +
          `mirror base 0x${(m.base >>> 0).toString(16)} size 0x${(m.size >>> 0).toString(16)}`);
      }
    }
    for (const name of Object.keys(mirror)) {
      if (!seen.has(name)) diffs.push(`${name}: in the mirror, not in the compiled map`);
    }
    if (!diffs.length) return;
    const shown = diffs.slice(0, 8).join('\n  ');
    throw new Error(`[host] region layout MISMATCH on a ?compile-wat source build: ` +
      `${diffs.length} region(s) differ between the wasm just compiled from src/00-regions.wat ` +
      `and lib/region-map.generated.js.\n  ${shown}` +
      (diffs.length > 8 ? `\n  ...and ${diffs.length - 8} more` : '') +
      `\nThe two halves of the memory map disagree about where the regions are; every host ` +
      `import would read the wrong bytes and the app would draw a plausible wrong picture. ` +
      `Run \`node tools/gen-region-map.js\` to regenerate the mirror from the declarations ` +
      `(bash tools/build.sh does it too, along with the gate that would have caught this).`);
  }

  static supportsWasmTailCalls() {
    if (WineAssembly._supportsWasmTailCalls !== undefined) {
      return WineAssembly._supportsWasmTailCalls;
    }
    // Minimal module:
    // (module (type (func)) (func (type 0) (return_call 1)) (func (type 0)))
    const probe = new Uint8Array([
      0x00, 0x61, 0x73, 0x6D, 0x01, 0x00, 0x00, 0x00,
      0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
      0x03, 0x03, 0x02, 0x00, 0x00,
      0x0A, 0x09, 0x02, 0x04, 0x00, 0x12, 0x01, 0x0B, 0x02, 0x00, 0x0B,
    ]);
    let ok = false;
    try {
      ok = typeof WebAssembly !== 'undefined' &&
        typeof WebAssembly.validate === 'function' &&
        WebAssembly.validate(probe);
    } catch (_) {
      ok = false;
    }
    WineAssembly._supportsWasmTailCalls = ok;
    return ok;
  }

  _guestToWasmAddress(addr) {
    const ex = this.instance && this.instance.exports;
    if (!ex || !this.memory || !this.memory.buffer || !ex.get_image_base) return -1;
    return HostMemUtils.guestToWasm(
      addr, ex, this.memory, ex.get_image_base() >>> 0);
  }

  // The patch table is lib/app-profiles.js, shared with the CLI harness — it
  // used to be a second hand-copy here, so a patch added on one side never
  // reached the other.
  _applyExeCompatibilityPatches(exeName, launchPrefsHook) {
    const profiles = (typeof window !== 'undefined' && window.appProfiles) ||
      (typeof appProfiles !== 'undefined' ? appProfiles : null);
    if (!profiles || !this.instance) return;
    const buffer = this.memory && this.memory.buffer;
    profiles.applyExeCompatibilityPatches(exeName, this.instance.exports, buffer);
    // Screen-size-driven defaults (an app's own resolution setting, say) come
    // from the same table. The canvas is already sized to the viewport by the
    // time an exe loads, so this is the real screen the guest will see.
    if (profiles.applyLaunchPreferences) {
      const canvas = this.renderer && this.renderer.canvas;
      profiles.applyLaunchPreferences(exeName, this.instance.exports, buffer, {
        hook: launchPrefsHook || null,
        screen: canvas ? { width: canvas.width, height: canvas.height } : null,
      });
    }
  }

  // EXPERIMENTAL: run the guest's main thread in a Worker.
  //
  // Only when the page asked for it AND the document is cross-origin isolated,
  // because a shared WebAssembly.Memory cannot reach a Worker otherwise. Any
  // failure here normally falls back to the single-threaded path rather than
  // taking the launch down with it — single-threaded is a supported mode, not a
  // degraded one (docs/design-real-threads.md §3.6). An explicit owning Quake II
  // observation request requires that owner and must fail closed instead.
  async _maybeStartGuestWorker(wasmModule) {
    if (typeof window === 'undefined') return;
    // Capture the request before any await; changing a page flag during init
    // cannot turn failed required observation into an unobserved launch.
    const quake2ObservationRequired = window.WINE_QUAKE2_LOAD_OBSERVATION === true;
    if (this._watAppRequested) {
      if (quake2ObservationRequired) throw new Error('Quake II owning observation requires an x86 guest');
      return;
    }
    if (!window.WINE_THREADS) {
      if (quake2ObservationRequired) throw new Error('Quake II owning observation requires guest Workers');
      return;
    }
    if (this.threads === false) {
      if (quake2ObservationRequired) throw new Error('Quake II owning observation conflicts with threads: false');
      this.logToUI('[threads] this app opts out (threads: false) — running single-threaded');
      return;
    }
    if (!(typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated)) {
      if (quake2ObservationRequired) throw new Error('Quake II owning observation requires cross-origin isolation');
      this.logToUI('[threads] not cross-origin isolated — running single-threaded');
      return;
    }
    if (typeof GuestThreadHost !== 'function') {
      if (quake2ObservationRequired) throw new Error('Quake II owning observation requires GuestThreadHost');
      this.logToUI('[threads] lib/guest-thread-host.js not loaded — running single-threaded');
      return;
    }
    try {
      let drakanModuleBytes = null;
      const observerMemory = this.memory, observerInstance = this.instance;
      if (window.WINE_DRAKAN_OBSERVER === true) {
        const bytes = drakanCompiledBytes.get(wasmModule);
        if (!bytes || this._wasmModule !== wasmModule)
          throw new Error('Drakan selected compile bytes unavailable; opt in before compilation');
        // Give this owner a separate copy; never expose the private compile record.
        drakanModuleBytes = bytes.slice();
      }
      const res = await fetch(WineAssembly.versionedUrl('lib/host-import-sigs.generated.json'));
      if (!res.ok) throw new Error(`sigs HTTP ${res.status}`);
      const sigs = (await res.json()).sigs;
      if (this._stopped) return;
      if (drakanModuleBytes && (this.memory !== observerMemory || this.instance !== observerInstance ||
          this._wasmModule !== wasmModule)) throw new Error('Drakan owner changed during startup');
      const self = this;
      // Guest threads are about to run at the same time, so a LOCK-prefixed
      // instruction has to be atomic across Workers (07-decoder.wat
      // $try_emit_locked). Process-wide, and set before any guest code is
      // decoded; cleared again below if the Worker never comes up.
      if (this.instance.exports.set_lock_atomic_mode) this.instance.exports.set_lock_atomic_mode(1);
      const worker = new GuestThreadHost({
        snapshotClock: !!this._browserSnapshotOwner,
        logicalWriterRegistry: !!this._browserSnapshotOwner,
        findDll: async (_fileName, fullName) => (await this._resolveDllBytes(fullName)).dllBytes,
        onDllMapped: record => {
          ProcessBoot.registerMappedDll(this, this.instance.exports, this.memory.buffer, record, console.log);
        },
        onDllRetired: row => {
          this.unregisterDllModule(row);
          if (this.dllResources && this.dllResources[row.loadAddr] &&
              this.dllResources[row.loadAddr].generation === row.generation) delete this.dllResources[row.loadAddr];
        },
        memory: this.memory,
        module: wasmModule,
        drakanModuleBytes,
        quake2LoadObservation: quake2ObservationRequired,
        quake2NativeWriteObservation: window.WINE_QUAKE2_NATIVE_WRITE_OBSERVATION === true,
        sigs,
        hostImports: this._mainImports.host,
        workerUrl: WineAssembly.versionedUrl('lib/guest-worker.js'),
        forwardGlLogs: !!this.verbose || !!(window.__waTraceApiNames && window.__waTraceApiNames.size),
        // Keep DirectDraw lock/unlock bookkeeping in the Worker (guest-rpc
        // dxTraceLocal) unless something on this page prints the dx trace.
        dxTraceLocal: !(window.__waTraceCategories && window.__waTraceCategories.has &&
          window.__waTraceCategories.has('dx')) &&
          !(window.__waTraceHostNames && [...window.__waTraceHostNames].includes('dx_trace')),
        d3dRenderWorker: window.WINE_D3D_RENDER_WORKER === true,
        // The D3DIM executor the page's GPU select names: WebGL unless Software.
        d3dimGpu: !(window.WineD3D && window.WineD3D.renderer === 'software'),
        d3dimLazySync: window.WINE_D3DIM_LAZY_SYNC !== false,
        sharedRenderWorker: true,
        createRenderEndpoint: options => self._createRenderWorkerEndpoint(options),
        // ?rpc-census: count every host import a guest thread hands back to
        // this thread (broker.stats().calls) — the browser twin of run.js's
        // --rpc-census, and the first question when Worker mode is slower.
        countCalls: /[?&]rpc-census\b/.test(location.search),
        log: msg => { console.log(msg); self.logToUI(msg); },
        tickMs: () => self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio),
        advanceGuestTime: ms => {
          self._advanceGuestTickMs(ms, self.hostCtx && self.hostCtx.sharedAudio);
          return self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio);
        },
      });
      this._guestWorkerStarting = worker;
      await worker.start();
      if (drakanModuleBytes && (this._stopped || this.memory !== observerMemory ||
          this.instance !== observerInstance || this._wasmModule !== wasmModule))
        throw new Error('Drakan owner retired during startup');
      if (this._stopped) { this._guestWorkerStarting = null; return; }
      // The toolbar can change while the main worker is instantiating too.
      while (worker.d3dimLazySync !== (window.WINE_D3DIM_LAZY_SYNC !== false)) {
        await worker.setLazySync(window.WINE_D3DIM_LAZY_SYNC !== false);
        if (this._stopped) { worker.stop(); this._guestWorkerStarting = null; return; }
      }
      this._installProcessSendBroker(worker);
      this.guestWorker = worker;
      if (drakanModuleBytes) drakanBrowserOwners.set(this, {
        worker, link: worker.link, module: wasmModule, memory: this.memory,
        instance: this.instance, used: false,
      });
      this._guestWorkerStarting = null;
      // Renderer windows still retain the browser-side WebAssembly.Instance
      // as their ownership token. Mark that token so keyboard handling queues
      // messages for slot 0 instead of calling exports on the idle instance.
      if (!this.renderer._guestWorkerWasms) this.renderer._guestWorkerWasms = new WeakSet();
      this.renderer._guestWorkerWasms.add(this.instance);
      // Guest threads now run beside the page rather than inside its steps, so
      // a DirectSound ring is kept full on its own and the AudioWorklet may
      // play it straight out of shared memory (lib/host-audio.js playRing).
      if (this.hostCtx) this.hostCtx.liveAudioRing = true;
      this.logToUI('[threads] guest main thread is running in a Worker');
    } catch (err) {
      const starting = this._guestWorkerStarting;
      if (starting && starting.stop) {
        // Keep the owner reachable while its render endpoint drains, even
        // when initialization failed before it became guestWorker.
        const retirement = await this._stopGuestRuntime();
        if (!retirement.ok) {
          this._guestRuntimeRetirementError = retirement.error;
          this._noteMemoryPinned('guest-runtime', retirement.error);
          throw retirement.error;
        }
      }
      this._guestWorkerStarting = null;
      this.guestWorker = null;
      if (this._stopped) return;
      if (this.instance && this.instance.exports && this.instance.exports.set_lock_atomic_mode) {
        this.instance.exports.set_lock_atomic_mode(0);
      }
      // Owner retirement above remains mandatory on attachment failure. Keep
      // the actual init error as the cause, and never admit cooperative boot.
      if (quake2ObservationRequired) {
        throw new Error(`Quake II owning observation startup failed: ${err.message}`, { cause: err });
      }
      this.logToUI(`[threads] worker start failed (${err.message}) — running single-threaded`);
    }
  }

  async observeDrakanActor(options) {
    // The ordinary caller has already issued its action. Prearm release before
    // checking availability; every failure, including opt-out, joins real I/O.
    const { releaseT, actionStartedAt, maxMs = 1900 } = options;
    let releaseResult, releasePromise, releaseError, controller, stopResolve;
    const stopped = new Promise(resolve => { stopResolve = resolve; });
    const release = () => {
      if (!releasePromise) {
        try { releaseResult = Promise.resolve(releaseT()); }
        catch (error) { releaseResult = Promise.reject(error); }
        releasePromise = releaseResult.catch(error => { releaseError = String(error); });
      }
      return releaseResult;
    };
    const now = performance.timeOrigin + performance.now();
    const deadline = actionStartedAt + maxMs;
    const timer = setTimeout(() => {
      if (controller) controller.stop('browser action deadline');
      else release();
    }, Number.isFinite(deadline) ? Math.max(0, Math.min(2000, deadline - now)) : 0);
    try {
      const owner = drakanBrowserOwners.get(this);
      const ownsWorker = () => owner && window.WINE_DRAKAN_OBSERVER === true && !this._stopped &&
          this.guestWorker === owner.worker && owner.worker.link === owner.link &&
          this.memory === owner.memory && this.instance === owner.instance &&
          this._wasmModule === owner.module && owner.worker.module === owner.module &&
          owner.worker.memory === owner.memory && !owner.link._stopping && !owner.link._stopped;
      if (!owner || owner.used || !ownsWorker())
        throw new Error('Drakan browser observer unavailable, stale owner or already used');
      owner.used = true;
      if (!Number.isInteger(maxMs) || maxMs < 1 || maxMs > 2000 ||
          !Number.isFinite(actionStartedAt) || actionStartedAt > now || deadline <= now ||
          typeof releaseT !== 'function') throw new Error('fresh original action and independent release required');
      // WorkerLink synchronously prearms its setup timer on entry, using this
      // same original deadline, then hands it to Controller before observation.
      clearTimeout(timer);
      const armed = await owner.worker.observeDrakanActor({ ...options, releaseT: release,
        onStop: info => {
          stopResolve();
          if (options.onStop) options.onStop(info);
        },
      });
      controller = armed.controller;
      if (!ownsWorker()) throw new Error('Drakan browser owner changed during observation');
      if (releasePromise) controller.stop('browser action released during setup');
      if (!controller.stopped) await stopped;
      await controller.releasePromise;
      release(); await releasePromise;
      if (!ownsWorker()) throw new Error('Drakan browser owner retired during observation');
      if (controller.releaseError || releaseError) throw new Error('Drakan physical release failed: ' +
        (controller.releaseError || releaseError));
      return { result: controller.completed || { status: 'UNKNOWN' }, released: true };
    } catch (error) {
      if (controller) await controller.stop('browser observation failed');
      if (error.releasePromise) await error.releasePromise;
      release(); await releasePromise;
      const failure = new Error(error.message || String(error), { cause: error });
      Object.defineProperties(failure, {
        releasePromise: { value: releasePromise },
        releaseError: { get: () => controller?.releaseError || error.releaseError || releaseError || null },
      });
      throw failure;
    } finally { clearTimeout(timer); }
  }

  // `opts.win16Modules` names NE DLLs the task loads by name at runtime rather
  // than importing — see the win16StageModule host import.
  // `opts.launchPrefs` is the app entry's own screen-size → byte-pokes function
  // (lib/apps.js), applied right after load_pe.
  // init() prepares the current host's UI, stock and substitute fonts before
  // returning. Applets use that same cold path, but never start a guest Worker.
  async loadWatApp(name) {
    if (this._stopped || this._watApp || this._watAppLoading || this._exeBytes) {
      throw new Error('Applet requires a fresh process');
    }
    this._watAppRequested = true;
    this._watAppLoading = true;
    try {
      if (!this.instance) await this.init();
      if (this._stopped) throw new Error('Applet startup canceled');
      if (this.guestWorker) throw new Error('Applet requires a local instance');
      const open = this.instance.exports[`${name}_open`];
      if (typeof open !== 'function' || typeof this.instance.exports.wat_app_pump !== 'function') {
        throw new Error(`[watApp] this build has no applet named "${name}"`);
      }
      const hwnd = open() >>> 0;
      if (this._stopped) throw new Error('Applet startup canceled');
      if (!hwnd) throw new Error(`[watApp] ${name} did not open a window`);
      this._watApp = name;
      if (this.renderer) {
        this.renderer.wasm = this.instance;
        this.renderer.wasmMemory = this.memory;
        this.renderer.mainWasm = this.instance;
        this.renderer.mainWasmMemory = this.memory;
        this.renderer.repaint();
      }
      return true;
    } catch (error) {
      this.stop();
      throw error;
    } finally {
      this._watAppLoading = false;
    }
  }

  async loadExe(url, opts = {}) {
    if (this._watAppRequested) throw new Error('Applet process cannot load a guest executable');
    if (!this.instance) await this.init();
    // The idle host and guest Worker share memory. Publish before loadPe can
    // enter any guest initialization, in both local and Worker boot modes.
    ProcessBoot.applyStartupShow(this.instance.exports, opts.showCmd);
    this._win16ExtraModules = opts.win16Modules || [];

    // `opts.bytes` is the imported-media path (docs/design-byo-media.md): the
    // program came off a dropped zip/ISO or out of the OPFS library, so there
    // is no URL to fetch and `url` is only the name the guest should see for
    // itself. Everything below treats the two identically.
    const exeBytes = opts.bytes || await WineAssembly.fetchAssetBytes(url, this._launchTransfer || {});
    this._exeBytes = exeBytes;

    // Resource parsing lives in WAT ($find_resource, $dlg_load,
    // $menu_load, $string_load_a, $rsrc_find_data_wa). The JS side no
    // longer pre-parses anything from the EXE bytes.

    // Load PE. In worker mode the guest instance lives in the Worker, so the
    // loader runs there — the bytes are already in shared memory, only the call
    // is marshalled. The idle main-thread instance is then brought up with the
    // same PE metadata via init_thread, because a handful of host-import paths
    // read image_base off it (SEH and callstack formatting) and would otherwise
    // translate every guest address against zero.
    const exeName = url.replace(/^.*[\\\/]/, '');
    // What GetModuleFileName and the command line report after "<drive>:\":
    // the whole drive-relative path for an exe launched from a guest path
    // (imported media, a disc launcher's child), as the CLI's --exe-guest-path
    // does. NFS II's 16-bit InstallShield is D:\SETUP\ENGLISH\SETUP.EXE and
    // looks for _SETUP.DLL beside the path it is given; a bare basename sent
    // it to D:\. A registry app's URL is a server path, not a guest one.
    // A registry app may instead name the guest path its installed tree puts
    // the image at (`exeGuestPath` in lib/apps.js); the CLI takes the same.
    const guestPath = opts.guestPath || (/^[a-z]:[\\/]/i.test(url) ? url : null);
    const processName = guestPath
      ? guestPath.slice(3).replace(/\//g, '\\') : exeName;
    this._exeName = exeName;
    this._exeUrl = url;
    if (opts.args) this._extraArgs = opts.args;

    let entry;
    if (this.guestWorker) {
      // Host callbacks use this idle instance over the Worker's memory. Its
      // queue and lock ownership must remain distinct from every guest slot.
      this.instance.exports.set_host_shadow(1);
      entry = await this.guestWorker.loadPe(
        exeBytes, processName, this.processId, {
          extraArgs: this._extraArgs || '',
          exeDrive: ProcessBoot.exeDriveForPath(url),
        });
      const meta = await this.guestWorker.readExports([
        'get_image_base', 'get_code_start', 'get_code_end',
        'get_thunk_base', 'get_thunk_end', 'get_num_thunks',
        'get_dll_count',
      ]);
      if (this.instance.exports.init_thread && meta.get_image_base) {
        // tid 7 is the last worker slot; this instance never executes guest
        // code, so its decoded-cache partition is irrelevant — only its globals
        // matter.
        this.instance.exports.init_thread(7, meta.get_image_base, meta.get_code_start,
          meta.get_code_end, meta.get_thunk_base, meta.get_thunk_end, meta.get_num_thunks);
      }
      // $dll_count is per-instance, and loading the PE in the worker walked the
      // EXE's import table there — so main's copy is still 0 while the worker
      // holds N. It is not cosmetic: com_create_instance walks exactly
      // get_dll_count() rows of the shared DLL table looking for the class's
      // server, so a zero here means the very first CoCreateInstance can never
      // match anything, whatever is actually mapped. init_thread does not carry
      // it, hence the separate set, and it must follow init_thread rather than
      // precede it.
      this._publishWorkerDllCount(meta.get_dll_count | 0);
    } else {
      ProcessBoot.setExeDrive(this.instance.exports, url);
      ProcessBoot.setExeName(this.instance.exports, this.memory.buffer, processName);
      if (this._extraArgs) {
        ProcessBoot.setExtraCmdline(this.instance.exports, this.memory.buffer, this._extraArgs);
      }
      // The staging clamp and its reasoning live in lib/process-boot.js,
      // shared with the CLI harness.
      ({ entry } = ProcessBoot.stageAndLoadPe(
        this.instance.exports, this.memory.buffer, exeBytes));
      ProcessBoot.applyVirtualAllocTop(this.instance.exports, this.virtualAllocTop);
    }

    // load_pe only maps the image/TLS data; it executes no guest callback.
    // Park before any subsequent DLL/TLS initializer or guest entry can run.
    await this._awaitPrimaryStartupResume();
    // An app's µop arena (lib/apps.js uopGate.arenaMb, docs/uop-tier-design.md
    // §51): mapped from the sparse pool on the instance that runs the main
    // thread, as test/run.js does after load_pe. No span keeps the region arena.
    const uopArenaMb = this.uopGate && (this.uopGate.arenaMb | 0);
    if (uopArenaMb && this.instance.exports.set_uop_arena_mb) {
      if (this.guestWorker) await this.guestWorker.callExport('set_uop_arena_mb', uopArenaMb);
      else this.instance.exports.set_uop_arena_mb(uopArenaMb);
    }
    this._applyExeCompatibilityPatches(exeName, opts.launchPrefs);

    // A 16-bit task's DLLs go into the same selector arena its own segments
    // just went into, so this has to follow load_pe and precede its first call
    // into one.
    await this._loadWin16Dlls(url, exeBytes, opts.files);

    // Worker boot already initializes COM tables on the owning instance in
    // GuestThreadHost.loadPe. init_thread above imports those identities into
    // this idle shadow. Reinitializing here would replace the shared registry
    // while the owner still holds its original tables, so later threads would
    // misidentify the owner's DirectDraw4/7 objects and create Surface2 views.
    // Local boot initializes after load_pe sets image_base.
    if (!this.guestWorker && this.instance.exports.init_dx_com_thunks) {
      this.instance.exports.init_dx_com_thunks();
    }

    if (this._helpCtx && this._helpCtx.vfs) {
      VfsSeed.seedExeImage(this._helpCtx.vfs, exeBytes, exeName, opts.guestPath);
    }
    if (this.guestWorker) {
      ProcessBoot.setExeDrive(this.instance.exports, url);
      ProcessBoot.setExeName(this.instance.exports, this.memory.buffer, processName);
    }

    return entry;
  }

  // Fetch and load the NE DLLs a 16-bit task can ask for. loadWin16Dlls reads
  // files synchronously, so every candidate is fetched first and answered out
  // of a map; a name that 404s is simply absent, exactly as a missing file is
  // for the CLI. Hearts loads CARDS through LoadLibrary rather than importing
  // it, so this cannot be driven by the module-reference table.
  async _loadWin16Dlls(url, exeBytes, manifestFiles = []) {
    this._win16Modules = new Map();
    const _loadWin16Dlls = (typeof DllLoader !== 'undefined' && DllLoader.loadWin16Dlls) || null;
    const _stageable = (typeof DllLoader !== 'undefined' && DllLoader.win16StageableModules) || null;
    if (!_loadWin16Dlls || !_stageable) return;
    const exports = this.instance.exports;
    if (this.guestWorker) {
      const state = await this.guestWorker.readExports(['is_win16']);
      if (!state.is_win16) return;
    } else if (!exports.load_ne_dll || !exports.is_win16 || !exports.is_win16()) {
      return;
    }
    const libraries = DllLoader.win16LibraryMappings(manifestFiles);

    const dir = url.replace(/[^\\\/]*$/, '');
    const files = new Map();
    const vfs = this._helpCtx && this._helpCtx.vfs;
    const mountedDir = /^[a-z]:[\\\/]/i.test(dir)
      ? dir.toLowerCase().replace(/\//g, '\\').replace(/\\+$/, '')
      : null;
    // Imported folders/discs have no HTTP directory to probe. Discover the
    // app-local NE modules beside the selected executable directly from the
    // already-mounted BYOM VFS; resource-only DLLs (notably Civ II's artwork
    // packs) do not appear in the executable's import table.
    const mountedExtras = [];
    if (vfs && mountedDir) {
      for (const path of vfs.files.keys()) {
        const slash = path.lastIndexOf('\\');
        if (slash < 0 || path.slice(0, slash) !== mountedDir) continue;
        const leaf = path.slice(slash + 1);
        if (/\.(?:dll|vbx)$/i.test(leaf)) mountedExtras.push(leaf.replace(/\.[^.]+$/, ''));
      }
    }
    const extraNames = [...new Set([...(this._win16ExtraModules || []), ...mountedExtras])];
    this._win16ExtraModules = extraNames;
    const candidates = [...new Set([...(_stageable(exeBytes) || []),
                                    ...extraNames])];
    const visited = new Set();
    for (let i = 0; i < candidates.length; i++) {
      const name = candidates[i], key = name.toUpperCase();
      if (visited.has(key)) continue;
      visited.add(key);
      for (const file of VfsSeed.win16FileCandidates(name)) {
        if (vfs && mountedDir) {
          const mountedPath = mountedDir + '\\' + file.toLowerCase();
          if (vfs.files.has(mountedPath)) {
            try {
              const bytes = await vfs.materialize(mountedPath);
              if (!files.has(name)) files.set(name, bytes);
              break;
            } catch (_) { /* fall through to the ordinary URL lookup */ }
          }
        }
        try {
          const bytes = await WineAssembly.fetchAssetBytes(dir + file);
          if (!files.has(name)) files.set(name, bytes);
        } catch (_) { /* absent is a valid answer */ }
        if (files.has(name)) break;
      }
      if (!files.has(name) && libraries.has(key)) {
        const declaration = libraries.get(key);
        const bytes = await WineAssembly.fetchAssetBytes(declaration.url, this._launchTransfer || {});
        files.set(name, DllLoader.validateWin16Library(name, bytes, declaration));
      }
      // Loading an NE DLL can claim more static module slots. Supply those
      // bytes before the owning local/Worker instance starts resolving them.
      if (files.has(name)) candidates.push(...(_stageable(files.get(name)) || []));
    }
    // Keyed uppercase, because the name a LoadLibrary arrives with is whatever
    // the app typed and the name fetched here is whatever the registry says.
    this._win16Modules = new Map(
      [...files].map(([name, bytes]) => [name.toUpperCase(), bytes]));

    if (this.guestWorker) {
      const result = await this.guestWorker.loadWin16Dlls(
        exeBytes, [...files], extraNames);
      for (const line of (result && result.lines) || []) console.log(line);
    } else {
      _loadWin16Dlls(exports, this.memory, exeBytes, dir,
        (_dir, name) => files.get(name) || null, (m) => console.log(m),
        extraNames);
    }
  }

  // Answer a 16-bit LoadLibrary for a module nothing imported, out of what
  // _loadWin16Dlls fetched. False is a LoadLibrary failure, not an error.
  _stageWin16Module(name, id) {
    let bytes = this._win16Modules && this._win16Modules.get(String(name).toUpperCase());
    let resolvedPath = null;
    if (!bytes && typeof VfsSeed !== 'undefined' && VfsSeed.residentWin16Module) {
      const vfs = this._helpCtx && this._helpCtx.vfs;
      const resident = VfsSeed.residentWin16Module(vfs, name);
      if (resident) {
        bytes = resident.bytes;
        resolvedPath = resident.path;
        if (resident.format === 'w32inst') return (bytes.length | 0x80000000) >>> 0;
      }
    }
    const exports = this.instance && this.instance.exports;
    if (!bytes || !exports || !exports.win16_dll_staging) return false;
    const room = exports.win16_app_dll_staging_size
      ? exports.win16_app_dll_staging_size()
      : 0x00100000;
    if (bytes.length > room) return false;
    const base = exports.win16_dll_staging(id);
    const memory = new Uint8Array(this.memory.buffer);
    if (resolvedPath && exports.win16_dll_path_alloc) {
      // Preserve the file the loader actually selected; resource reopening
      // must not guess C:\NAME.DLL or borrow another thread's scratch buffer.
      if (resolvedPath.length >= 260 || resolvedPath.includes(String.fromCharCode(0))) return false;
      const encoded = Uint8Array.from(resolvedPath, c => c.charCodeAt(0));
      if (Array.from(resolvedPath).some(c => c.charCodeAt(0) > 255)) return false;
      const pathBase = exports.win16_dll_path_alloc(id);
      if (!pathBase || pathBase + 260 > memory.length) return false;
      memory.fill(0, pathBase, pathBase + 260);
      memory.set(encoded, pathBase);
    }
    memory.fill(0, base, base + room);
    memory.set(bytes, base);
    return bytes.length;
  }

  // Mount every vendored open font at the Win98 filename it substitutes.
  // fonts/substitutions.json is the same map the CLI harness and the WAT face
  // table read, so the browser cannot end up offering a different set of faces
  // than the tests cover.
  //
  // Deliberately not `required`: a font that fails to fetch costs that one
  // face its exact metrics and drops it to the Canvas fallback, which is a
  // much better outcome than refusing to launch the app.
  async loadSubstituteFonts() {
    if (this._substituteFontsLoaded) return;
    this._substituteFontsLoaded = true;
    const fontMounts = (typeof window !== 'undefined' && window.fontMounts) || null;
    if (!fontMounts) return;
    let manifest;
    try {
      const response = await fetch(WineAssembly.versionedUrl('fonts/substitutions.json'));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      manifest = await response.json();
    } catch (err) {
      console.warn('font substitutions unavailable, scalable text falls back ' +
        'to Canvas:', err);
      return;
    }
    await this.loadFiles(fontMounts(manifest, { subset: true }).map(mount => ({
      url: 'fonts/' + mount.file,
      vfsPath: mount.vfsPath,
    })), { required: false });
    await this.loadOptionalCodePageFonts(manifest);
  }

  // Faces tools/fetch-fonts.js builds at deploy time (the CP950 Ming face):
  // never committed, possibly not deployed. Only an app registered with a
  // matching `ansiCodePage` asks, and a missing listing means "not deployed",
  // which is silent - the default faces still draw every character they can.
  async loadOptionalCodePageFonts(manifest) {
    const subs = typeof window !== 'undefined' && window.fontSubstitutions;
    const codePage = Number.isFinite(this.ansiCodePage) ? this.ansiCodePage | 0 : 0;
    if (!subs || !subs.optionalFontMounts || !codePage) return;
    if (!(manifest.optional || []).some(group => group.ansiCodePage === codePage)) return;
    let listing;
    try {
      const response = await fetch(
        WineAssembly.versionedUrl('fonts/' + subs.FETCHED_MANIFEST));
      listing = response.ok ? await response.json() : {};
    } catch (_) {
      listing = {};
    }
    const mounts = subs.optionalFontMounts(manifest, {
      codePage, isAvailable: subs.fetchedAvailability(listing) });
    if (!mounts.length) return;
    await this.loadFiles(mounts.map(mount => ({
      url: 'fonts/' + mount.file,
      vfsPath: mount.vfsPath,
    })), { required: false });
  }

  async _decodeMountedImage(data, url) {
    if (typeof document === 'undefined') return null;
    const lower = String(url || '').toLowerCase();
    const type = lower.endsWith('.png') ? 'image/png' : 'image/jpeg';
    const blob = new Blob([data], { type });
    if (typeof createImageBitmap === 'function') {
      const source = await createImageBitmap(blob);
      return { width: source.width, height: source.height, source };
    }

    // Safari versions without createImageBitmap still decode through the
    // native HTML image pipeline. Materialize RGBA before revoking the blob
    // URL so the synchronous DirectAnimation host call owns stable pixels.
    const objectUrl = URL.createObjectURL(blob);
    try {
      const source = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`failed to decode image: ${url}`));
        image.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = source.naturalWidth || source.width;
      canvas.height = source.naturalHeight || source.height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(source, 0, 0);
      const rgba = new Uint8Array(context.getImageData(
        0, 0, canvas.width, canvas.height).data);
      return { width: canvas.width, height: canvas.height, rgba };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  // Explicit prefix or measured-range warmup after run(). One job at a time;
  // a failure leaves the ordinary on-demand read path available.
  startBackgroundAssets() {
    if (this._backgroundAssetsPromise) return this._backgroundAssetsPromise;
    const jobs = (this._backgroundAssetJobs || []).splice(0, 8);
    const signal = this._manifestAssetAbort && this._manifestAssetAbort.signal;
    const state = this.backgroundAssets = { total: jobs.length, deferred: this._backgroundAssetDeferred || 0, completed: 0, failed: [], cancelled: false };
    this._backgroundAssetsPromise = (async () => {
      for (const job of jobs) {
        if (signal && signal.aborted) { state.cancelled = true; break; }
        try {
          if (job.whole) await job.whole.warmWhole();
          else if (job.ranges) await job.cache.preload(job.ranges, {
            signal, concurrency: 1, retries: 0, background: true,
          });
          else await job.cache.fill(0, Math.min(65536, job.cache.size));
          state.completed++;
        }
        catch (error) {
          if (signal && signal.aborted) { state.cancelled = true; break; }
          state.failed.push({ url: job.url, reason: String(error && error.message || error) });
          console.warn('[files] background load failed; guest read can retry: ' + job.url);
        }
      }
      return state;
    })();
    return this._backgroundAssetsPromise;
  }

  async loadFiles(urls, options = {}) {
    const transferOpts = options.transfer || {};
    const checkCancelled = () => WineAssembly._throwIfAssetAborted(transferOpts.signal);
    checkCancelled();
    // A host can be loaded again after stop(). New mounts get a fresh lifetime;
    // already stopped providers keep their captured aborted signal.
    if (this._manifestAssetAbort && this._manifestAssetAbort.signal.aborted) {
      this._manifestAssetAbort = new AbortController();
      this._backgroundAssetJobs = [];
      this._backgroundAssetsPromise = null;
      this._backgroundAssetDeferred = 0;
    }
    const vfs = this._helpCtx && this._helpCtx.vfs;
    if (!vfs) return;
    const concurrency = Math.max(1, options.concurrency || 6);
    let loaded = 0, failed = 0, next = 0;
    const failures = [];
    const assetLoads = new Map();
    const total = urls.length;
    const declarations = new Map();
    for (const item of urls) {
      if (!item || typeof item !== 'object' || item.loadMode === undefined) continue;
      if (!['required', 'lazy', 'background'].includes(item.loadMode)) throw new Error('Invalid asset loadMode: ' + item.loadMode);
      if (item.loadMode === 'required' && item.optional) throw new Error('Required manifest asset cannot be optional: ' + item.url);
      if (!Number.isSafeInteger(item.size) || item.size < 0) throw new Error('Invalid manifest size: ' + item.url);
      if (item.loadMode !== 'required' && (item.decodeImage ||
          (item.preloadRanges && item.preloadRanges.when !== 'background')))
        throw new Error('Lazy manifest cannot require synchronous image decode or preload ranges: ' + item.url);
      const identity = item.loadMode + ':' + item.size;
      if (declarations.has(item.url) && declarations.get(item.url) !== identity) throw new Error('Conflicting manifest declarations: ' + item.url);
      declarations.set(item.url, identity);
    }
    // The launch window's listener and Cancel, passed by the launch that owns
    // this file list (lib/browser-shell.js); internal lists such as the boot
    // fonts are not the app's download and are not reported.
    // The __bundle prefetch below runs beside the per-file workers: a file it
    // carries waits for it, everything else is fetched at once. Each bundled
    // file is consumed once.
    let bundledUrls = new Set();
    let bundled = Promise.resolve(new Map());
    const fetchWithRetry = async (url) => {
      if (bundledUrls.has(url)) {
        bundledUrls.delete(url);
        const pre = (await bundled).get(url);
        if (pre) return pre;
      }
      // One id for every attempt, so the launch window shows one file being
      // retried rather than a failed file and a new one.
      const transferId = ++WineAssembly._transferSeq;
      for (let attempt = 0; ; attempt++) {
        checkCancelled();
        try {
          return await WineAssembly.fetchAssetBytes(url, { ...transferOpts, transferId });
        } catch (error) {
          if (transferOpts.signal && transferOpts.signal.aborted) throw error;
          const reason = String(error && error.message || error);
          const http = reason.match(/HTTP (\d{3})$/);
          const retryable = (!http || [408, 429].includes(Number(http[1])) ||
            Number(http[1]) >= 500) && !/missing .*\.part\d+|out of memory/i.test(reason);
          if (error && typeof error === 'object') error.attempts = attempt + 1;
          if (!retryable || attempt >= 2) throw error;
          // Mobile Safari sometimes drops a LAN response while several large
          // game archives are being loaded. Retry only that file, leaving
          // successful mounts in place and the worker pool bounded.
          await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
        }
      }
    };
    const loadOne = async (item) => {
      // Accept plain string (flat -> c:\basename), {url, vfsPath}, or
      // {url, vfsPaths} when one fetched file needs multiple Win32 aliases.
      const url = (typeof item === 'string') ? item : item.url;
      const explicit = (typeof item === 'object') ? item.vfsPath : null;
      const explicitPaths = (typeof item === 'object' && Array.isArray(item.vfsPaths)) ? item.vfsPaths : null;
      try {
        checkCancelled();
        // Keep large read-only archives on the server. The VFS parks a guest
        // read on a cache miss and fetches only the needed HTTP byte range.
        // Duplicate URL aliases share one load and one cache.
        const sizedRange = !!(item && ['lazy', 'background'].includes(item.loadMode));
        const backgroundRanges = item?.preloadRanges?.when === 'background';
        const rangeAvailable = typeof window !== 'undefined' && window.byteProvider && vfs.setProviderFile;
        if (sizedRange && !rangeAvailable) throw new Error('Manifest requires range-capable VFS: ' + url);
        const useRange = !!(rangeAvailable && (sizedRange || (item && item.httpRange && item.loadMode !== 'required')));
        const key = `${useRange ? 'range' : 'bytes'}:${url}`;
        if (!assetLoads.has(key)) {
          assetLoads.set(key, (async () => {
            if (useRange) {
              try {
                const ownsLifetime = sizedRange || backgroundRanges;
                if (ownsLifetime && (!this._manifestAssetAbort || this._manifestAssetAbort.signal.aborted)) this._manifestAssetAbort = new AbortController();
                const lifetimeSignal = ownsLifetime ? this._manifestAssetAbort.signal : null;
                const rangeOptions = {
                  partSize: WineAssembly.ASSET_PART_SIZE,
                  partUrl: WineAssembly._assetPartUrl,
                  signal: lifetimeSignal,
                  openSignal: transferOpts.signal,
                  openFetch: (source, init = {}) => {
                    checkCancelled();
                    return WineAssembly._fetchAssetResponse(source, init);
                  },
                  // Only launch-time discovery belongs to this AbortSignal.
                  // The provider retains this adapter for later gameplay GETs;
                  // those must remain usable after the launch controller ends.
                  fetch: (source, init = {}) => {
                    return WineAssembly._fetchAssetResponse(source, init);
                  },
                };
                // A stat-verified manifest already knows the length. Mount it
                // synchronously without a HEAD for every asset in the tree.
                // Sized entries stay lazy, including split assets. The provider
                // uses bounded byte ranges on capable hosts (Wine Ops); static
                // deployments retain whole decoded files/parts without HEAD.
                const sizedHttpRange = !sizedRange && item && item.httpRange === true &&
                  Number.isSafeInteger(item.size) && item.size >= 0;
                const HttpProvider = window.WINE_HTTP_RANGES === true
                  ? window.byteProvider.HttpByteRangeProvider : window.byteProvider.HttpRangeProvider;
                const provider = sizedRange
                  ? new HttpProvider(url, item.size, rangeOptions)
                  : sizedHttpRange
                    ? new HttpProvider(url, item.size, rangeOptions)
                    : await WineAssembly._openRangeProvider(url, rangeOptions);
                checkCancelled();
                // One cache shape for every streamed file: 1MB chunks, and
                // read-ahead/prefetch only while reads are sequential
                // (lib/byte-provider.js ChunkCache), bounded per file.
                const cache = window.byteProvider.cached(provider);
                if (item.loadMode === 'background' && !backgroundRanges) {
                  if (!this._backgroundAssetJobs) this._backgroundAssetJobs = [];
                  if (this._backgroundAssetJobs.length < 8) this._backgroundAssetJobs.push({url, cache});
                  else this._backgroundAssetDeferred = (this._backgroundAssetDeferred || 0) + 1;
                }
                // Game data on the server: a parked read of it gets the
                // in-game wait window and Retry (see _fillParkedRead).
                cache.gameData = true;
                if (item.preloadRanges) {
                  // Some of this file is read where the guest cannot park
                  // (Diablo: Storm's UI art, read inside a synchronous
                  // WM_INITDIALOG). Those measured ranges are part of the
                  // launch and stay resident; the rest streams in play.
                  let ranges = null;
                  try {
                    ranges = window.byteProvider.preloadRangesFor(item.preloadRanges, provider.size);
                  } catch (error) {
                    // Measured on other bytes: the ranges would pin the wrong
                    // data. Background hints can simply leave the file lazy.
                    console.warn(`[files] ${url}: ${error.message}; ${backgroundRanges ? 'skipping background preload' : 'loading the whole file'}`);
                    if (backgroundRanges) return { provider: cache };
                  }
                  if (!ranges) return { data: await fetchWithRetry(url) };
                  if (backgroundRanges) {
                    // Static downloads must never expand a partial hint to a whole file.
                    const whole = !provider.readRangeBackground;
                    if (whole && (!provider.warmWhole ||
                        !ranges.some(([start, end]) => start === 0 && end === provider.size))) {
                      return { provider: cache };
                    }
                    const jobs = this._backgroundAssetJobs ||= [];
                    const chunks = cache.chunksFor(ranges);
                    const bytes = chunks.reduce((sum, idx) =>
                      sum + Math.min(cache.chunkSize, cache.size - idx * cache.chunkSize), 0);
                    const queuedBytes = jobs.reduce((sum, job) => sum + (job.bytes || 0), 0);
                    const cap = window.byteProvider.DEFAULT_CHUNK_SIZE * window.byteProvider.DEFAULT_MAX_CHUNKS;
                    if (jobs.length < 8 && chunks.length <= cache.maxChunks && queuedBytes + bytes <= cap) {
                      if (bytes) jobs.push(whole ? { url, whole: provider, bytes } : { url, cache, ranges, bytes });
                    } else this._backgroundAssetDeferred = (this._backgroundAssetDeferred || 0) + 1;
                    return { provider: cache };
                  }
                  const transfer = WineAssembly._beginTransfer(url,
                    { ...transferOpts, transferId: ++WineAssembly._transferSeq });
                  try {
                    const done = await cache.preload(ranges, {
                      signal: transferOpts.signal,
                      concurrency: 4,
                      onProgress: ({ loaded, total }) => transfer.emit('progress', loaded, total, 'network'),
                    });
                    transfer.emit('done', done.bytes, done.bytes, 'network');
                  } catch (error) {
                    if (error && typeof error === 'object' && error.name !== 'AbortError') {
                      error.isDownloadError = true;
                      if (!error.assetUrl) error.assetUrl = url;
                    }
                    transfer.emit('error', transfer.loaded, null, null, error);
                    throw error;
                  }
                  checkCancelled();
                }
                return { provider: cache };
              } catch (error) {
                checkCancelled();
                if (sizedRange) throw error; // Never silently turn lazy metadata into eager downloads.
                // A static host without Range support keeps the eager path.
                if (!/does not advertise Accept-Ranges|HEAD .* → (?:404|405|501)/.test(
                  String(error && error.message))) throw error;
              }
            }
            return { data: await fetchWithRetry(url) };
          })());
        }
        const asset = await assetLoads.get(key);
        checkCancelled();
        let data = asset.data;
        // Validate the fetched original, before registry edits, image decoding,
        // or any VFS alias can expose it. Range-backed entries retain their
        // existing provider contract; required manifest files are always eager.
        if (!asset.provider && item && typeof item === 'object') {
          if (item.size !== undefined &&
              (!Number.isSafeInteger(item.size) || item.size < 0 || data.byteLength !== item.size)) {
            throw new Error('Asset size mismatch: ' + url);
          }
          if (item.sha256 !== undefined) {
            if (typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(item.sha256)) {
              throw new Error('Invalid asset SHA-256: ' + url);
            }
            // The launcher already supports Node crypto, browser SubtleCrypto,
            // and plain-HTTP browsers through its tested pure-JS fallback.
            const hashing = (typeof window !== 'undefined' && window.watxLauncher) ||
              (typeof require !== 'undefined' ? require('./lib/watx-launcher') : null);
            if (!hashing || typeof hashing.sha256Hex !== 'function') {
              throw new Error('Asset SHA-256 validation unavailable: ' + url);
            }
            if (await hashing.sha256Hex(data) !== item.sha256.toLowerCase()) {
              throw new Error('Asset SHA-256 mismatch: ' + url);
            }
            checkCancelled();
          }
        }
        if (typeof item === 'object' && (item.iniSet || item.browserIniSet)) {
          // Registry INI edits; test/run.js applies the same helper with
          // host 'cli', which leaves out browserIniSet (the GPU renderers).
          const appFiles = typeof window !== 'undefined' ? window.appFiles : null;
          if (!appFiles || !data) throw new Error('iniSet needs lib/app-files.js and an eager file: ' + url);
          data = appFiles.applyIniSet(data instanceof Uint8Array ? data : new Uint8Array(data),
            appFiles.iniSetForHost(item, 'browser'));
        }
        const decodedImage = (typeof item === 'object' && item.decodeImage)
          ? await this._decodeMountedImage(data, url)
          : null;
        checkCancelled();
        const addFile = (rawPath) => {
          checkCancelled();
          let vfsPath = String(rawPath).toLowerCase().replace(/\//g, '\\');
          if (!/^[a-z]:/.test(vfsPath)) vfsPath = 'c:\\' + vfsPath.replace(/^\\+/, '');
          // Also register the drive root and every parent directory so CD
          // scans can chdir to D:\ and GetFileAttributes(dir) sees directories.
          vfs.ensureParentDirs(vfsPath);
          const name = String(rawPath).replace(/^.*[\\/]/, '');
          if (asset.provider) vfs.setProviderFile(vfsPath.slice(0, vfsPath.lastIndexOf('\\') + 1) + name, { provider: asset.provider });
          else vfs.files.set(vfsPath, { data, attrs: 0x20, decodedImage, name });
        };
        if (explicitPaths && explicitPaths.length) {
          for (const p of explicitPaths) addFile(p);
        } else if (explicit) {
          addFile(explicit);
        } else {
          addFile('c:\\' + url.replace(/^.*[\\\/]/, ''));
        }
        // A font an app ships was put in the Windows font directory by its
        // installer on a real machine, and that is the only reason an app
        // like Age of Empires can name "Copperplate Gothic Light" without
        // ever calling AddFontResource. Mount it there too, and let it win
        // over a vendored substitute already at that name: the app ships the
        // real face its artwork was laid out against, so its ARIAL.TTF beats
        // Liberation Sans standing in for one. Text stays identical on every
        // machine either way - the bytes come from the app, not the host.
        const base = url.replace(/^.*[\\\/]/, '').toLowerCase();
        if (/\.(ttf|ttc|fon)$/.test(base)) {
          addFile('c:\\windows\\fonts\\' + base);
        }
        loaded++;
      } catch (error) {
        // Cancel is not a missing file: stop the whole list.
        if (transferOpts.signal && transferOpts.signal.aborted) throw error;
        // {optional: true}: a component a real install may or may not have
        // put there (Civ2's Indeo codec). Its absence is the app's to handle,
        // so it neither fails a requiredFiles launch nor counts as a failure.
        if (typeof item === 'object' && item && item.optional) {
          console.log(`[files] optional ${url} not loaded: ${error && error.message || error}`);
        } else {
          failed++;
          failures.push({ url, required: item && item.loadMode === 'required', reason: String(error && error.message || error),
            attempts: (error && error.attempts) || 1, error });
        }
      } finally {
        if (options.onProgress) options.onProgress({ loaded, failed, total, url });
      }
    };

    // The files that will be fetched whole (no range mount, no preloaded
    // ranges) go out first as a few __bundle requests; see _prefetchBundled.
    // ?no-bundle is the control arm.
    {
      const rangeCapable = typeof window !== 'undefined' && window.byteProvider && vfs.setProviderFile;
      const noBundle = typeof location !== 'undefined' && /[?&]no-bundle(?:[=&]|$)/.test(location.search);
      const pageHref = typeof location !== 'undefined' ? location.href : null;
      const whole = new Map();
      for (const item of noBundle ? [] : urls) {
        const url = typeof item === 'string' ? item : item && item.url;
        const name = WineAssembly.bundleName(url, pageHref);
        if (!name || whole.has(name)) continue;
        const sizedRange = !!(item && ['lazy', 'background'].includes(item.loadMode));
        const range = !!(rangeCapable && (sizedRange || (item && item.httpRange && item.loadMode !== 'required')));
        if (!range && !(item && item.preloadRanges)) whole.set(name, url);
      }
      bundledUrls = new Set(whole.values());
      bundled = WineAssembly._prefetchBundled(
        [...whole].map(([name, url]) => ({ name, url })), transferOpts).catch(() => new Map());
    }
    const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
      while (next < total) {
        checkCancelled();
        const item = urls[next++];
        await loadOne(item);
      }
    });
    // A rejection is not proof that sibling HEAD/decode work has unwound.
    // Do not let callers clean up the instance while another worker can still
    // resume and touch its VFS. Post-await guards above prevent late mounts.
    const settled = await Promise.allSettled(workers);
    checkCancelled();
    const rejected = settled.find(result => result.status === 'rejected');
    if (rejected) throw rejected.reason;
    if (failed && (options.required || failures.some(failure => failure.required))) {
      const details = failures.slice(0, 5).map(({ url, reason }) =>
        `${url}: ${reason}`).join('; ');
      const more = failures.length > 5 ? `; ${failures.length - 5} more` : '';
      const error = new Error(`failed to load ${failed} of ${total} data files: ${details}${more}`);
      const first = failures[0];
      error.isDownloadError = !!(first.error && first.error.isDownloadError);
      error.assetUrl = first.url;
      error.attempts = first.attempts;
      error.downloadReason = WineAssembly._downloadReason(first.error || first.reason);
      error.failedFiles = failures.length;
      throw error;
    }
  }

  async _awaitPrimaryStartupResume() {
    const primary = this._processObject.mainThread;
    const signal = this._launchTransfer?.signal;
    const cancel = () => this.stop();
    if (primary?.suspendCount > 0) {
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        if (signal?.aborted) cancel();
        while (!this._stopped && !this._processObject.exited && primary.suspendCount > 0) {
          await new Promise(resolve => { primary._wakeStartup = resolve; });
          delete primary._wakeStartup;
        }
      } finally { signal?.removeEventListener('abort', cancel); }
    }
    this._throwIfStartupStopped('primary suspension');
    if (this._processObject.exited) {
      const error = new Error('Startup canceled: primary process exited');
      error.name = 'AbortError';
      throw error;
    }
  }

  async loadDlls(dllPaths) {
    if (!this.instance) return;
    const _loadDlls = (typeof DllLoader !== 'undefined' && DllLoader.loadDlls) || (typeof loadDlls === 'function' && loadDlls);
    if (!_loadDlls) return;
    // dllPaths can be strings (URLs) or {name, bytes} objects
    const rememberDllBytes = (name, bytes) => {
      if (!name || !bytes) return;
      const key = String(name).toLowerCase();
      this._loadedDllBytesByName = this._loadedDllBytesByName || {};
      this._loadedDllBytesByName[key] = bytes;
      const vfs = this._helpCtx && this._helpCtx.vfs;
      if (typeof processBootApi !== 'undefined' && processBootApi.mountLoadedDllFiles) {
        processBootApi.mountLoadedDllFiles(vfs, [{ name: key, bytes }]);
      } else if (vfs && vfs.files) {
        vfs.files.set('c:\\' + key, { data: bytes, attrs: 0x20 });
        vfs.files.set('c:\\windows\\system\\' + key, { data: bytes, attrs: 0x20 });
      }
    };
    const configs = await Promise.all(dllPaths.map(async item => {
      if (typeof item === 'string') {
        let bytes;
        try {
          bytes = await WineAssembly.fetchAssetBytes(item, this._launchTransfer || {});
        } catch (_) {
          console.error('Failed to fetch DLL:', item);
          return null;
        }
        const name = item.split('/').pop();
        rememberDllBytes(name, bytes);
        return { name, bytes };
      }
      if (item && item.name && item.bytes) {
        rememberDllBytes(item.name, item.bytes);
      }
      return item;
    }));
    const readyConfigs = configs.filter(Boolean);
    await this._awaitPrimaryStartupResume();
    const exeBytes = this._exeBytes;
    this._inDllInit = true;
    const opts = {};
    if (this._exeName) opts.exeName = this._exeName;
    if (this._extraArgs) opts.extraArgs = this._extraArgs;
    opts.registerDllResources = (dllConfigs, dllResults) => {
      for (let i = 0; i < dllConfigs.length && i < dllResults.length; i++) {
        this._registerDllBitmapResources(dllConfigs[i].name, dllConfigs[i].bytes, dllResults[i].loadAddr);
      }
    };
    let results;
    if (this.guestWorker) {
      // Guest execution (DllMain runs) must happen on the thread that owns the
      // instance. registerDllResources stays here: it is host bookkeeping over
      // bytes this thread already has.
      results = await this.guestWorker.loadDlls(readyConfigs, exeBytes, opts);
    } else {
      opts.advanceGuestTime = ms => this._advanceGuestTickMs(ms,
        this.hostCtx && this.hostCtx.sharedAudio);
      // A LoadLibraryA from inside a DllMain (UBER.DLL loading Myth's
      // modules\TCPIP.DLL), or the 16-bit companion COMCTL32's DllMain
      // thunk-connects to, is serviced while that initializer stays parked.
      // This page can await its lookups, so it uses the owned asynchronous
      // loader -- the same one the guest Worker runs -- instead of a
      // synchronous resolver that can only answer from resident bytes.
      const _loadDllsAsync = typeof DllLoader !== 'undefined' && DllLoader.loadDllsAsync;
      if (_loadDllsAsync) {
        opts.onGateWait = owner => this._advanceDllCallbackOwner(owner);
        opts.onLoadLibraryYield = async ex => {
          await ProcessBoot.handleLoadLibraryYield({
            onDllCallbackGateWait: owner => this._advanceDllCallbackOwner(owner),
            exports: ex, memoryBuffer: this.memory.buffer, resourceHost: this, log: console.log,
            advanceGuestTime: opts.advanceGuestTime,
            findDll: (fileName, fullName) => this._findDllBytes(fileName, fullName, { exeDir: true }),
            findDllSync: (fileName, fullName) => this._findDllBytesSync(fileName, fullName),
          });
          return true;
        };
        results = await _loadDllsAsync(this.instance.exports, this.memory.buffer, exeBytes, readyConfigs, console.log, opts);
      } else {
        const onLoadLibraryYield = ex => ProcessBoot.serviceLoadLibraryYieldSync({
          exports: ex, memoryBuffer: this.memory.buffer, resourceHost: this, log: console.log,
          advanceGuestTime: opts.advanceGuestTime, onLoadLibraryYield,
          findDllSync: (fileName, fullName) => this._findDllBytesSync(fileName, fullName),
        });
        opts.onLoadLibraryYield = onLoadLibraryYield;
        results = _loadDlls(this.instance.exports, this.memory.buffer, exeBytes, readyConfigs, console.log, opts);
      }
    }
    // Where a `module+0xVA` probe in the browser gets its arithmetic from. The
    // original image base is only on disk: the loader copies sections, not the
    // DOS/PE headers, so reading it back out of guest memory yields 0 and every
    // resolved address silently comes out one image base too low. run.js keeps
    // the same map for the same reason; this is its browser twin.
    this.moduleBases = this.moduleBases || {};
    for (let i = 0; results && i < results.length; i++) {
      const r = results[i];
      if (!r || !r.name) continue;
      const entry = { loadAddr: r.loadAddr >>> 0, origBase: r.origBase >>> 0, generation: r.generation >>> 0 };
      this.moduleBases[String(r.name).toLowerCase()] = entry;
      this.moduleBases[String(r.name).toLowerCase().replace(/\.[^.]+$/, '')] = entry;
    }
    // Cooperative threads get their DLL set (and the DllMain entry caller) from
    // here; the worker backend loads them inside each worker instead.
    if (this.threadManager && this.threadManager.setLoadedDlls) {
      const entryCaller = (typeof DllLoader !== 'undefined' && DllLoader.callDllMain) || null;
      this.threadManager.setLoadedDlls(results, entryCaller);
    }
    this._inDllInit = false;
    this.running = true;
  }

  // Where a DLL the guest asks for at runtime comes from in the browser: the
  // VFS the app mounted, whatever was already fetched for it, then the served
  // directories. The CLI answers the same question against the filesystem —
  // the yield pumps themselves are shared (lib/process-boot.js).
  // Synchronous subset of _findDllBytes: an exact VFS entry whose bytes are
  // already resident, a DLL this page already loaded, or a known missing
  // built-in system dependency. Unknown or lazy inputs return a Promise so
  // serviceLoadLibraryYieldSync leaves their yield for the async path.
  _findDllBytesSync(fileName, fullName) {
    const vfs = this._helpCtx && this._helpCtx.vfs;
    if (vfs && typeof vfs._resolvePath === 'function') {
      let resolved = '';
      try { resolved = vfs._resolvePath(fullName); } catch (_) {}
      const entry = resolved && vfs.files.get(resolved);
      if (entry && entry._provider) return Promise.resolve(null);
      if (entry) {
        try { if (entry.data) return entry.data; } catch (_) {}
      }
    }
    if (this._loadedDllBytesByName && this._loadedDllBytesByName[fileName]) {
      return this._loadedDllBytesByName[fileName];
    }
    // The browser catalog is also the dynamic has_dll_file contract. If it
    // excludes a system DLL and there are no mounted/cached bytes, dependency
    // loading can immediately use its existing built-in import fallback. A
    // spurious async miss here strands LoadLibrary inside synchronous WndProc
    // callbacks (for example Winamp's visualization enumeration). Vendor DLLs
    // and hosts without a catalog retain their normal async search.
    const available = this._helpCtx && this._helpCtx.availableDllFiles;
    if (available && typeof DllLoader !== 'undefined' &&
        DllLoader.isWindowsSystemDll(fileName)) {
      const full = String(fullName).toLowerCase().replace(/\//g, '\\');
      const known = typeof available.has === 'function'
        ? available.has(fileName) || available.has(full)
        : available[fileName] || available[full];
      if (!known) return null;
    }
    return Promise.resolve(null);
  }

  async _findDllBytes(fileName, fullName, { exeDir = false, vfsPaths = null } = {}) {
    const ctx = this._helpCtx;
    // Resolve a bare LoadLibrary name exactly as the guest filesystem does
    // before the compatibility basename scan. An ISO can contain another DLL
    // with the same basename (retail Diablo has D:\DEMO\SMACKW32.DLL); taking
    // that earlier-mounted lazy entry instead of C:\Diablo\SMACKW32.DLL both
    // selects the wrong module and asks a synchronous lookup to read an async
    // provider. This method is already async, so materialize the exact VFS
    // result here.
    if (ctx && ctx.vfs && typeof ctx.vfs._resolvePath === 'function') {
      let resolved = '';
      try { resolved = ctx.vfs._resolvePath(fullName); } catch (_) {}
      if (resolved && ctx.vfs.files.has(resolved)) {
        return ctx.vfs.materialize(resolved);
      }
    }
    if (ctx && ctx.readFile) {
      const fromVfs = ctx.readFile(fullName);
      if (fromVfs) return fromVfs;
    }
    if (ctx && ctx.vfs && vfsPaths) {
      for (const vp of vfsPaths) {
        const entry = ctx.vfs.files.get(vp);
        if (entry && entry.data) return entry.data;
      }
    }
    if (this._loadedDllBytesByName && this._loadedDllBytesByName[fileName]) {
      return this._loadedDllBytesByName[fileName];
    }
    const dir = exeDir && this._exeUrl ? this._exeUrl.replace(/[^\/\\]*$/, '') : '';
    const paths = [
      dir ? dir + fileName : '',
      `binaries/dlls/${fileName}`,
      `binaries/plugins/${fileName}`,
      `dlls/${fileName}`,
    ].filter(Boolean);
    for (const p of paths) {
      try {
        return await WineAssembly.fetchAssetBytes(p);
      } catch (_) {}
    }
    return null;
  }

  async handleComDllLoad() {
    await ProcessBoot.handleComDllYield({
      onDllCallbackGateWait: owner => this._advanceDllCallbackOwner(owner),
      exports: this.instance.exports,
      memoryBuffer: this.memory.buffer,
      exeBytes: this._exeBytes || null,
      resourceHost: this,
      log: console.log,
      advanceGuestTime: ms => this._advanceGuestTickMs(ms,
        this.hostCtx && this.hostCtx.sharedAudio),
      findDllSync: (fileName, fullName) => this._findDllBytesSync(fileName, fullName),
      findDll: (fileName, fullName) => this._findDllBytes(fileName, fullName, {
        vfsPaths: [fullName.toLowerCase(), 'c:\\' + fileName, 'c:\\plugins\\' + fileName],
      }),
    });
  }

  _registerDllBitmapResources(name, bytes, loadAddr) {
    ProcessBoot.registerDllBitmaps(this, name, bytes, loadAddr, console.log);
  }

  // Call a guest export wherever the guest actually is.
  //
  // Launch-time configuration (set_winver, set_hwnd_base, set_extra_cmdline) is
  // main-side code writing per-instance globals, so in worker mode it has to
  // reach the worker's instance — writing them on the idle main instance looks
  // like it worked and does nothing. That is what made MFC42U refuse to load:
  // set_winver never reached the running guest, so GetVersion still answered
  // Win98 and MFC put up "cannot be loaded on Windows 95".
  //
  // Returns a promise in worker mode and the value directly otherwise; callers
  // at launch time can ignore the difference, since nothing reads the result.
  callGuest(name, ...args) {
    if (this.guestWorker) return this.guestWorker.callExport(name, ...args);
    const fn = this.instance && this.instance.exports[name];
    return typeof fn === 'function' ? fn(...args) : undefined;
  }

  hasGuestExport(name) {
    // Both modes instantiate the same module, so the main instance is a valid
    // oracle for whether an export exists even when the guest runs elsewhere.
    return !!(this.instance && typeof this.instance.exports[name] === 'function');
  }

  // Where a DLL's bytes come from: the VFS, the ones already loaded, or a
  // fetch. Pure host work — no instance involved — so both the single-threaded
  // handler and the worker-mode one use it rather than keeping two copies of a
  // four-candidate path search.
  async _resolveDllBytes(dllName) {
    const fileName = dllName.split('\\').pop().toLowerCase();
    const ctx = this._helpCtx;
    let dllBytes = null;
    if (ctx && ctx.vfs && typeof ctx.vfs._resolvePath === 'function') {
      let resolved = '';
      try { resolved = ctx.vfs._resolvePath(dllName); } catch (_) {}
      if (resolved && ctx.vfs.files.has(resolved)) {
        dllBytes = await ctx.vfs.materialize(resolved);
      }
    }
    if (!dllBytes && ctx && ctx.readFile) dllBytes = ctx.readFile(dllName);
    if (!dllBytes && this._loadedDllBytesByName) {
      dllBytes = this._loadedDllBytesByName[fileName] || null;
    }
    if (!dllBytes) {
      const exeDir = this._exeUrl ? this._exeUrl.replace(/[^\/\\]*$/, '') : '';
      const paths = [
        exeDir ? exeDir + fileName : '',
        `binaries/dlls/${fileName}`,
        `binaries/plugins/${fileName}`,
        `dlls/${fileName}`,
      ].filter(Boolean);
      for (const p of paths) {
        try {
          const resp = await fetch(p);
          if (resp.ok) { dllBytes = new Uint8Array(await resp.arrayBuffer()); break; }
        } catch (_) {}
      }
    }
    return { fileName, dllBytes };
  }

  // Worker-mode LoadLibrary. The split is the same one the design predicted:
  // resolving bytes is host work and happens here; loading the image, patching
  // its imports, running DllMain and resuming the guest are guest work and
  // happen in the worker, because they set EIP/ESP and execute code.
  async _handleLoadLibraryThreaded(targetLink) {
    const gw = this.guestWorker;
    const link = targetLink || gw.link;
    await gw.serviceDllYield(link);
    await this._publishLinkLoaderState(link);
  }

  // Remember where an image landed, and resolve an address back to it.
  // Nearest base at or below the address wins: the table has no sizes, and an
  // address inside a module is always above its base and below the next one's.
  // Answering with the wrong module is still better than answering with a bare
  // number, and being explicit about that is the point of the name it prints.
  registerModule(name, base, generation = 0) {
    if (!name || !base) return;
    this.moduleMap = this.moduleMap.filter(item => item.base !== (base >>> 0));
    this.moduleMap.push({ name, base: base >>> 0, generation: generation >>> 0 });
    this.moduleMap.sort((a, b) => a.base - b.base);
  }

  unregisterDllModule(row) {
    this.moduleMap = (this.moduleMap || []).filter(item =>
      item.base !== (row.loadAddr >>> 0) || item.generation !== row.generation);
    for (const [key, item] of Object.entries(this.moduleBases || {})) {
      if (item.loadAddr === (row.loadAddr >>> 0) && item.generation === row.generation) delete this.moduleBases[key];
    }
  }

  describeAddr(addr) {
    const a = addr >>> 0;
    const hex = `0x${a.toString(16)}`;
    let best = null;
    for (const m of this.moduleMap) {
      if (m.base <= a && (!best || m.base > best.base)) best = m;
    }
    return best ? `${hex} (${best.name}+0x${(a - best.base).toString(16)})` : hex;
  }

  // Worker-mode COM server load (yield reason 3). Same split as LoadLibrary:
  // the name and bytes are resolved here, the image load, DllMain and the guest
  // resume happen in the worker.
  //
  // The COM search order is not LoadLibrary's — a class's server is looked up by
  // bare filename in the DLL and plugin directories — so this resolves its own
  // candidates rather than sharing _resolveDllBytes.
  async _handleComDllLoadThreaded(targetLink) {
    const gw = this.guestWorker;
    const link = targetLink || gw.link;
    const nameWA = (await link.callExport('get_com_dll_name')) >>> 0;
    if (!nameWA) {
      console.error('COM yield but no pending DLL name');
      await link.callExport('clear_yield');
      return;
    }
    const mem = new Uint8Array(this.memory.buffer);
    let dllName = '';
    for (let i = 0; i < 260 && mem[nameWA + i]; i++) dllName += String.fromCharCode(mem[nameWA + i]);
    const fileName = dllName.split('\\').pop().toLowerCase();
    console.log(`[COM] Loading DLL: ${fileName} (worker)`);

    let dllBytes = null;
    for (const p of [`binaries/dlls/${fileName}`, `binaries/plugins/${fileName}`, `dlls/${fileName}`]) {
      try {
        const resp = await fetch(p);
        if (resp.ok) { dllBytes = new Uint8Array(await resp.arrayBuffer()); break; }
      } catch (_) {}
    }
    if (!dllBytes && this._helpCtx && this._helpCtx.vfs) {
      const vfs = this._helpCtx.vfs;
      for (const vp of [dllName.toLowerCase(), 'c:\\' + fileName, 'c:\\plugins\\' + fileName]) {
        const entry = vfs.files.get(vp);
        if (entry && entry.data) { dllBytes = entry.data; break; }
      }
    }
    if (!dllBytes) {
      console.error(`[COM] Failed to fetch DLL: ${fileName}`);
      await gw.comLoadDll(null, fileName, null, link);
      return;
    }
    const res = await gw.comLoadDll(dllBytes, fileName, this._exeBytes || null, link);
    if (res && res.error) console.error('[COM] DLL load error:', res.error);
    else if (res) console.log(`[COM] DLL loaded at 0x${(res.loadAddr >>> 0).toString(16)} (worker)`);
    // The worker appended a DLL-table row and advanced ITS OWN $dll_count. The
    // retry that follows runs com_create_instance on this thread, against the
    // idle main instance, whose count never moved -- so the search stops short
    // of the row just written, returns CO_E_DLLNOTFOUND again, and the guest
    // asks for the same server forever. Morrowind mapped quartz.dll ~30 times,
    // each copy lower than the last, until "DLL table capacity 32 exhausted"
    // and the thread jumped into unmapped memory.
    //
    // This is the browser twin of the CLI fix in a4bd125c: that one publishes
    // from ThreadManager's own yield loop, which this path does not go through.
    await this._publishLinkLoaderState(link);
  }

  // Copy the loader scalars a worker can advance on its own onto the idle
  // main-thread instance. Guest memory is shared, so the DLL table's ROWS are
  // already visible here; what is not is the count of how many of them are
  // live, along with the thunk cursor -- those are per-instance globals.
  //
  // ThreadManager has the same routine for the threads it schedules itself;
  // this exists because host.js services the COM and LoadLibrary yields of the
  // guest-main worker directly and never enters that loop.
  async _publishLinkLoaderState(link) {
    const main = this.instance && this.instance.exports;
    if (!main || !link || typeof link.callExport !== 'function') return;
    try {
      this._publishWorkerDllCount((await link.callExport('get_dll_count')) | 0);
      if (main.sync_thunk_state) {
        const thunkEnd = (await link.callExport('get_thunk_end')) >>> 0;
        const numThunks = (await link.callExport('get_num_thunks')) >>> 0;
        // Only ever forward: a worker that has not loaded anything since its
        // last slice reports a stale cursor, and rewinding main's would hand
        // out thunk slots that are already in use.
        if (main.get_num_thunks && numThunks > (main.get_num_thunks() >>> 0)) {
          main.sync_thunk_state(thunkEnd, numThunks);
        }
      }
    } catch (_) {}
  }

  _publishWorkerDllCount(count) {
    const main = this.instance && this.instance.exports;
    if (!main || !main.get_dll_count || main.has_shared_dll_registry?.()) return;
    // Monotonic for the same reason as the thunk cursor above.
    if ((count | 0) <= (main.get_dll_count() | 0)) return;
    const set = main.set_dll_count || main.test_set_dll_count;
    if (set) set.call(main, count | 0);
  }

  // Admission can precede the regular cooperative thread phase. Let the real
  // callback owner finish through the scheduler while the requesting instance
  // remains parked; the callback gate still owns admission and release.
  async _advanceDllCallbackOwner(owner) {
    if (!this.running) throw new Error('Browser stopped while waiting for DLL callback admission');
    const manager = this.threadManager;
    if (!manager || manager.backend !== 'cooperative') return false;
    const stats = manager.runDllCallbackOwnerSlice(owner, this.stepsPerSlice);
    // Service pending host I/O and browser input without advancing guest time
    // or consuming another frozen main-step credit.
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!this.running) throw new Error('Browser stopped while waiting for DLL callback admission');
    return !!(stats && stats.threadsRun);
  }

  async handleLoadLibrary() {
    await ProcessBoot.handleLoadLibraryYield({
      onDllCallbackGateWait: owner => this._advanceDllCallbackOwner(owner),
      exports: this.instance.exports,
      memoryBuffer: this.memory.buffer,
      resourceHost: this,
      log: console.log,
      advanceGuestTime: ms => this._advanceGuestTickMs(ms,
        this.hostCtx && this.hostCtx.sharedAudio),
      findDll: (fileName, fullName) => this._findDllBytes(fileName, fullName, { exeDir: true }),
      findDllSync: (fileName, fullName) => this._findDllBytesSync(fileName, fullName),
    });
  }

  // A cooperative CreateThread owns a separate WASM instance but shares this
  // browser turn. Its LoadLibrary yield cannot be serviced inside runSlice:
  // resolving bytes is asynchronous, so do the same host work the CLI does
  // after the scheduler hands control back. Without this, NSIS finishes most
  // of Winamp's extraction and then parks forever on its first plug-in DLL.
  async handleCooperativeThreadLoadLibraries() {
    const manager = this.threadManager;
    if (!manager || manager.backend !== 'cooperative' ||
        typeof manager.threadsAwaitingLoadLibrary !== 'function') return 0;
    const waiting = manager.threadsAwaitingLoadLibrary();
    for (const thread of waiting) {
      if (!thread.instance) continue;
      const exports = manager.cooperativeCallbackExports(thread);
      manager.adoptMainGlobals(exports);
      await ProcessBoot.handleLoadLibraryYield({
        onDllCallbackGateWait: owner => this._advanceDllCallbackOwner(owner),
        exports,
        memoryBuffer: this.memory.buffer,
        resourceHost: this,
        log: console.log,
        advanceGuestTime: ms => this._advanceGuestTickMs(ms,
          this.hostCtx && this.hostCtx.sharedAudio),
        findDll: (fileName, fullName) => this._findDllBytes(fileName, fullName, { exeDir: true }),
        findDllSync: (fileName, fullName) => this._findDllBytesSync(fileName, fullName),
      });
      manager.publishWorkerGlobals(exports);
    }
    // The COM in-proc server yield is the same shape: DirectShow creates its
    // filters on its own worker thread.
    const comWaiting = typeof manager.threadsAwaitingComDll === 'function'
      ? manager.threadsAwaitingComDll() : [];
    for (const thread of comWaiting) {
      if (!thread.instance) continue;
      const exports = manager.cooperativeCallbackExports(thread);
      manager.adoptMainGlobals(exports);
      await ProcessBoot.handleComDllYield({
        onDllCallbackGateWait: owner => this._advanceDllCallbackOwner(owner),
        exports,
        memoryBuffer: this.memory.buffer,
        exeBytes: this._exeBytes || null,
        resourceHost: this,
        log: console.log,
        advanceGuestTime: ms => this._advanceGuestTickMs(ms,
          this.hostCtx && this.hostCtx.sharedAudio),
        findDllSync: (fileName, fullName) => this._findDllBytesSync(fileName, fullName),
        findDll: (fileName, fullName) => this._findDllBytes(fileName, fullName, {
          vfsPaths: [fullName.toLowerCase(), 'c:\\' + fileName, 'c:\\plugins\\' + fileName],
        }),
      });
      manager.publishWorkerGlobals(exports);
    }
    return waiting.length + comWaiting.length;
  }

  // Finish (or cancel) a deferred last-window teardown. Called once per run
  // slice: a replacement top-level window cancels it, and the deadline
  // passing without one completes the stop.
  _checkLastWindowStop() {
    if (!this._lastWindowStopAt) return;
    if (!this.renderer || !this._hwndBase) { this._lastWindowStopAt = 0; return; }
    const lo = this._hwndBase;
    const hi = lo + 0x10000;
    const hasTopLevel = Object.values(this.renderer.windows).some(w =>
      w && !w.isChild && w.hwnd >= lo && w.hwnd < hi
    );
    if (hasTopLevel) { this._lastWindowStopAt = 0; return; }
    if (Date.now() < this._lastWindowStopAt) return;
    this._lastWindowStopAt = 0;
    this.stop();
  }

  _removeAppWindows() {
    if (!this.renderer || !this._hwndBase) return;
    const lo = this._hwndBase;
    const hi = lo + 0x10000;
    const removed = new Set();
    for (const hwnd of Object.keys(this.renderer.windows)) {
      const h = Number(hwnd);
      if (h >= lo && h < hi) {
        removed.add(this.renderer.windows[hwnd]);
        delete this.renderer.windows[hwnd];
      }
    }
    this._dropRendererWindowRefs(removed);
  }

  // A window record carries its app's wasm and wasmMemory, and the renderer
  // keeps single-window pointers (_foregroundWindow, drag/hover/capture
  // state, ...) that only the guest's own DestroyWindow clears. A stop from
  // the shell (the phone's close button) removes the records without that, so
  // any such field left pointing at one pinned the app's whole 512MB: heap
  // snapshot after closing Quake III, TouchControls._renderer.
  // _foregroundWindow.wasmMemory. Null every renderer field that holds a
  // removed record rather than naming them.
  _dropRendererWindowRefs(removed) {
    const r = this.renderer;
    if (!r || !removed) return;
    // A native DestroyWindow may already have removed the window from the
    // table. The pending hover still owns its record and the entire guest.
    for (const [key, move] of Object.entries(r._pointerMoves || {})) {
      const win = move?.window;
      if (win && (removed.has(win) || (this.instance && win.wasm === this.instance) ||
          (this.memory && win.wasmMemory === this.memory))) delete r._pointerMoves[key];
    }
    if (!removed.size) return;
    for (const key of Object.keys(r)) {
      if (key === 'windows') continue;
      const v = r[key];
      if (v && typeof v === 'object' && removed.has(v)) r[key] = null;
    }
  }

  _cleanupAudio() {
    if (this.hostCtx && typeof this.hostCtx.stopAudio === 'function') {
      try { this.hostCtx.stopAudio(); } catch (_) {}
    }
    // stopAudio closes the context it knows about; a host that never built
    // its audio imports (a failed launch) may still hold one primeAudio made.
    if (this._audioCtx) {
      try {
        if (this._audioCtx.close) this._audioCtx.close();
        else if (this._audioCtx.suspend) this._audioCtx.suspend();
      } catch (_) {}
      this._audioCtx = null;
    }
  }

  _installProcessSendBroker(backend) {
    if (!this.renderer || typeof ProcessSendBroker !== 'function') return;
    const renderer = this.renderer;
    const broker = renderer._processSendBroker ||
      (renderer._processSendBroker = new ProcessSendBroker());
    if (this._processSendEndpoint) broker.retire(this._processSendEndpoint);
    const endpoint = broker.register(this.processId >>> 0, {
      snapshotLink: link => backend._sendSlotOf(link),
      restoreLink: slot => backend._sendLinkOfSlot(slot),
      resume: async (delivery, context, link) => {
        if (backend._sendLinkOfSlot(delivery.slot) !== link) throw Error('Process send receiver link changed');
        const rec = link.sendDrivers?.find(r => r.frameToken === delivery.frameToken);
        if (!rec) throw Error('Process send receiver frame missing');
        const result = await backend._runThreadSendFrame(link, rec, new Set(), context);
        return result && typeof result === 'object' ? result : { done: true, result: result | 0 };
      },
      ownsLink: link => !backend._stopped && !link._stopped && !link._stopping &&
        (backend._mainLink() === link || [...backend.threadLinks.values()].includes(link)),
      resolve: async message => {
        if (renderer.windows[message.hwnd >>> 0] !== message.windowToken || backend._stopped) return null;
        const tid = await backend.callExport('get_window_thread', message.hwnd);
        return backend.linkForWin32Tid(tid);
      },
      dispatch: async (message, context, link, admission) => {
        const window = renderer.windows[message.hwnd >>> 0];
        if (window !== message.windowToken || backend._stopped)
          return {unavailable:true};
        const tid = await backend.callExport('get_window_thread',message.hwnd);
        if (!link || link._stopped || backend.linkForWin32Tid(tid) !== link ||
            renderer.windows[message.hwnd >>> 0] !== message.windowToken) return {unavailable:true};
        const reply = await backend._dispatchThreadSendToLink(link, {
          hwnd:message.hwnd, msg:message.msg, wparam:message.wparam,
          lparam:message.lparam, postKind:message.postKind|0, requireMessagePoint:true, admission,
        },0,new Set(),context);
        if (reply && typeof reply === 'object') {
          if (reply.deferred && this._wakeStep) this._wakeStep();
          return reply;
        }
        return {done:true,result:reply|0};
      },
    });
    this._processSendEndpoint = endpoint;
    backend.hasIncomingProcessSends = link => broker.hasPending(endpoint, link);
    backend.notifyProcessSendReady = link => broker.notifyReady(endpoint, link);
    backend.processSendWait = (context, link, token) => broker.enterWait(context, link, token);
    backend.processRootSendWait = (link, token) => broker.enterThreadWait(endpoint, link, token);
    backend.processLocalSend = (request, context, senderLink, senderKey) => {
      const window = renderer.windows[request.hwnd >>> 0];
      if (!window || window.processId !== endpoint.pid)
        return Promise.reject(Object.assign(new Error('receiver-gone'), {code:'receiver-gone'}));
      return broker.send(endpoint, endpoint, {...request, windowToken:window}, context, senderLink, senderKey);
    };
    backend.processSendResolver = (request, context, senderLink, senderKey) => {
      const window = renderer.windows[request.hwnd >>> 0];
      const receiver = broker.processes.get((-request.targetTid) >>> 0);
      if (!window || window.processId !== -request.targetTid || !receiver)
        return Promise.reject(Object.assign(new Error('receiver-gone'), {code:'receiver-gone'}));
      return broker.send(endpoint,receiver,{...request,windowToken:window},context,senderLink,senderKey);
    };
  }

  // The one teardown. Every way an app can end -- ExitProcess, the run loop
  // finding EIP zero, the last top-level window closing out its grace period,
  // a WASM crash, the shell stopping it -- comes through here, and the order
  // below is the whole of it.
  //
  // It used to be a shared middle with five different tails: three call sites
  // repeated the window removal and then repainted, and two repainted not at
  // all. The repaints were the damaging half, because they ran *after* the
  // shell had already put the page back (onStopped -> onAppRunningChange
  // clears the fullscreen classes), so anything still in renderer.windows at
  // that point could hand the display straight back to a guest that no longer
  // exists -- desktop icons hidden over a blank canvas. The two sites with no
  // repaint had the opposite fault: a crash left the dead app's last frame on
  // screen. Repainting last, once, fixes both.
  _allocateProcessReference(object, access, inherit) {
    if (this._nextProcessAlias > 0xFFFF) return -4;
    const handle = 0x00E60000 | this._nextProcessAlias++;
    this._processAliases.set(handle, { object, access, inherit: !!inherit });
    object.processReferences = (object.processReferences || 0) + 1;
    return handle;
  }

  _openProcess(pid, access, inherit) {
    pid >>>= 0; // full guest PID
    access >>>= 0;
    const object = this._processDirectory.get(pid);
    if (!pid || !object) return -87;
    // A completed object may be reopened while a real process reference still
    // retains it, including a reference duplicated into another guest owner.
    if (object !== this._processObject && object.exited && !object.processReferences) {
      this._retireProcessObject(object);
      return -87;
    }
    // Only rights already consumed by this process machinery are supported.
    // No modern ACL/token policy or generic/all-access expansion is invented.
    if (access & ~0x100641) return -50;
    return this._allocateProcessReference(object, access, inherit);
  }

  _closeProcessHandle(handle) {
    const entry = this._processHandleEntry(handle);
    if (!entry || (handle & 0xFFFF0000) !== 0x00E40000 &&
        (handle & 0xFFFF0000) !== 0x00E60000) return -6;
    if ((handle & 0xFFFF0000) === 0x00E40000) this._children.delete(handle & 0xFFFF);
    else this._processAliases.delete(handle >>> 0);
    entry.object.processReferences = Math.max(0, (entry.object.processReferences || 0) - 1);
    this._retireProcessObject(entry.object);
    return 1;
  }

  _retireProcessObject(object) {
    // A live object is discoverable without a handle. Completion and DWORD
    // 259 are independent; only completion plus the final close removes it.
    // Check identity so an old incarnation cannot delete another object.
    if (object.exited && !object.processReferences &&
        object.directory?.get(object.pid) === object)
      object.directory.delete(object.pid);
  }

  _processHandleEntry(handle) {
    handle >>>= 0;
    if (handle === 0xFFFFFFFF) return { object: this._processObject, access: 0x1FFFFF };
    if ((handle & 0xFFFF0000) === 0x00E60000) return this._processAliases.get(handle);
    if ((handle & 0xFFFF0000) === 0x00E40000) {
      const record = this._children?.get(handle & 0xFFFF);
      if (record?.object) return { object: record.object, access: 0x1FFFFF, reference: record };
    }
    return null;
  }

  _duplicateProcessHandle(stackWa) {
    // The stdcall frame is in the caller's shared memory, including when its
    // main thread runs in a Worker. No pointer crosses into the target memory.
    const frame = new DataView(this.memory.buffer, stackWa >>> 0, 32);
    const sourceProcess = this._processHandleEntry(frame.getUint32(4, true));
    const targetProcess = this._processHandleEntry(frame.getUint32(12, true));
    const sourceHost = sourceProcess?.object.wine;
    const targetHost = targetProcess?.object.wine;
    const sourceHandle = frame.getUint32(8, true);
    const options = frame.getUint32(28, true);
    const source = sourceHost?._processHandleEntry(sourceHandle);
    const closeSource = () => {
      if ((options & 1) && sourceHost) sourceHost._closeProcessHandle(sourceHandle);
    };
    // DUPLICATE_CLOSE_SOURCE closes a real alias even when duplication fails.
    try {
      if (!sourceHost || !source) return -6;
      if (!(sourceProcess.access & 0x40)) return -5;
      if (options & ~3) return -87;
      // NULL target with CLOSE_SOURCE is a successful close-only request.
      if (!frame.getUint32(12, true) && (options & 1)) return 1;
      if (!targetHost) return -6;
      if (!(targetProcess.access & 0x40)) return -5;
      // NULL output is permitted: allocate even though the caller loses the handle.
      const access = options & 2 ? source.access : frame.getUint32(20, true);
      if ((access & source.access) !== access) return -5;
      return targetHost._allocateProcessReference(source.object, access, frame.getUint32(24, true));
    } finally { closeSource(); }
  }

  stop(options = {}) {
    this.renderer?._retireProcessInput?.(this._processObject, this.instance, this.memory);
    this._d3dimGpsObservation?.cancel('process-retired');
    this.renderer?.failCurrentDisplayCapture?.({ instance: this.instance, processId: this.processId },
      new Error('Current display capture owner stopped'));
    this._d3dimPublicationJoin?.retire('process-retired');
    // Drop this incarnation's queued input in place: publishers retain the
    // queue array. A reused HWND/PID must never replay its keys or pointer edges.
    const queue = this.renderer && this.renderer.inputQueue;
    if (queue) {
      let write = 0;
      for (const event of queue) {
        if (event && (event.keyboardProcess === this._processObject ||
            event.pointerProcess === this._processObject)) continue;
        queue[write++] = event;
      }
      queue.length = write;
    }
    this._lastInputEvent = null;
    // Retain only the final scalar for still-open parent references. This is
    // read from guest memory before the endpoint/Worker/memory retirement;
    // no late reply can publish readiness into a replacement process.
    // A page that is not cross-origin isolated has no SharedArrayBuffer
    // global at all; naming it there throws and aborts every stop() (a
    // failed launch never showed its error card).
    if (typeof SharedArrayBuffer !== 'undefined' &&
        this.memory?.buffer instanceof SharedArrayBuffer && typeof RegionMap !== 'undefined')
      this._processObject.inputIdleState = Atomics.load(new Int32Array(
      this.memory.buffer, RegionMap.BASE.INPUT_IDLE_STATE, 1), 0);
    const primaryThread = this._processObject.mainThread;
    primaryThread?._wakeStartup?.();
    if (primaryThread && primaryThread.state !== 'exited') {
      primaryThread.state = 'exited';
      primaryThread.exitCode = (this._exitCode ?? 0) >>> 0;
    }
    if (!this._processObject.exited) {
      this._processObject.exited = true;
      this._processObject.exitCode = (this._exitCode ?? 0) >>> 0;
      this._processObject.wine = null;
    }
    for (const handle of this._processAliases.keys()) this._closeProcessHandle(handle);
    for (const pid of this._children?.keys() || []) this._closeProcessHandle(0x00E40000 | pid);
    this._retireProcessObject(this._processObject);
    this._issuedPrimaryThreadHandles?.clear();
    if (this._processSendEndpoint && this.renderer?._processSendBroker) {
      this.renderer._processSendBroker.retire(this._processSendEndpoint);
      this._processSendEndpoint = null;
    }
    // Closing the owner table does not terminate the independently owned children.
    if (this._manifestAssetAbort) this._manifestAssetAbort.abort();
    if (this._backgroundAssetJobs) this._backgroundAssetJobs.length = 0;
    // Put the final frame on the canvas before stepping ends, then drop the
    // pending rAF: a scheduled frame holds this host alive, and nothing will
    // present for a stopped host again. A dirty DirectDraw surface counts even
    // with no rAF armed: a slice that ends in a trap or an exit calls stop()
    // before it reaches its boundary, so nothing has queued that last frame.
    if (this._presentRaf || this._presentFrameDue || this._dxDirty || this._dxLockDeferred) {
      try { this._presentNow(); } catch (_) {}
    }
    this._cancelPresentFrame();
    this.running = false;
    if (this._gameWait) this._gameWait.reset();
    this._removeVlanWake();
    this.hostCtx?.retireWaveCallbacks?.();
    this._waveMainWaitSaved=null;
    // A pending parked-sleep timeout and the visibilitychange listener both
    // close over this WineHost, and a WineHost owns a 512MB shared memory.
    // Same leak the DX rAF chain had.
    this._cancelDelayedStep();
    // The step channel's listener captures this host, and a port with a
    // listener stays alive while its channel is open, so an unclosed channel
    // kept every stopped host (and, after an OpenGL app, its guest memory)
    // reachable from the browser forever. Null, not undefined: _postStep then
    // falls back to setTimeout rather than opening a new channel.
    this._pendingStep = null;
    if (this._stepListenPort) {
      try { this._stepListenPort.onmessage = null; this._stepListenPort.close(); } catch (_) {}
    }
    if (this._stepPort) {
      try { this._stepPort.close(); } catch (_) {}
    }
    this._stepListenPort = null;
    this._stepPort = null;
    this._cancelVblankWait();
    this._frozenUnregister();
    this._pausedStep = null;
    this._hiddenPaused = false;
    this._removeVisibilityPause();
    this._removeInputWake();
    this._stopAudioIdleWatch();
    // Read by every self-rescheduling loop this host owns. `running` cannot
    // do that job: it goes false and true again over a host's life, and a
    // loop that restarted itself on the second launch would be back to
    // holding a dead host forever.
    this._stopped = true;
    this.hostCtx?.vfs?.closeAllDiskHandles?.();
    // Ownership rule, step 1 (docs/lifecycle.md): settle every render request
    // outstanding now, so a guest parked on one unwinds and can retire.
    this._settleRenderRequests('process stopped');
    this._stopGuestRuntime();
    this._stopPerfCounterPoll();
    this._cleanupAudio();
    // A deferred last-window teardown has nothing left to finish, and leaving
    // the deadline armed would run this a second time.
    this._lastWindowStopAt = 0;
    if (this.renderer) {
      if (this.instance && this.renderer.removeNotifyIcons) {
        this.renderer.removeNotifyIcons(this.instance);
      }
      if (this._rendererInputPendingPublisher && this.renderer._inputPendingPublishers) {
        this.renderer._inputPendingPublishers.delete(this._rendererInputPendingPublisher);
        this._rendererInputPendingPublisher = null;
      }
      if (this._rendererMousePublisher && this.renderer._mousePointPublishers) {
        this.renderer._mousePointPublishers.delete(this._rendererMousePublisher);
        this._rendererMousePublisher = null;
      }
      if (this._rendererFocusPublisher && this.renderer._guestWorkerFocusPublishers) {
        this.renderer._guestWorkerFocusPublishers.delete(this._rendererFocusPublisher);
        this._rendererFocusPublisher = null;
      }
      if (this._multiApp) {
        this._removeAppWindows();
      } else {
        this.renderer._exited = true;
        const removed = new Set(Object.values(this.renderer.windows));
        this.renderer.windows = {};
        this._dropRendererWindowRefs(removed);
      }
    }
    // Notify whether or not `running` was still set. The listener is
    // unregisterRunningApp, which is idempotent, and the guard was costing
    // more than it saved: anything that cleared `running` on its own -- an
    // exit taken inside the run loop, a trap, a second stop() -- swallowed
    // the only notification the shell gets, and its runningApps entry then
    // lived forever. On a phone that is fatal rather than untidy: the
    // renderer has already dropped the guest's windows, so the page is bare
    // teal, the desktop icons stay hidden behind body.app-running, and
    // single-app mode silently refuses every later launch because it still
    // believes something is running. No way out but a reload.
    if (typeof this.onStopped === 'function') {
      try { this.onStopped(this); } catch (_) {}
    }
    // Last, so the frame on screen is the one the shell's clean-up decided on
    // and not one composed from windows this stop was in the middle of
    // dropping. `repaint: false` is for a caller stopping several apps that
    // will repaint once at the end.
    if (options.repaint !== false && this.renderer && this.renderer.repaint) {
      this.renderer.repaint();
    }
    // Deferred by a turn, not because the release is slow, but because most
    // stops come from *inside* a guest slice -- h.exit during a WASM call, a
    // trap, the no-windows-left check -- and the step that called us still has
    // `self.instance.exports.get_eip()` ahead of it on the way out. Dropping
    // the references under it would turn a clean exit into a TypeError.
    //
    // Browser only. The CLI reads the guest's memory and exports *after* the
    // run is over -- --png, --dump, the hit counts and the MMX tally at exit
    // -- and it gets its memory back by exiting the process, so it has
    // nothing to gain here and everything to lose.
    // pagehide freezes Safari's page before a zero-delay timer is guaranteed
    // to run. A cached old page would then retain this 512MB while the new
    // document tries to allocate its own and fail at WebAssembly.Memory.
    // releaseNow is reserved for that outside-the-guest-call lifecycle edge;
    // ordinary stops must keep the deferred path above.
    if (typeof window !== 'undefined' && options.releaseNow) {
      if (this._releaseTimer) clearTimeout(this._releaseTimer);
      this._releaseTimer = null;
      this._terminateAgentsNow(new Error('page hidden'));
      this._releaseGuestMemory();
    } else if (typeof window !== 'undefined' && !this._releaseTimer) {
      this._releaseTimer = setTimeout(() => {
        this._releaseTimer = null;
        if (this._stopped) this._releaseGuestMemory();
      }, 0);
    }
  }

  _stopGuestRuntime() {
    // Stop producers now, but preserve scheduler/instance references until
    // the current guest slice unwinds and deferred memory release runs.
    if (this._guestRuntimeStopPromise) return this._guestRuntimeStopPromise;
    const backend = this.threadManager && this.threadManager.workerBackend;
    const candidates = new Set([backend, this._guestWorkerStarting, this.guestWorker]);
    const retirements = [];
    for (const worker of candidates) {
      if (!worker || typeof worker.stop !== 'function') continue;
      try { retirements.push(Promise.resolve(worker.stop())); }
      catch (error) { retirements.push(Promise.reject(error)); }
    }
    if (!retirements.length) return null;
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Guest worker retirement timed out')),
        this._guestRuntimeRetirementTimeoutMs ?? 10000);
    });
    this._guestRuntimeStopPromise = Promise.race([Promise.all(retirements), deadline]).then(
      // Forcing is only for a stopping process: a startup failure that falls
      // back to cooperative mode keeps using this Memory, so its pins matter.
      () => ({ ok: true }), error => this._stopped
        ? this._forceGuestRuntimeRetirement(candidates, error) : { ok: false, error })
      .finally(() => clearTimeout(timer));
    return this._guestRuntimeStopPromise;
  }

  // Ownership rule, step 2 (docs/lifecycle.md "Ownership rule at stop"). The
  // whole process is stopping, so the scoped-loader / DLL-callback pins a guest
  // Worker still holds live in THIS process's Memory and nothing outside the
  // process reads them: once every Worker that could write that Memory is
  // terminated, the pins are void. A Worker that did not retire cooperatively
  // (parked on a request that never settles, or a lost receipt) is therefore
  // terminated here instead of pinning 512 MB forever. Termination is still
  // required to succeed; a failed terminate() keeps the memory pinned.
  _forceGuestRuntimeRetirement(candidates, cause) {
    this._settleRenderRequests('guest retirement forced');
    const forced = [];
    for (const worker of candidates) {
      if (!worker || typeof worker.forceRetire !== 'function') {
        if (worker) forced.push(Promise.reject(cause));
        continue;
      }
      try { forced.push(Promise.resolve(worker.forceRetire(cause))); }
      catch (error) { forced.push(Promise.reject(error)); }
    }
    return Promise.all(forced).then(() => {
      this._guestRuntimeForced = cause;
      this.logToUI(`[threads] guest Worker did not retire cooperatively (${cause && cause.message}); terminated it, its loader pins are void`);
      return { ok: true, forced: true };
    }, error => ({ ok: false, error }));
  }

  // pagehide (stop({releaseNow:true})). A page entering the back/forward
  // cache is frozen with no further task guaranteed, so the asynchronous
  // retirement handshakes (scoped-loader receipts, the render heap handoff)
  // would leave a Threads page holding its 512 MB while cached. Instead every
  // Worker that is an agent on this Memory is terminated synchronously --
  // the ownership rule's forced step, applied at once because the whole
  // document is leaving -- and the retirement stages are marked complete so
  // _releaseGuestMemory drops the references in this same task. A host whose
  // terminate() is not synchronous (Node) keeps the asynchronous path.
  // Returns true when nothing is left that could still write the Memory.
  _terminateAgentsNow(reason) {
    this._settleRenderRequests('page hidden');
    let synchronous = true;
    const backend = this.threadManager && this.threadManager.workerBackend;
    const guests = [...new Set([backend, this._guestWorkerStarting, this.guestWorker])].filter(Boolean);
    if (guests.length && !this._guestRuntimeRetired && !this._guestRuntimeRetirementError) {
      let all = true;
      for (const guest of guests) {
        try { if (typeof guest.terminateNow !== 'function' || !guest.terminateNow(reason)) all = false; }
        catch (_) { all = false; }
      }
      if (all) {
        this._guestRuntimeRetired = true;
        this._guestRuntimeForced = reason;
        this._guestRuntimeStopPromise ||= Promise.resolve({ ok: true, forced: true });
      } else synchronous = false;
    }
    if (this._renderWorkerManagerReady && !this._renderWorkerRetired) {
      const manager = this._renderWorkerManager;
      let terminated = false;
      // No manager yet: _getRenderWorkerManager re-checks _stopped after its
      // fetch and refuses to construct one, so there is no Worker to end.
      try { terminated = !manager || (typeof manager.terminateNow === 'function' && manager.terminateNow(reason)); }
      catch (_) { terminated = false; }
      if (terminated) {
        this._renderWorkerRetired = true;
        this._renderWorkerManager = null;
        this._renderWorkerManagerReady = null;
      } else synchronous = false;
    }
    // GPU stream bridges and Glide own no Memory-writing Worker of their own
    // beyond the render Worker above; close them for their timers and ports.
    const ctx = this.hostCtx;
    for (const name of ['closeGlide', 'closeGpsBridges', 'closeD3DIMRender']) {
      if (!ctx || typeof ctx[name] !== 'function') continue;
      try { Promise.resolve(ctx[name]()).catch(() => {}); } catch (_) {}
    }
    this.syncReleased = synchronous;
    return synchronous;
  }

  _settleRenderRequests(reason) {
    const manager = this._renderWorkerManager;
    if (!manager || typeof manager.settleRequests !== 'function') return 0;
    try { return manager.settleRequests(new Error(`render request settled: ${reason}`)); }
    catch (error) { this.logToUI(`[render] settling requests reported: ${error && error.message}`); return 0; }
  }

  // Every launch commits a 512MB guest memory (`initial === maximum` and
  // `shared`, so it is all resident the moment it is instantiated). Nothing
  // reclaims that unless the WebAssembly.Memory itself becomes unreachable --
  // and the renderer is a page-lifetime singleton that has been handed this
  // host's instance and memory, so closing an app left the whole half gigabyte
  // pinned. Measured in Chrome with forced GC between cycles: launch/close
  // Notepad three times and the page holds 3 live guest memories / 1536MB,
  // while every check the shell makes reads healthy (runningApps 0, no
  // windows, icons visible). On a phone the second or third launch simply
  // fails -- `REJECT Out of memory` -- which is the "can't launch new apps"
  // state, and the only way out is a reload.
  //
  // So drop the references this host owns, and the renderer's four only if
  // they still point at us: a later app has already overwritten them with its
  // own and must not be unwired by a straggling stop().
  // Memory that release gave up on is host state, not only a log line:
  // `memoryPinned` says which owner kept it and why, `onMemoryPinned` lets
  // the page show it (lib/browser-shell.js puts it in the status line), and
  // the lifecycle tests read the flag. The first pin is kept; a second owner
  // failing later is appended to `owners`.
  _noteMemoryPinned(owner, error) {
    const message = (error && error.message) || String(error);
    if (this.memoryPinned) {
      this.memoryPinned.owners.push({ owner, message });
    } else {
      this.memoryPinned = { owner, message, error, owners: [{ owner, message }],
        bytes: this.memory && this.memory.buffer ? this.memory.buffer.byteLength : 0 };
    }
    this.logToUI(`[lifecycle] guest memory stays pinned (${owner}): ${message}`);
    if (typeof this.onMemoryPinned === 'function') {
      try { this.onMemoryPinned(this.memoryPinned); }
      catch (reportError) { console.error('Unable to report pinned memory:', reportError); }
    }
    return this.memoryPinned;
  }

  _releaseGuestMemory() {
    const ownsGuestWorker = !!(this.guestWorker || this._guestWorkerStarting
      || (this.threadManager && this.threadManager.workerBackend));
    if (ownsGuestWorker || this._guestRuntimeStopPromise) {
      const retirement = this._stopGuestRuntime();
      if (this._guestRuntimeRetirementError) return;
      if (!this._guestRuntimeRetired) {
        if (!this._guestRuntimeReleaseWait) {
          this._guestRuntimeReleaseWait = retirement.then(result => {
            this._guestRuntimeReleaseWait = null;
            if (!result.ok) {
              this._guestRuntimeRetirementError = result.error;
              this.logToUI(`[threads] guest worker retirement failed: ${result.error && result.error.message}`);
              this._noteMemoryPinned('guest-runtime', result.error);
              return;
            }
            this._guestRuntimeRetired = true;
            if (this._stopped) this._releaseGuestMemory();
          });
        }
        return;
      }
    }
    if (this._renderWorkerManagerReady && !this._renderWorkerRetired) {
      if (!this._renderWorkerRetirement) {
        // Keep the module, guest memory and allocator owner alive until every
        // API endpoint is closed and the ONE process render heap is returned.
        this._renderWorkerRetirement = Promise.resolve().then(async () => {
          const errors = [];
          let manager = this._renderWorkerManager;
          const preparation = (async () => {
            if (this.hostCtx && this.hostCtx.flushGLCommands && !this._glCommandsRetired) {
              try { await this.hostCtx.flushGLCommands(this.instance && this.instance.exports); }
              catch (error) { errors.push(error); }
              finally { this._glCommandsRetired = true; }
            }
            const ctx = this.hostCtx;
            // Defer invocation as well as awaiting: one synchronous close error
            // must not prevent the remaining API endpoints from retiring.
            // closeGLRender (the old gl-render-host endpoint) is gone: its
            // 'd3dim'-labelled software-GL endpoint is what closeD3DIMRender
            // retires. closeGpsBridges closes the D3DIM/GL/D3D9 GPU streams.
            const retirements = ['closeGlide', 'closeGpsBridges', 'closeD3DIMRender']
              .filter(name => ctx && typeof ctx[name] === 'function')
              .map(name => Promise.resolve().then(() => ctx[name]()));
            const results = await Promise.allSettled(retirements);
            for (const result of results) if (result.status === 'rejected') errors.push(result.reason);
            try { manager = await this._renderWorkerManagerReady; }
            catch (error) { errors.push(error); }
          })();
          let preparationTimer;
          try {
            await Promise.race([preparation, new Promise((_, reject) => {
              preparationTimer = setTimeout(() => reject(new Error('Render endpoint drain timed out')),
                this._renderWorkerPreparationTimeoutMs ?? 10000);
            })]);
          } catch (error) {
            errors.push(error);
            manager ||= this._renderWorkerManager;
            // No returned manager means initialization may still create one.
            // Retain its allocator owner instead of freeing live memory.
            if (!manager) throw error;
          } finally { clearTimeout(preparationTimer); }
          // A rejected factory has no worker/native heap to retire. Once a
          // manager exists, failed retirement must retain the allocator owner.
          for (const error of errors) this.logToUI(`[render] cleanup reported: ${error && error.message}`);
          if (manager) await manager.stop();
          this._renderWorkerRetired = true;
          this._renderWorkerManager = null;
          this._renderWorkerManagerReady = null;
          if (this._stopped) this._releaseGuestMemory();
        }).catch(error => {
          this._renderWorkerRetirementError = error;
          this.logToUI(`[render] shared worker retirement failed: ${error && error.message}`);
          this._noteMemoryPinned('render-worker', error);
        });
      }
      return;
    }
    // stop() already ran the audio teardown, but a Threads guest's brokered
    // DirectSound calls keep arriving until its Worker retired (above), and
    // one could have opened a new AudioContext or voice. The voice AudioWorklet
    // is the one audio object that shares this memory and it is no agent
    // terminate() can end, so tear audio down once more -- worklet released
    // by message, port closed, node disconnected, context closed -- before
    // the references go (docs/lifecycle.md §5). Idempotent.
    this._cleanupAudio();
    if (this.hostCtx && this.hostCtx.closeGlide) {
      try { this.hostCtx.closeGlide(); }
      catch (error) { this.logToUI(`[Glide] teardown failed: ${error && error.message}`); }
    }
    // The final non-barrier GL calls still own bytes in their encoder range.
    // Drain while the instance and shared memory are both reachable; replay is
    // synchronous, so return also closes the range's host-side lifetime.
    if (!this._glCommandsRetired && this.hostCtx
        && typeof this.hostCtx.flushGLCommands === 'function') {
      try { this.hostCtx.flushGLCommands(this.instance && this.instance.exports); }
      catch (error) { this.logToUI(`[GL] final flush failed: ${error && error.message}`); }
      this._glCommandsRetired = true;
    }
    this._deleteOwnSurfacePresentations();
    const renderer = this.renderer;
    if (renderer) {
      // stop() removed this app's windows, but a Threads guest keeps running
      // brokered calls until its Worker retirement completes, and a booting
      // app creates and shows windows in that gap. Those records carry this
      // instance; left behind, the next launch's first repaint asks it for
      // geometry, reaches getMemory() on the memory released below and fails
      // that launch ("self.memory.buffer" of null), while pinning 512MB.
      // test/test-browser-lifecycle-engines-web.js (close during boot).
      const late = new Set();
      for (const [hwnd, win] of Object.entries(renderer.windows || {})) {
        if (win && ((this.instance && win.wasm === this.instance) ||
            (this.memory && win.wasmMemory === this.memory))) {
          late.add(win);
          delete renderer.windows[hwnd];
        }
      }
      this._dropRendererWindowRefs(late);
      if (late.size) {
        if (renderer.scheduleRepaint) renderer.scheduleRepaint();
      }
      renderer._retireProcessInput?.(this._processObject, this.instance, this.memory);
      if (renderer.wasm === this.instance) renderer.wasm = null;
      if (renderer.mainWasm === this.instance) renderer.mainWasm = null;
      if (renderer.wasmMemory === this.memory) renderer.wasmMemory = null;
      if (renderer.mainWasmMemory === this.memory) renderer.mainWasmMemory = null;
      // Set by _setKeyboardInputOwner (lib/renderer-input.js) and never
      // cleared: _restoreKeyboardInputOwner only ever replaces it, so with no
      // windows left the last app to hold focus keeps its instance alive.
      if (renderer._keyboardInputWasm === this.instance) renderer._keyboardInputWasm = null;
      if (renderer._keyboardInputMemory === this.memory) renderer._keyboardInputMemory = null;
      // The DirectInput edge clock is a closure over a getImports() scope, and
      // that scope reaches the guest memory (dx_trace -> _dxMemoryBuffer). A
      // Threads launch calls getImports() twice, so the hook the renderer
      // holds is not necessarily from _hostImports: compare against the one
      // this host last installed. Heap snapshot after a Threads-mode close:
      // TouchControls._renderer._guestNowMs -> ... -> Memory, 512MB per app.
      if (renderer._guestNowMs && renderer._guestNowMs === this._rendererGuestNowMs) {
        renderer._guestNowMs = null;
      }
    }
    this._rendererGuestNowMs = null;
    for (const release of this._importMemoryReleases || []) {
      try { if (typeof release === 'function') release(); } catch (_) {}
    }
    this._importMemoryReleases = null;
    // The two paths a heap snapshot actually blamed after everything above
    // was already cleared: window's "unlock" audio listener -> _readVfsFile's
    // scope -> host imports -> .memory, and wineShell.stopAllApps -> a stale
    // WineAssembly -> _presentDxIfDirty -> the same host imports object.
    if (this._hostImports) this._hostImports.memory = null;
    this._hostImports = null;
    // The whole imports object (host + gdi + ...), kept for the guest worker.
    // The shell holds the last-launched host after it closes, and every gdi
    // closure in here scopes the guest memory: wineShell.selectedRunSlice ->
    // wine._mainImports.gdi.getClientOrigin -> _dxMemoryBuffer -> Memory.
    this._mainImports = null;
    // All guest and render owners have retired above; their final public
    // event handles can now release this process's named references.
    this.threadManager?.retireEventTree?.();
    // Holds the same memory and instance plus one per worker thread.
    this.threadManager = null;
    this.guestWorker = null;
    this._guestWorkerStarting = null;
    this.instance = null;
    this.memory = null;
    this._wasmModule = null;
    drakanBrowserOwners.delete(this);
    // `ctx` closes over `self`, and is handed to worker imports and the help
    // system, both of which outlive the run loop.
    this.hostCtx = null;
    this._helpCtx = null;
  }

  // A guest that exits without deleting its GDI surfaces leaves entries in the
  // shared presentation map, and each one holds a GdiSurface whose `storage`
  // is a Uint8Array over the guest's SharedArrayBuffer -- so one undeleted
  // surface pins the whole 512MB just as surely as the instance does. The map
  // is shared with worker threads and, in multi-app mode, with other apps, so
  // ownership is decided by the only thing that cannot be faked: which memory
  // the surface's storage is a view of.
  _deleteOwnSurfacePresentations() {
    const gdi = this.hostCtx && this.hostCtx.sharedGdi;
    const presentations = gdi && gdi.surfacePresentations;
    const del = this._hostImports && this._hostImports.gdi_surface_delete;
    if (!presentations || typeof del !== 'function' || !this.memory) return;
    const buffer = this.memory.buffer;
    const mine = [];
    for (const [id, presentation] of presentations) {
      const storage = presentation && presentation.surface && presentation.surface.storage;
      if (storage && storage.buffer === buffer) mine.push(id);
    }
    // Deleting detaches window/overlay/desktop surfaces and drops the
    // canvas's _waCanonicalPresentation, which is the other half of the leak.
    for (const id of mine) {
      try { del(id); } catch (_) {}
    }
  }

  _getRenderWorkerManager() {
    if (this._renderWorkerRetired || this._stopped) return Promise.reject(new Error('Render process is stopped'));
    if (this._renderWorkerManagerReady) return this._renderWorkerManagerReady;
    const memory = this.memory, module = this._wasmModule, e = this.instance && this.instance.exports;
    this._renderWorkerManagerReady = Promise.resolve().then(async () => {
      if (!memory || !module || !e || typeof RenderWorker === 'undefined')
        throw new Error('Shared render Worker runtime is unavailable');
      const response = await fetch(WineAssembly.versionedUrl('lib/host-import-sigs.generated.json'));
      if (!response.ok) throw new Error(`render worker signatures HTTP ${response.status}`);
      const sigs = (await response.json()).sigs;
      if (this._stopped || this._renderWorkerRetired) throw new Error('Render process stopped during initialization');
      return this._renderWorkerManager = new RenderWorker.Manager({ module, memory, sigs,
        workerUrl: WineAssembly.versionedUrl('lib/d3d-render-worker.js'),
        imageBase: e.get_image_base() >>> 0, sourceVersion: globalThis.WINE_SOURCE_VERSION,
        // Tiled software raster + helper Workers: the page's explicit request
        // (?raster-tiles[=SIZE], ?raster-helpers=N; {} when absent). The render
        // Worker resolves it (D3DRasterTiles.resolve) when the software
        // executor draws: on with helpers by core count, off for WebGL.
        // docs/software-raster-tiled-design.md.
        rasterTiles: typeof D3DRasterTiles !== 'undefined' && typeof location !== 'undefined'
          ? D3DRasterTiles.request(location.search) : null,
        reclaimHeap: head => e.d3d_render_adopt_free_list(head) });
    });
    return this._renderWorkerManagerReady;
  }

  async _createRenderWorkerEndpoint(options) {
    const manager = await this._getRenderWorkerManager();
    const endpoint = manager.createEndpoint(options);
    try {
      await endpoint.ready;
      if (options.api === 'd3dim-gps' && this._d3dimGpsObservation)
        await this._d3dimGpsObservation.bind(endpoint);
      return endpoint;
    } catch (error) {
      await endpoint.terminate();
      throw error;
    }
  }

  async prepareD3dimGpsPublicationObservation({ maxRecords = 256, boundaryTimeoutMs = 1000,
      creationTimeoutMs = 5000 } = {}) {
    if (this._d3dimGpsObservation || this._d3dimPublicationJoin || this._d3dimPublicationArming ||
        this._stopped || !this.guestWorker || !this.threadManager || !this.renderer || !this.instance?.nativeInstance)
      throw new Error('idle instrumented GPS production owner required');
    if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 4096 ||
        !Number.isInteger(boundaryTimeoutMs) || boundaryTimeoutMs < 1 || boundaryTimeoutMs > 5000 ||
        !Number.isInteger(creationTimeoutMs) || creationTimeoutMs < 1 || creationTimeoutMs > 20000)
      throw new Error('bounded GPS preparation required');
    const guest=this.guestWorker, link=guest.link, threads=this.threadManager, instance=this.instance;
    const memory=this.memory, renderer=this.renderer, processId=this.processId;
    const epoch=new RenderWorker.WriterEpoch();
    const storage=()=>new RenderWorker.SurfaceVersionJournal(new SharedArrayBuffer(maxRecords*65536),
      new SharedArrayBuffer(4*(16+2*1024*1024)));
    const journal=storage(), synchronousJournal=storage();
    const ownerScope=`process:${processId}:endpoint:${link.endpointIdentity}:gps`;
    const synchronousOwner={scope:ownerScope+':synchronous',endpointId:link.endpointIdentity,generation:link.endpointIdentity};
    let boundary, releaseWriters, registration, admission, synchronousArm;
    const ownerIds=new WeakMap();let nextOwnerId=0;
    const primitive=value=>{
      if(value==null)return null;
      if(typeof value==='boolean')return value;
      if(typeof value==='number')return Number.isFinite(value)?value:null;
      if(typeof value==='string')return value.slice(0,80);
      return typeof value;
    };
    const ownerId=value=>{
      if(!value||!['object','function'].includes(typeof value))return primitive(value);
      if(!ownerIds.has(value))ownerIds.set(value,++nextOwnerId);
      return ownerIds.get(value);
    };
    const validateOwner=(requireIdleHost=false)=>{
      let failed;
      const rejected=(name,value)=>{if(value){failed=name;return true;}return false;};
      // Preserve the admission guard's short circuit order and thrown errors.
      if (rejected('stopped',this._stopped) || rejected('guest',this.guestWorker!==guest) ||
          rejected('link',guest.link!==link) || rejected('threads',this.threadManager!==threads) ||
          rejected('instance',this.instance!==instance) || rejected('memory',this.memory!==memory) ||
          rejected('renderer',this.renderer!==renderer) || rejected('processId',this.processId!==processId) ||
          rejected('hostWrites',requireIdleHost && this._d3dimHostWritesInFlight) || rejected('mainInstance',threads.mainInstance!==instance) ||
          rejected('localExports',guest.localMainExports && guest.localMainExports()!==instance.exports) ||
          rejected('participants',admission && !admission.sameParticipants()) ||
          rejected('epochInvalid',Atomics.load(epoch.words,2))) {
        let detail='';
        try {
          const expected={guest:ownerId(guest),link:ownerId(link),threads:ownerId(threads),
            instance:ownerId(instance),memory:ownerId(memory),renderer:ownerId(renderer),
            processId:primitive(processId),epoch:ownerId(epoch),endpoint:primitive(link.endpointIdentity)};
          const actual={guest:ownerId(this.guestWorker),link:ownerId(guest.link),threads:ownerId(this.threadManager),
            instance:ownerId(this.instance),memory:ownerId(this.memory),renderer:ownerId(this.renderer),
            processId:primitive(this.processId),epoch:ownerId(epoch),endpoint:primitive(guest.link?.endpointIdentity),
            hostWrites:primitive(this._d3dimHostWritesInFlight||0),epochActive:Atomics.load(epoch.words,0),
            epochVersion:Atomics.load(epoch.words,1),epochInvalid:Atomics.load(epoch.words,2)};
          detail=' '+JSON.stringify({failed:[failed],expected,actual});
        } catch (_) { /* Optional diagnostics must not replace the primary rejection. */ }
        throw new Error('GPS preparation owner retired/replaced or epoch invalid'+detail);
      }
    };
    this._d3dimPublicationArming=true;
    try {
      if(this.running)await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('GPS preparation idle boundary timed out')),boundaryTimeoutMs);
        boundary={continuation:null,enter:(step,delayMs)=>{
          boundary.continuation={step,delayMs};clearTimeout(timer);resolve();
        }};
        this._d3dimPublicationArmBoundary=boundary;
      });
      releaseWriters=threads.holdWriterObservationBoundary();
      // Attachment must precede every writer. Later endpoint binding runs
      // inside the already observed gpu_stream_kick host call; it installs
      // the join and grants no permission to read an active source writer.
      admission=await guest.attachWriterObservationAtBoundary(epoch,{threads,timeoutMs:boundaryTimeoutMs,
        validateOwner:()=>validateOwner(true)});
      this._d3dimWriterObservation=epoch;
      synchronousArm=await link._ask({t:'synchronousFlipObservation',action:'arm',endpointIdentity:link.endpointIdentity,
        owner:synchronousOwner,maxRecords,journalBuffer:synchronousJournal.buffer,retainedBuffer:synchronousJournal.retainedBuffer});
      validateOwner(true);
      if(!epoch.snapshot())throw new Error('GPS preparation requires an idle writer boundary');
      registration=new RenderWorker.PreparedGpsObservation({epoch,timeoutMs:creationTimeoutMs,validateOwner,
        options:{ownerGeneration:ownerScope,maxRecords,writerEpochBuffer:epoch.buffer,
          surfaceVersionBuffer:journal.buffer,retainedSurfaceBuffer:journal.retainedBuffer},
        onArm:(endpoint,receipt)=>{
          const join=new RenderWorker.SurfacePublicationJoin({epoch,journal,memory,ownerScope,renderer,
            workerSlot:link.slot,endpointId:endpoint.id,owner:receipt.owner,observationGeneration:receipt.generation});
          join.synchronous=new RenderWorker.SurfacePublicationJoin({epoch,journal:synchronousJournal,memory,
            ownerScope:synchronousOwner.scope,renderer,workerSlot:link.slot,endpointId:link.endpointIdentity,
            owner:synchronousOwner,observationGeneration:synchronousArm.generation});
          this._d3dimPublicationJoin=join;return join;
        },onClose:()=>link._stopping||link._stopped?undefined:link._ask({t:'synchronousFlipObservation',action:'close'})});
      this._d3dimGpsObservation=registration;
      registration.unsubscribe=link.onRetiring(()=>registration.cancel('guest-owner-retired'));
      const endpoint=this.hostCtx?.getD3dimBridge?.()?.endpoint;
      if(endpoint)await registration.bind(endpoint);
      return registration;
    } catch(error) {
      epoch.invalidate();
      if(registration)await registration.cancel(String(error));
      else if(synchronousArm)await link._ask({t:'synchronousFlipObservation',action:'close'}).catch(()=>{});
      throw error;
    } finally {
      this._d3dimPublicationArming=false;releaseWriters?.();
      if(boundary&&this._d3dimPublicationArmBoundary===boundary){
        this._d3dimPublicationArmBoundary=null;
        const next=boundary.continuation;
        if(next&&this.running&&!this._stopped&&this.guestWorker===guest&&this.instance===instance&&
            this.threadManager===threads&&this.memory===memory&&this.renderer===renderer&&
            this.processId===processId&&guest.link===link)this._scheduleStep(next.step,next.delayMs);
      }
    }
  }

  async armQuake2WriterObservation(options = {}) {
    if (this._stopped || !this.running || !this.guestWorker)
      throw new Error('live Quake II owning Worker required');
    const guest = this.guestWorker, memory = this.memory, processId = this.processId;
    const binding = await guest.link.armQuake2Writer(options);
    if (this._stopped || this.guestWorker !== guest || this.memory !== memory || this.processId !== processId)
      throw new Error('Quake II owner changed during arm');
    return Object.freeze({...binding, snapshot: () => {
      if (this._stopped || !this.running || this.guestWorker !== guest || guest.link !== binding.link || this.memory !== memory || this.processId !== processId)
        throw new Error('Quake II owner retired/replaced');
      return binding.snapshot();
    }});
  }

  async armD3dimPublicationObservation({ maxRecords = 256, boundaryTimeoutMs = 1000, synchronousSource = false } = {}) {
    if (this._d3dimPublicationJoin || this._d3dimPublicationArming || this._stopped ||
        !this.guestWorker || !this.renderer || !this.instance?.nativeInstance)
      throw new Error('publication observation requires an idle instrumented production process');
    const link = this.guestWorker.link;
    const endpoint = link?._renderLegacyEndpoint;
    if (!endpoint || endpoint.closed || !this.threadManager)
      throw new Error('live shared legacy render endpoint required');
    if (this.threadManager.mainInstance !== this.instance || (this.guestWorker.localMainExports &&
        this.guestWorker.localMainExports() !== this.instance.exports))
      throw new Error('publication observation requires the instrumented main owner');
    if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 4096)
      throw new Error('bounded source record limit required');
    if (!Number.isInteger(boundaryTimeoutMs) || boundaryTimeoutMs < 1 || boundaryTimeoutMs > 5000)
      throw new Error('bounded observation boundary timeout required');
    const guest = this.guestWorker, threads = this.threadManager, instance = this.instance, renderer = this.renderer;
    const memory = this.memory, processId = this.processId;
    const epoch = new RenderWorker.WriterEpoch();
    const journal = new RenderWorker.SurfaceVersionJournal(new SharedArrayBuffer(maxRecords * 65536),
      new SharedArrayBuffer(4 * (16 + 2 * 1024 * 1024)));
    const ownerScope = `process:${processId}:endpoint:${link.endpointIdentity}`;
    // Attach every local/remote guest entry before arming the shared renderer.
    // These checks reject a mid-flight attachment without stopping the guest.
    // Reserve admission through the render acknowledgement. A second arm must
    // not replace and invalidate the epoch the first request already installed.
    this._d3dimPublicationArming = true;
    let boundary, releaseWriters;
    try {
      if (this.running) {
        // A live process normally has an unanswered slice. Do not attach to
        // that execution retroactively: wait for its ordinary completed-step
        // boundary, then hold only the next scheduler continuation until the
        // render acknowledgement. No guest entry, clock or input is changed.
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('publication observation idle boundary timed out')),
            boundaryTimeoutMs);
          boundary = { continuation: null, enter: (step, delayMs) => {
            boundary.continuation = { step, delayMs };
            clearTimeout(timer);
            resolve();
          } };
          this._d3dimPublicationArmBoundary = boundary;
        });
      }
      releaseWriters = threads.holdWriterObservationBoundary();
      const validateOwner = () => {
        if (this._stopped || this.guestWorker !== guest || this.threadManager !== threads ||
            this.memory !== memory || this.processId !== processId ||
            this.instance !== instance || this.renderer !== renderer || guest.link !== link ||
            link._renderLegacyEndpoint !== endpoint || endpoint.closed || this._d3dimHostWritesInFlight ||
            threads.mainInstance !== instance || (guest.localMainExports && guest.localMainExports() !== instance.exports))
          throw new Error('owner changed before publication observation boundary');
      };
      const admission = await guest.attachWriterObservationAtBoundary(epoch, {
        threads, timeoutMs: boundaryTimeoutMs, validateOwner });
      this._d3dimWriterObservation = epoch;
      const sourceOwner = await endpoint.producerObservation('arm', { ownerGeneration: ownerScope,
        maxRecords, writerEpochBuffer: epoch.buffer, surfaceVersionBuffer: journal.buffer,
        retainedSurfaceBuffer: journal.retainedBuffer });
      // A separate producer and journal belong to the actual main guest
      // Worker. Renderer records cannot claim its synchronous native swaps.
      const synchronousJournal = synchronousSource && new RenderWorker.SurfaceVersionJournal(new SharedArrayBuffer(maxRecords * 65536),
        new SharedArrayBuffer(4 * (16 + 2 * 1024 * 1024)));
      const synchronousOwner = { scope: ownerScope + ':synchronous', endpointId: link.endpointIdentity,
        generation: link.endpointIdentity };
      const synchronousArm = synchronousSource && await link._ask({ t: 'synchronousFlipObservation', action: 'arm',
        endpointIdentity: link.endpointIdentity, owner: synchronousOwner, maxRecords,
        journalBuffer: synchronousJournal.buffer, retainedBuffer: synchronousJournal.retainedBuffer });
      if (this._stopped || this.guestWorker !== guest || this.threadManager !== threads ||
          this.memory !== memory || this.processId !== processId ||
          this.instance !== instance || this.renderer !== renderer || guest.link !== link ||
          link._renderLegacyEndpoint !== endpoint || endpoint.closed || threads.mainInstance !== instance ||
          (guest.localMainExports && guest.localMainExports() !== instance.exports) ||
          !admission.sameParticipants() || !epoch.snapshot() || sourceOwner?.owner?.scope !== ownerScope ||
          sourceOwner.owner.endpointId !== endpoint.id || !Number.isSafeInteger(sourceOwner.owner.generation) ||
          !Number.isSafeInteger(sourceOwner.generation)) throw new Error('owner changed while arming publication observation');
      const join = new RenderWorker.SurfacePublicationJoin({ epoch, journal, memory,
        ownerScope, renderer: this.renderer, workerSlot: link.slot, endpointId: endpoint.id,
        owner: sourceOwner.owner, observationGeneration: sourceOwner.generation });
      this._d3dimPublicationJoin = join;
      if (synchronousSource) join.synchronous = new RenderWorker.SurfacePublicationJoin({ epoch, journal: synchronousJournal, memory,
        ownerScope: synchronousOwner.scope, renderer, workerSlot: link.slot, endpointId: link.endpointIdentity,
        owner: synchronousOwner, observationGeneration: synchronousArm.generation });
      endpoint.addEventListener('message', event => {
        if (event.data.t === 'legacy-producer-completed') join.receipt(event.data);
      });
      endpoint.addEventListener('error', () => join.retire('render-owner-retired'));
      link.onRetiring(() => join.retire('guest-owner-retired'));
      return join;
    } catch (error) {
      epoch.invalidate();
      throw error;
    } finally {
      this._d3dimPublicationArming = false;
      releaseWriters?.();
      if (boundary && this._d3dimPublicationArmBoundary === boundary) {
        this._d3dimPublicationArmBoundary = null;
        const next = boundary.continuation;
        if (next && this.running && !this._stopped && this.guestWorker === guest &&
            this.memory === memory && this.processId === processId &&
            this.threadManager === threads && this.instance === instance && this.renderer === renderer &&
            guest.link === link) this._scheduleStep(next.step, next.delayMs);
      }
    }
  }

  // A cooperative main thread parked on a lazy ReadFile (io_wait, yield 12):
  // true while it must stay parked. lib/main-io-wait.js runs the fill in the
  // background so worker threads, timers and the audio refill keep going while
  // only the main guest thread waits (awaiting it inside the step froze the
  // whole scheduler; Heroes III's DirectSound ring looped). When the fill lands
  // the yield clears and the identical ReadFile re-enters for the cache hit.
  _pollMainIo() {
    if (!this._mainIo) {
      const api = (typeof window !== 'undefined' && window.mainIoWait) ||
        (typeof require === 'function' ? require('./lib/main-io-wait.js') : null);
      if (!api) throw new Error('lib/main-io-wait.js is not loaded (index.html script list)');
      this._mainIo = api.createMainIoWait({
        fill: (vfs, pending) => this._fillParkedRead(vfs, pending),
        onDone: () => this._wakeStep(),
        onError: (e, path) => this.logToUI(`[io] ${path}: ${e && e.message}`),
      });
    }
    return this._mainIo.poll(this.instance.exports, this._helpCtx && this._helpCtx.vfs);
  }

  _audioSchedulerNow() {
    if (typeof performance !== 'undefined' && performance.now) return performance.now();
    return Date.now();
  }

  _isAudioHot() {
    const shared = this._sharedAudio || (this.hostCtx && this.hostCtx.sharedAudio);
    if (!shared) return false;
    const hotUntil = Math.max(
      Number(shared.waveOutHotUntilMs) || 0,
      Number(shared.cdAudioHotUntilMs) || 0);
    return hotUntil > this._audioSchedulerNow()
      || !!(shared.directSoundLoopingVoices && shared.directSoundLoopingVoices.size);
  }

  // Is this guest joined to a virtual LAN room? A wire can be attached long
  // after launch -- the lobby opens when the guest first asks for a room --
  // so this is asked at the moment it matters rather than latched at boot.
  _isNetworked() {
    const wire = this.vlanWire || (this.hostCtx && this.hostCtx.vlanWire);
    return !!wire && !wire.localOnly;
  }

  // Is anything audible in flight? SUPERSET of _isAudioHot(), and the two must
  // not be merged: _isAudioHot() also selects a short interpreter quantum
  // (see the audioHot branch in the run loop), which is right for a guest that
  // has to refill PCM buffers and pointless for one that does not.
  //
  // MIDI and MCI are exactly that second case -- notes and waveaudio are
  // scheduled ahead into Web Audio and the guest refills nothing -- yet they
  // had NO term in either predicate, so a MIDI song longer than
  // AUDIO_IDLE_SUSPEND_MS had its AudioContext suspended out from under it
  // mid-playback. Adding them here keeps the context alive without touching
  // the emulator's scheduling quantum.
  _audioNeedsContext() {
    if (this._isAudioHot()) return true;
    const shared = this._sharedAudio || (this.hostCtx && this.hostCtx.sharedAudio);
    if (!shared) return false;
    if ((Number(shared.midiHotUntilMs) || 0) > this._audioSchedulerNow()) return true;
    // Beep is scheduled ahead; retain its context without selecting PCM slices.
    const ac = this._audioCtx;
    if (ac && ac.state === 'running' && shared.beepTones) {
      for (const tone of shared.beepTones.values()) {
        if (tone && tone.status === 0 && tone.ac === ac && ac.currentTime < tone.end) return true;
      }
    }
    // cdaudio is excluded: it already has its own term in _isAudioHot() via
    // cdAudioHotUntilMs, and its devices stay 'playing' across a stopped disc.
    const mci = shared.mci;
    if (mci && mci.devices) {
      for (const dev of mci.devices.values()) {
        if (dev && dev.state === 'playing' && dev.type !== 'cdaudio') return true;
      }
    }
    return false;
  }

  // Called once per step from the worker-budget calculation, so it used to
  // build a Set and an array and call a WASM export for every instance, on
  // every step, for the whole session. The instance list only changes when a
  // window is created or destroyed, so cache it and rebuild on a window-count
  // change; the exported call itself is cheap and stays exact.
  _hasOpenMenu() {
    const renderer = this.renderer;
    if (!renderer) return false;
    const windows = renderer.windows || {};
    const count = Object.keys(windows).length;
    if (this._menuWasms === undefined || this._menuWasmsWindowCount !== count ||
        this._menuWasmsInstance !== this.instance) {
      const seen = new Set();
      const wasms = [];
      const add = (wasm) => {
        if (wasm && !seen.has(wasm) && wasm.exports && wasm.exports.menu_open_hwnd) {
          seen.add(wasm);
          wasms.push(wasm);
        }
      };
      add(this.instance);
      add(renderer.wasm);
      add(renderer.mainWasm);
      for (const win of Object.values(windows)) add(win && win.wasm);
      this._menuWasms = wasms;
      this._menuWasmsWindowCount = count;
      this._menuWasmsInstance = this.instance;
    }
    for (const wasm of this._menuWasms) {
      try {
        if ((wasm.exports.menu_open_hwnd() >>> 0) !== 0) return true;
      } catch (_) {}
    }
    return false;
  }

  // Worker-mode run loop. The guest executes inside the Worker, so this loop
  // does nothing but hand out slices and composite. The guest no longer blocks
  // the UI thread, but its completed-slice reply is still the presentation
  // boundary, so long slices are paced and keyboard input can request one early.
  _bindThreadedRenderer() {
    const self = this;
    if (self.renderer && self.guestWorker && self.guestWorker.broker &&
        !self._rendererInputPendingPublisher) {
      self._rendererInputPendingPublisher = (depth, wake) => {
        if (wake) {
          self._workerInputWakeEpoch = (self._workerInputWakeEpoch || 0) + 1;
          self._workerInputBurstSlices = Math.max(
            self._workerInputBurstSlices | 0,
            Math.min(12, Math.max(0, depth | 0) + 4)
          );
        }
        self.guestWorker.broker.publish({
          inputPending: depth | 0,
          inputWake: !!wake,
          keys: self._workerKeyBitmap(),
        });
      };
      if (!self.renderer._inputPendingPublishers) {
        self.renderer._inputPendingPublishers = new Set();
      }
      self.renderer._inputPendingPublishers.add(self._rendererInputPendingPublisher);
    }
    if (self.renderer && self.guestWorker && self.guestWorker.broker &&
        !self._rendererMousePublisher) {
      self._rendererMousePublisher = (x, y) => {
        self.guestWorker.broker.publish({ mouseX: x, mouseY: y });
      };
      if (!self.renderer._mousePointPublishers) {
        self.renderer._mousePointPublishers = new Set();
      }
      self.renderer._mousePointPublishers.add(self._rendererMousePublisher);
      self._rendererMousePublisher(self.renderer._mouseX || 0, self.renderer._mouseY || 0);
    }
    if (self.renderer && self.guestWorker && !self._rendererFocusPublisher) {
      self._rendererFocusPublisher = (wasm, hwnd) => {
        if (wasm !== self.instance) return;
        self._workerPendingFocusHwnd = hwnd | 0;
        self._workerInputBurstSlices = Math.max(self._workerInputBurstSlices | 0, 4);
      };
      if (!self.renderer._guestWorkerFocusPublishers) {
        self.renderer._guestWorkerFocusPublishers = new Set();
      }
      self.renderer._guestWorkerFocusPublishers.add(self._rendererFocusPublisher);
    }
  }

  _runThreaded(stepsPerSlice) {
    this.running = true;
    this._frozenRegister();
    const self = this;
    // Worker mode gets the hidden-tab pause and the input wake. It does NOT
    // get the parked sleep: its main thread is one participant in a rendezvous
    // with real Workers, so "the main instance is waiting" does not mean the
    // machine has nothing to run, and the cooperative signal this decision
    // rests on is not the same signal here.
    self._installVisibilityPause();
    self._installInputWake();
    self._bindThreadedRenderer();
    let unsupportedYield = 0;
    const completeMainSend = async (root, resume) => {
      const drive = () => resume
        ? self.guestWorker.resumeThreadSend(self.guestWorker.link, root)
        : self.guestWorker.resolveThreadSend(self.guestWorker.link, root.request, root);
      if (self._browserSnapshotOwner) await self._browserSnapshotOwner.awaitMainSend(drive);
      else await drive();
      self._workerMainSend = null;
    };
    const performStep = async () => {
      if (!self.running) return;
      if (self._hiddenPaused || self._maybePauseForHidden()) {
        self._pausedStep = step;
        return;
      }
      const perf = (typeof window !== 'undefined' && window.WinePerf && window.WinePerf.enabled)
        ? window.WinePerf : null;
      if (perf) perf.stepBegin();
      try {
        if (self._workerMainSend) {
          await completeMainSend(self._workerMainSend, true);
        } else {
        // DLL_THREAD_ATTACH may need a lock held by the creating guest. Start
        // bootstrap without joining it so the creator can release that lock.
        if (self.threadManager) self.threadManager.startPendingWorkers();
        self._beginGuestTickBatch();
        await self._pumpWaveCallbacksAtBoundary();
        if(!self.running) return;
        const inputWakeEpoch = self._workerInputWakeEpoch;
        const vlanArrivalEpoch = self._vlanArrivalEpoch | 0;
        if (self.guestWorker.broker) {
          // The guest's message-wait resume runs inside the worker and needs to
          // know whether the renderer has input queued — that queue is here, so
          // its depth is published rather than asked for.
          const q = self.renderer && self.renderer.inputQueue ? self.renderer.inputQueue.length : 0;
          self.guestWorker.broker.publish({
            geometryRenderer: globalThis.WineSuperops?.cacheGeometry ? self.hostCtx?.renderer ?? null : null,
            tickMs: self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio),
            inputPending: q,
            keys: self._workerKeyBitmap(),
          });
        }
        const configuredSteps = Math.max(1000, (self.stepsPerSlice | 0) || stepsPerSlice);
        const sliceCeiling = self.stepsPerSliceFixed
          ? configuredSteps : configuredSteps * WORKER_SLICE_GROWTH;
        if (self._workerAdaptiveCeiling !== sliceCeiling) {
          self._workerAdaptiveCeiling = sliceCeiling;
          self._workerAdaptiveSteps = configuredSteps;
        }
        const inputBurstSlice = (self._workerInputBurstSlices | 0) > 0;
        const adaptiveSteps = Math.max(1000,
          Math.min(sliceCeiling, self._workerAdaptiveSteps | 0 || configuredSteps));
        const steps = inputBurstSlice ? Math.min(adaptiveSteps, 1000) : adaptiveSteps;
        // The guest's main thread and every thread it created run AT THE SAME
        // TIME — that is the whole of phase 2. Awaiting them together rather
        // than in sequence is what makes it true: each slice() is a message to a
        // different Worker, and none of them needs this thread except to be
        // served a host import.
        const runThreads = () => (self.threadManager && self.threadManager.backend === 'worker'
          ? self.threadManager.runWorkerSlices(steps)
          : 0);
        // The guest's main thread takes part in the same rendezvous its threads
        // do: in worker mode it is not the main INSTANCE, so its thunk
        // allocations are invisible to everyone else unless they are published.
        const sync = self.threadManager ? self.threadManager.workerSyncState() : null;
        const pendingFocus = self._workerPendingFocusHwnd;
        self._workerPendingFocusHwnd = undefined;
        const mainSync = pendingFocus === undefined
          ? sync
          : Object.assign({}, sync || {}, { focusHwnd: pendingFocus | 0 });
        let r, threadsRun;
        // Arm w: the step epoch. Threads keep their slice through short Sleeps
        // until endStep() below; serial mode runs them after the main slice,
        // so there would be nothing left to end it.
        const Rpc = typeof GuestRpc !== 'undefined' ? GuestRpc : null;
        const serial = typeof window !== 'undefined' && !!window.WINE_THREADS_SERIAL;
        const localSleep = !!(Rpc && Rpc.endStepEpoch && self.memory && !serial && !self._frozen
          && self.threadManager && self.threadManager.backend === 'worker' && self._schedArm('w'));
        const freeRun = localSleep && self._schedArm('f');
        const mainWaitArm = freeRun && self._schedArm('m');
        if (self.threadManager) {
          self.threadManager.workerFreeRun = freeRun;
          self.threadManager.workerLocalSleep = localSleep
            ? { epoch: Rpc.readStepEpoch(self.memory),
                maxMs: freeRun ? WORKER_FREE_RUN_SLICE_MS : WORKER_LOCAL_SLEEP_MAX_MS }
            : null;
        }
        // Free-running threads are not ended by the step at all.
        let stepEnded = !localSleep || freeRun;
        const endStep = () => {
          if (stepEnded) return;
          stepEnded = true;
          Rpc.endStepEpoch(self.memory);
        };
        const runMain = async () => {
          const mainThread = self.threadManager?._mainThreadState;
          if (mainThread?.state === 'exited' && mainThread._exitRequested)
            return { eip: 0, yield: 2, blocks: 0, ms: 0 };
          if (self._isMainExecutionSuspended() && !self._workerMainSelfSuspend)
            return { mainSuspended: true, blocks: 0, ms: 0 };
          if (self.guestWorker.link.threadSendDepth > 0)
            return { threadSendPending: true, blocks: 0, ms: 0 };
          if(self.guestWorker.link._waveOffer) return {...self._workerLastSlice,blocks:0,ms:0,waveOfferPending:true};
          // A main thread parked on a lazy ReadFile (yield 12): its fill runs in
          // the background (see the yield-12 branch below) and only this slice
          // waits for it -- the step, the wave pump and the other threads go on.
          const ioWait = self._workerMainIoWait;
          if (ioWait) {
            if (!ioWait.done) return Object.assign({}, ioWait.slice, { blocks: 0, ms: 0 });
            self._workerMainIoWait = null;
            await self.guestWorker.callExport('clear_yield');
          }
          // A main thread that suspended itself (yield 11) runs nothing until
          // another thread resumes it; its threads keep their turns meanwhile.
          const selfSuspended = self._workerMainSelfSuspend;
          if (selfSuspended && await self._workerMainSelfSuspendParked()) {
            return Object.assign({}, selfSuspended, { blocks: 0, ms: 0 });
          }
          // A main-thread Sleep(n) holds the guest's main thread until its
          // deadline on the guest clock, exactly as checkMainYield does in
          // cooperative mode. Its threads keep their turns meanwhile.
          if (self._workerMainSleepUntil) {
            if (self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio)
                < self._workerMainSleepUntil) {
              return Object.assign({}, self._workerLastSlice,
                { blocks: 0, ms: 0, sleepYielded: false, sleepMs: 0 });
            }
            self._workerMainSleepUntil = 0;
          }
          // A main thread parked on an unsatisfied WaitFor* (yield 1) has
          // nothing to run: its slice would return at once with the same
          // yield. Poll the wait here, as sibling waits are polled
          // (thread-manager _pollParkedWait), and post a slice only once it is
          // satisfied. StarCraft's every file read is such a wait on Storm's
          // read thread, and re-slicing it cost ~1700 empty round trips a
          // second.
          const parked = self._workerMainParkedWait;
          if (parked && mainWaitArm) {
            const done = self.threadManager ? self.threadManager.resolveMainWorkerWait(parked, { parked: true }) : null;
            if (!done) return Object.assign({}, parked, { blocks: 0, ms: 0, waitPolled: true });
            self._workerMainParkedWait = null;
            await self.guestWorker.link.completeWait(done.result, done.waitStackBytes);
          }
          // A vblank the page delivered while the main thread sat in yield 13
          // rides on this slice; the worker ticks and clears it before run.
          let sliceSync = mainSync;
          if (self._workerVblankDue) {
            self._workerVblankDue = false;
            sliceSync = Object.assign({}, mainSync || {}, { vblank: 1 });
          }
          // asyncMultimediaTimer: the Worker serves timeSetEvent between its
          // own run quanta (lib/guest-worker.js runServingMmTimers); the page
          // cannot, because it never holds the guest's registers.
          if (self.asyncMultimediaTimer) {
            sliceSync = Object.assign({}, sliceSync || {}, { mmTimer: 1 });
          }
          const slice = await self.guestWorker.slice(steps, sliceSync);
          if (slice.threadSendPending) return slice;
          if(self._waveMainWaitSaved && !slice.waveCallbackActive) {
            if(self.threadManager) Object.assign(self.threadManager._mainWaitState || (self.threadManager._mainWaitState={}),self._waveMainWaitSaved);
            self._waveMainWaitSaved=null;
          }
          self._workerLastSlice = slice;
          // The worker reports a Sleep it yielded for; nothing else will make
          // the guest wait it out. Ignored, Sleep(1001) lasted one slice
          // (~15ms): Moorhuhn 3 calibrates RDTSC across that Sleep, got 3 MHz
          // for a 200 MHz counter, and its speed-hack watchdog exited the game.
          if (slice && slice.sleepMs && !slice.trapped) {
            self._workerMainSleepUntil =
              self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio) + (slice.sleepMs >>> 0);
          }
          return slice;
        };
        // Arm w: the step ends when the main slice does. A main thread that is
        // itself asleep ran nothing, so its threads get until its deadline
        // (bounded) rather than one run each.
        const runMainThenEnd = async () => {
          try {
            const slice = await runMain();
            // This slice may have set what a parked sibling waits on (a job
            // queued for a helper thread): start that thread now, not at the
            // next step's scan.
            if (mainWaitArm && slice && slice.yield === 1 && !slice.waitPolled && self.threadManager &&
                self.threadManager.offerSatisfiedWaiters) {
              self.threadManager.offerSatisfiedWaiters();
            }
            const until = self._workerMainSleepUntil;
            if (!stepEnded && slice && !(slice.blocks | 0) && until) {
              const left = until - self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio);
              if (left > 0) {
                await new Promise(res => setTimeout(res, Math.min(left, WORKER_MAIN_ASLEEP_HOLD_MS)));
              }
            }
            return slice;
          } finally {
            endStep();
          }
        };
        if (self.renderer && self.renderer.beginWorkerGuestSlice) {
          self.renderer.beginWorkerGuestSlice();
        }
        // The step PARKS here for the whole rendezvous, so this wall time is the
        // step's time — see the mark below for why it cannot be r.ms.
        const perfRendezvousStart = perf ? performance.now() : 0;
        let perfRendezvousMs = 0;
        // When the slices came back — the reference a GetMessage park's
        // timer deadline is measured from (see the yield 7 branch).
        let perfSliceDoneAt = 0;
        const endWorkerHostStep = !serial && self.threadManager?.backend === 'worker'
          ? self.threadManager.beginWorkerHostStep(() => self.running && !self._stopped &&
              !self._hiddenPaused && !self._paused && !self._frozen)
          : null;
        try {
          if (typeof window !== 'undefined' && window.WINE_THREADS_SERIAL) {
            // Diagnostic only: the same slices, one at a time. A bug that appears
            // in parallel and not here is a race in shared emulator state, which is
            // a different investigation from a bug in the worker plumbing.
            r = await runMain();
            threadsRun = await runThreads();
          } else {
            [r, threadsRun] = await Promise.all([runMainThenEnd(), runThreads()]);
          }
        } finally {
          endWorkerHostStep?.();
          perfSliceDoneAt = WineAssembly._wallNow();
          endStep();
          if (self.threadManager) self.threadManager.workerLocalSleep = null;
          if (perf) perfRendezvousMs = performance.now() - perfRendezvousStart;
          if (self.renderer && self.renderer.endWorkerGuestSlice) {
            self.renderer.endWorkerGuestSlice();
          }
        }
        if (inputBurstSlice && self._workerInputBurstSlices > 0) {
          self._workerInputBurstSlices--;
        }
        // Only a slice that actually spent its block budget is a useful speed
        // sample. Waits and INPUT_WAKE return early and must not distort the
        // next normal budget.
        // A trap may leave the previous completed run's counter in the VM.
        const ranBlocks = r.trapped ? 0 : r.blocks | 0;
        const ranMs = Number(r.ms) || 0;
        if (!inputBurstSlice && ranBlocks >= steps * 0.75 && ranMs > 0) {
          const measured = Math.round((ranBlocks * WORKER_SLICE_TARGET_MS / ranMs) / 1000) * 1000;
          self._workerAdaptiveSteps = Math.max(1000, Math.min(sliceCeiling, measured));
        }
        // Nothing ran this step while threads are still mid-slice: park until
        // one of them finishes (or the main thread's Sleep is up) rather than
        // spinning steps that each find everything busy.
        self._workerIdleMs = 0;
        if (freeRun && !(ranBlocks > 0) && !(threadsRun > 0)) {
          const until = self._workerMainSleepUntil;
          const left = until ? until - self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio) : 0;
          self._workerIdleMs = left > 0 ? Math.min(left, WORKER_MAIN_ASLEEP_HOLD_MS) : 2;
        }
        self._workerFocusHwnd = r.focusHwnd | 0;
        if (self._processSendEndpoint) {
          self.renderer._processSendBroker.notifyReady(self._processSendEndpoint);
        }
        if (self.threadManager) self.threadManager.publishWorkerThunkState(r);
        if (!self.running) return;
        if (self.threadManager && self.threadManager.netWaitPending) {
          // A thread parked in a blocking socket call. Frames arrive on this
          // thread's event loop, and every step reaches the next one through
          // a task (_scheduleStep), so the turn is already there. It used to
          // be taken here with a setTimeout(0) -- one second in a hidden tab,
          // per step, with no frame able to cut it short. ThreadManager now
          // holds the parked thread back until a frame lands (netArrived) or
          // NET_WAIT_RETRY_MS passes.
          self.threadManager.netWaitPending = false;
        }
        // How many guest threads got a slice this step. Nothing consumes it yet;
        // it is here because "the threads are live but none of them ran" and "no
        // threads exist" look identical from the outside, and that is the first
        // thing worth knowing when a threaded app goes quiet.
        self.workerThreadsRun = threadsRun | 0;
        if (perf) {
          perf.countBlocks(Math.max(0, ranBlocks) +
            (self.threadManager ? self.threadManager.lastWorkerSliceBlocks || 0 : 0));
          // Off-thread time is reported as thread time, not main time: calling
          // it 'guest' here would make the HUD's phase shares mean something
          // different than in the other mode.
          //
          // It is the WALL time of the rendezvous, not r.ms. This used to mark
          // r.ms — the main guest worker's SELF-REPORTED slice time — on the
          // reasoning that off-thread work does not block this thread. It does:
          // the step is an async function and awaits the Promise.all above, so
          // every millisecond the guest threads spend is a millisecond this
          // step is parked. r.ms also says nothing at all about the OTHER
          // guest threads, which is most of the work.
          //
          // perf-hud.js computes `other` as total-main-workers-present, so all
          // of that landed in the residual with no name on it, and the HUD drew
          // a fully busy machine as main 0% / workers ~0% / other 40-55%.
          // Measured on a real iPhone running StarCraft, 69910 steps over 49s:
          // 67.8% of WALL CLOCK was inside the awaited runWorkerSlices, of
          // which only 3.3% was its synchronous part. One spike step reported
          // workers=0.16ms beside an awaited call that took 34.06ms.
          //
          // Cooperative mode was never affected: its mark brackets a
          // synchronous runBudgeted.
          perf.mark('workers', perfRendezvousMs);
        }
        if (r.trapped) {
          const g = r.regs || {};
          const hex = v => '0x' + ((v || 0) >>> 0).toString(16);
          const state = `EIP=${hex(r.eip)} `
            + `prev_eip=${hex(g.prevEip)} esp=${hex(g.esp)} eax=${hex(g.eax)} ebx=${hex(g.ebx)} `
            + `ecx=${hex(g.ecx)} edx=${hex(g.edx)} esi=${hex(g.esi)} edi=${hex(g.edi)} ebp=${hex(g.ebp)}`;
          self.logToUI(`[threads] guest trapped in worker: ${r.trapped} @ ${state}`);
          self._reportThreadsFatal(`guest trapped in worker: ${r.trapped}`, state);
          self.stop({ repaint: false });
          return;
        }
        // Worker-hosted DirectDraw calls mark the same browser-side dirty flag
        // as cooperative execution. This slice boundary is where that frame
        // becomes publishable; without it the Worker loop keeps showing the
        // last uploaded layer forever even while the guest updates the shared
        // primary surface (AoE II's New Player screen is the visible case).
        // The upload itself waits for the display frame (see _presentNow),
        // unless one already came due while this slice held publication.
        // Both cooperative scheduler paths do the same at their boundaries.
        self._presentAtBoundary(perf);

        const mainThread = self.threadManager?._mainThreadState;
        if (!r.mainSuspended && !r.threadSendPending && !r.waveOfferPending && !r.eip && r.yield === 2 && mainThread?._exitRequested) {
          if (mainThread.state !== 'exited') self.threadManager.completeMainThreadExit(self.guestWorker.link);
          const code = self.threadManager.processThreadExitCode();
          if (code !== null) {
            self._exitCode = code;
            self.logToUI(`--- Process exited (last thread) --- code: ${code}`);
            self.stop({ repaint: false });
            return;
          }
        }
        const mainExited = mainThread?.state === 'exited' && mainThread._exitRequested;

        if (!mainExited && !r.mainSuspended && !r.threadSendPending && !r.eip && !r.yield) {
          self.logToUI(`--- Program exited (worker) --- ${self._exitSiteText(r)}`);
          self.stop({ repaint: false });
          return;
        }
        // Every yield the WAT actually raises is handled here: 1 wait, 2 exit
        // (requires the explicit ExitThread intent above), 3 com_load_dll, 5 load_library, 6
        // modal_dialog, 7 message_wait, 8 net_wait, 9 critical-section wait,
        // 10 cross-thread send, 12 io_wait, 13 vblank_wait, 14/15 spin parks
        // and 16 D3D render wait. Reason 4
        // (help_load) is named in thread-manager.js's map but is never set by
        // any WAT or JS path, so there is nothing to port for it. The fallback
        // below stays as a guard for anything added later.
        if (mainExited) {
          // Only siblings execute now; the main Worker remains a service
          // endpoint until the ordinary process retirement joins every owner.
          self._workerIdleMs = Math.max(self._workerIdleMs || 0, 2);
        } else if (r.mainSuspended || r.waveOfferPending || r.threadSendPending) {
          // The cached result describes the interrupted frame, not the current
          // owning EIP/ESP. Never complete a wait or handle another old yield
          // until the exact offer's accepted/not-admitted reply is known.
          self._workerIdleMs=Math.max(self._workerIdleMs || 0,2);
        } else if (r.yield === 1) {
          // A parked WaitForSingleObject/WaitForMultipleObjects. This used to
          // just clear the yield and let the guest re-poll, which is wrong in a
          // way that only shows up once a wait can actually be satisfied: $run
          // has already popped the return address, so the guest is past the call
          // with its stdcall arguments still on the stack. Only completing the
          // wait drops them. Clearing instead leaked 12 bytes of guest stack per
          // wait, and Winamp died minutes later at EIP=0xffffffff — which is why
          // nothing caught it before guest threads ran in this mode.
          // runMain already polled a wait it found parked (waitPolled).
          const done = r.waitPolled ? null
            : self.threadManager ? self.threadManager.resolveMainWorkerWait(r) : null;
          if (done) {
            await self.guestWorker.link.completeWait(done.result, done.waitStackBytes);
          } else {
            // Unsatisfied: leave the yield set, and let runMain poll it on
            // this thread from now on. Free-running, whatever satisfies it is
            // most likely a sibling's slice (SetEvent), so park the step until
            // one completes -- a short bound covers timeouts and page-side
            // signals.
            if (mainWaitArm) {
              self._workerMainParkedWait = r;
              self._workerIdleMs = Math.max(self._workerIdleMs, 2);
            }
          }
        } else if (r.yield === 7) {
          // The message-wait resume runs inside the worker at the top of each
          // slice, where the instance is. Nothing to do here — and specifically
          // not clear_yield, for the same reason as above.
          //
          // But do not re-poll straight away: that is the cooperative loop's
          // _parkedSleepMs case, and without it an idle app in this mode ran
          // a step (and ~30K blocks/s) forever where the cooperative one ran
          // none. Park until the guest's next WM_TIMER, capped; input cancels
          // the park through _wakeStep. Runnable guest threads bound it the
          // same way they do there.
          // Input may have arrived after this slice started but before its
          // message-wait reply reached the page. Its wake hook had no timer
          // to cancel then; do not install a stale park after that wake. A
          // generation (rather than queue depth) also avoids hot polling on
          // input queued for another process sharing the renderer.
          if (inputWakeEpoch === self._workerInputWakeEpoch) {
            self._workerParkMain(Number.isFinite(r.timerDue) && r.timerDue >= 0
              ? r.timerDue : WineAssembly.MAX_PARK_SLEEP_MS, perfSliceDoneAt);
          }
        } else if (r.yield === 3) {
          await self._handleComDllLoadThreaded();
        } else if (r.yield === 18) {
          throw new Error('Worker NE guest lifecycle is not implemented');
        } else if (r.yield === 5) {
          await self._handleLoadLibraryThreaded();
        } else if (r.yield === 9) {
          // cs_wait: EnterCriticalSection found the section held by another guest
          // thread. Clearing re-enters the same call, and the holder gets its
          // slice in this same round — which is why the WAT must not spin there:
          // the holder may be parked in Atomics.wait for an import only this
          // thread serves.
          //
          // The guest's MAIN thread does not currently park (see
          // $handle_EnterCriticalSection — it nests interpreter runs that cannot
          // be unwound), so this is a safety net rather than a live path. It is
          // kept because the alternative is the catch-all below, which stops the
          // app outright, and that is how this was found.
          await self.guestWorker.callExport('clear_yield');
        } else if (r.yield === 10) {
          const root = self._workerMainSend = { request: {
            targetTid: r.sendTargetTid | 0,
            hwnd: r.sendHwnd | 0, msg: r.sendMsg | 0,
            wparam: r.sendWparam | 0, lparam: r.sendLparam | 0,
            postKind: r.sendPostKind | 0,
          }, child: null };
          await completeMainSend(root, false);
        } else if (r.yield === 17) {
          // Main's message call stopped for a send a guest thread parked on
          // it (guest-thread-host _awaitMainMessagePoint): deliver it now.
          // While it runs main stays parked; the backend clears the yield.
          // The worker scheduler's next round delivers the parked sends and
          // clears 17 (ThreadManager yield-10 branch); with none parked any
          // more, the message call just runs again.
          const tm = self.threadManager;
          if (!(tm && tm.hasDeferredMainSends && tm.hasDeferredMainSends()) &&
              !self.guestWorker.hasIncomingProcessSends?.(self.guestWorker.link)) {
            await self.guestWorker.releaseMainMessagePoint();
          }
        } else if (r.yield === 8) {
          await self.guestWorker.callExport('clear_yield');
          try { await self.guestWorker.callExport('vlan_pump'); } catch (_) {}
          // Retry when a frame lands (the arrival listener's _wakeStep), not
          // straight away: an immediate retry is a slice round trip per step
          // for as long as the call blocks. A frame that landed during this
          // slice already answered, so do not park after it.
          if (vlanArrivalEpoch === (self._vlanArrivalEpoch | 0) &&
              inputWakeEpoch === self._workerInputWakeEpoch) {
            self._workerParkMain(WineAssembly.NET_WAIT_PARK_MS, perfSliceDoneAt);
          }
        } else if (r.yield === 12) {
          // io_wait: ReadFile parked on a provider-backed VFS entry (mounted
          // zip/iso, dropped File, remote URL over Range). The brokered fs
          // import already ran here on the main thread, carrying guest thread
          // ID 1. Clearing the yield retries that same worker's call.
          //
          // The fill runs in the background and only the guest main thread
          // waits for it: runMain returns an empty slice until it lands, then
          // clears the yield. Awaiting it here held the whole host step --
          // the wave pump and every other thread's turn -- for the fetch.
          const pvfs = self._helpCtx && self._helpCtx.vfs;
          const pending = pvfs && pvfs.getPendingRead(1);
          if (!self._workerMainIoWait) {
            const ioWait = { done: false, slice: r };
            self._workerMainIoWait = ioWait;
            // fillPendingRead owns identity-guarded cleanup; a peer may have
            // published a different request while this fill was in flight.
            ioWait.promise = (pending ? self._fillParkedRead(pvfs, pending) : Promise.resolve())
              .catch(e => self.logToUI(`[io] ${pending && pending.path}: ${e && e.message}`))
              .then(() => { ioWait.done = true; self._wakeStep(); });
          }
        } else if (r.yield === 13) {
          // vblank_wait: the live instance is in the guest-main Worker, not
          // self.instance. The display tick and yield clear travel on the
          // next slice message (see _workerVblankDue at the slice), so the
          // owner applies them in order right before it retries the parked
          // thunk. Scheduling another slice before the rAF would just
          // rediscover reason 13 in a hot loop.
          const advanceVblank = () => { self._workerVblankDue = true; };
          // Frozen stepping defines one step as one display beat; waiting for
          // a real compositor frame would make step:N cost N frames of wall
          // time and let a supposedly frozen game animate independently.
          if (self._frozen) {
            advanceVblank();
            if (self.running) self._scheduleStep(step, 0);
            return;
          }
          self._awaitVblank(() => {
            if (self.running) self._scheduleStep(step, 0);
          }, advanceVblank);
          return;
        } else if (r.yield === 14 || r.yield === 15) {
          // A spin park in the worker that carries the guest's MAIN thread.
          // Clearing re-enters the parked call on its next slice. This branch
          // has to exist: the catch-all below stops the app outright, so a
          // busy-wait the detector caught would have ended the session.
          await self.guestWorker.callExport('clear_yield');
          // And sleep it out as the cooperative loop does (_spinParkDelay),
          // or the detector's whole point is lost: re-slicing at once had
          // Heroes II's menu retiring ~30M blocks/s here against 0.07M there
          // for the same frames.
          let park;
          if (r.yield === 14) {
            const configured = Number.isFinite(self.spinParkClockMs)
              ? Math.max(1, Math.min(WineAssembly.MAX_PARK_SLEEP_MS,
                Math.round(self.spinParkClockMs))) : WineAssembly.CLOCK_SPIN_PARK_MS;
            park = Math.max(configured, Math.max(1,
              Math.min(WineAssembly.MAX_PARK_SLEEP_MS, r.spinOwedMs | 0)));
          } else {
            park = Number.isFinite(r.timerDue) && r.timerDue >= 0
              ? Math.max(1, r.timerDue) : WineAssembly.MAX_PARK_SLEEP_MS;
          }
          // A key may arrive after the last empty peek, even while
          // clear_yield is in flight. As with GetMessage, that wake had
          // no timer to cancel. Re-enter the saved call without sleeping.
          if (r.yield !== 15 || inputWakeEpoch === self._workerInputWakeEpoch)
            self._workerParkMain(park, perfSliceDoneAt, true);
        } else if (r.yield === 11) {
          // Self-SuspendThread on the guest's MAIN thread: park it (runMain's
          // gate, _workerMainSelfSuspendParked) until another thread resumes
          // it. Baldur's Gate chapters 1-2 hit the catch-all below here and
          // stopped ("yield 11 is not supported in worker mode yet").
          if (!self._workerMainSelfSuspend) self._workerMainSelfSuspend = r;
        } else if (r.yield === 6) {
          // modal_dialog: the single-threaded loop does nothing special here
          // either — the WAT side drives the dialog — so neither does this.
        } else if (r.yield) {
          // Every other code (lib/guest-rpc.js YIELD_REASONS: 2 arrives as
          // the exit path above, 19 never leaves lib/ne-invoke.js, 23 never
          // parks in a browser Worker) and any undefined one stops here.
          if (++unsupportedYield === 1) {
            const error = self._yieldReasonError(r.yield, 'the Threads main loop');
            self.yieldFailure = error;
            self.logToUI(`[threads] ${error.message}; stopping.`);
            self._reportThreadsFatal(error.message,
              `EIP=0x${((r.eip || 0) >>> 0).toString(16)}`);
            self.stop({ repaint: false });
            return;
          }
        }
        }
      } catch (err) {
        // stop() terminates the worker, which rejects the slice in flight:
        // that is the requested close, not a loop failure.
        if (self._stopped) return;
        self.logToUI(`[threads] worker loop failed: ${err.message}`);
        self._reportThreadsFatal(`worker loop failed: ${err.message}`,
          (err && err.stack) ? String(err.stack).split('\n').slice(0, 6).join('\n') : '');
        self.stop({ repaint: false });
        return;
      } finally {
        if (perf) perf.stepEnd();
      }
      // Same unclamped scheduling the single-threaded loop uses: a nested
      // setTimeout chain is capped at 4ms once it is five deep, which would
      // hold worker mode to ~250 slices a second no matter how fast a slice is.
      // A sleeping main thread with no guest thread to run has nothing to do
      // until its deadline, so park rather than re-ask a thousand times.
      if (self.running && self._workerMainSleepUntil &&
          !(self.threadManager && self.threadManager.hasActiveThreads &&
            self.threadManager.hasActiveThreads())) {
        const left = self._workerMainSleepUntil -
          self._guestTickMs(self.hostCtx && self.hostCtx.sharedAudio);
        if (left > 0) {
          self._scheduleStep(step,
            Math.max(1, Math.min(WineAssembly.MAX_PARK_SLEEP_MS, Math.round(left))));
          return;
        }
      }
      // A main thread parked in GetMessage (yield 7, above): single-use, so a
      // park can never outlive the step that decided it.
      const msgParkUntil = self._workerMsgParkUntil || 0;
      self._workerMsgParkUntil = 0;
      const parkSignalWakes = !!self._workerMsgParkSignalWakes;
      self._workerMsgParkSignalWakes = false;
      self._workerParkSignalWakes = false;
      if (self.running && msgParkUntil > 0) {
        const left = Math.round(msgParkUntil - WineAssembly._wallNow());
        if (left > 0) {
          self._workerParkSignalWakes = parkSignalWakes;
          self._scheduleStep(step, left);
          return;
        }
      }
      if (self.running && self._workerIdleMs > 0 && self.threadManager
          && self.threadManager.waitForWorkerSlice) {
        const ms = self._workerIdleMs;
        self._workerIdleMs = 0;
        self.threadManager.waitForWorkerSlice(ms).then(() => {
          if (self.running) self._scheduleStep(step);
        });
        return;
      }
      if (self.running) self._scheduleStep(step);
    };
    const step = self._browserSnapshotOwner ? self._browserSnapshotOwner.wrapStep(performStep) : performStep;
    // Frozen at launch (a ?frozen tile, or the box checked before the app
    // started): park the very first slice instead of running it, so the guest
    // is at instruction zero until an agent steps it.
    if (self._browserSnapshotResume) {
      self._browserSnapshotResume = false;
      // Reconstruct an already entered send's live wake wiring without
      // charging another slice. Its parked display wait consumes the next
      // public frozen credit, exactly as on the original route.
      if (self._frozen && !self._workerMainSend) self._frozenStep = step;
      else self._postStep(step);
    } else if (self._frozen) self._scheduleStep(step, 0); else step();
  }

  // Schedule the next guest slice.
  //
  // This used to be setTimeout(step, 0). Browsers clamp a *nested* timer to
  // >=4ms once the chain is five deep, and this chain never ends — so the
  // drive loop was capped near 250 slices/s no matter how fast a slice ran.
  // With a p50 step of ~2.3ms that left the main thread idle more than half
  // of every cycle. A MessageChannel port posts an unclamped macrotask: it
  // still yields to input and rAF between slices, it just doesn't wait 4ms to
  // do it. setTimeout stays as the fallback for anything without MessageChannel.
  //
  // delayMs > 0 asks for the opposite of all that: the guest is parked with
  // nothing to run, so the next slice should happen when something could have
  // changed, not as fast as the event loop will allow. An idle Notepad used to
  // spend ~95% of a core re-asking has_pending_message 100,000 times a second
  // and being told "no" every time. The cap is deliberate — a wake source we
  // forgot to hook up degrades to 20Hz polling, never to a hang.
  _scheduleStep(step, delayMs = 0) {
    if (this._vlanWakePending) {
      this._vlanWakePending = false;
      delayMs = 0;
    }
    if (this._d3dimPublicationArmBoundary) {
      this._cancelDelayedStep();
      this._d3dimPublicationArmBoundary.enter(step, delayMs);
      return;
    }
    // Every completed step of both drive loops passes through here exactly
    // once, which makes this the only honest "did the guest run" counter the
    // page has. `_runSliceCount` is not one: it is bumped only on the branch
    // where the guest's main thread was runnable, so an app idling in
    // GetMessage retires slices forever without moving it.
    this._stepTicks = (this._stepTicks | 0) + 1;
    // Frozen: the loop stops here. The continuation is held, not scheduled,
    // and `stepFrozen` is the only thing that lets it run. Note this is the
    // ONE seam frozen mode needs — both drive loops (cooperative and worker)
    // reach their next slice through it, so neither is special-cased.
    if (this._frozen) {
      this._cancelDelayedStep();
      this._frozenStep = step;
      this._frozenPump();
      return;
    }
    this._cancelDelayedStep();
    const delay = delayMs > 0 ? Math.min(delayMs, WineAssembly.MAX_PARK_SLEEP_MS) : 0;
    if (delay > 0) {
      this._delayedStep = step;
      this._stepTimeoutId = setTimeout(() => {
        this._stepTimeoutId = 0;
        const fn = this._delayedStep;
        this._delayedStep = null;
        // Run the slice from a MessageChannel task, never from inside this
        // timer's own callback. Browsers clamp a timer to >=4ms once it was
        // scheduled from five nested timer callbacks, and a guest that parks
        // on every slice (a 1ms clock-spin park, a Sleep(1)) would otherwise
        // chain setTimeout -> slice -> setTimeout forever: every requested
        // 1ms became ~3.8ms. Heroes II waits per walk frame on ~25 of those,
        // so its hero walked ~5x slower than its own clock asked for. A slice
        // posted through the port starts at timer nesting level 0, so its
        // next park gets the delay it requested. Longer parks are unaffected.
        if (fn && this.running) this._postStep(fn);
      }, delay);
      return;
    }
    this._postStep(step);
  }

  // Post the next slice as an unclamped macrotask. Split out of
  // _scheduleStep so frozen mode can dispatch a step without going back
  // through the "should I sleep?" decision it has already overruled.
  _postStep(step) {
    if (this._stepPort === undefined) {
      this._stepPort = null;
      if (typeof MessageChannel === 'function') {
        const chan = new MessageChannel();
        // Keep both ends alive. An entangled sending port does not require the
        // browser to retain an otherwise unreachable listener wrapper; image
        // decode pressure made that listener collectable after a few slices.
        this._stepListenPort = chan.port1;
        this._stepListenPort.onmessage = () => {
          const fn = this._pendingStep;
          this._pendingStep = null;
          if (fn) fn();
        };
        this._stepPort = chan.port2;
      }
    }
    if (this._stepPort) {
      this._pendingStep = step;
      this._stepPort.postMessage(0);
    } else {
      setTimeout(step, 0);
    }
  }

  _cancelDelayedStep() {
    if (this._stepTimeoutId) {
      clearTimeout(this._stepTimeoutId);
      this._stepTimeoutId = 0;
    }
    this._delayedStep = null;
  }

  // ---- frozen (agent-stepped) mode ------------------------------------
  //
  // See the frozenBus block above `class WineAssembly` for what this is and
  // why the clock is part of it. Everything below is per-guest bookkeeping;
  // the page-level switch is `window.WineFrozen`.

  _frozenRegister() {
    this._frozenSteps = this._frozenSteps | 0;
    this._frozenBudget = this._frozenBudget | 0;
    this._frozenWaiters = this._frozenWaiters || [];
    this._frozenTickMs = Number.isFinite(this._frozenTickMs) ? this._frozenTickMs : frozenBus.tickMs;
    frozenBus.hosts.add(this);
    if (frozenBus.enabled) this.setFrozen(true);
  }

  _frozenUnregister() {
    frozenBus.hosts.delete(this);
    // A guest that exited (or crashed) is never coming back for its budget;
    // release anyone waiting on a step rather than making them time out.
    this._frozenBudget = 0;
    this._frozenStep = null;
    this._frozenIdle();
  }

  frozenGuestMs() {
    return this._guestAudioClockMs(this.hostCtx && this.hostCtx.sharedAudio) | 0;
  }

  frozenStatus(extra) {
    let eip = 0;
    try { eip = this.instance && this.instance.exports.get_eip ? this.instance.exports.get_eip() >>> 0 : 0; }
    catch (_) { eip = 0; }
    return Object.assign({
      frozen: !!this._frozen,
      tickMs: this._frozenTickMs | 0,
      steps: this._frozenSteps | 0,
      ticks: this._stepTicks | 0,
      guestMs: this.frozenGuestMs(),
      running: !!this.running,
      eip: '0x' + eip.toString(16).padStart(8, '0'),
    }, extra || {});
  }

  // The debug toolbar's "uop tier" box, on a running app: every instance that
  // executes guest code -- this one, the guest Worker that owns the main
  // thread in real-thread mode, and each guest thread -- plus the setting
  // future threads inherit. Off flushes the programs (set_uop in 07d).
  setUop(on) {
    const v = on ? 1 : 0;
    const ex = this.instance && this.instance.exports;
    if (!ex || !ex.set_uop) return false;
    ex.set_uop(v);
    if (this.guestWorker) {
      Promise.resolve(this.guestWorker.callExport('set_uop', v)).catch(() => {});
    }
    if (this.threadManager) this.threadManager.setWasmGlobalAll('set_uop', v);
    return true;
  }

  // The toolbar's GPU and Software quality selects, on a running app: each
  // GPU-stream bridge of this process (they live in this page's host
  // context on every route) switches its executor at its next PRESENT,
  // rebuilt from what the old one holds (lib/gpu-stream-switch.js). A
  // non-GPU app has no bridge and resolves to []. onSwitched(row) gets each
  // final verdict ({api, ok, backend, reason, lost}).
  setGpuRenderer({ renderer, softwareQuality, onSwitched } = {}) {
    const ctx = this.hostCtx;
    if (!ctx || typeof ctx.gpsSwitchRenderer !== 'function') return Promise.resolve([]);
    if (onSwitched) ctx.onGpsSwitched = onSwitched;
    // An empty quality is "app default" (lib/apps.js softwareQuality).
    return ctx.gpsSwitchRenderer({ renderer,
      softwareQuality: softwareQuality === undefined ? undefined : softwareQuality || this.softwareQuality || null });
  }

  // Micro-op tier counters of the instance running the main thread: installs,
  // kills, enters, blocks run inside programs. Null while the tier is off or
  // Only active guest workers may fence the process render owner; never make
  // the idle page instance block on a shared surface's readback.
  async setLazySync(on) {
    if (!this.guestWorker) return false;
    await this.guestWorker.setLazySync(on);
    return true;
  }

  // when a guest Worker owns the main thread (its counters live there).
  uopStats() {
    const ex = this.instance && this.instance.exports;
    if (this.guestWorker || !ex || !ex.get_uop || !ex.get_uop()) return null;
    const [installs, kills, enters, blocks] = [2, 3, 4, 5].map(k => ex.uop_stats(k) >>> 0);
    return { installs, kills, enters, blocks };
  }

  setFrozen(on) {
    const next = !!on;
    this._frozenTickMs = Number.isFinite(this._frozenTickMs) ? this._frozenTickMs : frozenBus.tickMs;
    if (this._frozen === next) return this.frozenStatus();
    // Latch the continuous clock before freezing. Audio and deadline waits
    // may have observed time beyond the last executed batch.
    const st = this._guestTickState(this.hostCtx && this.hostCtx.sharedAudio);
    if (next) {
      const guestMs = Math.max(this._guestContinuousMs(this.hostCtx && this.hostCtx.sharedAudio),
        this._guestAudioClockMs(this.hostCtx && this.hostCtx.sharedAudio));
      st.batchMs = st.lastReturnedMs = Math.ceil(guestMs);
    }
    this._frozen = next;
    if (this._browserSnapshotOwner) this._frozenClockAt = next ? this._audioSchedulerNow() : null;
    if (this._browserSnapshotOwner) {
      if (next) this.guestWorker?.snapshotHoldClock();
      else this.guestWorker?.snapshotReleaseClock();
    }
    if (next) {
      this._frozenBudget = 0;
      this._frozenWaiters = this._frozenWaiters || [];
      // Frozen stepping takes over a hidden guest's held continuation. End
      // that pause now, before a later unfreeze rebases the same interval.
      // Transfer ownership without scheduling or executing the continuation.
      if (this._hiddenPaused) {
        this._frozenStep = this._pausedStep;
        this._pausedStep = null;
        this._resumeFromHidden();
      }
      // A slice already in flight finishes and parks at its next
      // _scheduleStep — "finish the current step, then stop". A slice merely
      // *sleeping* (the parked-guest case, which is most of an idle app) has
      // not started yet, so take its continuation now instead of letting one
      // more step land up to 50ms after the freeze.
      if (this._delayedStep) {
        const pending = this._delayedStep;
        this._cancelDelayedStep();
        this._frozenStep = pending;
      }
    } else {
      // Live again. Slide the wall-clock origin forward by the time the guest
      // did not experience, or it gets the whole frozen interval as one jump:
      // every timer instantly overdue, every timeGetTime delta enormous.
      st.batchMs = Math.max(st.batchMs, st.lastReturnedMs);
      // batchMs is guest time; a startup clock maps raw wall time onto it.
      const rawMs = this._startupClock ? this._startupClock.unmap(st ? st.batchMs | 0 : 0) : null;
      // Keep any runnable-Worker boot hold in this rebase. Using real time
      // here would subtract its overlap with frozen time again at boot end.
      if (st) st.wallStartMs = this._guestClockNow(st) - (rawMs === null ? (st.batchMs | 0) : rawMs);
      const pending = this._frozenStep;
      this._frozenStep = null;
      this._frozenBudget = 0;
      this._frozenIdle();
      if (pending && this.running) this._scheduleStep(pending, 0);
      if (this._sendDisplayWaits?.pending.size && !this._vblankPending) this._awaitVblank(() => {});
    }
    return this.frozenStatus();
  }

  // Hand the held continuation one step's worth of budget, or come to rest.
  _frozenPump() {
    if (this._browserSnapshotOwner?.holding) return;
    const step = this._frozenStep;
    const display = !step && this.guestWorker?.sendDisplayLeases?.().length;
    if (!step && !display) return;           // an executing continuation is not quiescent yet
    if ((this._frozenBudget | 0) <= 0) { this._frozenIdle(); return; }
    this._frozenStep = null;
    this._frozenBudget--;
    // Recording tap. The pixels of step N-1 are settled the moment we are
    // about to run step N, so this samples the finished picture without
    // having to wait on a repaint the run loop may defer forever. Every k-th
    // step, tagged with the guest time that produced it — the recorder's
    // whole timeline, and the reason a clip has no agent think-time in it.
    if (frozenRecorder.active && (this._frozenSteps % frozenRecorder.everyNSteps) === 0) {
      // Not paced by the display: a recording samples every k-th step, and
      // each sample must carry that step's pixels, not wait for a rAF.
      try { this._presentNow(); } catch (_) {}
      try { if (this.renderer && this.renderer.repaint) this.renderer.repaint(); } catch (_) {}
      frozenRecorder.pumpAudio();
      frozenRecorder.capture(this._frozenSteps | 0, this.frozenGuestMs(), this._frozenTickMs);
    }
    this._frozenSteps = (this._frozenSteps | 0) + 1;
    this._advanceGuestTickMs(this._frozenTickMs, this.hostCtx && this.hostCtx.sharedAudio);
    if (display) {
      // The main slice is suspended inside SendMessage. Wake that same
      // continuation; starting a second main slice would duplicate credit
      // and run concurrently with its entered callback.
      this.guestWorker.broker.publish({ tickMs: this._guestTickMs(this.hostCtx && this.hostCtx.sharedAudio) });
      this._deliverDisplayBeat();
    } else this._postStep(step);
  }

  // At rest: flush whatever the last step drew before anyone screenshots it.
  // The run loop leaves the upload to the next display frame, and a repaint
  // the renderer deferred would otherwise land on the next step — which,
  // frozen, may never come.
  _frozenIdle() {
    const waiters = this._frozenWaiters;
    if (!waiters || !waiters.length) return;
    this._frozenWaiters = [];
    // Synchronously, not at the next rAF: "step, then screenshot" reads the
    // canvas as soon as this resolves.
    try { this._presentNow(); } catch (_) {}
    // _presentNow drains queued damage synchronously. An unconditional repaint
    // here would publish an extra immutable frame solely because a caller
    // awaited stepFrozen(), which is not part of a restored guest continuation.
    for (const waiter of waiters) { try { waiter(); } catch (_) {} }
  }

  // Run exactly `count` slices, then park again. The promise resolves when the
  // guest is at rest, which is what makes "click, step, screenshot" atomic.
  stepFrozen(count, tickMs) {
    const n = Math.max(1, Math.min(WineAssembly.FROZEN_MAX_STEPS, count | 0));
    if (Number.isFinite(Number(tickMs)) && Number(tickMs) >= 0) this._frozenTickMs = Math.floor(Number(tickMs));
    if (!this._frozen) {
      return Promise.resolve(this.frozenStatus({ requested: n, ran: 0, error: 'not frozen' }));
    }
    const before = this._frozenSteps | 0;
    this._frozenBudget = (this._frozenBudget | 0) + n;
    return new Promise(resolve => {
      // A watchdog on PROGRESS, not on wall time: a legitimate 200000-step
      // request may take minutes, while a guest that stopped calling back
      // (crashed mid-slice, awaiting a DLL fetch that will never land) must
      // not hold the agent's HTTP request open forever.
      let seen = -1;
      const watchdog = setInterval(() => {
        const now = this._frozenSteps | 0;
        if (now !== seen) { seen = now; return; }
        clearInterval(watchdog);
        const idx = this._frozenWaiters.indexOf(done);
        if (idx >= 0) this._frozenWaiters.splice(idx, 1);
        this._frozenBudget = 0;
        resolve(this.frozenStatus({ requested: n, ran: (this._frozenSteps | 0) - before, timedOut: true }));
      }, WineAssembly.FROZEN_STALL_MS);
      const done = () => {
        clearInterval(watchdog);
        resolve(this.frozenStatus({ requested: n, ran: (this._frozenSteps | 0) - before }));
      };
      this._frozenWaiters.push(done);
      this._frozenPump();
    });
  }

  // Something happened that the parked guest was waiting for. Cut the sleep
  // short rather than letting it run out: the whole point of sleeping is that
  // nothing could have changed, and this is the call that says otherwise.
  // Cheap and idempotent, so input paths can call it unconditionally.
  _wakeStep() {
    if (!this.running) return;
    if (this._hiddenPaused) { this._resumeFromHidden(); return; }
    if (!this._stepTimeoutId) return;
    clearTimeout(this._stepTimeoutId);
    this._stepTimeoutId = 0;
    const fn = this._delayedStep;
    this._delayedStep = null;
    if (fn) this._scheduleStep(fn, 0);
  }

  // ---- presentation ---------------------------------------------------
  //
  // A step used to end by uploading the DirectDraw surface and compositing
  // the desktop. Steps are macrotasks and there are more of them than display
  // frames: Moorhuhn 3 presents ~90 times a second on a 60 Hz display, and
  // any upload beyond one per frame is overwritten before the screen shows
  // it. A wall-clock bucket capped the count near 60, but it was not the
  // display's beat -- two uploads could land in one vsync interval and none
  // in the next, which is a stutter with nothing to blame it on.
  //
  // So a step now only notes that a frame is waiting, and the upload runs
  // once per display frame from requestAnimationFrame, always taking the
  // newest pixels. That adds no latency beyond the next rAF: the old upload
  // could not reach the screen before that frame either.
  //
  // Worker mode has one complication. The guest's main thread runs in a
  // Worker, and publishing while its slice is in flight would expose a
  // half-drawn WM_PAINT (renderer._workerPublicationHeld). A rAF that fires
  // then marks the frame due and the step publishes it at its own slice
  // boundary, which is exactly where it used to publish -- just once per
  // frame instead of once per step.
  //
  // With no requestAnimationFrame at all (the vm-context tests, a non-DOM
  // host) the boundary presents synchronously, as it always did.

  // Is there anything a present would put on screen? Cheap by design: it runs
  // every step, and an idle app must not keep a rAF armed (every scheduled
  // frame holds this host -- and its 512MB memory -- alive).
  _presentWanted() {
    if (this._dxDirty || this._dxLockDeferred) return true;
    const broker = this.guestWorker && this.guestWorker.broker;
    const dxShared = broker && broker.dxState ? broker.dxState() : null;
    if (dxShared && dxShared.dirty !== this._dxSharedDirtySeen) return true;
    const r = this.renderer;
    return !!(r && (r._repaintScheduled || r._repaintPending || r._workerRepaintDeferred));
  }

  // Where every run loop used to present: the end of a completed slice.
  _presentAtBoundary(perf) {
    // A current-display ticket armed while an otherwise clean Worker slice
    // was executing needs no new frame. Service it at this ordinary unheld
    // boundary, using live host queues (including shared DirectDraw damage).
    // Do not let a closing host certify its retained display.
    this._serviceCurrentDisplayCapture();
    if (typeof requestAnimationFrame !== 'function') {
      const r = this.renderer;
      if (r && r._workerPublicationHeld && r._workerPublicationHeld()) {
        this._dxLockDeferred = true;
        return;
      }
      const t0 = perf ? performance.now() : 0;
      if (this._presentDxIfDirty) this._presentDxIfDirty();
      if (this.renderer && this.renderer.flushRepaint) this.renderer.flushRepaint(true);
      if (perf) perf.mark('present', performance.now() - t0);
      return;
    }
    // A display frame came and went while the Worker slice held publication.
    // This boundary is the first safe moment to show it.
    if (this._presentFrameDue) {
      // Re-arm straight away when pixels moved. The next slice starts as soon
      // as this returns and the next display frame will land inside it; a
      // rAF armed only at the NEXT boundary fires one slice later, so a guest
      // whose slices are longer than a display frame got an upload at every
      // other boundary (dx_donuts, Worker: 26.7 -> 13.8 uploads/s). An idle
      // guest stops the chain: its due frame moves nothing. A surface still
      // locked mid-write keeps it going, as the rAF path does, so the retry
      // lands in the next slice rather than the one after.
      let uploaded;
      try {
        uploaded = this._presentNow();
      } catch (error) {
        // This is a scheduled display callback deferred by a Worker slice.
        // A failed display must not turn into a fatal guest-loop failure just
        // because rAF landed mid-slice. The failed frame is consumed; later
        // ordinary damage can schedule another, as on the rAF path below.
        console.error('[present] deferred frame failed:', error);
        return;
      }
      if (uploaded || this._dxLockDeferred) this._queuePresentFrame();
      return;
    }
    if (!this._presentWanted()) return;
    // The display has been idle: this frame has nothing to coalesce with, and
    // waiting for the rAF would cost up to a display frame plus, in Worker
    // mode, the rest of the slice that frame lands in (publication is held
    // while one runs). Heroes III's software cursor presents a small rect
    // every 33 ms while the mouse moves; publishing at the boundary took the
    // ~26 ms median from its present to the canvas (WebKit, Worker mode).
    // The canvas shows it at the next display frame, as a rAF upload would.
    const idleFor = WineAssembly._wallNow() - this._lastPresentUploadAt;
    if (idleFor >= PRESENT_IDLE_DISPLAY_MS) {
      let uploaded;
      try {
        uploaded = this._presentNow();
      } catch (error) {
        console.error('[present] boundary frame failed:', error);
        return;
      }
      if (uploaded) return;
      // Held by another writer or a locked surface: the rAF retries it.
      if (this._dxLockDeferred || this._presentWanted()) this._queuePresentFrame();
      return;
    }
    this._queuePresentFrame();
  }

  // The renderer arms a rAF of its own on every scheduleRepaint(). While a
  // present rAF is pending that one is redundant -- _presentNow composites
  // whatever is scheduled -- and harmful: it was usually armed earlier in the
  // step, so it runs FIRST in the frame, composites the desktop without the
  // new DirectDraw frame, and then the present composites again. Measured on
  // Moorhuhn 3 (cooperative): 120 composites/s against 60 uploads/s. Dropping
  // it leaves _repaintScheduled set, so the present still composites, and a
  // later scheduleRepaint() in the same frame coalesces into that flag.
  _dropRendererFrame() {
    const r = this.renderer;
    if (!r || r._repaintRaf === null || r._repaintRaf === undefined) return;
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(r._repaintRaf);
    r._repaintRaf = null;
  }

  _queuePresentFrame() {
    if (this._stopped) return;
    if (this._presentRaf) { this._dropRendererFrame(); return; }
    this._dropRendererFrame();
    this._presentRaf = requestAnimationFrame(() => {
      this._presentRaf = 0;
      if (this._stopped) return;
      const r = this.renderer;
      if (r && r._workerPublicationHeld && r._workerPublicationHeld()) {
        this._presentFrameDue = true;
        return;
      }
      this._presentNow();
      // A surface still locked mid-write was held back; try the next frame.
      if (this._dxLockDeferred) this._queuePresentFrame();
    });
  }

  _cancelPresentFrame() {
    if (this._presentRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._presentRaf);
    }
    this._presentRaf = 0;
    this._presentFrameDue = false;
  }

  requestImmutableCapture(options) {
    if (!this.renderer) throw new Error('Immutable capture requires a renderer');
    // The renderer owns the natural publication transaction. Do not force an
    // upload, release a Worker hold, or label it an engine/actor completion.
    // A scoped request derives ownership from this host, never from caller
    // supplied process/engine identity. The renderer pins the live window.
    return this.renderer.requestImmutableCapture(options === undefined ? undefined : {
      hwnd: options.hwnd, processId: this.processId, instance: this.instance,
    });
  }

  requestCurrentDisplayCapture(options) {
    if (!this.renderer || !options) throw new Error('Current display capture requires a renderer and owner');
    if (this._stopped || this.running === false) throw new Error('Current display capture owner is stopped');
    // A reported native producer failure stays terminal for new observations,
    // including requests made while its next guest slice is still running.
    const producer = this.hostCtx?.getGlGpsBridge?.();
    if (producer?.workerAsyncError) throw producer.workerAsyncError;
    // A queued surface is not a completed display. Arm the existing capture
    // transaction for its next ordinary unheld publication instead of refusing
    // observation merely because the application keeps rendering. Never upload
    // or flush here, and never read the in-flight guest-backed source.
    const pendingHostPublication = Object.freeze({
      dirty: !!this._dxDirty, lockDeferred: !!this._dxLockDeferred,
      presentDue: !!this._presentFrameDue,
    });
    const renderer = this.renderer, instance = this.instance, processId = this.processId;
    const ticket = renderer.requestCurrentDisplayCapture({
      hwnd: options.hwnd, processId: this.processId, instance: this.instance,
      pendingHostPublication,
    });
    // A producer may park after releasing its last writer. Reading a ticket
    // must join that release even when no further guest slice/present occurs.
    // This only services an already displayed, clean, unheld receipt; it
    // neither schedules nor uploads anything. Retained complete tickets never
    // revisit live state.
    const service = () => {
      if (ticket.status !== 'pending') return;
      if (this.renderer !== renderer || this.instance !== instance || this.processId !== processId) {
        renderer.failCurrentDisplayCapture({ instance, processId }, new Error('Current display host owner replaced'));
        return;
      }
      this._serviceCurrentDisplayCapture();
    };
    return Object.freeze({
      get status() { service(); return ticket.status; },
      get error() { return ticket.error; },
      read() { service(); return ticket.read(); },
      cancel() { return ticket.cancel(); },
    });
  }

  _serviceCurrentDisplayCapture() {
    if (!this._stopped && this.running !== false && !this._presentFrameDue &&
        !this._presentWanted() && this.renderer?.serviceCurrentDisplayCapture) {
      this.renderer.serviceCurrentDisplayCapture();
    }
  }

  // Upload the newest guest frame and composite, now. Called from the rAF,
  // from a step boundary when a frame fell due mid-slice, and wherever
  // stepping comes to rest (frozen park, recording tap, stop) so the last
  // frame is on the canvas before anyone looks at it. Returns 1 when pixels
  // moved to the screen.
  _presentNow() {
    this._cancelPresentFrame();
    this._dxLockDeferred = false;
    const r = this.renderer;
    // The boundary can be idle for the main slice while a separately owned
    // command/render writer is still active. Do not decode first and only
    // then ask the compositor to defer: that loses the immutable source and
    // can read a surface midway through a write. Preserve damage and retry
    // through the existing deferred-frame path after the writer drains.
    if (r && r._workerPublicationHeld && r._workerPublicationHeld()) {
      this._dxLockDeferred = true;
      this._dropRendererFrame();
      return 0;
    }
    const perf = (typeof window !== 'undefined' && window.WinePerf && window.WinePerf.enabled)
      ? window.WinePerf : null;
    const t0 = perf ? performance.now() : 0;
    const dx = this._presentDxIfDirty ? this._presentDxIfDirty(true) : 0;
    let composited = 0;
    if (r && r.flushRepaint) {
      const held = r._workerPublicationHeld && r._workerPublicationHeld();
      if (!held && typeof requestAnimationFrame === 'function' && !r._isNode) {
        // Paced already, so no 16ms guard: composite whatever is scheduled.
        composited = r._repaintScheduled ? 1 : 0;
        r.flushRepaint(false);
        r._workerRepaintDeferred = false;
        // The upload above re-armed the renderer's rAF for a composite that
        // has just happened.
        if (!r._repaintScheduled) this._dropRendererFrame();
      } else {
        r.flushRepaint(true);
      }
    }
    const uploaded = (dx || composited) ? 1 : 0;
    if (uploaded) this._lastPresentUploadAt = WineAssembly._wallNow();
    if (perf && perf.frameUpload) perf.frameUpload(performance.now() - t0, uploaded);
    return uploaded;
  }

  // ---- vertical blank -------------------------------------------------
  //
  // A DirectDraw guest parked in WaitForVerticalBlank (yield_reason 13) is
  // waiting for the *display*, and requestAnimationFrame is the only thing a
  // web page can see that actually is the display: it fires on the
  // compositor's own beat. So the wake comes from rAF rather than from a
  // synthetic 16.7 ms grid on a timer — no beat frequency between our idea of
  // 60 Hz and the real refresh, no half-frame of latency from a setTimeout
  // that lands mid-frame, and hidden-tab throttling for free.
  //
  // Deliberately NOT a standing rAF chain: one is armed only while a guest is
  // actually parked, and it is dropped again the moment the wait ends. An
  // always-on rAF is exactly what the idle-cost work removed.
  //
  // (The headless CLI has no rAF at all and keeps the guest-clock model in
  // src/09a8-handlers-directx.wat. The two are meant to differ.)
  _awaitVblank(resume, advance) {
    const ex = this.instance && this.instance.exports;
    (this._vblankWaiters || (this._vblankWaiters = [])).push(advanced => {
      let pending = null;
      try {
        if (advance) pending = advance();
        else if (ex && ex.vblank_tick && !advanced.has(ex)) { advanced.add(ex); ex.vblank_tick(); }
      } catch (_) {}
      // The cooperative instance advances synchronously. A guest-main Worker
      // has to route both vblank_tick and clear_yield across its message link;
      // do not schedule the retry until those writes reached the owning WASM.
      if (pending && typeof pending.then === 'function') pending.then(resume, resume);
      else resume();
    });
    // One compositor subscription fans out to all current owners. A later
    // registration never overwrites another owner's continuation.
    if (this._vblankPending) return;
    const tick = () => {
      if (this._vblankPending !== tick) return;
      this._vblankRafId = 0;
      if (this._vblankTimer) { clearTimeout(this._vblankTimer); this._vblankTimer = 0; }
      if (this._browserSnapshotOwner?.holding) {
        this._vblankTimer = setTimeout(tick, WineAssembly.MAX_PARK_SLEEP_MS);
        return;
      }
      if (!this._frozen) this._deliverDisplayBeat();
      else this._vblankPending = null;
    };
    // A display faster than 60 Hz would double the pace of any game that
    // counts vblanks — DirectDraw-era software was written for a ~60 Hz CRT
    // and takes one wait per frame. So measure the real interval and deliver
    // every Nth callback, with N derived rather than hardcoded so 90/120/144
    // all land near 60 rather than only ProMotion being special-cased.
    const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : null;
    if (raf) {
      const onFrame = (ts) => {
        if (this._vblankPending !== tick) return;
        this._vblankRafId = 0;
        const prev = this._vblankLastTs;
        this._vblankLastTs = ts;
        if (prev !== undefined) {
          const dt = ts - prev;
          // Ignore a gap that is not a refresh (a throttled or resumed tab).
          if (dt > 1 && dt < 40) {
            this._vblankPeriodMs = this._vblankPeriodMs
              ? this._vblankPeriodMs * 0.8 + dt * 0.2 : dt;
          }
        }
        const period = this._vblankPeriodMs || (1000 / 60);
        const divisor = Math.max(1, Math.round((1000 / 60) / period));
        this._vblankPhase = ((this._vblankPhase || 0) + 1) % divisor;
        if (this._vblankPhase !== 0) {
          this._vblankRafId = raf(onFrame);
          return;
        }
        tick();
      };
      this._vblankRafId = raf(onFrame);
    }
    // Backstop. rAF stops entirely on a hidden page, which composes correctly
    // with the hidden-pause path for a silent app — but an audible one keeps
    // running, and it must not hang forever on a vblank that will never come.
    // Also covers a host with no rAF at all (a worker, a test harness).
    this._vblankPending = tick;
    this._vblankTimer = setTimeout(() => {
      if (this._vblankPending !== tick) return;
      this._vblankTimer = 0;
      if (this._vblankPending) {
        if (this._vblankRafId && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(this._vblankRafId);
          this._vblankRafId = 0;
        }
        this._vblankPending();
      }
    }, WineAssembly.MAX_PARK_SLEEP_MS);
  }

  _parkThreadSendDisplay(rec, link, token) {
    if (this._stopped || link._stopped || link._stopping) throw Error('Display wait owner retired');
    const saved = rec.yieldState?.callbackDisplay;
    if (!link.sendDrivers?.includes(rec) || rec.frameToken !== token.frameToken ||
        saved?.waitEpoch !== token.waitEpoch || saved.phase !== 'parked')
      throw Error('Display wait frame/epoch owner mismatch');
    const Waits = globalThis.ThreadSendWaits ||
      (typeof require === 'function' && require('./lib/thread-send-waits'));
    const waits = this._sendDisplayWaits || (this._sendDisplayWaits = new Waits.DisplayWaits());
    const lease = waits.wait(rec, token);
    if (!this._frozen && !this._vblankPending) this._awaitVblank(() => {});
    return lease;
  }

  _deliverDisplayBeat() {
    this._vblankPending = null;
    if (this._vblankTimer) { clearTimeout(this._vblankTimer); this._vblankTimer = 0; }
    if (this._vblankRafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._vblankRafId);
    this._vblankRafId = 0;
    const waiters = this._vblankWaiters || [];
    this._vblankWaiters = [];
    // Consume this batch before callbacks can register their second wait.
    this._sendDisplayWaits?.beat();
    const advanced = new Set();
    for (const ready of waiters) ready(advanced);
  }

  // A parked vblank wait holds a rAF registration and a backstop timer, both
  // closing over this host — which owns a 512MB shared memory. Drop both.
  _cancelVblankWait() {
    this._vblankWaiters = [];
    this._sendDisplayWaits?.retire();
    this._vblankPending = null;
    if (this._vblankTimer) { clearTimeout(this._vblankTimer); this._vblankTimer = 0; }
    if (this._vblankRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._vblankRafId);
    }
    this._vblankRafId = 0;
  }

  // How long a spin park should sleep for. The two detectors wait on different
  // things and therefore have different deadlines:
  //
  //  * A clock park (14) is waiting for the millisecond to change, and the
  //    browser's guest clock is real wall time, so the deadline the guest
  //    named is at most a millisecond away. Sleeping to it is enough — and a
  //    1ms setTimeout is nested, so the browser's 4ms clamp batches several
  //    of them into one wake. That is desirable, not a bug: a guest counting
  //    milliseconds cannot tell 1ms of sleep from 4ms except by reading the
  //    clock, which is exactly what it does on resume.
  //
  //  * A queue park (15) has no clock deadline at all. The things that end it
  //    are input — which cuts the sleep short through renderer._stepWakeHooks
  //    / _wakeMessageWait — and a WM_TIMER, which is the one wake source that
  //    arrives with nothing touching the emulator. next_timer_due_ms is the
  //    export that answers when. With neither, park at the cap and re-check.
  _spinParkDelay(reason) {
    const ex = this.instance && this.instance.exports;
    if (!ex) return 1;
    if (reason === 14) {
      let due = 0, now = 0;
      try {
        due = ex.get_spin_deadline_ms ? (ex.get_spin_deadline_ms() >>> 0) : 0;
        now = ex.get_tick_count ? (ex.get_tick_count() >>> 0) : 0;
      } catch (_) { return 1; }
      const owed = (due - now) | 0;
      const configured = Number.isFinite(this.spinParkClockMs)
        ? Math.max(1, Math.min(WineAssembly.MAX_PARK_SLEEP_MS,
          Math.round(this.spinParkClockMs))) : WineAssembly.CLOCK_SPIN_PARK_MS;
      return Math.max(configured,
        Math.max(1, Math.min(WineAssembly.MAX_PARK_SLEEP_MS, owed)));
    }
    let timerDue = -1;
    try { timerDue = ex.next_timer_due_ms ? (ex.next_timer_due_ms() | 0) : -1; } catch (_) {}
    if (timerDue < 0) return WineAssembly.MAX_PARK_SLEEP_MS;
    return Math.max(1, Math.min(WineAssembly.MAX_PARK_SLEEP_MS, timerDue));
  }

  // How long the drive loop may sleep before the next slice, given that the
  // guest's main thread is parked. 0 means "do not sleep".
  //
  // Every deadline here is one the guest itself named. A Sleep(n) and a
  // bounded WaitForSingleObject carry their own; a GetMessage/WaitMessage park
  // has no deadline of its own but can still be woken by a WM_TIMER, which is
  // what next_timer_due_ms answers. Anything else that could wake it — input,
  // a posted message, a worker thread, an async yield — either calls
  // _wakeStep() or does not park in the first place.
  _parkedSleepMs() {
    // Single-use: this step's yield handler recorded it, this step's tail
    // consumes it. Read before any early return so it can never leak into the
    // next step and shorten a sleep that has nothing to do with a spin.
    const spin = this._spinParkSleepMs | 0;
    this._spinParkSleepMs = 0;
    if (this._paused) return 0;
    const tm = this.threadManager;
    // A worker with runnable code is the other half of this step. It is not
    // idle just because the main thread is.
    let threadDelay = Infinity;
    if (tm && tm.hasActiveThreads && tm.hasActiveThreads()) {
      threadDelay = tm.parkedThreadDelay
        ? tm.parkedThreadDelay(WineAssembly.MAX_PARK_SLEEP_MS) : 0;
      if (!(threadDelay > 0)) return 0;
    }
    const ex = this.instance && this.instance.exports;
    if (!ex) return 0;
    const now = this._audioSchedulerNow();
    // A click or keypress lands as a queued input event that the very next
    // slice consumes. Do not sleep through the tail of an interaction.
    const wake = this.renderer && this.renderer._recentMessageWakeAt;
    // An explicit queue/clock park is fresh evidence that the guest has
    // finished this turn and is waiting again. Recent input must not turn
    // that park into another 120ms of busy polling; new input still invokes
    // _wakeStep immediately, cancelling the sleep.
    if (spin <= 0 && wake && (now - wake) < 120) return 0;
    let best = threadDelay;
    // Sleep deadlines are recorded on ThreadManager's guest wait clock;
    // recent input above is timestamped on the host profiling clock.
    if (tm && tm._mainSleepUntil) {
      const waitNow = tm._waitNow ? tm._waitNow() : now;
      best = Math.min(best, tm._mainSleepUntil - waitNow);
    }
    let yr = 0;
    try { yr = ex.get_yield_reason ? (ex.get_yield_reason() >>> 0) : 0; } catch (_) { return 0; }
    if (yr === 1) {
      let timeout = 0xFFFFFFFF;
      try { timeout = ex.get_wait_timeout ? (ex.get_wait_timeout() >>> 0) : 0xFFFFFFFF; } catch (_) {}
      if (timeout !== 0xFFFFFFFF && timeout !== 0) best = Math.min(best, timeout);
    } else if (yr === 7) {
      let due = -1;
      try { due = ex.next_timer_due_ms ? (ex.next_timer_due_ms() | 0) : -1; } catch (_) { due = -1; }
      // -1 is "this thread owns no timer at all": nothing but an external
      // event can wake it, and those wake us explicitly.
      if (due >= 0) best = Math.min(best, due);
    } else if (!tm || !tm._mainSleepUntil) {
      // Parked for a reason we do not model. Poll at the cap.
      best = Math.min(best, WineAssembly.MAX_PARK_SLEEP_MS);
    }
    // A spin park has its own deadline, and it is the tighter one by
    // construction (a millisecond for the clock, the next timer for the queue).
    if (spin > 0) best = Math.min(best, spin);
    if (!Number.isFinite(best)) best = WineAssembly.MAX_PARK_SLEEP_MS;
    // A deadline that has already passed still means "park": whatever the
    // guest is waiting for did not arrive, and returning 0 here would put the
    // loop straight back into the spin this exists to end.
    return Math.max(1, Math.min(WineAssembly.MAX_PARK_SLEEP_MS, Math.round(best)));
  }

  // The tab went away. Unless the app is audible, stop the chain outright —
  // a throttled cadence is still a cadence, and a backgrounded emulator that
  // nobody is looking at should cost nothing at all. Audible playback is the
  // one case worth the battery: a music player in another tab is a feature.
  // Let the renderer's input path cut a parked sleep short. Registered per
  // host so two apps in one page each get their own wake.
  _installInputWake() {
    const renderer = this.renderer;
    if (!renderer) return;
    if (!this._wakeStepHook) this._wakeStepHook = () => this._wakeStep();
    const hooks = renderer._stepWakeHooks || (renderer._stepWakeHooks = new Set());
    hooks.add(this._wakeStepHook);
  }

  _removeInputWake() {
    const hooks = this.renderer && this.renderer._stepWakeHooks;
    if (hooks && this._wakeStepHook) hooks.delete(this._wakeStepHook);
  }

  _installVisibilityPause() {
    if (this._visibilityHooked || typeof document === 'undefined') return;
    if (typeof document.addEventListener !== 'function') return;
    this._visibilityHooked = true;
    this._onVisibilityChange = () => {
      if (!this.running) return;
      if (document.hidden) this._maybePauseForHidden();
      else this._resumeFromHidden();
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _removeVisibilityPause() {
    if (!this._visibilityHooked || typeof document === 'undefined') return;
    this._visibilityHooked = false;
    if (this._onVisibilityChange) {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
      this._onVisibilityChange = null;
    }
  }

  _maybePauseForHidden() {
    // A frozen guest already costs nothing when nobody is stepping it, and a
    // hidden-tab pause would swallow the continuation an agent's next `step`
    // needs. The dashboard's tiles are often not the visible tab.
    if (this._frozen) return false;
    if (this._hiddenPaused || !this.running) return false;
    if (typeof document === 'undefined' || !document.hidden) return false;
    if (this._isAudioHot()) return false;
    // A networked guest has a peer whose clock never stopped. Pausing it
    // freezes the match on BOTH screens -- the peer is waiting on records
    // this side is no longer producing -- and a game is lockstep enough that
    // it never recovers by itself. Hosting a game is the ordinary reason for
    // a window not to be in front, so this is not an edge case. The resume
    // path would compound it: it slides the guest clock forward by the
    // length of the pause to make the stint invisible, which is exactly the
    // wrong thing when the other machine's clock ran the whole time.
    //
    // This buys "does not pause". It cannot buy full speed: a hidden page's
    // timers are clamped to about 1Hz, so what keeps a backgrounded match
    // actually playable is the audio scheduler above, which the browser
    // leaves alone while sound is playing.
    if (this._isNetworked()) return false;
    this._hiddenPaused = true;
    this._hiddenPausedAt = this._audioSchedulerNow();
    // Rescue the continuation before cancelling the timer that holds it. The
    // top-of-step check only ever stashes a step that got to RUN, and an idle
    // guest spends most of its life parked in the 20Hz poll instead -- so
    // hiding a tab at that moment used to drop the only reference to the
    // loop. It came back visible with nothing scheduled and nothing held:
    // running true, _hiddenPaused false, and never another instruction.
    if (this._delayedStep && !this._pausedStep) this._pausedStep = this._delayedStep;
    this._cancelDelayedStep();
    return true;
  }

  _resumeFromHidden() {
    if (!this._hiddenPaused) return;
    this._hiddenPaused = false;
    // Freeze the guest clock across the pause. get_ticks is wall-clock derived
    // (now - wallStartMs), so without this a five-minute background stint
    // hands the app a five-minute jump the moment it resumes: every WM_TIMER
    // it owns is instantly overdue, every timeGetTime delta is enormous, and
    // an animation that paces itself off either one either fires a backlog or
    // teleports. Sliding the origin forward by the paused interval costs one
    // addition and makes the pause invisible to the guest.
    const pausedMs = Math.max(0, this._audioSchedulerNow() - (this._hiddenPausedAt || 0));
    if (pausedMs > 0) {
      const st = this._guestTickState(this.hostCtx && this.hostCtx.sharedAudio);
      if (st && Number.isFinite(st.wallStartMs)) {
        st.wallStartMs += pausedMs;
        // A runnable Worker may still be booting across this pause. Its hold
        // must exclude the interval already removed from the origin here.
        if (Number.isFinite(st.bootHoldAt)) st.bootHoldAt += pausedMs;
      }
    }
    this._hiddenPausedAt = 0;
    const fn = this._pausedStep;
    this._pausedStep = null;
    if (fn && this.running) this._scheduleStep(fn, 0);
  }

  // Cooperatively yield at complete block boundaries. Each call remains
  // non-preemptible (including a native guest API), so use small measured
  // quanta and check elapsed host time between them. A guest yield/debug halt
  // must return to the existing host state machine, never be resumed here.
  // Cooperative-scheduler timing arms. The default, SCHED_ARMS_DEFAULT, is
  // what keeps a Sleep(5) DirectSound mixer (fmod in Moorhuhn 2) at real
  // time while the page runs guest threads in bursts 17-63ms apart:
  //   b  run due sleepers between main-slice quanta, not only once a step
  //   e  catch up: a late periodic sleeper's next deadline counts from the
  //      one it missed, so owed wakes run back to back instead of being lost
  //   g  global deadline clock: those wakes see the time they were due at
  //      (ThreadManager.deadlineNow), and every clock read agrees on it
  //   a  (off) exempt timed sleepers from idle demotion; `g` implies it
  //   f  Worker mode, with w: guest threads free-run -- the host step neither
  //      waits for their slices nor ends them, so a thread sleeping through
  //      its slice keeps running while the page presents or stalls
  //   w  Worker mode: a guest thread's Worker waits out a short Sleep itself
  //      and keeps running until the host step's main slice is done, instead
  //      of waking at most once per host step (lib/guest-worker.js)
  //   p  Worker mode: a main thread parked in GetMessage parks the host step
  //      until its next WM_TIMER (capped, input wakes it), as the
  //      cooperative loop's _parkedSleepMs does, instead of re-polling
  //   m  Worker mode, with f: a main thread parked in WaitFor* is polled here
  //      instead of re-sliced every step, the threads its slice woke are
  //      started at once, and the step parks until a sibling slice returns
  // `?sched-arm=LIST` replaces the default set for an A/B; `?sched-arm=none`
  // turns every arm off.
  _schedArm(name) {
    if (this._schedArms === undefined) {
      let v = null;
      try {
        if (typeof location !== 'undefined') v = new URLSearchParams(location.search).get('sched-arm');
      } catch (_) {}
      this._schedArms = new Set((v === null ? SCHED_ARMS_DEFAULT : v).split(',').filter(Boolean));
    }
    return this._schedArms.has(name);
  }

  _runCooperativeSlice(maxBlocks) {
    if (this.threadManager?.workerBackend?._localSendFrames?.length) {
      return { blocks: 0, hitDeadline: false, elapsedMs: 0, threadSendPending: true };
    }
    const ex = this.instance.exports;
    const now = () => this._audioSchedulerNow();
    const start = now();
    let blocks = 0;
    let remaining = Math.max(1, maxBlocks | 0);
    let hitDeadline = false;
    // asyncMultimediaTimer: serve timeSetEvent at every quantum boundary, and
    // end a quantum at the next timer deadline, so a 5ms timer is late by at
    // most one ~1ms quantum rather than by a whole host step.
    const mmPump = !this._frozen && this.asyncMultimediaTimer && !!ex.mm_timer_ms_until_due;
    do {
      let quantum = this._frozen ? remaining : Math.min(remaining,
        Math.max(1, this._cooperativeQuantumBlocks || 128));
      let capped = false;
      if (mmPump) {
        this._pumpMultimediaTimer();
        const due = ex.mm_timer_ms_until_due() | 0;
        if (due > 0) {
          const cap = Math.max(16, Math.ceil(due * (this._cooperativeQuantumBlocks || 128)));
          if (cap < quantum) { quantum = cap; capped = true; }
        }
      }
      const before = now();
      if (this.renderer?.runInputSlice && !this._browserNativeInput && !this._multiApp)
        this.renderer.runInputSlice(ex, ex.run, quantum);
      else ex.run(quantum);
      const ran = ex.get_last_run_blocks ? Math.max(0, ex.get_last_run_blocks()) : 0;
      const elapsed = Math.max(0, now() - before);
      blocks += ran;
      remaining -= ran;
      if (!this._frozen && !capped && ran >= quantum) {
        // Target roughly 1ms per quantum; limit growth after a cheap phase.
        // The rate is taken over at least 4ms of quanta, never over one:
        // Safari's clock (and Firefox's, when the page is not isolated) ticks
        // in whole ms, so one quantum reads 0 or 1. Sizing from single
        // readings could only shrink it there, down to 1 block per run() for
        // good, where the µop tier never starts a program.
        this._quantumRateBlocks = (this._quantumRateBlocks || 0) + ran;
        this._quantumRateMs = (this._quantumRateMs || 0) + elapsed;
        if (this._quantumRateMs >= 4) {
          this._cooperativeQuantumBlocks = Math.max(1,
            Math.min(2048, quantum * 2, Math.floor(this._quantumRateBlocks / this._quantumRateMs)));
          this._quantumRateBlocks = this._quantumRateMs = 0;
        }
      }
      if (!ran || remaining <= 0 || !ex.get_last_run_halt ||
          ex.get_last_run_halt() !== 1 ||
          (ex.get_yield_reason && ex.get_yield_reason()) ||
          (ex.get_eip && !ex.get_eip())) break;
      if (!this._frozen && now() - start >= 8) {
        hitDeadline = true;
        break;
      }
      // A quantum boundary is the only point inside a host step where another
      // guest thread can run. A mixer thread that slept 5ms is otherwise not
      // seen again until this step's thread phase.
      if (!this._frozen && this._schedArm('b') && this.threadManager &&
          this.threadManager.hasDueSleeper && this.threadManager.hasDueSleeper()) {
        this.threadManager.runDueSleepers({ maxWallMs: 2,
          catchUpSleep: this._schedArm('e'),
          // The deadline clock serves one overdue wake per thread per round.
          rounds: this._schedArm('g') ? 32 : (this._schedArm('e') ? 8 : 1) });
      }
    } while (remaining > 0);
    return { blocks, hitDeadline, elapsedMs: Math.max(0, now() - start) };
  }

  run(stepsPerSlice = 100000) {
    if (this._browserSnapshotOwner && !this._browserSnapshotOwner.booted)
      throw new Error('await the browser snapshot boot boundary before run');
    if (this._watAppRequested && (this._stopped || !this._watApp)) {
      throw new Error('Applet is not ready to run');
    }
    // stop() is terminal (docs/lifecycle.md §1): its retirement and memory
    // release are already in flight, and reviving the host here would race
    // them (the deferred release skips a host that is no longer _stopped, so
    // a revived host kept its 512 MB). A new run needs a new WineAssembly.
    if (this._stopped) throw new Error('WineAssembly.run() after stop(): a stopped host cannot be restarted');
    if (this._browserSnapshotOwner?.restored) {
      this._browserSnapshotResume = true;
      this.renderer?._processSendBroker?.snapshotResume();
      this._browserSnapshotOwner.restored = false;
    }
    this.stepsPerSlice = stepsPerSlice;
    if (typeof window !== 'undefined') window.WinePerf?.markBoot?.('run');
    if (this.guestWorker) return this._runThreaded(stepsPerSlice);
    this.running = true;
    this._frozenRegister();
    const self = this;
    self._installVisibilityPause();
    self._installInputWake();
    const performStep = async () => {
      if (!self.running) return;
      // Hidden tab, nothing audible: park the whole chain here. Nothing is
      // scheduled after this return, so the emulator costs exactly zero until
      // visibilitychange calls _resumeFromHidden with this same closure.
      if (self._hiddenPaused || self._maybePauseForHidden()) {
        self._pausedStep = step;
        return;
      }
      if (self._watApp) {
        try {
          const alive = self.instance.exports.wat_app_pump();
          if (self.renderer) self.renderer.repaint();
          if (!alive) { self.stop(); return; }
          // Input wakeups can interrupt this bounded idle wait.
          self._scheduleStep(step, 50);
        } catch (error) {
          console.error('[watApp] pump failed:', error);
          self.stop();
        }
        return;
      }
      // Debug-mode HUD seam (lib/perf-hud.js). Null unless the HUD is on, so
      // a normal run pays one property read per step. Phases are timed here
      // rather than sampled from outside because the whole point is knowing
      // *which* part of a long step held the main thread.
      const perf = (typeof window !== 'undefined' && window.WinePerf && window.WinePerf.enabled)
        ? window.WinePerf : null;
      if (perf) perf.stepBegin();
      // Set by the one branch below that establishes the guest ran nothing.
      // Read only at the tail, where it decides whether the next slice is
      // posted immediately or slept for.
      let mainParked = false;
      try {
        // Cooperative apps run on the browser's main thread. Respect the
        // smaller compatibility policies selected by browser-shell so a hot
        // guest loop cannot hold input and repaint hostage for a full 1k
        // slice. The guest-Worker path keeps its separate 1k floor above.
        const activeStepsPerSlice = Math.max(1, (self.stepsPerSlice | 0) || stepsPerSlice);
        self._beginGuestTickBatch();
        await self._pumpWaveCallbacksAtBoundary();
        if(!self.running) return;
        // Check if main thread is waiting
        if (self.threadManager) await self.threadManager.resolveMainThreadSend();
        // A lazy-read park on the main thread (see _beginMainIoWait): until its
        // fill lands only the main guest thread waits; then the yield clears
        // and the same ReadFile re-enters.
        const ioWaiting = self.instance.exports.get_yield_reason() === 12 && self._pollMainIo();
        const mainThreadWaiting = ioWaiting || (self.threadManager &&
          (self._isMainExecutionSuspended() || self.threadManager.checkMainYield()));
        if (mainThreadWaiting) {
          mainParked = true;
          // Main still waiting — just run worker threads.
          //
          // But the deferred last-window teardown still has to be able to
          // finish here, and it used to be checked only on the other branch.
          // A parked main thread is precisely the case it exists for: the app
          // destroyed its last top-level window and then blocked instead of
          // reaching ExitProcess -- waiting on a message that will never come,
          // or on a handle nothing will signal. The grace deadline then passed
          // with nobody looking at it, so `running` stayed true forever. On a
          // desktop that is an invisible leak; on a phone it is the end of the
          // session, because body.app-running hides the desktop icons and they
          // are the only launcher there is: closing Notepad left a bare teal
          // page that could not start anything. Whether an app happened to
          // park before or after its final slice is a race, which is what made
          // it intermittent.
          self._checkLastWindowStop();
          if (!self.running) {
            if (self.renderer && self._multiApp) {
              self._removeAppWindows();
              self.renderer.repaint();
            }
            return;
          }
        } else {
          if (self.renderer) {
            self.renderer.wasm = self.instance;
            self.renderer.wasmMemory = self.memory;
            self.renderer.mainWasm = self.instance;
            self.renderer.mainWasmMemory = self.memory;
          }
          const runStart = self.renderer && self.renderer._profileNow ? self.renderer._profileNow() : 0;
          const pageProfile = (typeof window !== 'undefined' && window.__aoeProfile) || null;
          const pageProfileStart = pageProfile && typeof performance !== 'undefined' ? performance.now() : 0;
          const perfMainStart = perf ? performance.now() : 0;
          const mainStats = self._runCooperativeSlice(activeStepsPerSlice);
          if (perf) {
            if (self._perfProbe) perf.addGuestSample(self._perfProbe.take(self.instance.exports));
            perf.countBlocks(mainStats.blocks);
            perf.markThrottled(mainStats.hitDeadline);
          }
          // Browser waveOut completion is driven by AudioContext timeouts.
          // CALLBACK_FUNCTION clients cannot enter guest code from that
          // timeout: doing so would overwrite whichever x86 frame a slice is
          // currently unwinding. host-audio therefore queues WOM_DONE until
          // this cooperative slice boundary, exactly as the CLI harness does.
          if (self.hostCtx && self.hostCtx.pumpAudioCompletions) {
            self.hostCtx.pumpAudioCompletions();
          }
          // timeSetEvent is asynchronous on Windows. Most emulated apps pump
          // often enough for the existing MM_TIMER message path; opted-in
          // clients such as Diablo also need a callback between slices while
          // their main thread is deliberately busy-waiting. fire_mm_timer is
          // cooperative: it refuses to interrupt a parked wait or an active
          // callback and resumes the interrupted EIP through its return thunk.
          self._pumpMultimediaTimer();
          if (perf) perf.mark('main', performance.now() - perfMainStart);
          self._checkLastWindowStop();
          // ExitProcess/last-window teardown can stop the app from inside a
          // host callback while the current guest slice still unwinds. Run a
          // final ownership cleanup at the slice boundary so those trailing
          // instructions cannot leave a recreated dialog/frame behind.
          if (!self.running) {
            if (self.renderer && self._multiApp) {
              self._removeAppWindows();
              self.renderer.repaint();
            }
            return;
          }
          if (pageProfileStart && pageProfile && pageProfile.add) {
            const dt = performance.now() - pageProfileStart;
            pageProfile.add('main.runSlice', dt, { blocks: mainStats.blocks });
            if (pageProfile.frame) pageProfile.frame('main.runSlice', { dtMs: dt, blocks: mainStats.blocks });
          }
          if (runStart && self.renderer && self.renderer._profileMark) {
            self.renderer._profileMark('wasm-run-slice', {
              blocks: mainStats.blocks,
              ms: self.renderer._profileNow() - runStart,
            });
          }
          self._presentAtBoundary(perf);
          self._runSliceCount = (self._runSliceCount || 0) + 1;
          if (self.instance && self.instance.exports) {
            const ex = self.instance.exports;
            const windows = self.renderer && self.renderer.windows ? Object.keys(self.renderer.windows).length : 0;
            // The heartbeat used to be "every 32nd slice", which is a count,
            // not a rate. At 100,000 slices a second that is 3,000 log lines a
            // second — and logToUI is DOM work on the thread the guest runs
            // on, so the heartbeat became a meaningful share of the cost of
            // being idle. One a second says the same thing.
            const heartbeatNow = self._audioSchedulerNow();
            const heartbeatDue = heartbeatNow - (self._runHeartbeatAt || 0) >= 1000;
            const shouldLog = windows === 0
              ? (self._runSliceCount <= 64 || heartbeatDue)
              : (self._runSliceCount <= 8 || heartbeatDue);
            if (heartbeatDue) self._runHeartbeatAt = heartbeatNow;
            if (shouldLog) {
              const hex32 = v => (v >>> 0).toString(16).padStart(8, '0');
              const eip = ex.get_eip ? ex.get_eip() >>> 0 : 0;
              const ecx = ex.get_ecx ? ex.get_ecx() >>> 0 : 0;
              const esi = ex.get_esi ? ex.get_esi() >>> 0 : 0;
              const yr = ex.get_yield_reason ? ex.get_yield_reason() >>> 0 : 0;
              self.logToUI(`[run] slice=${self._runSliceCount} eip=0x${hex32(eip)} ecx=0x${hex32(ecx)} esi=0x${hex32(esi)} yield=${yr} windows=${windows}`);
            }
          }
        }
        if (!self.instance.exports.get_eip() && !self.instance.exports.get_yield_reason()) {
          // EIP zero is two very different endings wearing one message: a
          // guest that returned out of its entry point, and a guest that
          // called through a NULL function pointer. Only the last two blocks
          // tell them apart, and an app that runs in the browser alone -- the
          // whole GL corpus -- has no run.js `[eip-zero]` line to fall back
          // on, so report them here.
          self.logToUI(`--- Program exited --- ${self._exitSiteText()}`);
          self.stop();
          return;
        }
        // Handle yield reasons
        const yieldReason = self.instance.exports.get_yield_reason();
        if (yieldReason === 3) {
          await self.handleComDllLoad();
          if (self.running) { self._scheduleStep(step); }
          return;
        }
        if (yieldReason === 12) {
          // io_wait: a provider-backed VFS entry (mounted zip/iso, dropped
          // File, remote URL over Range) needs a chunk that is not resident.
          // ReadFile parked with its stdcall frame restored and EIP on the
          // thunk, so filling the chunk and clearing the yield re-enters the
          // same call — which then takes the synchronous cache hit.
          //
          // Only the main guest thread waits for that chunk: the fill runs in
          // the background (_beginMainIoWait) and this step falls through like
          // a spin park, so worker threads, timers and the audio refill keep
          // running. The yield stays set until the step head sees the fill
          // done. (The VFS retires only this fill's pending record.)
          if (self._pollMainIo()) mainParked = true;
        }
        if (yieldReason === 13) {
          // vblank_wait: a DirectDraw call is parked on the display. EIP is
          // still on the thunk, so clearing the yield re-enters the same call,
          // which re-tests the model and either completes or parks again.
          //
          // Frozen: the display beat is the step budget, not the compositor's.
          // Waking from a real rAF here let a frozen DirectDraw guest keep
          // running at the real refresh for as long as stepFrozen budget
          // remained — DX-Ball visibly animating inside a "frozen" tile, and a
          // step:N costing N real frames of wall clock. One frozen step is one
          // vblank, so a frame-paced game advances exactly one frame per step.
          if (self._frozen) {
            try { if (self.instance.exports.vblank_tick) self.instance.exports.vblank_tick(); } catch (_) {}
            try { self.instance.exports.clear_yield(); } catch (_) {}
            if (self.running) self._scheduleStep(step, 0);
            return;
          }
          self._awaitVblank(() => {
            try { self.instance.exports.clear_yield(); } catch (_) {}
            if (self.running) self._scheduleStep(step, 0);
          });
          return;
        }
        if (yieldReason === 14 || yieldReason === 15) {
          // A spin park: the guest was busy-waiting on the millisecond clock
          // (14) or on an empty message queue (15), and the handler parked
          // instead of answering "not yet" for the thousandth time. EIP is on
          // the thunk and the frame is intact, so clearing the yield re-enters
          // the same call. Win16 WaitMessage also uses queue park 15, but
          // completes its Pascal far return before parking; clear_yield is
          // stack-neutral and resumes that caller without a Win32 frame pop.
          //
          // Deliberately NOT an early return with its own timer, the way the
          // vblank park is: this is a plain parked main thread, and the drive
          // loop already knows how to sleep one. Falling through records the
          // deadline for _parkedSleepMs() and lets the tail below post the
          // next step with it — which means worker threads still get their
          // slice while the main thread waits. The 1ms clock sleep is a real
          // 1ms: _scheduleStep wakes through the port, so the nested-timer 4ms
          // clamp no longer stretches it (that stretch was Heroes II's slow
          // hero walk).
          self._spinParkSleepMs = self._spinParkDelay(yieldReason);
          self.instance.exports.clear_yield();
          mainParked = true;
        }
        if (yieldReason === 8) {
          // net_wait: a blocking socket call parked itself. EIP is still on
          // the thunk, so clearing the yield re-enters the same handler with
          // the same arguments. Rescheduling rather than looping is the whole
          // point — inbound frames arrive on the event loop, so a spin here
          // would starve the delivery this call is waiting for.
          //
          // And rescheduling at once was a spin of its own: a step per
          // MessageChannel turn, at full CPU, for as long as the call blocked
          // -- with no guest thread given a slice and nothing presented,
          // because this returned before either. Now it is a parked main
          // thread like a queue park: threads run below, the tail parks for
          // NET_WAIT_PARK_MS, and a frame landing ends the park through the
          // arrival listener's _wakeStep.
          self.instance.exports.clear_yield();
          if (self.instance.exports.vlan_pump) self.instance.exports.vlan_pump();
          self._spinParkSleepMs = WineAssembly.NET_WAIT_PARK_MS;
          mainParked = true;
        }
        if (yieldReason === 18) {
          ProcessBoot.serviceLoadLibraryYieldSync({
            exports: self.instance.exports, memoryBuffer: self.memory.buffer,
            resourceHost: self, findDllSync: (file, full) => self._findDllBytesSync(file, full),
          });
          if (self.running) { self._scheduleStep(step); }
          return;
        }
        if (yieldReason === 5) {
          await self.handleLoadLibrary();
          if (self.running) { self._scheduleStep(step); }
          return;
        }
        // 19 (nested NE loader) is serviced inside lib/ne-invoke.js's own
        // loop and 23 (COM interface operation) only where a
        // ComInterfaceRuntime exists (CLI, Node Worker); the browser's import
        // returns "not pending". Either reaching this loop, or a code the WAT
        // does not define, is a guest parked on nothing: fail fast.
        if (yieldReason && !WineAssembly.COOPERATIVE_MAIN_YIELDS.has(yieldReason)) {
          self._failUnservicedYield(yieldReason, 'the browser main loop', self.instance.exports.get_eip());
          return;
        }
        if (yieldReason === 9) {
          // cs_wait: EnterCriticalSection found the section held by another guest
          // thread. EIP is still on the thunk, so clearing re-enters the same
          // call next turn. Do not return here: the cooperative holder runs in
          // the shared thread-manager block immediately below. Returning first
          // lets the main thread retry and re-park forever without ever giving
          // the critical-section owner a slice.
          self.instance.exports.clear_yield();
        }
        // Spawn and run worker threads
        if (self.threadManager) {
          if (self.threadManager._pendingThreads.length) {
            await self.threadManager.spawnPending();
          }
          if (self.threadManager.hasActiveThreads()) {
            const windowCount = self.renderer && self.renderer.windows ? Object.keys(self.renderer.windows).length : 0;
            const now = self.renderer && self.renderer._profileNow ? self.renderer._profileNow() : Date.now();
            const recentInputWake = self.renderer && self.renderer._recentMessageWakeAt &&
              (now - self.renderer._recentMessageWakeAt) < 120;
            // Visible-window apps can still have compute-heavy UI worker threads.
            // Winamp's About/Credits animation is one of them: too-small worker
            // quanta starve the credits renderer behind the message/present loop.
            // Keep a wall-clock cap for browser responsiveness, but give
            // active workers enough total steps to use that budget.
            const audioHot = self._isAudioHot();
            const menuOpen = self._hasOpenMenu();
            if (self.threadManager.drainCooperativeWakes) {
              const wakeStats = await self.threadManager.drainCooperativeWakes({
                maxTotalSteps: recentInputWake ? (64 * 1024 * 1024) : (2 * 1024 * 1024),
                serviceLoadLibraries: () => self.handleCooperativeThreadLoadLibraries(),
              });
              if (perf && wakeStats) perf.countBlocks(wakeStats.blocks || 0);
            }
            // Recent input used to zero the worker budget outright, so the
            // main thread could deliver the message without competition.
            // That is fine for a click, and catastrophic for a game played
            // with the mouse: pointer moves arrive faster than the 120ms
            // window expires, so the budget never comes back and the thread
            // running the game stops entirely. Blobby measured 0fps while
            // the mouse moved and 36-41fps with this line neutralized.
            // Reserve most of the slice for input instead of all of it.
            const threadBudget = windowCount
              ? (recentInputWake ? Math.max(10000, activeStepsPerSlice >> 2) : activeStepsPerSlice)
              : activeStepsPerSlice;
            const perfThreadStart = perf ? performance.now() : 0;
            if (threadBudget > 0) {
              if (windowCount && self.threadManager.runBudgeted) {
                const quantumSteps = audioHot ? (menuOpen ? 20000 : 10000) : 50000;
                const maxWallMs = audioHot
                  ? (menuOpen ? (mainThreadWaiting ? 8 : 6) : 4)
                  // While input is arriving, workers get a short quantum so
                  // the pointer still feels attached to the cursor — but a
                  // short one, not none.
                  : (recentInputWake ? 6 : (mainThreadWaiting ? 16 : 12));
                const threadStats = self.threadManager.runBudgeted({
                  // Non-audio UI workers should be limited by the wall-clock
                  // budget, not by one nominal interpreter slice. Credits
                  // needs several quanta before it can present its first frame.
                  maxTotalSteps: audioHot ? threadBudget : threadBudget * 4,
                  quantumSteps,
                  maxWallMs,
                  prioritizeAudioThreads: audioHot && !menuOpen,
                  exemptTimedSleepers: self._schedArm('a'),
                  catchUpSleep: self._schedArm('e'),
                  stopIfMessagePending: false,
                });
                // Catch-up arm: wakes owed to periodic sleepers at the end of
                // the step, before the render gap in which nothing can run.
                if (self._schedArm('e') && self.threadManager.hasDueSleeper &&
                    self.threadManager.hasDueSleeper()) {
                  self.threadManager.runDueSleepers({ maxWallMs: 3, catchUpSleep: true,
                    rounds: self._schedArm('g') ? 32 : 8 });
                }
                // hitDeadline means the worker was cut off by maxWallMs with
                // work still to do — the guest is being throttled by us, not
                // by its own idle loop. That distinction is invisible from
                // the page's frame rate, which stays a perfect 60 either way.
                if (perf && threadStats) {
                  perf.countBlocks(threadStats.blocks || 0);
                  perf.markThrottled(!!threadStats.hitDeadline);
                }
              } else {
                const sliceStats = self.threadManager.runSlice(threadBudget);
                if (perf && sliceStats) perf.countBlocks(sliceStats.blocks || 0);
              }
            }
            if (perf) perf.mark('workers', performance.now() - perfThreadStart);
            await self.handleCooperativeThreadLoadLibraries();
            self._presentAtBoundary(perf);
          }
        }
      } catch (e) {
        let eip = 0, prevEip = 0, prev2Eip = 0, esp = 0, ebp = 0, yr = 0;
        let eax = 0, ebx = 0, ecx = 0, edx = 0, esi = 0, edi = 0;
        try { eip = self.instance.exports.get_eip(); } catch {}
        try { prevEip = self.instance.exports.get_dbg_prev_eip(); } catch {}
        try { prev2Eip = self.instance.exports.get_dbg_prev2_eip(); } catch {}
        try { esp = self.instance.exports.get_esp(); } catch {}
        try { ebp = self.instance.exports.get_ebp(); } catch {}
        try { eax = self.instance.exports.get_eax(); } catch {}
        try { ebx = self.instance.exports.get_ebx(); } catch {}
        try { ecx = self.instance.exports.get_ecx(); } catch {}
        try { edx = self.instance.exports.get_edx(); } catch {}
        try { esi = self.instance.exports.get_esi(); } catch {}
        try { edi = self.instance.exports.get_edi(); } catch {}
        try { yr = self.instance.exports.get_yield_reason(); } catch {}
        const hex = value => '0x' + (value >>> 0).toString(16).padStart(8, '0');
        const stack = [];
        for (let offset = 0; offset < 16; offset += 4) {
          try { stack.push(hex(self.instance.exports.guest_read32((esp + offset) >>> 0))); }
          catch { stack.push('?'); }
        }
        const unimpl = self.hostCtx && self.hostCtx.lastUnimplemented;
        const tag = unimpl ? ` [unimplemented: ${unimpl}]` : '';
        const state = `EIP=${hex(eip)} prev_eip=${hex(prevEip)} prev2_eip=${hex(prev2Eip)} ` +
          `ESP=${hex(esp)} EBP=${hex(ebp)} EAX=${hex(eax)} EBX=${hex(ebx)} ECX=${hex(ecx)} ` +
          `EDX=${hex(edx)} ESI=${hex(esi)} EDI=${hex(edi)} stack=[${stack.join(',')}] yield=${yr}`;
        console.error('WASM crash:', e, state, tag);
        self.logToUI('ERROR: ' + e.message + ' @ ' + state + tag);
        if (typeof self.onFatal === 'function') {
          try { self.onFatal({ error: e, state, tag }); }
          catch (reportError) { console.error('Unable to show crash report:', reportError); }
        }
        // Repaints, unlike before: a crash that left the option off held the
        // dead app's last frame on screen, which reads as a hang rather than
        // as the exit it is.
        self.stop();
        return;
      } finally {
        // Every yield reason returns early from inside the try, so closing
        // the step anywhere else would silently drop those slices — exactly
        // the ones worth seeing, since a DLL load or a net_wait is a step
        // that did something unusual with the main thread.
        if (perf) perf.stepEnd();
      }
      if (self.running) {
        self._scheduleStep(step, mainParked ? self._parkedSleepMs() : 0);
      }
    };
    const step = self._browserSnapshotOwner ? self._browserSnapshotOwner.wrapStep(performStep) : performStep;
    // Frozen at launch (a ?frozen tile, or the box checked before the app
    // started): park the very first slice instead of running it, so the guest
    // is at instruction zero until an agent steps it.
    if (self._frozen) self._scheduleStep(step, 0); else step();
  }
}

// These drivers write staging/loader storage directly as well as invoking
// guest exports. Cover the asynchronous owner, including its JS writes, rather
// than assuming an individual exported call spans an awaited loader callback.
for (const name of ['_loadWin16Dlls', '_stageWin16Module', 'loadDlls', 'handleComDllLoad',
  'handleLoadLibrary', 'handleCooperativeThreadLoadLibraries']) {
  const original = WineAssembly.prototype[name];
  WineAssembly.prototype[name] = function (...args) {
    this._d3dimHostWritesInFlight = (this._d3dimHostWritesInFlight || 0) + 1;
    const epoch = this._d3dimWriterObservation;
    const finish = () => { this._d3dimHostWritesInFlight--; };
    try {
      const result = epoch ? RenderWorker.observeHostWrite(epoch, original, this, args) : original.apply(this, args);
      if (result && typeof result.then === 'function') return result.finally(finish);
      finish(); return result;
    } catch (error) { finish(); throw error; }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseShellLaunchCommand, resolveShellLaunchPath, createWinExecReadiness, createBrowserNativeInput };
}
