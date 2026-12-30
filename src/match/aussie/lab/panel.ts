// src/match/aussie/lab/panel.ts — the lab's own buttons. What a player sees is three of them in the top
// right corner: pause, speed and a menu. The menu picks who plays, starts another match, has the sound
// and hands the moment on to somebody else. Everything a developer wants is behind the small key at its
// foot: a drawer on the left that stays open while the match runs. Thin: the state is the controller's.
import { el } from '../../../ui/dom';
import { TICK_S } from '../../core/engine';
import { knobsText, parseKnobs } from '../../lab/runControl';
import type { Side } from '../ground';
import { listAussie } from '../knobs';
import type { AussieEvent, AussieSnapshot, EventKind } from '../snapshot';
import type { Weather } from '../view/contracts';
import type { AussieLayout } from '../view/layout';
import { ALL_IDS, club, CLUB_IDS, SAY } from './clubs';
import { AUSSIE_LAB_HASH, flagParams, parseAussieHash, SKIES, type AussieLab, type AussieLabParams } from './controller';
import { onPage, paintGuernsey } from './guernsey';
import './lab.css';

export interface LabStats {
  fps: number;
  frameMs: number;
  textures: number;
  textureMB: number;
  painted: number;
  mostPainted: number;
}
export interface PanelHooks {
  /** Another match, or this one from the top. */
  restart(p: AussieLabParams): void;
  sound: { readonly muted: boolean; toggle(): void };
  /** The first-day card again. */
  remind(): void;
  stats(): LabStats;
}

/** The speeds a match is watched at. */
export const SPEEDS = [1, 2, 4] as const;
export const speedAfter = (s: number, by: 1 | -1, round = false): number => {
  const i = SPEEDS.findIndex((x) => x >= s) + by;
  return SPEEDS[round ? (i + SPEEDS.length) % SPEEDS.length : Math.max(0, Math.min(SPEEDS.length - 1, i))]!;
};
/** A seed for a match nobody has seen. Not part of any picture, so chance is welcome. */
export const anySeed = (): number => 1 + Math.floor(Math.random() * 99_999);

const icon = (d: string): string => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
const ICONS = { pause: icon('M6 4h4v16H6zM14 4h4v16h-4z'), play: icon('M7 3.5v17l14-8.5z'), again: icon('M12 5V1L6 6l6 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z'), menu: icon('M3 5h18v3H3zM3 10.5h18v3H3zM3 16h18v3H3z') };

const HOW = [
  'They play it. You run the magnet board and make the calls.',
  'Swap any two men. It happens at the next stoppage.',
  'Three calls, one at a time, straight away. Hold one for its price.',
  'Six through the big posts, one either side. Most at the siren wins.',
];

const said = (kind: EventKind, also: (e: AussieEvent) => boolean = () => true) => (s: AussieSnapshot): boolean => s.events.some((e) => e.kind === kind && also(e));
/** Moments worth going to, for whoever is checking the picture, and how many ticks before each to start from. */
const JUMPS: Readonly<Record<string, readonly [when: (s: AussieSnapshot) => boolean, runUp: number]>> = {
  'Next bounce': [said('bounce'), 20],
  'Throw-in': [said('throw-in'), 50],
  'Kick-in': [said('kick-in'), 30],
  'On the full': [said('out', (e) => e.full === true), 40],
  'Set shot': [said('set-shot'), 6],
  'Big grab': [said('mark', (e) => e.grab === true), 44],
  'Pack of three': [(s) => s.contest?.kind === 'mark' && s.contest.men.length > 2, 16],
  Spoil: [said('spoil'), 40],
  Tackle: [said('tackle'), 24],
  Handball: [said('handball'), 14],
  Switch: [said('kick', (e) => e.across === true), 14],
  Goal: [said('goal'), 50],
  Behind: [said('behind'), 50],
  'Off the post': [said('behind', (e) => e.post === true), 40],
  'Out of bounds': [said('out'), 40],
  'Swap happens': [said('swap'), 20],
  Siren: [(s) => s.events.some((e) => e.kind === 'time' || e.kind === 'end'), 60],
};

const put = (n: HTMLElement, text: string): void => { if (n.textContent !== text) n.textContent = text; };

