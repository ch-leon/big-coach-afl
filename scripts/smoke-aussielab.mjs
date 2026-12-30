// Plays the Aussie rules lab in a real browser at four phone sizes and one held upright, and stops at the
// moments that break: a goal, a set shot, a pack, a swap on the magnet board, the siren and full time. Then
// it opens the page in a shut-in frame, as a chat app does. It fails if the page complains, if there is
// ever more or less than one ball, if the textures keep growing, if a man is drawn small, if two pieces of
// the HUD lie on each other or if any words are cut by their box. It also watches every set shot of three
// matches at every size, for anything lying on the man who has the kick. Three minutes or so; the pictures
// are for looking at.
//
//   npm run smoke:aussie                                builds the one-file page and opens that
//   npm run smoke:aussie -- --shots <folder>            ... and keeps the pictures there
//   npm run smoke:aussie -- --url http://localhost:5302/#aussielab
//   npm run smoke:aussie -- --only sizes                one part of it: sizes, frame or shots
//   CHROMIUM_PATH=/usr/bin/google-chrome                another browser
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const shots = option('--shots');
const wanted = (part) => (option('--only') ?? part) === part;
const root = fileURLToPath(new URL('..', import.meta.url));
let url = option('--url');
if (!url) {
  const built = spawnSync('npm', ['run', '-s', 'lab:page'], { cwd: root, stdio: 'inherit' });
  if (built.status !== 0) process.exit(1);
  url = pathToFileURL(join(root, 'dist-lab/index.html')).href;
}
if (shots) mkdirSync(shots, { recursive: true });

const SIZES = [{ width: 844, height: 390 }, { width: 844, height: 340 }, { width: 667, height: 375 }, { width: 852, height: 300 }, { width: 390, height: 780 }];
/** Where the set shots are watched: phones on their side in a browser and in a chat app, one with ears, one older, one upright. */
const SHOT_SIZES = [{ width: 844, height: 340 }, { width: 852, height: 345 }, { width: 844, height: 300 }, { width: 750, height: 319 }, { width: 667, height: 375 }, { width: 390, height: 780 }];
/** As much of him as may be under something, from when he has it until he kicks it. */
const COVERED = 0.15;
const problems = [];
const started = Date.now();

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
try {
  if (wanted('sizes')) {
    await visit(SIZES[0]);
    // Two at a time: more than that and a checking machine is testing itself.
    for (let i = 1; i < SIZES.length; i += 2) await Promise.all(SIZES.slice(i, i + 2).map(visit));
  }
  if (wanted('frame')) await framed();
  if (wanted('shots')) await Promise.all([1, 3, 45].map(setShots));
} finally {
  await browser.close();
}
console.log(`${problems.length ? 'FAILED' : 'Passed'} in ${Math.round((Date.now() - started) / 1000)} s`);
if (problems.length) {
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}

/** A phone, with the match open on it. */
async function phone(size, bad, at = url) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', (e) => bad(`threw ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') bad(`console: ${m.text().slice(0, 200)}`); });
  // The game draws at one canvas px to a CSS px for a software renderer, which is what a checking machine has. A phone does not say so.
  await page.addInitScript(() => {
    for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      const { getExtension } = G.prototype;
      G.prototype.getExtension = function (ext) { return ext === 'WEBGL_debug_renderer_info' ? null : getExtension.call(this, ext); };
    }
  });
  await page.goto(at);
  return { context, page };
}
/** The same page, opened on another moment. */
function linkTo(what) {
  return `${url.split('#')[0]}#aussielab?${what}`;
}

