# Worker sync-RPC census, Threads mode (2026-12-15)

In Threads mode every guest thread runs in a Worker, and every synchronous
host import is a `postMessage` plus an `Atomics.wait` until the page answers
(lib/guest-rpc.js `brokerCall`). This note counts those blocking calls per
second, per thread and per import, during gameplay (or the attract/menu scene
named below) for the Threads-mode desktop corpus. It then removes the top
ones that the Worker can answer exactly.

Evidence: `scratch/runs/20261215T0430Z-rpc-census/` (`web/*.txt` raw runs,
`exact/` headless exactness, `result.json`).

## Method

- Box Chrome (Boat, 4 vCPU, puppeteer Chrome 152 headless, software GL):
  `tools/profile-web-frames.js --threads --query='?debug&perf&rpc-census'`,
  `--warmup` of 8-90 s, then a 30 s sample.
  `tools/page-probes/read-rpc-waits.js` runs as both `--sample-eval` and
  `--report-eval`, and `tools/rpc-waits-report.js` differences the two
  readings. The per-import table is Worker-side (`stats.byName`, on under
  `?rpc-census`), so its milliseconds are what the call cost the guest
  thread, including the page being busy. `get_window_info` and
  `di_keyboard_buffer` are split by selector (`get_window_info/4`).
- Arms on the same box and the same commit (2af9abb26; wasm identical for the
  JS-only arms): `base` (control), `fix` (JS changes), `fix2` (JS + the WAT
  change below).
- **Counts are load-immune. Wait ms is not**: the box was also building and
  running other arms, so read wait as a rough guide, and only between arms.
- Routes: Retrobattle and Spelunky are in gameplay (the gm-perf key route);
  Cave Story and Elasto Mania are in gameplay with held arrows. Icy Tower is
  in its menu/game loop, LF2 at the title, UT and Deus Ex in their attract
  demos, Heroes III and Diablo at the main menu, and Claw in its intro.
- Not measured: `caesar3_demo` (the box's case-sensitive filesystem 404s
  `Wavs/PANEL1.wav`, and the game stops at "Download problem"; a Linux
  asset-case issue, not Threads). `starcraft_shareware` runs with
  `threads: false`.

## Census (base arm, blocking calls/s and Worker wait ms/s)

| App | Thread | Sync/s | Wait ms/s | Top imports (calls/s, ms/s) |
|---|---|---|---|---|
| retrobattle_gm5 | main | 330 | 121 | reg_open_key 243/98.9, get_window_info/4 41/11.5, get_window_rect 21/2.7 |
| spelunky_classic | main | 254 | 99 | get_window_info/4 153/51.8, get_screen_size 42/21.6, get_window_rect 41/10.6, reg_open_key 6.7/6.3 |
| cave_story | main | 105 | 74 | get_window_info/4 47/46.5, get_window_rect 55/25.9 |
| cave_story | T1 sound | 94 | 75 | voice_set_volume_db 39/28.4, voice_play_ring 13.5/14.4, voice_set_freq 12.8/9.1, voice_set_pan 9.8/7.0, voice_is_playing 7.6/7.2 |
| icy_tower | main | 170 | 145 | get_window_rect 40/56.2, voice_set_volume_db 32/39.9, voice_set_pan 32/17.4, foreground_window 32/16.2, voice_set_freq 32/14.0 |
| icy_tower | T2 | 92 | 92 | wait_single 92/92 (a real timed wait) |
| ut348_demo | main | 168 | 89 | get_window_info/4 112/62.5, wall_clock 56/27.0 |
| deus_ex_demo | main | 190 | 56 | wall_clock 95/41.0, get_window_info/4 95/15.5 |
| diablo_shareware (menu) | main | 1382 | 42 | get_window_rect 637/16.3, get_window_info 454/17.7, get_window_related 182/3.6, invalidate 91/3.4 |
| elasto_mania_sw | main | 535 | 38 | di_keyboard_buffer/14 482/14.6, di_keyboard_buffer/11 60/6.7 |
| captain_claw_demo | T1 | 229 | 28 | suspend_thread 76/14.9, resume_thread 76/8.3, wait_single 76/5.2 |
| heroes3_demo (menu) | main / T1 | 103 / 227 | 10 / 12 | fs_read 35, get_window_rect 36, get_window_info/3 30; T1 suspend/resume/wait 76 each |
| little_fighter_2 (title) | main | 48 | 7 | get_window_rect 48/6.7 |

Ranked by count × cost over the corpus, the removable ones were
`get_window_info/4` (six apps), `reg_open_key` (GM5) and the DirectSound
volume/pan setters (Cave Story, Icy Tower).

## Removed

