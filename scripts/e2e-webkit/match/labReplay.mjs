// #1406: the real seed-1 passage in README, through the same lab and camera as a reviewer.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BASE, OUT_ROOT, log } from '../common.mjs';
import { checkPlayerArt } from './playerArt.mjs';

// Keep the one-on-one art reference on its recorded running, cover, gas (pre-rev-41 tank) and line (pre-rev-44, no goal-line hold; pre-rev-46, no short-line edge) rules.
const bookmark = tick => `#lab?${new URLSearchParams({
  seed: '1', home: 'rival-reapers', away: 'rival-wolves', tick: String(tick),
  knobs: 'runningLines.on:0,live.fullbackEarlyPull:0.6,gas.tankBase:0.5,gas.breakRefill:0,live.holdGoalLine:0,live.meetPassM:0,live.finishFromM:0,live.runOnOn:0,live.holeM:0,live.freeManPass:0,live.markedM:0,lastTackle.readOn:0,kickContest.chip.on:0,live.shortLineBust:0,dhCover.on:0,live.restartChaseOn:0,touch.autoGround:1',
})}`;

// In the page. Read the just-painted scene and its own snapshot together, before stepping again.
async function capture(count) {
  const { ctrl, game } = window.__lab;
  const scene = game.scene.getScene('Lab');
  const sprite = ({ x, y, depth, flipX, visible }) => ({ x, y, depth, flipX, visible });
  const paint = scene.contact.paint;
  let group;
  scene.contact.paint = function (state, layout, facing) {
    paint.call(this, state, layout, facing);
    group = layout && { tick: state.tick, facing, owner: layout.pose.owner,
      members: [layout.pose.carrier, ...layout.pose.defenders].map(body => body.player) };
  };
  const frames = [], views = [];
  try {
    for (let i = 0; i < count; i++) {
      if (i) ctrl.step();
      await new Promise(resolve => game.events.once('poststep', resolve));
      const { tick, phase, ball, contact, players } = ctrl.runner.cur;
      const actors = players.map(({ side, slot, who, x, y, headX, headY, pose }) => {
        const actor = scene.players[side][slot];
        const { action, facing, possession, frame } = actor.shown;
        // The bookmark uses the default 60 × 68 m pitch.
        const at = scene.fieldToWorld(x / 60 * 100, y / 68 * 100);
        return { side, slot, who, x, y, headX, headY, pose, feet: [Math.round(at.x), Math.round(at.y)],
          drawn: { ...sprite(actor.sprite), who: actor.shown.who, action, facing, possession, frame } };
      });
      const tackle = sprite(scene.contact.sprite), loose = sprite(scene.ball.sprite);
      frames.push({ tick, phase, actors, ball, contact, group, tackle, loose,
        playback: { playing: ctrl.runner.playing, tick: ctrl.runner.tick, alpha: ctrl.runner.alpha } });
      // Camera easing depends on frame rate. Record what is in shot separately from repeatable world positions.
      const inView = s => s.visible && scene.cameras.main.worldView.contains(s.x, s.y);
      const visible = actors.filter(p => inView(p.drawn));
      const playersInShot = [...visible, ...(inView(tackle) ? group.members : [])].map(p => p.who);
      views.push({ tick, playersInShot, ballInShot: inView(loose) || inView(tackle) || visible.some(p => p.drawn.possession) });
    }
  } finally { scene.contact.paint = paint; }
  return { frames, views };
}

