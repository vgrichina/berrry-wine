#!/usr/bin/env node
// SkiFree registers its classes with CS_OWNDC (style 0x2023) and selects
// GetStockObject(OEM_FIXED_FONT) into a GetDC exactly once, during startup. It
// then paints the four stats labels through a *later* BeginPaint DC and never
// selects a font again. Only a private per-window DC keeps that selection
// alive; hand out a fresh DC each time and the labels come back in the default
// proportional face, where "Speed:" loses its descender and reads "Sneed:".
//
// The two faces are easy to tell apart in pixels: the ANAKRON Terminal strike
// is fixed-pitch with 7 rows of ink per line plus real descenders, while the
// proportional fallback is taller and puts each line's colon somewhere else.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { createCanvas, loadImage } = require('../lib/canvas-compat');

const ROOT = path.join(__dirname, '..');
const RUN = path.join(__dirname, 'run.js');
const EXE = path.join(__dirname, 'binaries', 'entertainment-pack', 'ski32.exe');
const PNG = path.join(os.tmpdir(), `wine-assembly-skifree-stats-${process.pid}.png`);

if (!fs.existsSync(EXE)) {
  console.log('SKIP  ski32.exe not found');
  process.exit(0);
}

// The stats panel is SkiFree's 140x52 SkiStatus child in the top-right of
// the main client area; the app draws its 1px border. Where that lands on
// the screen depends on the main window's frame metrics, so the panel is
// found from its border rather than assumed. Labels start at panel-local x=2
// and step 12px per line from y=4, which is the pitch the app assumes and the
// height our OEM_FIXED_FONT stock object reports.
const LABEL_DX0 = 2;
const LABEL_DX1 = 54;   // values are drawn from window-local x=50 rightwards
const LINE_DY = [4, 16, 28, 40];   // Time / Dist / Speed / Style
const LINE_H = 12;
let LABEL_X0, LABEL_X1, LINE_TOP, PANEL_BOTTOM;

const args = [
  RUN,
  `--exe=${EXE}`,
  '--no-close',
  '--screen=640x480',
  '--quiet-api',
  '--quiet-blocks',
  '--max-batches=4000',
  `--png=${PNG}`,
];

console.log('$', [process.execPath, ...args].join(' ').replace(ROOT, '.'));
const run = spawnSync(process.execPath, args, {
  cwd: ROOT,
  encoding: 'utf8',
  timeout: 300000,
  maxBuffer: 32 * 1024 * 1024,
});
const output = `${run.stdout || ''}${run.stderr || ''}`;

async function readPixels(png) {
  if (!fs.existsSync(png) || fs.statSync(png).size <= 1000) return null;
  const image = await loadImage(png);
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  return { width: image.width, height: image.height, data: ctx.getImageData(0, 0, image.width, image.height).data };
}

function isInk(frame, x, y) {
  const i = (y * frame.width + x) * 4;
  return frame.data[i] < 96 && frame.data[i + 1] < 96 && frame.data[i + 2] < 96;
}

// The panel's top border: the first long horizontal ink run in the right
// half of the upper screen; its bottom border is the next such run below.
function findPanel(frame) {
  const run = (y) => {
    let best = null;
    for (let x = frame.width >> 1, start = -1; x <= frame.width; x++) {
      if (x < frame.width && isInk(frame, x, y)) { if (start < 0) start = x; continue; }
      if (start >= 0 && x - start >= 100 && !best) best = { left: start, right: x };
      start = -1;
    }
    return best;
  };
  for (let y = 0; y < 160; y++) {
    const top = run(y);
    if (!top || !isInk(frame, top.left, y + 1)) continue;
    for (let b = y + 8; b < y + 120 && b < frame.height; b++) {
      const bottom = run(b);
      if (bottom && bottom.left === top.left) return { left: top.left, top: y, bottom: b };
    }
  }
  return null;
}

// Rows of the line band that carry any label ink, relative to the band top.
// The panel's bottom border is not label ink.
function inkRows(frame, top) {
  const rows = [];
  for (let dy = 0; dy < LINE_H && top + dy < PANEL_BOTTOM; dy++) {
    for (let x = LABEL_X0; x < LABEL_X1; x++) {
      if (isInk(frame, x, top + dy)) { rows.push(dy); break; }
    }
  }
  return rows;
}

// Rightmost label column with ink anywhere in the band — the colon.
function colonX(frame, top) {
  for (let x = LABEL_X1 - 1; x >= LABEL_X0; x--) {
    for (let dy = 0; dy < LINE_H && top + dy < PANEL_BOTTOM; dy++) {
      if (isInk(frame, x, top + dy)) return x;
    }
  }
  return -1;
}

(async () => {
  let frame = null;
  try {
    frame = await readPixels(PNG);
  } finally {
    try { fs.unlinkSync(PNG); } catch (_) {}
  }

  const checks = [{ name: 'CLI run exits cleanly', pass: run.status === 0 && !run.error }];
  const panel = frame && findPanel(frame);
  if (!frame) {
    checks.push({ name: 'stats screenshot is written', pass: false });
  } else if (!panel) {
    checks.push({ name: 'stats panel border is drawn', pass: false });
  } else {
    LABEL_X0 = panel.left + LABEL_DX0; LABEL_X1 = panel.left + LABEL_DX1;
    LINE_TOP = LINE_DY.map((dy) => panel.top + dy); PANEL_BOTTOM = panel.bottom;
    console.log(`stats panel at x=${panel.left} y=${panel.top}..${panel.bottom}`);
    const rows = LINE_TOP.map((top) => inkRows(frame, top));
    const colons = LINE_TOP.map((top) => colonX(frame, top));
    const [timeRows, , speedRows, styleRows] = rows;
    console.log(`ink rows per line: ${rows.map((r) => `[${r.join(',')}]`).join(' ')}`);
    console.log(`colon x per line: ${colons.join(', ')}`);

    checks.push(
      { name: 'all four stats labels are painted', pass: rows.every((r) => r.length > 0) },
      // "Time:" in the Terminal strike is the dot of its i on one row plus 7
      // rows of ink, and nothing below the baseline. The taller proportional
      // fallback that appears without CS_OWNDC covers 11 rows of the band.
      { name: 'label glyphs are the 8-row fixed strike', pass: timeRows.length === 8 },
      // "Speed:" and "Style:" are the same length, so a fixed-pitch face puts
      // their colons in the same column and a proportional one cannot.
      { name: 'equal-length labels align (fixed pitch)', pass: colons[2] > 0 && colons[2] === colons[3] },
      { name: 'shorter labels end one cell left', pass: colons[0] === colons[1] && colons[2] - colons[0] === 8 },
      // The whole visible symptom: the p of "Speed:" and the y of "Style:"
      // must reach below the baseline.
      { name: 'p of "Speed:" keeps its descender', pass: speedRows.includes(8) && speedRows.includes(9) },
      { name: 'y of "Style:" keeps its descender', pass: styleRows.includes(8) && styleRows.includes(9) },
    );
  }
  checks.push({ name: 'no runtime crash', pass: !/\*\*\* CRASH|UNIMPLEMENTED API:|LinkError/.test(output) });

  let failed = 0;
  for (const check of checks) {
    console.log(`${check.pass ? 'PASS  ' : 'FAIL  '}${check.name}`);
    if (!check.pass) failed++;
  }
  console.log(`${checks.length - failed}/${checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((error) => {
  console.error(error.stack || error);
  try { fs.unlinkSync(PNG); } catch (_) {}
  process.exit(1);
});
