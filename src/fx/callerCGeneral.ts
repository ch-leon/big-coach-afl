import { TICK_MS } from '../match/core/engine';
import { CallerSituations, type SituationClip, type SituationPicks } from './callerCSituations';
import { SET_TACKLES } from '../config';
import { FIELD_LENGTH } from '../match/core/field';
import type { Side, SimEvent, Snapshot } from '../match/core/snapshot';
import { CLOSE_LATE_MINUTES, CLOSE_MARGIN, variantIndex } from '../match/view/commentary';
import type { Opener } from './callerFinals';
import type { CallerCue } from './callerC';

// The award is authoritative. A loose ball, advantage or a choice of kick isn't a whistle.
export const awardClips = ['scrum', 'forward', 'strip', 'handover', 'penalty', 'offside', 'high', 'recall', 'knock-play-on', 'forward-play-on'] as const;
type AwardClip = typeof awardClips[number];

export function awardClip(key: string): AwardClip | undefined {
  switch (key) {
    case 'scrum:knock-on': return 'scrum';
    case 'scrum:forward-pass': return 'forward';
    case 'play-on:knock-on':
    case 'zero:knock-on': return 'knock-play-on';
    case 'play-on:forward-pass':
    case 'zero:forward-pass': return 'forward-play-on';
    case 'strip': return 'strip';
    case 'handover': return 'handover';
    case 'penalty:recalled': return 'recall';
    case 'penalty:offside': return 'offside';
    case 'penalty:high': return 'high';
    case 'penalty:scuffle':
    case 'penalty': return 'penalty';
    default: return undefined;
  }
}

export function awardCaption(key: string, actor?: Side, coach?: Side): string | undefined {
  if (!actor || !coach) return;
  // The scrum feeder and successful tackler receive the ball. The offender and held runner lose it.
  const ours = actor === coach;
  switch (awardClip(key)) {
    case 'scrum': return 'Knock-on · ' + (ours ? 'Your feed' : 'Their feed');
    case 'forward': return 'Forward pass · ' + (ours ? 'Your feed' : 'Their feed');
    case 'knock-play-on':
    case 'forward-play-on': {
      const reason = key.endsWith(':knock-on') ? 'Knock-on' : 'Forward pass';
      return reason + (ours ? ' · Your ball' : ' · Their ball') + (key.startsWith('zero:') ? ' · Tackle zero' : ' · Play on');
    }
    case 'strip': return 'One-on-one strip · ' + (ours ? 'Your ball' : 'Their ball');
    case 'handover': return 'Held on the last · ' + (ours ? 'Their ball' : 'Your ball');
    case 'high':
    case 'offside':
    case 'recall':
    case 'penalty': {
      const reason = key === 'penalty:high' ? 'High tackle' : key === 'penalty:offside' ? 'Offside'
        : key === 'penalty:recalled' ? 'No advantage' : key === 'penalty:scuffle' ? 'Scuffle' : '';
      return (reason ? reason + ' · ' : '') + (ours ? 'Penalty to them' : 'Penalty to you');
    }
    default: return undefined;
  }
}

export const devCalls = ['shape', 'running'] as const;
export type CallerRoutine = Opener | AwardClip | typeof devCalls[number] | 'two' | 'twenty' | 'last' | 'short' | 'bomb' | 'intercept' | 'held' | 'scrum-joke';
export type CallerLine = CallerCue & {
  opener?: Opener;
  conversionJoke?: true;
  reaction?: 'step' | 'cover' | 'contact';
  situation?: SituationClip;
  scrumJoke?: string;
  award?: string;
};
const scrumCaptions = [
  'That’s going straight in the group chat.',
  'Someone’s buttered the footy.',
  'Straight through the breadbasket!',
] as const;
export const JOKE_GAP_MS = 20_000;
type Picture = Pick<Snapshot, 'conversion' | 'clock' | 'score' | 'tick' | 'events'>;