export class Panel {
  private readonly root: HTMLElement;
  private readonly dock: HTMLElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly speedBtn: HTMLButtonElement;
  private readonly menuBtn: HTMLButtonElement;
  private readonly menu: HTMLElement;
  private readonly drawer: HTMLElement;
  private readonly soundBtn: HTMLButtonElement;
  private readonly how = el('ol', { class: 'al-how', attrs: { 'aria-label': 'How it works' } }, ...HOW.map((text) => el('li', { text })));
  private readonly handOn: HTMLElement;
  private readonly copyBtn: HTMLButtonElement;
  private readonly code = el('input', { class: 'al-input', attrs: { type: 'text', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Link or code for this moment' } });
  private readonly scrub = el('input', { class: 'al-scrub', attrs: { type: 'range', min: '0', max: '1', value: '0', step: '1', 'aria-label': 'Scrub' } });
  private readonly readout = el('output', { class: 'al-read' });
  /** For a match opened at a moment, stopped: the way in is the biggest thing on it. */
  private readonly look = el('div', { class: 'al-look' });
  private readonly toast = el('p', { class: 'al-toast', attrs: { role: 'status' } });
  private scrubbing = false;
  private hush = 0;
  private last = '';
  private invited = 0;
  /** What had the focus when the menu came up. */
  private from: Element | null = null;

  constructor(parent: HTMLElement, private readonly lab: AussieLab, private readonly hooks: PanelHooks, drawerOpen = false) {
    this.playBtn = this.press('', () => this.toggle(), 'al-key');
    this.speedBtn = this.press('', () => lab.runner.setSpeed(speedAfter(lab.runner.speed, 1, true)), 'al-key');
    this.menuBtn = this.press('', () => (this.open ? this.shut() : this.show()), 'al-key');
    this.menuBtn.innerHTML = ICONS.menu;
    this.menuBtn.setAttribute('aria-label', 'Menu');
    this.soundBtn = this.press('', () => hooks.sound.toggle(), 'al-btn al-toggle');
    this.copyBtn = this.press('Copy', () => void this.copy());
    this.handOn = el('div', { class: 'al-row al-hand' }, this.code, this.copyBtn, this.press('Open it', () => this.openCode(this.code.value)));
    this.menu = this.makeMenu();
    this.drawer = this.makeDrawer();
    this.menu.hidden = true;
    this.drawer.hidden = !drawerOpen;
    this.dock = el('div', { class: 'al-dock', attrs: { role: 'group', 'aria-label': 'Match controls' } }, this.playBtn, this.speedBtn, this.menuBtn);
    const go = this.press('', () => lab.play(), 'al-play');
    go.innerHTML = ICONS.play;
    go.setAttribute('aria-label', 'Play from here');
    this.look.append(go, el('p', { text: 'Somebody wants you to see this' }));
    this.look.hidden = true;
    this.root = el('div', { class: 'al-root' }, this.look, this.dock, this.drawer, this.menu, this.toast);
    parent.append(this.root);
    this.sync();
  }

  get open(): boolean {
    return !this.menu.hidden;
  }
  get drawerOpen(): boolean {
    return !this.drawer.hidden;
  }

  /** The corners are the layout's, so the camera and the buttons agree about them. */
  place({ dock, clear }: AussieLayout): void {
    const set = (k: string, v: number): void => this.root.style.setProperty(k, `${Math.round(v)}px`);
    set('--dock-x', dock.x);
    set('--dock-y', dock.y);
    set('--dock-w', dock.w);
    set('--x', clear.x);
    set('--y', clear.y);
    set('--w', clear.w);
    set('--h', clear.h);
  }
  /** Out of the way while the board or a card has the screen. */
  aside(yes: boolean): void {
    this.dock.toggleAttribute('data-aside', yes);
  }

  /** A line over the foot of the ground for a moment. */
  say(text: string): void {
    this.toast.textContent = text;
    this.toast.setAttribute('data-on', '');
    window.clearTimeout(this.hush);
    this.hush = window.setTimeout(() => this.toast.removeAttribute('data-on'), 2600);
  }

  /** Opened at a moment: ask them in. It goes as soon as anything moves. */
  invite(): void {
    this.invited = this.lab.tick;
    this.look.hidden = false;
  }

  toggle(): void {
    const { runner } = this.lab;
    if (runner.finished) this.hooks.restart(this.again());
    else runner.toggle();
  }

  private press(text: string, go: () => void, cls = 'al-btn'): HTMLButtonElement {
    const b = el('button', { class: cls, text, attrs: { type: 'button' } });
    b.addEventListener('click', (e) => {
      go();
      // A tap leaves no focus behind, so the space bar still means pause.
      if (e.detail > 0) b.blur();
      this.sync();
    });
    return b;
  }

  // ── The menu ───────────────────────────────────────────────────────────────

  private makeMenu(): HTMLElement {
    const { hooks } = this;
    const share = this.press('Share this moment', () => void this.share());
    const dev = this.press('Dev', () => {
      this.drawer.hidden = !this.drawer.hidden;
      this.shut();
    }, 'al-btn al-small');
    dev.setAttribute('aria-label', 'Developer drawer');
    this.handOn.hidden = true;
    const menu = el('div', { class: 'al-menu', attrs: { role: 'dialog', 'aria-label': 'Match menu' } },
      el('div', { class: 'al-row' }, this.press('Back to it', () => this.shut(), 'al-btn al-main'),
        this.press('Play it again', () => hooks.restart(this.again())),
        this.press('New match', () => hooks.restart({ ...this.again(), seed: anySeed() }))),
      this.clubs('home', 'You coach'), this.clubs('away', 'Against'),
      el('div', { class: 'al-row al-more' }, this.soundBtn, share, this.press('Who are we again?', () => { this.shut(); hooks.remind(); }), dev),
      this.how, this.handOn);
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.shut(); });
    menu.tabIndex = -1;
    return menu;
  }

  private clubs(side: Side, label: string): HTMLElement {
    return el('div', { class: 'al-clubs', attrs: { role: 'group', 'aria-label': label } }, el('span', { class: 'al-label', text: label }),
      ...CLUB_IDS.map((id) => {
        const t = club(id);
        const b = this.press('', () => this.pick(side, id), 'al-club');
        b.append(onPage(paintGuernsey(t.kit), 1), el('span', { class: 'al-who' }, el('strong', { text: t.name }), el('span', { text: SAY[id] })));
        b.setAttribute('aria-pressed', String(id === this.lab.params[side]));
        return b;
      }));
  }

  private show(): void {
    this.how.hidden = false;
    this.handOn.hidden = true;
    this.from = document.activeElement;
    this.menu.hidden = false;
    this.menu.scrollTop = 0;
    this.menu.focus({ preventScroll: true });
  }
  shut(): void {
    if (!this.open) return;
    const inside = this.menu.contains(document.activeElement);
    this.menu.hidden = true;
    if (inside && this.from instanceof HTMLElement && this.from !== document.body) this.from.focus({ preventScroll: true });
  }

  /** The match on screen from its first bounce. Its swaps belong to the last time it was played. */
  private again(): AussieLabParams {
    return { ...this.lab.params, tick: 0, swaps: [] };
  }
  private pick(side: Side, id: string): void {
    if (this.lab.params[side] === id) return;
    this.hooks.restart({ ...this.again(), [side]: id });
  }

  // ── Handing a moment on ────────────────────────────────────────────────────

  private async share(): Promise<void> {
    const link = address(this.lab.hash());
    this.how.hidden = true;
    this.handOn.hidden = false;
    this.code.value = link ?? this.lab.flag();
    this.copyBtn.textContent = 'Copy';
    // On a short screen it is under the fold, and a copy nobody can see is not much of one.
    this.handOn.scrollIntoView({ block: 'nearest' });
    this.code.select();
    if (link && typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Aussie rules lab', url: link });
        return;
      } catch {
        // Changed their mind, or it is not allowed here. The box has it.
      }
    }
    await this.copy();
  }
  private async copy(): Promise<void> {
    this.copyBtn.textContent = (await copied(this.code)) ? 'Copied' : 'Hold to copy';
  }
  /** A link or a code somebody sent. */
  private openCode(text: string): void {
    const at = text.indexOf(AUSSIE_LAB_HASH);
    const p = at >= 0 ? parseAussieHash(text.slice(at).trim()) : flagParams(text);
    if (p) this.hooks.restart(p);
    else {
      this.shut();
      this.say('That is not one of ours. They start with aussie1.');
    }
  }

