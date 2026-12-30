import type Phaser from 'phaser';
import { CONTACT_FOOT, CONTACT_X } from '../../../art/prototype/contact';
import type { ContactAnimation } from '../../../match/view/contactAnimation';
import type { ContactLayout } from '../../../match/view/contactLayout';
import { highlight } from './highlights';
import { catchHighlight } from './catchHighlight';
import { drawRockets } from './rocketBoots';
import type { CarryPose } from '../chibi/carry';
import { hitHighlight } from './hitHighlight';
import { tryHighlight } from './tryHighlight';
import { TRY_LANDING } from './tryDive';
import type { TrialContactPose } from './hold';

/** One layer under the players. Sample every clod from match time so a replay,
 * pause or seek never leaves particles running across the next play. */
export class ImpactTurf {
  private layer?: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene, private readonly wet = false) {}

  clear() {
    if (this.layer?.visible) this.layer.clear().setVisible(false);
  }

  destroy() {
    this.layer?.destroy();
    delete this.layer;
  }

  private canvas() {
    this.layer ??= this.scene.add.graphics().setDepth(-79_997);
    return this.layer.setVisible(true);
  }

  /** Only the current footprint. Two broken edges keep it distinct from a
   * possession ring or the solid shadow of an airborne ball. */
  private skid(x: number, y: number, dir: number, length: number, alpha: number) {
    const g = this.canvas(), start = Math.round(x) - (dir > 0 ? length : 0);
    const v = Math.round(y);
    g.fillStyle(0x153834, .58 * alpha).fillRect(start, v - 1, length, 3)
      .fillRect(start + 3, v + 2, length - 6, 1);
    g.fillStyle(0x9ed8cc, .68 * alpha).fillRect(start + 2, v - 1, 5, 1)
      .fillRect(start + length - 6, v + 1, 4, 1);
  }

  private spray(x: number, y: number, dir: number, age: number, strength: number) {
    if (age < 0 || age >= 9) return;
    const g = this.canvas();
    if (this.wet) {
      // Two low fans of spray. The wake is wider and trails the boot or hip.
      for (let i = 0; i < 14; i++) {
        const t = (age - (i % 3) * .4) / (5 + i % 4);
        if (t < 0 || t >= 1) continue;
        const side = i % 3 ? -dir : dir;
        const run = (i % 3 ? 22 : 12) + (i * 7 % 13);
        const u = Math.round(x + side * (5 + run * strength * t));
        const v = Math.round(y + (i * 5 % 9 - 4) * t - (3 + i % 6) * strength * 4 * t * (1 - t));
        g.fillStyle(0x296b75, .85 * (1 - t)).fillRect(u, v + 1, 2, 1);
        g.fillStyle(i % 2 ? 0xdbfff8 : 0x87dbea, 1 - t * t).fillRect(u, v, t < .55 ? 3 : 1, 1);
      }
      return;
    }
    for (let i = 0; i < (strength < .7 ? 8 : 17); i++) {
      const t = (age - (i % 3) * .45) / (5 + i % 4);
      if (t < 0 || t >= 1) continue;
      const across = (i * 7 % 17) - 8;
      // Even a small clod needs to clear the silhouette. Keep it low.
      const drift = (4 + i * 11 % 21) * Math.max(.85, strength) * t;
      const rise = (4 + (i * 3 % 9)) * strength * 4 * t * (1 - t);
      const u = Math.round(x - dir * drift + across * .8);
      const v = Math.round(y + across * t - rise);
      const width = i % 3 === 0 ? 2 : 1;
      g.fillStyle(0x4e3626, 1 - t * .7).fillRect(u, v, width, 1);
      g.fillStyle(i % 2 ? 0xbedd65 : 0x93be54, 1 - t).fillRect(u, v - 1, width, 1);
    }
  }

  rockets(x: number, y: number, age: number, lift: number, pose: CarryPose, left: boolean) {
    drawRockets(this.canvas(), x, y, age, lift, pose, left);
  }

  wings(x: number, y: number, age: number, shoulderHeight: number) {
    catchHighlight(this.canvas(), x, y, age, shoulderHeight);
  }

  comet(x: number, y: number, dir: number, age: number, lift: number) {
    tryHighlight(this.canvas(), x, y, dir, age, lift);
  }

  slide(x: number, y: number, dir: number, age: number, reduced = false) {
    const t = age - TRY_LANDING;
    if (t < 0 || t >= 11) return;
    if (this.wet) {
      this.skid(x - dir * 4, y, dir, reduced ? 19 : Math.min(32, 12 + Math.round(t * 5)), reduced ? 1 : 1 - t / 11);
      if (!reduced) this.spray(x - dir * 9, y, dir, t, 1.25);
      return;
    }
    if (reduced) return;
    const g = this.canvas();
    const width = Math.min(26, Math.round(7 + t * 4));
    for (const row of [-2, 2]) {
      const start = Math.round(x - dir * 5 - (dir > 0 ? width : 0));
      g.fillStyle(0x203c22, .55 * (1 - t / 11)).fillRect(start, Math.round(y + row), width, 1);
    }
    this.spray(x - dir * 10, y, dir, t, 1.25);
    this.spray(x - dir * 6, y + 1, dir, t - 3, .65);
  }

  contact(state: ContactAnimation, layout: ContactLayout, time: number, grounded: number | undefined, reduced: boolean) {
    const { x, y, left } = layout;
    const dir = left ? -1 : 1;
    const { hip, foot, farFoot } = layout.pose.carrier.pose;
    if (grounded !== undefined && grounded >= 0 && grounded < 9) {
      const u = x + dir * (hip[0] - CONTACT_X);
      if (this.wet) this.skid(u + dir * 10, y, dir, 24, reduced ? 1 : 1 - grounded / 9);
      if (!reduced) this.spray(u, y, dir, grounded, this.wet ? 1 : .55);
    }
    if (reduced) return;
    if (state.resolvedTick === null) {
      // The lower boot bears the load. Keep the splash on that side when
      // a drag puts one foot clear of the grass.
      const drive = time - state.contact.startedTick;
      if (drive >= 6 && state.phase === 'contact') {
        const { push } = layout.pose as TrialContactPose;
        const nearPlanted = push ? push < 0 : foot[1] > farFoot[1];
        const boot = nearPlanted ? foot : farFoot;
        this.spray(x + dir * (boot[0] - CONTACT_X), y + boot[1] - CONTACT_FOOT, dir, (drive - 6) % 8, .5);
      }
      return;
    }
    const age = time - state.resolvedTick;
    if (state.kind === 'dominant') {
      if (highlight('hit', state.resolvedTick, state.contact.defenders[0]!)) {
        hitHighlight(this.canvas(), x, y, dir, Math.max(0, age));
      }
      this.spray(x, y, -dir, age, 1.15);
    } else if (state.kind === 'break') {
      const held = state.resolvedTick > state.contact.startedTick;
      this.spray(x - dir * 4, y, dir, age - (held ? 1.5 : .5), held ? 1.25 : .95);
    } else return;
    // Short impact rays outside the two silhouettes leave the carrier's hands clear.
    const t = (age - (state.kind === 'break' ? 1 : 0)) / 4;
    if (t < 0 || t >= 1) return;
    const g = this.canvas();
    const origin = x + dir * (state.kind === 'dominant' ? 5 : 0);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.05 + i * .1125);
      const length = (i % 2 ? 7 : 3) * (1 - t);
      g.fillStyle(i % 2 ? 0xffdf82 : 0xfffbe1, 1 - t);
      for (let j = 0; j < length; j++) {
        const d = 16 + 15 * t + j;
        g.fillRect(Math.round(origin + d * Math.cos(a)), Math.round(y - 15 + d * Math.sin(a) * .8), 1, 1);
      }
    }
  }
}