const ref = ({ side, slot, who }) => ({ side, slot, who });
function checkFrame({ tick, actors, ball, contact, group, tackle, loose }) {
  const held = ball.holder && actors.find(p => p.side === ball.holder.side && p.slot === ball.holder.slot);
  // The contact record lasts into play-the-ball, when both individual sprites must already be back.
  const shared = !!contact && held?.pose !== 'ptb';
  const members = shared ? [contact.carrier, ...contact.defenders] : [];
  assert.equal(tackle.visible, shared, `t${tick} tackle layer`);
  assert.deepEqual(group?.members ?? [], members, `t${tick} painted participants`);
  assert.deepEqual(actors.filter(p => !p.drawn.visible).map(ref), members, `t${tick} hidden actors`);
  if (shared) {
    assert.equal(group.tick, tick);
    assert.deepEqual([tackle.x, tackle.y], held.feet, `t${tick} wrap follows the carrier`);
  }
  assert.equal(actors.length, 18);
  for (const p of actors) {
    const d = p.drawn;
    assert.equal(d.who, p.who, `t${tick} ${p.side}/${p.slot}`);
    if (d.visible) assert.deepEqual([d.x, d.y], p.feet, `t${tick} ${p.who} placement`);
  }
  const owners = actors.filter(p => p.drawn.visible && p.drawn.possession).map(ref);
  if (tackle.visible) owners.push(group.owner);
  if (loose.visible) owners.push(null);
  assert.deepEqual(owners, [held ? ref(held) : null], `t${tick} one ball, in the right hands or in flight`);
  assert.equal(loose.visible, !!ball.flight, `t${tick} flight`);
  return held ? `${held.who} ${held.drawn.action}` : `${ball.flight.via} to ${ball.flight.receiver.who}`;
}

/** The collapsed controls should leave room around the carrier on a short phone (#2047). */
async function checkPhoneTools(page, out) {
  // The panel can be built while the phone is still upright behind the rotate prompt.
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('about:blank');
  await page.goto(new URL('?artTrial=88#lab?seed=1&tick=268', BASE).href);
  await page.locator('.nrl-lab').waitFor({ state: 'attached' });
  await page.setViewportSize({ width: 667, height: 375 });
  await page.waitForFunction(() => window.__lab?.ctrl.tick === 268);
  const tools = page.getByRole('button', { name: 'Lab tools' });
  const scrub = page.getByTitle('Scrub');
  const play = page.getByRole('button', { name: '▶', exact: true });
  const check = async () => {
    assert.equal(await tools.getAttribute('aria-expanded'), 'false');
    const box = await page.locator('.nrl-lab').boundingBox();
    assert.ok(box.x + box.width <= page.viewportSize().width / 2 - 24, 'leave the carrier clear of the tools');
    for (const button of [tools, play]) {
      const b = await button.boundingBox();
      assert.ok(b.width >= 44 && b.height >= 44, 'full-size phone target');
    }
    assert.ok(await scrub.isVisible());
  };
  await check();
  await page.screenshot({ path: join(out, 'small-phone.png') });
  await tools.click();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.setViewportSize({ width: 667, height: 375 });
  assert.equal(await tools.getAttribute('aria-expanded'), 'true');
  assert.ok(await page.locator('.nrl-lab-code').isVisible());
  assert.match(await page.locator('.nrl-lab-stats').textContent(), /0:13/);
  await tools.click();
  await check();
  await play.click();
  await page.waitForFunction(() => window.__lab.ctrl.tick > 268);
  await page.getByRole('button', { name: '❚❚', exact: true }).click();
  assert.equal(await page.evaluate(() => window.__lab.ctrl.runner.playing), false);
}