1. **`get_window_info/4` (from `$window_handle_valid`)**. This was an eager-call
   bug: `(i32.or (table hit) (call $host_get_window_info hwnd 4))` evaluates
   the host call even when the window is in the local USER table, so every
   GetClientRect, GetWindowRect, IsWindow, BringWindowToTop or
   DrawAnimatedRects on a local window asked the renderer. Under Threads
   each of those is a page round trip (`tools/wat-eager-call-census.js`
   listed the site). The fix asks only when NULL, the desktop and the table
   all miss. Prop 4 is a pure lookup returning 0/1, so the answer is
   identical. Headless (cooperative, 1500 batches): Spelunky base and fix2
   give the same blocks, API counts (325 IsIconic, 261 GetClientRect) and
   PNG md5.
2. **`reg_open_key` of a missing key under a predefined root**. This is
   `$locale_read_override` reopening `HKCU\Control Panel\International` on
   every LOCALE_SDECIMAL/STHOUSAND query. A miss is answered in the Worker
   until `SLOT.REG_GEN` moves. lib/storage.js bumps that word on every
   registry/INI store write: set, remove, import, clear, DirectX policy,
   snapshot restore, and storage events from other tabs. It does so before
   the write returns, from any thread, process or the page. Found keys,
   non-root handles and runs with registry tracing always ask. A snapshot
   restore and every publish() re-assert the word. Unit test:
   test/test-worker-reg-open-key-cache.js.
3. **`voice_set_volume_db`, `voice_set_volume_linear` and `voice_set_pan`
   are fire-and-forget** (`ASYNC_SAFE`). They take values only, return
   nothing, and VoiceManager.setGain/setPan read neither guest memory nor
   the guest clock. Any later blocking call from the thread flushes the
   batch first, so the page applies them in the same order relative to
   everything the guest can observe. `voice_set_freq` stays blocking,
   because it re-bases the guest-clock play cursor when it runs. Unit test:
   test/test-worker-voice-level-async.js.

## After (same box, base → fix/fix2, one 30 s sample each)

| App | Thread | Sync/s | Wait ms/s | Note |
|---|---|---|---|---|
| retrobattle_gm5 | main | 330 → 78 | 121 → 10 | reg_open_key 243 → 0, get_window_info/4 41/57 → 0; presents 20.0 → 28.4/s |
| spelunky_classic | main | 254 → 157 | 99 → 26 | get_window_info/4 153 → 0; presents 38 → 46/s |
| cave_story | main | 105 → 57 | 74 → 3 | get_window_info/4 → 0 |
| cave_story | T1 | 94 → 47 | 75 → 3 | volume/pan → batch |
| icy_tower | main | 170 → 155 | 145 → 15 | volume/pan → batch (64/s); fix runs saw more frames, so the remaining calls rose per second |
| ut348_demo | main | 168 → 70 | 89 → 24 | get_window_info/4 112-150 → 0; wall_clock left |
| deus_ex_demo | main | 190 → 78 | 56 → 48 | get_window_info/4 95-103 → 0; wall_clock left |
| diablo_shareware (menu) | main | 1382 → 765 | 42 → 26 | get_window_info 454 → 0 |

Sync/s compares counts over different numbers of frames when a fix raises
the frame rate (Retrobattle, Spelunky); per frame, the reduction is larger.

## What remains and why

- **`get_window_rect`** (every app, 21-637/s; Diablo's menu 474/s) and
  **`get_screen_size`** (Spelunky 29/s). These are already cached in the
  Worker, but under `SLOT.GEN`, which the page bumps on every publish (input
  and the 4 ms clock tick), and any other blocking call clears that cache.
  Making them exact over a longer span needs a page-side geometry generation
  bumped by every renderer window move/size/re-parent and display-mode
  change. Those mutations are spread over the renderer, the WAT of other
  instances and user drags, so the generation is not a one-hook change. This
  is the largest item left.
- **`wall_clock`** (Deus Ex 78-103/s ~45 ms/s, UT 56-75/s ~20-27 ms/s): one
  GetSystemTimeAsFileTime-style read per frame. The page answers from
  `ctx.calendarClock` (the SetLocalTime offset plus a host-overridable base),
  and none of that is published. A Worker answer would need the offset and
  the policy published, and the pub block has no free word (`SLOT.REG_GEN`
  took the last one, 63).
- **`di_keyboard_buffer/14`** (Elasto Mania 482/s, ~15 ms/s): GetDeviceState
  asks the renderer for each modifier's physical side. The answer depends on
  `_modifierOwners`, which can be absent (-1) or empty (0) with the same
  published key bitmap, so the Worker cannot derive it. Elasto runs at 60/s
  with the main Worker 75 ms/s busy, so this costs nothing visible.
- **`foreground_window`** and **`voice_set_freq`** (Icy Tower 50/s each, a
  few ms/s): page state with no publication, and the guest-clock cursor
  re-base above.
- **`suspend_thread`/`resume_thread`/`wait_single`** (Claw and Heroes III
  T1, 76/s each): a timer thread's real scheduling handshake, answered by the
  page's thread manager by design.
- **`wait_single`** on Icy Tower T2 and Retrobattle main: real blocking waits.
  Their wait time is the guest's timeout, not RPC overhead.
