// Records the animated GIFs the "How to try this sample" overlay shows
// (public/intro/<page>.gif, see src/samples/sampleIntro.ts).
//
//   node scripts/record-intro-gifs.mjs                 # every page
//   node scripts/record-intro-gifs.mjs map,circle      # some pages
//   BASE=http://localhost:4003 node scripts/record-intro-gifs.mjs
//
// Each page is opened on MapLibre (no API key), the overlay is dismissed, and a
// scripted interaction is played while Playwright records video. The clip is
// cropped to the map stage and converted to a GIF with ffmpeg (must be on PATH).
//
// Markers are drawn on the map canvas, not in the DOM, so scenario coordinates
// are pixels inside the map stage at a 1280x900 viewport. They depend on each
// sample's initial camera: if one changes, re-check the GIF.
//
// A cursor dot is injected into the page so the viewer can see where the tap
// or drag happens; Playwright's synthetic mouse has no visible pointer.

import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const BASE = process.env.BASE ?? 'https://demo-react.mapconductor.com';
const OUT = resolve(dirname(new URL(import.meta.url).pathname), '../public/intro');
const VIEWPORT = { width: 1280, height: 900 };
const GIF_WIDTH = 480;
const FPS = 10;

// Stage-relative helpers. Each step is [verb, ...args].
const tap = (x, y) => ['tap', x, y];
const drag = (x1, y1, x2, y2, ms = 900) => ['drag', x1, y1, x2, y2, ms];
const zoom = (x, y, ticks) => ['zoom', x, y, ticks];
const wait = ms => ['wait', ms];
const button = name => ['button', name];
const select = (index, value) => ['select', index, value];
const slide = (index, from, to) => ['slide', index, from, to];

const SCENARIOS = {
  map: { steps: [tap(599, 328), wait(1800), tap(427, 290), wait(1800)] },
  'map-design': {
    steps: [select(0, 'MapTilerTonerEn'), wait(2200), select(0, 'DemoTiles'), wait(2200), select(0, 'OsmBrightJa'), wait(2000)],
  },
  'fly-to': { steps: [button('Tokyo'), wait(4500), button('London'), wait(4500)] },
  tilt: { steps: [slide(0, 0.5, 0.95), wait(1200), slide(0, 0.95, 0.5), wait(1000)] },
  'visible-region': { steps: [drag(760, 300, 620, 230), wait(900), zoom(700, 280, 3), wait(1500)] },
  'projected-coordinates': { steps: [tap(700, 250), wait(1500), tap(560, 430), wait(1500)] },
  'camera-sync': { steps: [drag(300, 300, 170, 360, 1400), wait(1200), drag(200, 330, 330, 250, 1400), wait(1200)] },
  marker: { steps: [tap(610, 110), wait(1500), tap(494, 248), wait(1500)] },
  'marker-animation': { steps: [tap(521, 272), wait(2000), tap(464, 218), wait(2000)] },
  'post-office': { steps: [zoom(500, 260, 6), wait(1500), tap(500, 255), wait(2200)] },
  'post-office-cluster': { steps: [tap(445, 277), wait(3000)] },
  // A dropped marker's tip lands on the pointer, so grab it again ~28 px higher.
  circle: { steps: [drag(761, 290, 640, 300, 1200), wait(800), drag(640, 272, 820, 330, 1200), wait(1000)] },
  polyline: { steps: [drag(447, 118, 360, 60, 1100), wait(700), drag(564, 343, 660, 420, 1100), wait(1000)] },
  'polyline-click': { steps: [tap(700, 250), wait(1500), tap(850, 190), wait(1500)] },
  polygon: { steps: [drag(647, 280, 760, 300, 1100), wait(700), drag(384, 210, 320, 170, 1100), wait(1000)] },
  'polygon-click': { steps: [tap(450, 280), wait(1600), tap(760, 300), wait(1600)] },
  'polygon-geodesic': { prep: [zoom(432, 260, 4), wait(2500)], steps: [zoom(432, 260, -4), wait(2500)] },
  'polygon-hole': { steps: [drag(629, 275, 730, 330, 1100), wait(700), drag(494, 245, 470, 180, 1100), wait(1000)] },
  rectangle: { steps: [drag(551, 182, 640, 130, 1100), wait(800), tap(650, 322), wait(1000), tap(690, 360), wait(1200)] },
  'ground-image': { steps: [drag(649, 98, 760, 60, 1200), wait(1500)] },
  'raster-layer': { steps: [slide(0, 0.75, 0.1), wait(900), slide(0, 0.1, 1), wait(1200)] },
  // These open with the bubble showing; a map tap closes it before recording.
  'info-bubble-simple': { prep: [tap(800, 450), wait(800)], steps: [tap(494, 245), wait(2000)] },
  'info-bubble-styled': { steps: [tap(494, 252), wait(1000), tap(494, 252), wait(1000), button('Fill #3b82f6'), wait(1500)] },
  'info-bubble-multiple': {
    prep: [tap(800, 450), wait(800)],
    steps: [tap(494, 247), wait(700), tap(680, 80), wait(700), tap(183, 525), wait(1800)],
  },
  'info-bubble-rich': { prep: [tap(800, 450), wait(800)], steps: [tap(445, 258), wait(2200)] },
  'geojson-basic': { steps: [drag(650, 200, 560, 240), wait(800), zoom(430, 300, 3), wait(1800)] },
  'geojson-layer': { steps: [tap(760, 212), wait(2000)] },
  'kml-layer': { steps: [tap(415, 330), wait(1600), tap(312, 202), wait(1600)] },
  'heatmap-layer': { steps: [zoom(490, 282, 4), wait(1800), zoom(490, 282, -4), wait(1800)] },
  'threejs-object': { steps: [drag(650, 300, 480, 250, 1400), wait(1000), zoom(480, 250, 3), wait(1800)] },
};

