// Run locally on macOS after npm run build. The regular Linux WebKit walks leave
// media off because playing it can stall GStreamer on a host without audio (#977).
import assert from 'node:assert/strict';
import { webkit } from 'playwright-core-webkit';
import { advanceOnce, closeWeekSummary, confirmStartingLeague, holdDate, IPHONE_UA } from './e2e-webkit/common.mjs';
import { HOST, startPreview } from './lib/previewServer.mjs';

// Exercise the game's real recordings in a fresh local context. Silence the
// speakers only, keeping both clocks and the signal just after the limiter.
function monitorAudio() {
  Object.defineProperty(navigator, 'webdriver', { get: () => false });
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    this.muted = true;
    if (this.src.endsWith('/music/title.m4a')) window.song = this;
    return play.call(this);
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...args) {
    if (target !== this.context.destination) return connect.call(this, target, ...args);
    const meter = this.context.createAnalyser();
    const sink = this.context.createGain();
    sink.gain.value = 0;
    connect.call(this, meter);
    connect.call(meter, sink);
    connect.call(sink, target);
    window.meter = meter;
    return target;
  };
  window.matchAudio = () => {
    const meter = window.meter;
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    return {
      tick: window.__nrlGame.scene.getScene('Match').playback.tick,
      state: meter.context.state, time: meter.context.currentTime,
      peak: Math.max(Math.max(...samples), -Math.min(...samples)),
    };
  };
  window.switchApps = hidden => {
    // Keep WebKit callbacks running so only the game's own guards can stop play.
    if (hidden) {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    } else {
      delete document.hidden;
      delete document.visibilityState;
    }
    document.dispatchEvent(new Event('visibilitychange'));
  };
}

async function checkTitle(page) {
  await page.locator('[data-nrl-clubname], [data-nrl-prologue-name]').first().tap();
  await page.waitForFunction(() => window.song?.currentTime > 0.2);
  for (const history of [false, true]) {
    const event = history ? 'pagehide' : 'visibilitychange';
    const { paused, time: pausedAt } = await page.evaluate(history => {
      if (history) window.dispatchEvent(new Event('pagehide'));
      else window.switchApps(true);
      return { paused: window.song.paused, time: window.song.currentTime };
    }, history);
    assert.ok(paused, `Title song did not pause on ${event}`);
    await page.waitForTimeout(500);
    const later = await page.evaluate(() => ({ paused: window.song.paused, time: window.song.currentTime }));
    assert.ok(later.paused, `Title song restarted after ${event}`);
    // On pause WebKit can revise the reported position backwards (observed
    // 313 ms to 245 ms). Only forward progress means playback continued.
    assert.ok(later.time - pausedAt < 0.01, `Title clock advanced after ${event} from ${pausedAt} to ${later.time}`);
    await page.evaluate(history => {
      if (history) window.dispatchEvent(new Event('pageshow'));
      else window.switchApps(false);
    }, history);
    await page.waitForFunction(t => !window.song.paused && window.song.currentTime > t + 0.1, later.time);
  }
  console.log('Title song paused and resumed on both visibility and page transitions');
}

async function checkMatch(page, refuse) {
  await page.waitForFunction(() => window.matchAudio().peak > 0.001);
  const tick = await page.evaluate(refuse => {
    if (refuse) window.meter.context.suspend = async () => { throw new Error('Simulated audio refusal'); };
    const tick = window.matchAudio().tick;
    window.switchApps(true);
    return tick;
  }, refuse);
  await page.waitForTimeout(350);
  const first = await page.evaluate(() => window.matchAudio());
  await page.waitForTimeout(500);
  const last = await page.evaluate(() => window.matchAudio());
  assert.equal(first.tick, tick);
  assert.equal(last.tick, tick);
  if (refuse) {
    assert.ok(last.time > first.time, 'Refusal test needs a running audio clock');
    assert.equal(first.peak, 0);
    assert.equal(last.peak, 0);
    await page.evaluate(() => { delete window.meter.context.suspend; });
  } else {
    // A suspended analyser retains its last buffer. Check the clock instead.
    assert.equal(last.state, 'suspended');
    assert.equal(last.time, first.time);
  }
  await page.evaluate(() => window.switchApps(false));
  await page.waitForFunction(t => {
    const { state, tick, peak } = window.matchAudio();
    return state === 'running' && tick > t && peak > 0.001;
  }, tick);
  console.log(refuse ? 'Match silent even when suspension failed, then resumed' : 'Match and sound stopped and resumed');
}

const port = Number(process.env.E2E_PORT ?? 4198);
const { server, ready } = startPreview({ dist: 'dist', port });
let browser;
try {
  await ready;
  browser = await webkit.launch();
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true,
    isMobile: true, userAgent: IPHONE_UA, serviceWorkers: 'block',
  });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(closeWeekSummary);
  await page.addInitScript(monitorAudio);
  await holdDate(page, 441270272);
  await page.goto(`http://${HOST}:${port}/?e2e`);
  await checkTitle(page);
  // Use the actual landing screen of the bundle under test. Dev opens the finals.
  if (await page.locator('[data-nrl-prologue-name]').isVisible()) {
    await page.fill('[data-nrl-prologue-name]', 'Sam');
    await page.locator('[data-nrl-prologue-start]').first().tap();
    await page.locator('[data-nrl-finals-guide]:not([hidden])').waitFor();
  } else {
    await page.locator('[data-nrl-start]').tap();
    await confirmStartingLeague(page);
    await page.locator('[data-expansion-work]').tap();
  }
  assert.equal(await advanceOnce(page), 'match');
  await page.waitForFunction(() => window.__nrlGame.scene.getScene('Match').playback.tick > 8, null, { timeout: 45000 });
  await checkMatch(page, false);
  await checkMatch(page, true);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (server.pid && server.exitCode === null) process.kill(-server.pid);
}
