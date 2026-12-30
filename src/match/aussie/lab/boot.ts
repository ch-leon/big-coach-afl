// src/match/aussie/lab/boot.ts — `/#aussielab` (or the page of its own, page.ts): straight into a match,
// past the title and the club game. This is where the pieces meet. The runner plays, the scene draws it,
// and after every frame the HUD, the sound and the lab's buttons are shown the moment the scene has just
// drawn. main.ts loads it in a chunk of its own, so a player's first load never fetches it.
import Phaser from 'phaser';
import { getRoot } from '../../../ui/dom';
import { densityScaleConfig, trackDensity } from '../../../world/density';
import { applyAussie, checkAussie } from '../knobs';
import type { AussieSceneApi, AussieSceneData, Called } from '../view/contracts';
import { Booth, pageSpeaker, warmUp } from '../sound';
import { holding } from '../view/art/footballer';
import { Hud } from '../view/hud';
import { isOver } from '../view/hud/host';
import { AUSSIE_SCENE_KEY, AussieScene } from '../view/scene';
import { Commentary, matchReport } from '../words';
import { FirstDay, metBefore, Sideways } from './cards';
import { AussieLab, parseAussieHash, type AussieLabParams } from './controller';
import { Curtain } from './curtain';
import { anySeed, Panel, speedAfter, type LabStats } from './panel';
import { portrait } from './portrait';

/** An arrow key goes this far, ticks. */
const HOP = 100;
/** Behind the ground's edge, if anybody ever sees it. */
const OUTSIDE = '#1c2a1e';

/** One match on the page, and everything that belongs to it. */
interface Now {
  lab: AussieLab;
  scene: AussieSceneApi;
  hud: Hud;
  panel: Panel;
  words: Commentary;
  booth: Booth;
  calls: readonly Called[];
  called: number;
}