// Pages that the maplibre provider does not serve: maplibre-3d does.
const PROVIDER = { 'polyline-click': 'maplibre-3d', 'polygon-geodesic': 'maplibre-3d' };

function urlFor(page) {
  if (page === 'camera-sync') return `${BASE}/camera-sync/en/`;
  return `${BASE}/${PROVIDER[page] ?? 'maplibre'}/${page}/en/`;
}

const CURSOR_SCRIPT = () => {
  const install = () => {  // run after load: hydration must not drop it
    if (document.getElementById('__intro_cursor')) return;
    const dot = document.createElement('div');
    dot.id = '__intro_cursor';
    Object.assign(dot.style, {
      position: 'fixed', left: '-100px', top: '-100px', width: '30px', height: '30px',
      margin: '-15px 0 0 -15px', borderRadius: '50%', background: 'rgba(37,99,235,0.35)',
      border: '3px solid #fff', boxShadow: '0 0 0 1px rgba(15,23,42,0.5)',
      pointerEvents: 'none', zIndex: '2147483647', transition: 'transform 90ms, background 90ms',
    });
    document.body.appendChild(dot);
    const move = e => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; };
    addEventListener('pointermove', move, true);
    addEventListener('pointerdown', e => { move(e); dot.style.transform = 'scale(0.7)'; dot.style.background = 'rgba(37,99,235,0.75)'; }, true);
    addEventListener('pointerup', () => { dot.style.transform = ''; dot.style.background = 'rgba(37,99,235,0.35)'; }, true);
  };
  install();
};

// Time-based, not step-based: under software rendering each mouse.move can
// take far longer than 16 ms, and a fixed step count stretched a 1 s drag to
// several seconds of video.
async function glide(p, from, to, ms) {
  const t0 = Date.now();
  for (;;) {
    const t = Math.min(1, (Date.now() - t0) / ms);
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    await p.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    if (t === 1) return;
    await p.waitForTimeout(16);
  }
}