  // ── The drawer ─────────────────────────────────────────────────────────────

  private makeDrawer(): HTMLElement {
    const { lab, hooks, scrub } = this;
    const p = lab.params;
    scrub.addEventListener('pointerdown', () => (this.scrubbing = true));
    scrub.addEventListener('change', () => {
      this.scrubbing = false;
      lab.keepGoing(() => lab.seek(Number(scrub.value)));
    });
    const field = (label: string, node: HTMLElement): HTMLElement => el('label', { class: 'al-field' }, el('span', { class: 'al-label', text: label }), node);
    const input = (value: string, type = 'text', more: Record<string, string> = {}): HTMLInputElement => {
      const i = el('input', { class: 'al-input', attrs: { type, spellcheck: 'false', autocomplete: 'off', ...more } });
      i.value = value;
      return i;
    };
    const pick = (options: readonly (readonly [string, string])[], value: string, go: (v: string) => void): HTMLSelectElement => {
      const s = el('select', { class: 'al-input' }, ...options.map(([v, text]) => el('option', { text, attrs: { value: v } })));
      s.value = value;
      s.addEventListener('change', () => { go(s.value); s.blur(); });
      return s;
    };

    const jump = pick([['', 'Jump to'], ...Object.keys(JUMPS).map((k) => [k, k] as const)], '', (k) => {
      jump.value = '';
      const j = JUMPS[k];
      if (j && !lab.jump(...j)) this.say('No more of those this match.');
      this.sync();
    });
    const seed = input(String(p.seed), 'number', { min: '1', inputmode: 'numeric' });
    seed.addEventListener('change', () => hooks.restart({ ...this.again(), seed: Math.max(1, Math.floor(Number(seed.value) || 1)) }));
    const teams = ALL_IDS.map((id) => [id, club(id).name] as const);
    const sky = pick(SKIES.map((w) => [w, w[0]!.toUpperCase() + w.slice(1)] as const), p.sky ?? 'fine', (w) => hooks.restart({ ...this.again(), sky: w as Weather }));

    const names = el('datalist', { attrs: { id: 'al-knobs' } }, ...listAussie().map((k) => el('option', { attrs: { value: `${k.path}:${k.value}` } })));
    const knobs = input(p.knobs ? knobsText(p.knobs) : '', 'text', { list: 'al-knobs', placeholder: 'name:number, name:number' });
    knobs.addEventListener('change', () => {
      const { knobs: _, ...rest } = this.again();
      const asked = parseKnobs(knobs.value);
      if (knobs.value.trim() && !asked) return this.say('Knobs go name:number.');
      hooks.restart({ ...rest, ...(asked && { knobs: asked }) });
    });

    const flag = input('', 'text', { placeholder: 'aussie1:...' });
    const copy = this.press('Copy Flag', () => {
      flag.value = lab.flag();
      void copied(flag).then((yes) => this.say(yes ? 'Flag copied.' : 'The Flag is in the box.'));
    });
    const by = (n: number): HTMLButtonElement => this.press(n > 0 ? `+${n}` : String(n), () => (n === 1 ? lab.step() : lab.nudge(n)));

    return el('div', { class: 'al-drawer', attrs: { role: 'group', 'aria-label': 'Developer' } },
      el('div', { class: 'al-row' }, this.readout, this.press('Close', () => (this.drawer.hidden = true))),
      scrub, el('div', { class: 'al-row' }, by(-20), by(-1), by(1), by(20)), jump,
      field('Seed', seed), field('Home', pick(teams, p.home, (id) => this.pick('home', id))), field('Away', pick(teams, p.away, (id) => this.pick('away', id))), field('Sky', sky),
      field('Knobs', knobs), names, field('Flag', flag), el('div', { class: 'al-row' }, copy, this.press('Load Flag', () => this.openCode(flag.value))));
  }