/** Check the loose ball and the actual call, not just a centred runner (#2088). */
async function checkPhoneSpill(page, out, viewport, { inset = 0, speed = 1, hz = 60 } = {}) {
  await page.setViewportSize(viewport);
  await page.goto('about:blank');
  await page.goto(new URL('?artTrial=88#lab?seed=1&tick=7972', BASE).href);
  await page.waitForFunction(() => window.__lab?.ctrl.tick === 7972);
  const spill = await page.evaluate(async ({ inset, speed, hz }) => {
    await document.fonts.ready;
    if (inset) {
      // WebKit's test viewport has no physical notch. Supply the inset to
      // both the panel position and its available-width calculation.
      const style = document.getElementById('nrl-lab-styles');
      style.textContent = style.textContent.replaceAll(/env\(safe-area-inset-left,\s*0px\)/g, inset + 'px');
    }
    const { game, ctrl } = window.__lab;
    const scene = game.scene.getScene('Lab'), cam = scene.cameras.main;
    const tools = document.querySelector('.nrl-lab');
    const canvas = game.canvas.getBoundingClientRect();
    game.loop.sleep();
    let now = game.loop.time;
    const step = () => game.step(now += 1000 / hz, 1000 / hz);
    // Settle the camera while paused, then follow the last knock-on to the whistle.
    for (let i = 0; i < 36; i++) step();
    ctrl.setSpeed(speed);
    ctrl.play();
    let balls = 0, calls = 0;
    const hidden = [];
    for (let i = 0; i < 120 && ctrl.tick < 7992; i++) {
      step();
      const panel = tools.getBoundingClientRect();
      const edge = cam.getWorldPoint((panel.right - canvas.left) * game.canvas.width / canvas.width,
        (panel.bottom - canvas.top) * game.canvas.height / canvas.height);
      for (const item of [scene.ball.sprite, ...scene.popups.pool]) {
        if (!item.visible || item.alpha <= 0) continue;
        if (item === scene.ball.sprite) balls++;
        else if (item.text.includes('KNOCK-ON!')) calls++;
        else continue;
        const bounds = item.getBounds();
        if (bounds.left < edge.x && bounds.top < edge.y) hidden.push([ctrl.tick, item.text || 'ball']);
      }
    }
    const buttons = [...tools.querySelectorAll('button')].filter(b => b.getClientRects().length);
    return { balls, calls, hidden, tick: ctrl.tick, left: tools.getBoundingClientRect().left,
      targets: buttons.map(b => Math.min(b.offsetWidth, b.offsetHeight)) };
  }, { inset, speed, hz });
  await page.screenshot({ path: join(out, 'phone-whistle-' + viewport.width + '.png') });
  assert.equal(spill.tick, 7992);
  assert.ok(spill.left >= inset);
  assert.ok(spill.balls && spill.calls, 'saw the loose ball and knock-on');
  assert.deepEqual(spill.hidden, [], 'the tools must leave both the ball and the call clear');
  assert.equal(spill.targets.length, 9);
  assert.ok(spill.targets.every(size => size >= 44), 'all nine compact controls have a full phone target');
}

/** The kicker can walk further from the posts than fits on a short phone (#2093). */
async function checkCornerConversion(page, out, seed, tick, until) {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('about:blank');
  await page.goto(new URL(`?artTrial=88#lab?seed=${seed}&tick=${tick}`, BASE).href);
  await page.waitForFunction(start => window.__lab?.ctrl.tick === start &&
    window.__lab.game.scene.getScene('Lab')?.view?.drawing?.renderReason === 'trial', tick);
  const shot = await page.evaluate(async stop => {
    await document.fonts.ready;
    // Leave space for the notch on both sides and the home indicator below.
    const style = document.getElementById('nrl-lab-styles');
    style.textContent = style.textContent.replaceAll(/env\(safe-area-inset-left,\s*0px\)/g, '44px');
    document.documentElement.style.setProperty('--nrl-safe-l', '44px');
    document.documentElement.style.setProperty('--nrl-safe-r', '44px');
    document.documentElement.style.setProperty('--nrl-safe-b', '21px');
    const { game, ctrl } = window.__lab;
    const scene = game.scene.getScene('Lab'), cam = scene.cameras.main;
    const tools = document.querySelector('.nrl-lab');
    const canvas = game.canvas.getBoundingClientRect();
    game.loop.sleep();
    let now = game.loop.time;
    let approach = false, strike = false, flight = false, decision = false, call = false;
    const hidden = [];
    ctrl.setSpeed(4);
    ctrl.play();
    for (let i = 0; i < 90 && ctrl.tick < stop; i++) {
      game.step(now += 1000 / 30, 1000 / 30);
      const { conversion, ball, players } = ctrl.runner.cur;
      if (!conversion) continue;
      const panel = tools.getBoundingClientRect();
      const start = cam.getWorldPoint((panel.right - canvas.left) * game.canvas.width / canvas.width, 0);
      const end = cam.getWorldPoint((canvas.width - 44) * game.canvas.width / canvas.width,
        (canvas.height - 21) * game.canvas.height / canvas.height);
      const clear = p => p.x >= start.x && p.y >= start.y && p.x <= end.x && p.y <= end.y;
      const visible = sprite => {
        const bounds = sprite.getBounds();
        return sprite.visible && clear(bounds) && clear({ x: bounds.right, y: bounds.bottom });
      };
      if (conversion.decision) {
        if (ctrl.tick <= conversion.decision.tick) continue;
        decision = true;
        const focus = scene.officials.conversionFocus;
        if (!focus?.length || !focus.every(clear) || !scene.officials.judgeImages.every(visible)) {
          hidden.push([ctrl.tick, 'posts or judges']);
        }
        const corner = cam.getWorldPoint(44 * game.canvas.width / canvas.width, panel.bottom * game.canvas.height / canvas.height);
        for (const text of scene.popups.pool) {
          if (!text.visible || text.alpha <= 0) continue;
          call = true;
          const b = text.getBounds();
          if (b.left < corner.x || b.top < start.y || b.right > end.x || b.bottom > end.y ||
              (b.left < start.x && b.top < corner.y)) hidden.push([ctrl.tick, text.text]);
        }
      } else if (ball.holder) {
        approach = true;
        if (!visible(scene.players[ball.holder.side][ball.holder.slot].sprite)) hidden.push([ctrl.tick, 'kicker']);
      } else {
        flight = true;
        if (!visible(scene.ball.sprite)) hidden.push([ctrl.tick, 'ball']);
        const boot = players.find(p => p.goalKick && p.kick);
        if (boot) {
          strike = true;
          if (!visible(scene.players[boot.side][boot.slot].sprite)) hidden.push([ctrl.tick, 'strike']);
        }
      }
    }
    return { approach, strike, flight, decision, call, hidden };
  }, until);
  await page.screenshot({ path: join(out, `corner-conversion-${tick}.png`) });
  assert.deepEqual(shot, { approach: true, strike: true, flight: true, decision: true, call: true, hidden: [] });
}