/** Use the live ticker keys. A handling error and the scrum it causes get one call. */
export function callerRoutine(key: string, cue?: CallerLine): CallerRoutine | undefined {
  switch (key) {
    case 'kickoff': return cue?.opener;
    case 'caller:shape': return 'shape';
    case 'caller:running': return 'running';
    case 'caller:two': return 'two';
    case 'caller:twenty': return 'twenty';
    case 'caller:last': return 'last';
    case 'caller:short': return 'short';
    case 'kick:bomb': return 'bomb';
    case 'intercept': return 'intercept';
    case 'held-up': return 'held';
    case 'scrum:knock-on': return cue?.scrumJoke ? 'scrum-joke' : 'scrum';
    default: return awardClip(key);
  }
}

export function callerInterruption(kind: string): boolean {
  return kind === 'injury' || kind === 'penalty' || kind === 'sin-bin' || kind === 'scuffle' || kind === 'coach-call';
}

export function takesLead(side: Side | undefined, before: Snapshot['score'], after: Snapshot['score']): boolean {
  if (!side || !before || !after || before.home + before.away === 0) return false;
  const other = side === 'home' ? 'away' : 'home';
  return before[side] <= before[other] && after[side] > after[other];
}

// Nines starts with the home side attacking towards increasing x and swaps ends at half time.
function direction(side: Side, half: number) {
  return (side === 'home') === (half === 1) ? 1 : -1;
}

/** Only called for clean breaks. A chaser behind the runner is not a defender left to beat. */
export function oneToBeat(event: Pick<SimEvent, 'side' | 'slot'>, picture: Pick<Snapshot, 'clock' | 'players'>): boolean {
  return defendersAhead(event, picture) === 1;
}

function defendersAhead(event: Pick<SimEvent, 'side' | 'slot'>, { clock, players }: Pick<Snapshot, 'clock' | 'players'>, clearance = 0) {
  if (!clock || clock.half > 2 || !event.side) return;
  const carrier = players.find(p => p.side === event.side && p.slot === event.slot);
  if (!carrier || carrier.binned || carrier.absent) return;
  const dir = direction(event.side, clock.half);
  return players.filter(p => p.side !== event.side && !p.binned && !p.absent && (p.x - carrier.x) * dir > clearance).length;
}

/** The joke budget follows match events, even on a silent seek. Only the audio layer reads real time. */
export class CallerCGeneral {
  private readonly used = new Set<string>();
  private readonly situations = new CallerSituations();
  private kickoffHalf = 0;
  private readonly jokes = new Map<number, { count: number; tick: number }>();

  private reserve(half: number, tick: number, kind: string) {
    const last = this.jokes.get(half);
    if (this.used.has(kind) || (last && (last.count >= 3 || (tick - last.tick) * TICK_MS < JOKE_GAP_MS))) return false;
    this.used.add(kind);
    this.jokes.set(half, { count: (last?.count ?? 0) + 1, tick });
    return true;
  }

  constructor(private readonly seed: number, private readonly halfMinutes: number, private readonly banter?: { event: string; contactEvent?: string; situations?: SituationPicks }) {}

  private coverTick = -1;
  private chaseTick = -1;
  private fromKickoff = false;
  private handling: { side: Side; cause: 'knock-on' | 'forward-pass' } | undefined;