  /** Once a frame. `waiting`: the match is stopped for a card and goes on when it is put away. */
  sync(waiting = false): void {
    const r = this.lab.runner;
    const going = r.playing || waiting;
    if (going || r.tick !== this.invited) this.look.hidden = true;
    const key = `${going}/${r.finished}/${r.speed}/${this.hooks.sound.muted}/${this.open}`;
    if (key !== this.last) {
      this.last = key;
      this.playBtn.innerHTML = r.finished ? ICONS.again : going ? ICONS.pause : ICONS.play;
      this.playBtn.setAttribute('aria-label', r.finished ? 'Play it again' : going ? 'Pause' : 'Play');
      put(this.speedBtn, `${r.speed}x`);
      this.speedBtn.setAttribute('aria-label', `Speed ${r.speed} times. Tap for ${speedAfter(r.speed, 1, true)}`);
      this.menuBtn.setAttribute('aria-expanded', String(this.open));
      put(this.soundBtn, `Sound ${this.hooks.sound.muted ? 'off' : 'on'}`);
      this.soundBtn.setAttribute('aria-pressed', String(!this.hooks.sound.muted));
    }
    if (this.drawer.hidden) return;
    const s = r.cur;
    const f = this.hooks.stats();
    put(this.readout, `${r.tick} · ${(r.tick * TICK_S).toFixed(1)} s · ${s.phase}\n${f.fps.toFixed(0)} fps · ${f.frameMs.toFixed(1)} ms\n${f.textures} tex · ${f.textureMB.toFixed(1)} MB\n${f.painted} painted · most ${f.mostPainted}`);
    if (this.scrubbing) return;
    this.scrub.max = String(Math.max(1, r.maxTick));
    this.scrub.value = String(r.tick);
  }

  destroy(): void {
    window.clearTimeout(this.hush);
    this.root.remove();
  }
}

/** What is in a box, onto the clipboard; false when nothing will let us, and it is picked out to be copied by hand. */
async function copied(box: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(box.value);
    return true;
  } catch {
    box.select();
    // Old, but it is what a locked-down frame still allows.
    try { return document.execCommand('copy'); } catch { return false; }
  }
}

/** Where this moment lives on the web, or null when the page is a file or sits in somebody else's frame and its address would go nowhere. */
function address(hash: string): string | null {
  if (!/^https?:$/.test(location.protocol) || window.self !== window.top) return null;
  return location.href.split('#')[0] + hash;
}