/** At ×4 a 30 Hz screen can skip the very tick the sides change ends (#2088). */
async function checkPhoneRestart(page, out) {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('about:blank');
  await page.goto(new URL('?artTrial=88#lab?seed=1&tick=3945&wx=rain', BASE).href);
  await page.waitForFunction(() => window.__lab?.ctrl.tick === 3945 &&
    window.__lab.game.scene.getScene('Lab')?.view?.drawing?.renderReason === 'trial');
  const restart = await page.evaluate(async () => {
    await document.fonts.ready;
    const { game, ctrl } = window.__lab;
    const scene = game.scene.getScene('Lab'), cam = scene.cameras.main;
    const drawing = scene.view.drawing;
    const tools = document.querySelector('.nrl-lab');
    const canvas = game.canvas.getBoundingClientRect();
    game.loop.sleep();
    let now = game.loop.time, ball;
    const step = () => game.step(now += 1000 / 30, 1000 / 30);
    for (let i = 0; i < 36; i++) step();
    // The trial protects the actual ball in his hands as the kicker fades in.
    const protect = drawing.tiles.protect;
    drawing.tiles.protect = function (slot, sprite, point, clear) {
      ball = point;
      return protect.call(this, slot, sprite, point, clear);
    };
    const seen = [], hidden = [];
    ctrl.setSpeed(4);
    ctrl.play();
    for (let i = 0; i < 12 && ctrl.tick < 3960; i++) {
      ball = null;
      step();
      const holder = drawing.order.find(r => r.picture?.possession)?.actor.sprite;
      if (ctrl.runner.cur.phase.kind !== 'restart' || !holder?.visible || !holder.alpha) continue;
      const panel = tools.getBoundingClientRect();
      const edge = cam.getWorldPoint((panel.right + 5 - canvas.left) * game.canvas.width / canvas.width,
        (panel.bottom + 5 - canvas.top) * game.canvas.height / canvas.height);
      seen.push(ctrl.tick);
      if (!ball || (ball.x < edge.x && ball.y < edge.y)) hidden.push(ctrl.tick);
    }
    return { seen, hidden };
  });
  await page.screenshot({ path: join(out, 'phone-restart.png') });
  assert.ok(restart.seen.includes(3955), 'saw the first visible kick-off frames at ×4');
  assert.deepEqual(restart.hidden, [], 'keep the ball in his hands clear of the tools at the restart');
}