  /** Tackle zero replaces the cause in the settlement event. Rebuild it on silent seeks too. */
  eventKey(event: SimEvent, key: string, picture?: Pick<Snapshot, 'clock' | 'players'>): string {
    const { kind, side, detail } = event;
    // Leave room for the return and a named line break. A routine kick-off
    // catch or a sidestep through the last defenders would spend that gap.
    if (kind === 'kickoff' || kind === 'kick' || kind === 'drop-out') this.fromKickoff = kind === 'kickoff';
    if (key === 'set-start:caught' && this.fromKickoff) return 'kickoff-catch';
    if ((kind === 'step' || kind === 'fend') && picture && (defendersAhead(event, picture, 3) ?? 0) <= 3) return 'near-break';
    if (kind === 'advantage' && side && (detail === 'knock-on' || detail === 'forward-pass')) {
      this.handling = { side, cause: detail };
    } else if (kind === 'advantage-over') {
      const prior = this.handling;
      this.handling = undefined;
      if (detail === 'knock-on' || detail === 'forward-pass') return 'play-on:' + detail;
      if (detail === 'tackle-zero' && prior && prior.side === side) return 'zero:' + prior.cause;
    } else if (kind === 'scrum' || kind === 'penalty' || kind === 'try' || kind === 'half-time') {
      this.handling = undefined;
    }
    // Reaching the runner starts a contest. Settle it once, after any ruling
    // bookkeeping, including when reconstructing the match on a silent seek.
    if (kind === 'run-down') this.chaseTick = event.tick;
    else if (event.contact?.startedTick === this.chaseTick && event.contact.outcome) {
      this.chaseTick = -1;
      if ((kind === 'tackle' || kind === 'big-hit') && event.contact.outcome === kind) {
        this.coverTick = event.tick;
        return 'tackle:cover';
      }
    } else if (kind === 'try' || kind === 'half-time' || kind === 'set-start' || kind === 'penalty') {
      this.chaseTick = -1;
    }
    return key;
  }

  private decisionPhase = -1;
  private offload: { tick: number; side: Side; slot: number } | undefined;

  /** Only offer the live moment. Playback spaces calls that actually started. */
  action(picture: Snapshot, tackles: number, choice?: 'kick' | 'run') {
    const { phase, clock, tick, ball, events, attacking } = picture;
    const expected = this.offload;
    if (expected && tick >= expected.tick) this.offload = undefined;
    // Consume even a silent or interrupted decision. Never call it on a later frame.
    const decision = phase?.kind === 'play' && choice && this.decisionPhase !== phase.since;
    if (decision) this.decisionPhase = phase.since;
    if (!clock || clock.siren || clock.finished || clock.half > 2 || events.some(e => callerInterruption(e.kind))) return;
    if (decision) return choice === 'kick' ? 'caller:shape' : 'caller:running';
    const contact = this.banter?.contactEvent && !events.some(e => e.recalled
      || e.kind === 'try' || e.kind === 'line-break' || e.kind === 'error' || e.kind === 'handover'
      || e.kind === 'intercept' || e.kind === 'six-again' || e.kind === 'strip' || e.kind === 'advantage');
    // A release can still go forward, be intercepted or be dropped. Wait for
    // the target to actually hold this pass, away from a potential named break.
    if (contact && expected?.tick === tick && ball.holder?.side === expected.side && ball.holder.slot === expected.slot
      && (defendersAhead(expected, picture, 3) ?? 0) > 3) return 'caller:offload';
    if (phase?.kind === 'ruck' && phase.since === tick && tackles < SET_TACKLES) {
      if (tackles === SET_TACKLES - 1) return 'caller:last';
      if (attacking) {
        const out = direction(attacking, clock.half) === 1 ? FIELD_LENGTH - ball.x : ball.x;
        if (contact && out > 0 && out < 10 && tackles !== 2) return 'caller:pressure';
        if (Math.abs(out - 20) <= 1) return 'caller:twenty';
      }
      if (tackles === 2) return 'caller:two';
    }
    // The tackle count advances when the runner is put down. Leave the
    // penultimate tackle free for the upcoming last-tackle call.
    if (contact && tackles !== SET_TACKLES - 2 && this.coverTick !== tick
      && events.some(e => e.kind === 'big-hit' && e.contact?.outcome === 'big-hit')
      && !events.some(e => e.kind === 'run-down')) return 'caller:hit';
    const pass = ball.flight;
    if (this.banter?.contactEvent && pass?.startedTick === tick && events.some(e => e.kind === 'offload')) {
      const target = pass.receiver;
      if (contact && pass.via === 'pass' && target && events.some(e => e.kind === 'offload' && e.side === target.side
        && e.contact?.offload?.arrivesTick === pass.arrivesTick)) {
        this.offload = { tick: pass.arrivesTick, side: target.side, slot: target.slot };
      }
      return;
    }
    if (pass?.via !== 'pass' || pass.startedTick !== tick
      || !pass.source || !pass.receiver || pass.source.player.side !== pass.receiver.side) return;
    const distance = Math.hypot(pass.to.x - pass.from.x, pass.to.y - pass.from.y);
    return distance >= 1 && distance <= 4 ? 'caller:short' : undefined;
  }