async function visit(size) {
  const name = `${size.width}x${size.height}`;
  const bad = (what) => problems.push(`${name}: ${what}`);
  const { context, page } = await phone(size, bad);
  const keep = async (as) => { if (shots) await page.screenshot({ path: join(shots, `${name}-${as}.png`) }); };

  await page.waitForTimeout(350);
  await keep('0-curtain');
  await page.waitForFunction(() => window.__aussielab?.scene, null, { timeout: 45_000 });
  if (size.height > size.width) await page.getByRole('button', { name: 'Watch it upright' }).click();
  await page.getByRole('button', { name: 'Bounce it' }).waitFor();
  await page.waitForTimeout(500);
  await check('first day');
  await keep('1-first-day');
  await page.getByRole('button', { name: 'Bounce it' }).click();
  // It plays by itself from here.
  await page.waitForTimeout(3500);
  // The first size is watched at the speed it is played; the others are after what fits.
  if (size !== SIZES[0]) await page.evaluate(() => window.__aussielab.ctrl.runner.setSpeed(4));
  const played = await page.evaluate(() => window.__aussielab.ctrl.tick);
  if (played < 20) bad(`the match had only got to tick ${played} after 3.5 s`);
  await check('play');
  await keep('2-play');

  // Each call is on as soon as it is pressed, with its price over it, and off again when it is pressed again.
  await page.evaluate(() => window.__aussielab.ctrl.runner.pause());
  for (const kind of ['long', 'slow', 'extra']) {
    await page.locator(`.ah-call[data-kind=${kind}]`).click();
    await page.waitForTimeout(250);
    if ((await page.evaluate(() => window.__aussielab.ctrl.calling())) !== kind) bad(`pressing ${kind} did not call it`);
    if ((await page.locator('.ah-call[aria-pressed=true]').count()) !== 1) bad(`${kind}: one call at a time`);
    await check(`call ${kind}`);
    await keep(`2-call-${kind}`);
  }
  await page.locator('.ah-call[data-kind=extra]').click();
  if (await page.evaluate(() => window.__aussielab.ctrl.calling())) bad('a second press did not drop the call');
  await page.evaluate(() => window.__aussielab.ctrl.runner.play());

  await moment('3-goal', { kind: 'goal' }, 30, 60);
  await moment('4-set-shot', { kind: 'set-shot' }, 0, 50);
  const drawn = () => page.evaluate(() => window.__aussielab.game.textures.getTextureKeys());
  const early = await drawn();
  await moment('5-pack', { men: 3 }, 6, 22);

  await page.locator('.ah-open').click();
  await page.waitForTimeout(500);
  await check('board');
  await page.locator('.ah-mag').nth(0).click();
  await page.waitForTimeout(350);
  await keep('6-board-picked');
  await page.locator('.ah-mag').nth(4).click();
  await page.waitForTimeout(500);
  await check('board, two picked');
  await keep('7-board-swap');
  await page.getByRole('button', { name: 'Send it out' }).click();
  if (!(await page.evaluate(() => window.__aussielab.ctrl.pending()))) bad('the swap was sent out and nothing is waiting');
  await moment('8-swap', { kind: 'swap' }, 0, 26);
  if (await page.evaluate(() => window.__aussielab.ctrl.pending())) bad('the swap never happened');

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.waitForTimeout(300);
  await check('menu');
  await keep('9-menu');
  await page.getByRole('button', { name: 'Back to it' }).click();
  await moment('10-siren', { kind: 'end' }, 30, 60);
  if (await page.locator('.ah-final').isVisible()) bad('the card is up before anybody has seen the siren');
  await moment('10-full-time', { over: true }, 30, 30);
  await page.locator('.ah-final').waitFor({ timeout: 10_000 }).catch(() => bad('no card at full time'));
  await page.waitForTimeout(400);
  await check('final card');
  await keep('11-final-card');

  const { textures, textureMB, frameMs, mostPainted } = await page.evaluate(() => window.__aussielab.stats());
  // The one name chip is made the first time a man is named and redrawn in place. Nothing else may be new.
  const grown = (await drawn()).filter((k) => k !== 'aussie-chip' && !early.includes(k));
  if (grown.length) bad(`textures made since the first set shot: ${grown.join(', ')}`);
  const { zoom, density } = await page.evaluate(() => window.__aussielab.scene.layout);
  if (zoom < 2) bad(`zoom ${zoom} at density ${density}`);
  console.log(`${name}: zoom ${zoom}, density ${density}, ${textures} textures (${textureMB.toFixed(1)} MB), ${frameMs.toFixed(1)} ms a frame here, at most ${mostPainted} men painted in one`);
  await context.close();

  /** On to the next one of these less a run-up, then play `ticks` of it and stop to look. */
  async function moment(as, want, runUp, ticks) {
    const found = await page.evaluate(([w, up]) => {
      const { ctrl } = window.__aussielab;
      ctrl.runner.pause();
      const is = (s) => (w.over ? s.finished : w.men ? s.contest?.kind === 'mark' && s.contest.men.length >= w.men : s.events.some((e) => e.kind === w.kind));
      const ok = ctrl.jump(is, up) || (ctrl.seek(0), ctrl.jump(is, up));
      ctrl.play();
      return ok && ctrl.tick;
    }, [want, runUp]);
    if (found === false) return bad(`no ${as} in the whole match`);
    await page.waitForFunction((t) => window.__aussielab.ctrl.tick >= t || window.__aussielab.ctrl.snap.finished, found + ticks, { timeout: 15_000 }).catch(() => bad(`${as}: stuck after tick ${found}`));
    if (!want.over) await page.evaluate(() => window.__aussielab.ctrl.runner.pause());
    await page.waitForTimeout(150);
    await check(as);
    await keep(as);
  }

  async function check(when) {
    for (const what of await page.evaluate(look)) bad(`${when}: ${what}`);
  }
}

