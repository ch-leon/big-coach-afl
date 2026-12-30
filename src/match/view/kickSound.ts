import { bus, type Events } from '../../core/events';
import type { Snapshot } from '../core/snapshot';
import { kickCaught } from './kickLayer';
import { turfContact } from './kickMotion';

type Contact = Events['match:kick-contact'] | { kind: 'catch'; tick: number };

/** A ruling (notably 40/20 or a goal) is never another strike. */
export function kickContact(prev: Snapshot, cur: Snapshot): Contact | undefined {
  const { tick } = cur;
  const f = cur.ball.flight;
  if (tick !== prev.tick + 1) return;
  if (f?.startedTick === tick) {
    if (f.via === 'kick' || (f.rebound && cur.events.some(e => e.kind === 'charge-down'))) return { kind: 'boot', tick };
    if (f.rebound && !prev.ball.flight?.grubber) {
      if (cur.events.some(e => e.kind === 'drop')) return { kind: 'spill', tick };
      return { kind: 'turf', tick, strength: 1 };
    }
  }
  const incoming = prev.ball.flight;
  if (!incoming) return;
  if (incoming.via === 'kick' && incoming.arrivesTick === tick && cur.events.some(e => kickCaught(e, cur))) {
    return { kind: 'catch', tick };
  }
  const hit = turfContact(incoming, tick);
  return hit ? { kind: 'turf', tick: hit.tick, strength: hit.strength } : undefined;
}

/** The boot is visible on the launch frame. Hands and turf wait for the
 * interpolated ball to reach them. A fast frame may cross several ticks,
 * but a paused redraw, silent seek or replay cannot play a contact twice. */
export class KickSounds {
  private pending: { frame: Snapshot; contact: Contact } | undefined;

  step(prev: Snapshot, cur: Snapshot): void {
    this.draw(prev, 1);
    const contact = kickContact(prev, cur);
    if (!contact) return;
    if (contact.kind === 'boot') bus.emit('match:kick-contact', contact);
    else this.pending = { frame: cur, contact };
  }

  draw(frame: Snapshot, alpha: number): void {
    const pending = this.pending;
    if (!pending) return;
    if (frame !== pending.frame) {
      this.pending = undefined;
      return;
    }
    const contact = pending.contact;
    if (frame.tick - 1 + alpha < contact.tick) return;
    this.pending = undefined;
    if (contact.kind === 'catch') bus.emit('match:kick-caught', { tick: contact.tick });
    else bus.emit('match:kick-contact', contact);
  }
}
