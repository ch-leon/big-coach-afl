// src/art/match/artWorker.ts — a Web Worker that paints a fixture's match art off
// the main thread (N10.5, #154): receives the field offset and the two kits, posts
// back the FixtureArt with its pixel buffers transferred (not copied). A `warm`
// message paints the ground ahead (the same for every fixture), with no reply, and a
// `title` one paints the still behind the title screen (#1723). It imports the pure
// match art only: no Phaser, no game state, no DOM.
import { fixtureArtBuffers, paintFixtureArt, type FixtureKits } from './fixtureArt';
import { paintPitchWear } from './pitchWear';
import type { StadiumSigns } from '../../content/pack';
import { paintTitleGround } from './titleGround';
import { warmGround, setStadiumSigns, type GroundLook } from './stadium';

type ArtRequest = ({ warm: number } | { title: number; kits: FixtureKits } | { offsetX: number; kits: FixtureKits; ground?: GroundLook; turf?: boolean }) & { signs?: StadiumSigns };

self.onmessage = (e: MessageEvent<ArtRequest>): void => {
  if (e.data.signs) setStadiumSigns(e.data.signs);
  if ('warm' in e.data) {
    warmGround(e.data.warm);
    return;
  }
  if ('title' in e.data) {
    const still = paintTitleGround(e.data.title, e.data.kits);
    self.postMessage(still, { transfer: [still.data.buffer as ArrayBuffer] });
    return;
  }
  const art = paintFixtureArt(e.data.offsetX, e.data.kits, e.data.ground);
  const transfer = fixtureArtBuffers(art);
  if (e.data.turf) {
    // Weather is drawn at kick-off. Send every condition with the first fixture.
    const turf = paintPitchWear();
    for (const patches of Object.values(turf)) for (const { buf } of patches) transfer.push(buf.data.buffer as ArrayBuffer);
    self.postMessage({ ...art, turf }, { transfer });
  } else self.postMessage(art, { transfer });
};