/** At ×4, pause on Fonoti's tackle after the turn. The last velocity mustn't keep leading the camera. */
async function checkPausedLead(page, out) {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('about:blank');
  await page.goto(new URL('?artTrial=88#lab?seed=18&tick=3264', BASE).href);
  await page.waitForFunction(() => window.__lab?.ctrl.tick === 3264 &&
    window.__lab.game.scene.getScene('Lab')?.view?.drawing?.renderReason === 'trial');
  const paused = await page.evaluate(async () => {
    await document.fonts.ready;
    const style = document.getElementById('nrl-lab-styles');
    style.textContent = style.textContent.replaceAll(/env\(safe-area-inset-left,\s*0px\)/g, '47px');
    const { game, ctrl } = window.__lab;
    const scene = game.scene.getScene('Lab'), cam = scene.cameras.main;
    const panel = document.querySelector('.nrl-lab').getBoundingClientRect();
    const canvas = game.canvas.getBoundingClientRect();
    game.loop.sleep();
    let now = game.loop.time;
    const step = () => game.step(now += 1000 / 30, 1000 / 30);
    for (let i = 0; i < 36; i++) step();
    ctrl.setSpeed(4);
    ctrl.play();
    for (let i = 0; i < 5; i++) step();
    ctrl.pause();
    const hidden = [];
    for (let i = 0; i < 36; i++) {
      step();
      const grip = scene.view.drawing.grip;
      const edge = cam.getWorldPoint((panel.right + 5 - canvas.left) * game.canvas.width / canvas.width, 0);
      if (!grip || grip.x < edge.x || !cam.worldView.contains(grip.x, grip.y)) hidden.push(i);
    }
    return { tick: ctrl.tick, hidden, inset: panel.left >= 47 };
  });
  await page.screenshot({ path: join(out, 'paused-turn.png') });
  assert.deepEqual(paused, { tick: 3277, hidden: [], inset: true });
}

/** The first picture of a link to the far corner must show the scorer, even before Play (#2090). */
async function checkCornerBookmark(page, out) {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('about:blank');
  await page.addInitScript(() => {
    // Read the first rendered view without moving the camera or settling the loop.
    function watch() {
      if (!window.__lab) return requestAnimationFrame(watch);
      const { game, ctrl } = window.__lab;
      function first() {
        const scene = game.scene.getScene('Lab');
        if (scene?.view?.drawing?.renderReason !== 'trial') return;
        game.events.off('postrender', first);
        const holder = ctrl.runner.cur.ball.holder;
        const actor = scene.players[holder.side][holder.slot].sprite;
        const bounds = actor.getBounds(), cam = scene.cameras.main;
        const hud = document.querySelector('.nrl-lab').getBoundingClientRect();
        const box = game.canvas.getBoundingClientRect();
        const edge = cam.getWorldPoint((hud.right - box.left) * game.canvas.width / box.width, 0);
        window.firstCorner = { tick: ctrl.tick, playing: ctrl.runner.playing,
          visible: actor.visible && bounds.left > edge.x && bounds.right <= cam.worldView.right &&
            bounds.top >= cam.worldView.top && bounds.bottom <= cam.worldView.bottom };
      }
      game.events.on('postrender', first);
    }
    requestAnimationFrame(watch);
  });
  await page.goto(new URL('?artTrial=88#lab?seed=13&tick=7403', BASE).href);
  const frame = await (await page.waitForFunction(() => window.firstCorner)).jsonValue();
  await page.screenshot({ path: join(out, 'first-corner.png') });
  assert.deepEqual(frame, { tick: 7403, playing: false, visible: true });
}