/** Every set shot of one match, at every size: nothing may lie on the man who has it. And a link to a match that is over has nothing to press play on. */
async function setShots(seed) {
  const bad = (what) => problems.push(`seed ${seed}: ${what}`);
  const { context, page } = await phone(SHOT_SIZES[0], bad, linkTo(`seed=${seed}&tick=99999`));
  await page.waitForFunction(() => window.__aussielab?.scene, null, { timeout: 45_000 });
  await page.waitForTimeout(600);
  if (await page.locator('.al-play').isVisible()) bad('a play button over a match that is over');
  // Closed for the rest of it: what is wanted is the ground.
  await page.keyboard.press('Escape');
  let seen = 0;
  for (const size of SHOT_SIZES) {
    await page.setViewportSize(size);
    const upright = page.getByRole('button', { name: 'Watch it upright' });
    if (size.height > size.width) await upright.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(400);
    for (const { n, tick, share, by, looks } of await page.evaluate(watchShots)) {
      seen += looks;
      if (looks < 3) bad(`${size.width}x${size.height}: set shot ${n} was hardly seen`);
      if (share > COVERED) bad(`${size.width}x${size.height}: ${Math.round(share * 100)}% of the kicker under ${by} at tick ${tick}`);
    }
  }
  console.log(`seed ${seed}: the kicker looked at ${seen} times in his set shots`);
  await context.close();
}
/** Runs in the page: plays each set shot from the mark to the boot, and says how much of the kicker was ever under something. Not while the picture has gone to look at the goals: he is on his way off the glass and back. */
async function watchShots() {
  const { ctrl, scene } = window.__aussielab;
  const { runner } = ctrl;
  const frame = () => new Promise((next) => requestAnimationFrame(next));
  const out = [];
  runner.setSpeed(4);
  ctrl.seek(0);
  for (let n = 1; ctrl.jump((s) => s.events.some((e) => e.kind === 'set-shot'), 12); n++) {
    const worst = { n, tick: 0, share: 0, by: '', looks: 0 };
    let on = false;
    ctrl.play();
    for (let frames = 0; frames < 900; frames++) {
      await frame();
      const { shot, tick, finished } = ctrl.snap;
      if (finished || (on && !shot)) break;
      if (!shot || scene.showing < shot.start) continue;
      on = true;
      if (shot.leaves !== null && shot.leaves !== undefined && tick > shot.leaves) break;
      const at = scene.whereIs(shot.by);
      const since = scene.showing - shot.start;
      if (!at || (since > 18 && since < 50)) continue;
      const k = scene.layout.artPx;
      const him = { x0: at.x - 13 * k, x1: at.x + 13 * k, y0: at.y + 4 * k, y1: at.y + 41 * k };
      worst.looks++;
      for (const q of ['.ah-shot', '.ah-map', '.ah-open', '.ah-calls', '.ah-price', '.ah-banner', '.ah-receipt', '.al-dock', '.ah-ticker > *', '.ah-word']) for (const node of document.querySelectorAll(q)) {
        const r = node.getBoundingClientRect();
        const w = Math.min(him.x1, r.right) - Math.max(him.x0, r.left);
        const h = Math.min(him.y1, r.bottom) - Math.max(him.y0, r.top);
        if (w <= 0 || h <= 0) continue;
        const c = getComputedStyle(node);
        if (c.visibility === 'hidden' || Number(c.opacity) < 0.1) continue;
        const share = (w * h) / ((him.x1 - him.x0) * (him.y1 - him.y0));
        if (share > worst.share) Object.assign(worst, { share, tick, by: q });
      }
    }
    runner.pause();
    out.push(worst);
  }
  return out;
}