/** `alone`: a page with nothing else on it, so there is nothing to look after but the match. */
export function bootAussieLab(alone = false): void {
  const root = getRoot();
  if (alone) document.title = 'Aussie rules lab';
  const curtain = new Curtain(root);
  let game: Phaser.Game | null = null;
  let now: Now | null = null;
  let first: FirstDay | null = null;
  let undoKnobs: (() => void) | null = null;
  /** Somebody has tapped, and browsers let sound start only inside a tap. */
  let tapped = false;
  /** One for the page: a match that ends does not take the sound with it. */
  const speaker = pageSpeaker();
  const warm = warmUp(speaker);
  let speed = 1;
  let fps = 60;
  /** Stopped for a card, and to go on when it is put away. */
  let held = false;
  /** Nobody has said hello yet. */
  let stranger = !metBefore();

  const sideways = new Sideways(root, () => {
    // The canvas can have measured the page while it was still turning.
    requestAnimationFrame(() => game?.scale.refresh());
  });

  const start = (params: AussieLabParams): void => {
    const drawerOpen = now?.panel.drawerOpen ?? false;
    if (now) speed = now.lab.runner.speed;
    finish();
    undoKnobs?.();
    undoKnobs = null;
    const bad = params.knobs ? checkAussie(params.knobs) : [];
    if (params.knobs && !bad.length) undoKnobs = applyAussie(params.knobs);
    // Not played, so not in the address or a Flag either.
    const { knobs, ...plain } = params;
    // From the first bounce even when the address has a tick in it: the picture gets there by having seen all of it, as it would have if it had been watched.
    const lab = new AussieLab({ ...(bad.length ? plain : params), tick: 0 }, (r) => {
      // Every tick, on a seek too: what the picture remembers it has to have seen.
      if (now?.lab.runner === r) now.scene.see();
    });
    lab.runner.setSpeed(speed);
    curtain.drop(lab.teams, params.seed);

    const data: AussieSceneData = {
      runner: lab.runner, teams: lab.teams, coach: lab.side, ...(params.sky && { weather: params.sky }),
      covered: () => now?.hud.covered ?? 0,
      held: () => false,
      onTap: (man, right) => now?.hud.tap(man, right),
      onLayout: (l) => now?.panel.place(l),
      onLoading: (k) => {
        curtain.share(k);
        warm();
      },
      onReady: (scene) => {
        const booth = new Booth(lab.teams, lab.side, { speaker });
        if (tapped) booth.wake();
        const panel = new Panel(root, lab, {
          restart: start, stats,
          sound: { get muted() { return booth.muted; }, toggle: () => (booth.muted = !booth.muted) },
          remind: () => meet(),
        }, drawerOpen);
        panel.place(scene.layout);
        const again = { ...params, tick: 0, swaps: [] };
        const hud = new Hud(root, lab, {
          actions: [{ label: 'New match', press: () => start({ ...again, seed: anySeed() }) }, { label: 'Play it again', press: () => start(again) }],
          report: (events, last) => matchReport(events, lab.teams, lab.side, last),
        });
        now = { lab, scene, hud, panel, words: new Commentary(lab.teams, lab.side, params.seed), booth, calls: [], called: -1 };
        if (params.tick) lab.seek(params.tick);
        readdress(lab.hash());
        curtain.lift();
        if (bad.length) panel.say(`Knobs left alone: ${bad.join('; ')}`);
        else if (knobs) panel.say('Playing with your knobs.');
        // A tick in the address is a moment to look at; anything else is a match, and it starts itself.
        // One that is all over has its card, and there is nothing to play.
        if (params.tick === 0 || (isOver(lab.snap) && !lab.runner.finished)) lab.play();
        else if (!lab.runner.finished) panel.invite();
      },
    };
    // A frame for the curtain to be seen before the painting starts.
    if (game) requestAnimationFrame(() => {
      game!.scene.stop(AUSSIE_SCENE_KEY);
      game!.scene.start(AUSSIE_SCENE_KEY, data);
    });
    else requestAnimationFrame(() => requestAnimationFrame(() => (game = open(data, frame))));
  };

  const finish = (): void => {
    first?.close();
    first = null;
    now?.hud.destroy();
    now?.panel.destroy();
    now?.booth.destroy();
    now = null;
    held = false;
  };

  const meet = (): void => {
    if (!now || first?.up) return;
    stranger = false;
    const { lab, hud } = now;
    first = new FirstDay(root, lab.teams, lab.side, lab.snap, { board: () => hud.openBoard(), portrait: (place) => portrait(lab.teams[lab.side], lab.side, place, { anim: 'sight', ball: true, scale: 2 }) });
  };

  const stats = (): LabStats => ({ fps, ...(now?.scene.stats() ?? { frameMs: 0, textures: 0, textureMB: 0, painted: 0, mostPainted: 0 }) });

  /** How many balls the picture has in it. One, always. */
  const balls = (): number => {
    const { ball, bodies } = (now!.scene as AussieScene).stage;
    return bodies.filter((b) => holding(b.picture)).length + (ball.visible ? 1 : 0);
  };

  /** After every frame the scene draws. */
  const frame = (delta: number): void => {
    fps += (1000 / Math.max(1, delta) - fps) * 0.05;
    if (!now) return;
    const { lab, scene, hud, panel, words, booth } = now;
    const { runner } = lab;
    // One thing at a time: which way up it goes, then who you are.
    if (!sideways.waiting) {
      if (stranger && runner.tick < HOP) meet();
      first?.pass(delta / 1000);
    }
    // The match waits for a card, whoever put it up, and goes on by itself if it was going.
    const wait = hud.busy || panel.open || sideways.waiting || (first?.up ?? false);
    if (wait && runner.playing) {
      held = true;
      runner.pause();
    } else if (!wait && held) {
      held = false;
      if (!runner.finished) runner.play();
    }
    if (now.called !== runner.tick) {
      now.called = runner.tick;
      now.calls = words.calls(runner.history, runner.cur);
    }
    hud.sync({ time: scene.showing, layout: scene.layout, window: scene.window, calls: now.calls, whereIs: (man) => scene.whereIs(man) });
    booth.sync(runner.cur, runner.history, scene.showing, { speed: runner.speed, playing: runner.playing });
    panel.aside(hud.busy);
    panel.sync(held);
  };

  // After the first tap the booth looks after itself: the lock screen, a phone call, another tab.
  const TAPS = ['pointerup', 'touchend', 'keydown'] as const;
  const tap = (): void => {
    tapped = true;
    now?.booth.wake();
    for (const t of TAPS) window.removeEventListener(t, tap, true);
  };
  for (const t of TAPS) window.addEventListener(t, tap, true);

  window.addEventListener('keydown', (e) => {
    if (!now || e.ctrlKey || e.metaKey || e.altKey) return;
    const { lab, panel, hud } = now;
    const on = e.target instanceof HTMLElement ? e.target : document.body;
    if (on.closest('input, select, textarea') || hud.busy || panel.open || first?.up || sideways.waiting) return;
    const go: Record<string, () => void> = {
      ' ': () => panel.toggle(),
      ArrowRight: () => lab.nudge(HOP), ArrowLeft: () => lab.nudge(-HOP),
      ArrowUp: () => lab.runner.setSpeed(speedAfter(lab.runner.speed, 1)), ArrowDown: () => lab.runner.setSpeed(speedAfter(lab.runner.speed, -1)),
    };
    // Space on a button presses the button.
    if (!go[e.key] || (e.key === ' ' && on.closest('button'))) return;
    e.preventDefault();
    go[e.key]!();
  });
  // A link opened while the page is already up.
  window.addEventListener('hashchange', () => { if (/^#aussielab/.test(location.hash)) start(parseAussieHash(location.hash)); });

  // For the checks, and for looking into a Flag.
  Object.defineProperty(window, '__aussielab', { configurable: true, get: () => ({ ctrl: now?.lab ?? null, scene: now?.scene ?? null, game, stats, balls }) });

  start(parseAussieHash(location.hash));
}

/** The address follows the match, where there is one to follow: a page in a locked-down frame has none. */
function readdress(hash: string): void {
  try {
    history.replaceState(null, '', hash);
  } catch {
    // Its moments go out as codes instead.
  }
}

function open(data: AussieSceneData, frame: (delta: number) => void): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game-root', backgroundColor: OUTSIDE, audio: { noAudio: true }, banner: false,
    // In somebody else's frame the page may not take the focus, and it has no use for it.
    autoFocus: false,
    // Pixel art at whole canvas pixels: sampled nearest, never smoothed.
    pixelArt: true, roundPixels: true, disablePreFX: true, disablePostFX: true,
    scale: densityScaleConfig(), scene: [],
  });
  trackDensity(game);
  game.scene.add(AUSSIE_SCENE_KEY, AussieScene, true, data);
  game.events.on(Phaser.Core.Events.POST_STEP, (_t: number, delta: number) => frame(delta));
  return game;
}