export async function runLabReplay(browser) {
  const out = join(OUT_ROOT, 'webkit', 'lab-replay');
  await mkdir(out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.saveAccess = [];
    for (const op of ['getItem', 'setItem', 'removeItem', 'clear']) {
      const original = Storage.prototype[op];
      Storage.prototype[op] = function (...args) {
        if (op === 'clear' || /aussie-sim-save-|aussie-live-match-/.test(args[0])) window.saveAccess.push([op, args[0]]);
        return original.apply(this, args);
      };
    }
  });
  const open = async (tick, search = '') => {
    const url = new URL(BASE);
    url.search = search;
    url.hash = bookmark(tick);
    await page.goto(url.href);
    await page.waitForFunction(() => window.__lab?.game.scene.getScene('Lab')?.view);
    const tools = page.getByRole('button', { name: 'Lab tools' });
    if ((await tools.getAttribute('aria-expanded') === 'true') !== !!search) await tools.click();
    assert.equal(await page.evaluate(() => window.__lab.ctrl.hash(true)), url.hash);
    await page.waitForFunction(() => {
      const { ball, cameras } = window.__lab.game.scene.getScene('Lab');
      return cameras.main.worldView.contains(ball.gx, ball.gy);
    });
  };
  const current = async () => (await page.evaluate(capture, 1)).frames[0];
  try {
    // #2044. Open on the catch, when the flight has gone but both ends of the trail still matter.
    await page.goto(new URL('?artTrial=88#lab?seed=1&tick=120', BASE).href);
    await page.waitForFunction(() => window.__lab?.game.scene.getScene('Lab')?.view?.drawing?.renderReason === 'trial');
    const { linked, approach, scrubbed, expired } = await page.evaluate(async () => {
      const { ctrl, game } = window.__lab;
      const scene = game.scene.getScene('Lab');
      const read = async () => {
        await new Promise(resolve => game.events.once('poststep', resolve));
        const { tick, playing, cur, history } = ctrl.runner;
        const k = scene.kicks.kick;
        return { tick, playing, events: history.length, launch: cur.ball.flight?.startedTick,
          strike: k?.strikeTick, boot: k?.strikeTip, path: k?.path, landing: k?.flight?.landing,
          frame: scene.kickFrame, zoom: scene.cameras.main.zoom, margin: scene.kickMargins.left };
      };
      const linked = await read();
      ctrl.seek(linked.tick - 1);
      const approach = await read();
      ctrl.seek(linked.tick);
      const scrubbed = await read();
      ctrl.seek(130);
      return { linked, approach, scrubbed, expired: scene.kicks.kick === null };
    });
    assert.equal(linked.tick, 120);
    assert.equal(linked.playing, false);
    assert.ok(approach.launch < linked.tick && linked.strike === approach.launch, 'cold link follows the actual kick');
    assert.ok(approach.path.at(-1)?.tip && !linked.launch);
    assert.ok(linked.boot && linked.landing && linked.frame && linked.path.at(-1)?.tip);
    assert.equal(linked.zoom, linked.frame.zoom, 'the paused kick opens at its own zoom');
    assert.deepEqual(linked, scrubbed, 'same flight from a link or a scrub');
    assert.ok(expired, 'no stale kick after the catch');
    assert.deepEqual(await page.evaluate(() => window.saveAccess), []);
    await open(470);
    const { frames, views } = await page.evaluate(capture, 574 - 470 + 1);
    for (const view of views) assert.ok(view.ballInShot, `t${view.tick} ball or carrier out of shot`);
    const byTick = new Map(frames.map(f => [f.tick, f]));
    const cues = [];
    for (const [i, frame] of frames.entries()) {
      assert.equal(frame.tick, 470 + i, 'step exactly one tick');
      const event = checkFrame(frame);
      if (event !== cues.at(-1)?.[1]) cues.push([frame.tick, event]);
    }
    assert.deepEqual(cues, [
      [470, 'Taj Quartermaine dummyHalf'], [474, 'pass to Deakin Stampton'], [480, 'Deakin Stampton catch'],
      [484, 'Deakin Stampton carry'], [495, 'Deakin Stampton tackled'], [523, 'Deakin Stampton down'],
      [541, 'Deakin Stampton ptb'], [552, 'roll to Taj Quartermaine'], [556, 'Taj Quartermaine dummyHalf'],
      [562, 'pass to Dane Addison'], [574, 'Dane Addison catch'],
    ], 'bookmark changed — recheck the passage in README');
    assert.deepEqual(byTick.get(495).group.members.map(p => p.who), ['Deakin Stampton', 'Dane Fonoti']);
    assert.deepEqual(await current(), byTick.get(574), 'pause holds the final catch');

    const scrub = page.getByTitle('Scrub');
    await scrub.fill('511');
    await scrub.press('ArrowLeft');
    assert.deepEqual(await current(), byTick.get(510), 'rewind into the wrap');
    await page.getByRole('button', { name: '⏭', exact: true }).click();
    assert.deepEqual(await current(), byTick.get(511), 'step forward inside contact');
    await scrub.fill('470');
    await page.getByRole('button', { name: '▶', exact: true }).click();
    await page.waitForFunction(() => window.__lab.ctrl.runner.playing && window.__lab.ctrl.tick >= 495);
    await page.getByRole('button', { name: '❚❚', exact: true }).click();
    // The click can land between frames: let the scene paint the stopped frame (two animation frames), then hold it.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const paused = await current();
    assert.equal(paused.playback.playing, false, 'pause button stops the runner');
    await page.waitForTimeout(400);
    const stillPaused = await current();
    assert.equal(stillPaused.playback.playing, false, 'runner remains paused');
    assert.equal(stillPaused.playback.tick, paused.playback.tick, 'pause preserves the stopped tick');
    assert.equal(stillPaused.playback.alpha, paused.playback.alpha, 'pause preserves the stopped interpolation');
    assert.deepEqual(stillPaused, paused, 'pause freezes the frame reached at 1×');
    await scrub.fill('510');
    assert.deepEqual(await current(), byTick.get(510), 'same wrap after playing through');
    assert.deepEqual(await page.evaluate(() => window.saveAccess), []);

    await page.goto('about:blank'); // A hash change alone would keep the previous scene.
    await open(510);
    assert.deepEqual(await current(), byTick.get(510), 'cold link into contact');
    assert.deepEqual(await page.evaluate(() => window.saveAccess), []);
    // The lab reuses its scene on seek. Check the real text bounds after the
    // intercept, including the separately coloured skill, then rewind past it.
    const calls = await page.evaluate(async () => {
      const { ctrl, game } = window.__lab;
      const scene = game.scene.getScene('Lab');
      const paint = () => new Promise(resolve => game.events.once('poststep', resolve));
      const visible = () => scene.popups.pool.filter(t => t.visible && t.alpha > 0);
      ctrl.seek(229);
      await paint();
      for (let i = 0; i < 3; i++) { ctrl.step(); await paint(); }
      const players = [...scene.players.home, ...scene.players.away].map(a => a.sprite).filter(s => s.visible);
      const labels = visible().map(t => {
        const b = t.getBounds();
        const overlap = players.some(s => {
          const r = s.getBounds();
          return b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom;
        });
        return { text: t.text, overlap };
      });
      ctrl.seek(222);
      await paint();
      return { labels, stale: visible().length };
    });
    assert.ok(calls.labels.some(l => l.text.includes('INTERCEPT!')));
    assert.ok(calls.labels.some(l => l.text.includes('POACHER')));
    assert.ok(calls.labels.every(l => !l.overlap), JSON.stringify(calls.labels));
    assert.equal(calls.stale, 0, 'rewind clears event words and skill lines');
    await checkPlayerArt(page, open, byTick, out);
    await checkPhoneTools(page, out);
    await checkCornerConversion(page, out, 13, 7403, 7608);
    await checkCornerConversion(page, out, 2, 5398, 5617);
    await checkCornerConversion(page, out, 2, 7916, 8133);
    await checkPhoneSpill(page, out, { width: 568, height: 320 });
    await checkPhoneRestart(page, out);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await checkPhoneSpill(page, out, { width: 844, height: 390 }, { inset: 47, speed: 4, hz: 30 });
    await checkPausedLead(page, out);
    await checkCornerBookmark(page, out);
    assert.deepEqual(errors, []);
    await writeFile(join(out, 'frames.json'), JSON.stringify({ hash: bookmark(470), cues, frames, views }, null, 2));
    log('ok  lab replay — seed 1, ticks 470–574, one ball, exact actors, pause, rewind and cold wrap');
    return 0;
  } catch (error) {
    await page.screenshot({ path: join(out, 'failure.png') }).catch(() => {});
    log(`FAIL lab replay — ${error.stack}`);
    return 1;
  } finally { await page.close(); }
}