async function run(p, stage, steps, mouse) {
  const at = (x, y) => ({ x: stage.x + x, y: stage.y + y });
  const goTo = async (pt, ms = 500) => { await glide(p, mouse.pos, pt, ms); mouse.pos = pt; };
  for (const [verb, ...a] of steps) {
    if (verb === 'wait') await p.waitForTimeout(a[0]);
    else if (verb === 'tap') {
      await goTo(at(a[0], a[1]));
      await p.waitForTimeout(150);
      await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up();
    } else if (verb === 'drag') {
      await goTo(at(a[0], a[1]));
      await p.waitForTimeout(150);
      await p.mouse.down(); await p.waitForTimeout(150);
      await goTo(at(a[2], a[3]), a[4]);
      await p.waitForTimeout(150); await p.mouse.up();
    } else if (verb === 'zoom') {
      await goTo(at(a[0], a[1]));
      for (let i = 0; i < Math.abs(a[2]); i++) {
        await p.mouse.wheel(0, a[2] > 0 ? -240 : 240);
        await p.waitForTimeout(350);
      }
    } else if (verb === 'button') {
      const b = await p.getByRole('button', { name: a[0], exact: true }).first().boundingBox();
      await goTo({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
      await p.waitForTimeout(150);
      await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up();
    } else if (verb === 'select') {
      const s = p.locator('main select').nth(a[0]);
      const b = await s.boundingBox();
      await goTo({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
      await p.waitForTimeout(200);
      await s.selectOption({ label: a[1] });
    } else if (verb === 'slide') {
      const b = await p.locator('main input[type=range]').nth(a[0]).boundingBox();
      // Range thumbs are inset by half their width (~8px) at both ends.
      const x = f => b.x + 8 + (b.width - 16) * f;
      const y = b.y + b.height / 2;
      await goTo({ x: x(a[1]), y });
      await p.waitForTimeout(150);
      await p.mouse.down();
      await goTo({ x: x(a[2]), y }, 1100);
      await p.mouse.up();
    } else throw new Error(`unknown step ${verb}`);
  }
}

async function record(browser, page, work) {
  const { prep = [], steps } = SCENARIOS[page];
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    recordVideo: { dir: work, size: VIEWPORT },
  });
  const p = await ctx.newPage();
  await p.goto(urlFor(page), { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(8000);
  await p.click('.sample-intro-close', { timeout: 5000 }).catch(() => {});
  await p.evaluate(CURSOR_SCRIPT);
  const stageBox = await p.locator('.sample-intro-overlay').count()
    ? null
    : await p.evaluate(() => {
      const c = [...document.querySelectorAll('canvas')].map(e => e.getBoundingClientRect())
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
      return { x: Math.round(c.x), y: Math.round(c.y) };
    });
  // Every sample page puts its stage at the same place; camera-sync's largest
  // canvas is one of two maps, so use the common origin rather than measuring.
  const stage = page === 'camera-sync' || !stageBox ? { x: 276, y: 175 } : stageBox;
  const mouse = { pos: { x: stage.x + 494, y: stage.y + 279 } };
  await p.mouse.move(mouse.pos.x, mouse.pos.y);
  await run(p, stage, prep, mouse);
  await p.waitForTimeout(600);
  // Wall-clock offsets drift from the video timeline by most of a second, so
  // mark the recorded span in the video itself: a magenta square in the
  // viewport corner, outside the cropped stage.
  await p.evaluate(() => {
    const m = document.createElement('div');
    m.id = '__intro_sync';
    Object.assign(m.style, { position: 'fixed', left: '0', top: '0', width: '12px', height: '12px', background: '#ff00ff', zIndex: '2147483647' });
    document.body.appendChild(m);
  });
  await run(p, stage, steps, mouse);
  await p.waitForTimeout(400);
  await p.evaluate(() => document.getElementById('__intro_sync').remove());
  await p.waitForTimeout(300);
  const video = p.video();
  await ctx.close();
  const webm = await video.path();

  const probe = execFileSync('ffmpeg', [
    '-loglevel', 'error', '-i', webm, '-vf', `fps=${FPS},crop=4:4:4:4,scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
  ], { maxBuffer: 1 << 24 });
  const marked = [];
  for (let i = 0; i < probe.length / 3; i++) {
    const [r, g, b] = probe.subarray(i * 3, i * 3 + 3);
    if (r > 200 && g < 80 && b > 200) marked.push(i);
  }
  if (!marked.length) throw new Error(`${page}: sync marker not found in video`);
  const [first, last] = [marked[0], marked[marked.length - 1] + 1];
  const crop = `crop=988:558:${stage.x}:${stage.y}`;
  const scale = `scale=${GIF_WIDTH}:-1:flags=lanczos`;
  const gif = join(work, `${page}.gif`);
  execFileSync('ffmpeg', [
    '-loglevel', 'error', '-y', '-i', webm,
    '-filter_complex',
    `[0:v]fps=${FPS},trim=start_frame=${first}:end_frame=${last},setpts=PTS-STARTPTS,${crop},${scale},split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
    '-loop', '0', gif,
  ]);
  renameSync(gif, join(OUT, `${page}.gif`));
  return statSync(join(OUT, `${page}.gif`)).size;
}

const pages = process.argv[2] ? process.argv[2].split(',') : Object.keys(SCENARIOS);
for (const page of pages) if (!SCENARIOS[page]) throw new Error(`no scenario for ${page}`);
mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'intro-gifs-'));
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=metal'] });
for (const page of pages) {
  const size = await record(browser, page, work);
  console.log(`${page.padEnd(24)} ${(size / 1024).toFixed(0)} KB`);
}
await browser.close();