  choose(key: string, picture: Picture, cue?: CallerCue, trial?: 'straight' | 'cheeky'): CallerLine | undefined {
    if (key === 'kickoff' && cue?.finals) {
      const { clock, score, events } = picture;
      if (!clock || clock.half <= this.kickoffHalf || clock.half > 2) return;
      // Consume the opportunity even on a silent replay or a cold cache.
      this.kickoffHalf = clock.half;
      if (!score || clock.siren || clock.finished || events.some(e => callerInterruption(e.kind))) return;
      if (clock.half === 1) return { opener: cue.finals.opening };
      const side = cue.finals.side;
      const lead = score[side] - score[side === 'home' ? 'away' : 'home'];
      if (lead < 0 || trial === 'straight'
        || (2 * this.halfMinutes - clock.minute <= CLOSE_LATE_MINUTES && lead <= CLOSE_MARGIN)) return;
      if (!this.reserve(2, picture.tick, 'shelf')) return;
      return { opener: 'shelf' };
    }
    const options = this.banter?.situations;
    const moment = options && this.situations.observe(key, picture);
    const situation = moment && options?.[moment];
    const scrum = key === 'scrum:knock-on';
    const conversion = key === this.banter?.event;
    const cover = key === 'tackle:try-saver' || key === 'tackle:ankle-tap' || key === 'tackle:cover';
    const reaction = key === this.banter?.contactEvent ? 'contact'
      : this.banter && (cover ? 'cover' : key === 'step' ? 'step' : undefined);
    if (!situation && !reaction && !conversion && !scrum && (!cue?.payoff || cue.milestone || cue.story)) return cue;
    const { clock, score, tick, events } = picture;
    const joke = situation ?? reaction ?? (conversion ? 'conversion' : scrum ? 'scrum' : 'payoff');
    // Only the optional reading is gated. Playback can still use the event
    // key and its ordinary cue. Leave the original coach eligibility intact.
    if ((situation || reaction || conversion) && (trial === 'straight' || clock?.siren || clock?.finished)) return cue;
    if (!clock || !score || clock.half > 2
      || (2 * this.halfMinutes - clock.minute <= CLOSE_LATE_MINUTES && Math.abs(score.home - score.away) <= CLOSE_MARGIN)
      || events.some(e => callerInterruption(e.kind) && !(moment === 'penalties' && e.kind === 'penalty'))) return reaction ? cue : undefined;
    if ((reaction || situation) && events.some(e => e.kind === 'try' || e.kind === 'line-break' || e.kind === 'handover')) return cue;
    if (!situation && scrum && (trial === 'straight' || (!trial && variantIndex(3, this.seed, key, tick, 0) !== 0))) return;
    if (!this.reserve(clock.half, tick, joke)) return reaction ? cue : undefined;
    if (situation) return { situation };
    if (reaction) return { reaction };
    if (conversion) return { conversionJoke: true };
    if (!scrum) return cue;
    const index = variantIndex(scrumCaptions.length, this.seed, 'scrum-caption', tick, 0);
    return { scrumJoke: scrumCaptions[index]! };
  }
}