/** In a frame that may run scripts and nothing else: no storage, no clipboard, no focus of its own. */
async function framed() {
  const bad = (what) => problems.push(`in a frame: ${what}`);
  const page = await browser.newPage({ viewport: { width: 852, height: 345 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') bad(`console: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => bad(`threw ${e.message}`));
  const html = (body) => ({ contentType: 'text/html', body });
  const local = url.startsWith('file:');
  await page.route('http://frame.test/**', (r) => r.fulfill(html(r.request().url().endsWith('/page') ? readFileSync(fileURLToPath(url)) : `<link rel="icon" href="data:,"><body style="margin:0"><iframe sandbox="allow-scripts" src="${local ? '/page' : url}" style="border:0;width:852px;height:345px"></iframe>`)));
  await page.goto('http://frame.test/');
  // At one to one: a shut-in frame is a page of its own, and a pretend phone gives it the wrong size.
  const inside = page.frameLocator('iframe');
  await inside.getByRole('button', { name: 'Bounce it' }).click({ timeout: 45_000 });
  const frame = page.frames()[1];
  await frame.waitForFunction(() => window.__aussielab.ctrl.tick >= 20, null, { timeout: 15_000 }).catch(() => bad('the match is not going'));
  await inside.getByRole('button', { name: 'Menu' }).click();
  await inside.getByRole('button', { name: 'Share this moment' }).click();
  await page.waitForTimeout(500);
  for (const what of await frame.evaluate(look)) bad(`menu, sharing: ${what}`);
  if (!(await inside.locator('.al-hand input').evaluate((n) => { const r = n.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }))) bad('the code to copy is off the foot of the frame');
  if (shots) await page.screenshot({ path: join(shots, 'frame-share.png') });
  await page.close();
}

/** Runs in the page: what is wrong with what is on the glass now. */
function look() {
  const wrong = [];
  const balls = window.__aussielab.balls();
  if (balls !== 1) wrong.push(`${balls} balls`);
  const seen = (n) => {
    for (let p = n; p instanceof Element; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.1) return false;
    }
    return true;
  };
  const cards = document.querySelector('.ah-root')?.dataset.up || document.querySelector('.al-card, .al-menu:not([hidden])');
  // Fixed places; a name over a man and a score popping up go where the men do. A card has the glass to itself.
  const parts = cards ? [] : ['.ah-board', '.ah-ticker > *', '.ah-map', '.ah-banner', '.ah-receipt', '.ah-shot', '.ah-cards', '.ah-open', '.ah-calls', '.ah-price', '.ah-flag', '.al-dock'];
  const boxes = parts.flatMap((q) => [...document.querySelectorAll(q)].filter(seen).map((n) => ({ q, r: n.getBoundingClientRect() }))).filter((b) => b.r.width * b.r.height > 0);
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1 && h > 1) wrong.push(`${a.q} and ${b.q} overlap by ${Math.round(w)}x${Math.round(h)}`);
    }
    if (a.r.left < -1 || a.r.top < -1 || a.r.right > innerWidth + 1 || a.r.bottom > innerHeight + 1) wrong.push(`${a.q} runs off the glass`);
  });
  const small = new Set();
  for (const n of document.querySelectorAll('.ah-root *, .al-root *, .al-card *')) {
    if (![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) || !seen(n)) continue;
    // The words themselves, against every box round them that hides what sticks out.
    const words = document.createRange();
    words.selectNodeContents(n);
    const t = words.getBoundingClientRect();
    for (let p = n; p instanceof HTMLElement && t.width; p = p.parentElement) {
      const c = getComputedStyle(p);
      const b = p.getBoundingClientRect();
      const hides = (o) => o === 'hidden' || o === 'clip';
      if ((hides(c.overflowX) && (t.left < b.left - 2 || t.right > b.right + 2)) || (hides(c.overflowY) && (t.top < b.top - 3 || t.bottom > b.bottom + 3))) small.add(`"${n.textContent.trim().slice(0, 40)}" is cut by ${p.className || p.tagName}`);
      if (c.overflowY === 'auto' || c.overflowY === 'scroll') break;
    }
    const px = parseFloat(getComputedStyle(n).fontSize);
    if (px < 12) small.add(`"${n.textContent.trim().slice(0, 24)}" is ${px} px`);
  }
  for (const n of document.querySelectorAll('.ah-root button, .al-root button, .al-card button')) {
    const r = n.getBoundingClientRect();
    if (r.width && seen(n) && Math.min(r.width, r.height) < 43.5) small.add(`the button "${(n.getAttribute('aria-label') ?? n.textContent).slice(0, 24)}" is ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return [...wrong, ...small];
}
