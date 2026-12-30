// src/match/aussie/words/plain.ts — the lab's event feed: one flat sentence an event, for a person
// checking the sim against what they are told. No jokes and no picking and choosing; every event gets a
// line and the same event always gets the same one.
import { saidMetres } from '../ground';
import { SPOTS } from '../sheets';
import { points, type AussieEvent } from '../snapshot';
import { nameOf, type Teams } from './names';

const CALL_WORDS = { long: 'the long ball', slow: 'slowing it down', extra: 'an extra man back' } as const;

export function plainLine(e: AussieEvent, teams: Teams): string {
  const man = e.man === null ? 'Nobody' : nameOf(teams, e.man);
  const other = e.other === null ? null : nameOf(teams, e.other);
  const team = e.side ? teams[e.side].name : 'Nobody';
  const metres = e.metres === undefined ? '' : ` from ${saidMetres(e.metres, 5)} metres`;
  const spot = (i: 0 | 1): string => (e.spots ? SPOTS[e.spots[i]]!.name.toLowerCase() : 'a new spot');
  const score = e.score ? ` ${(['home', 'away'] as const).map((s) => `${teams[s].name} ${e.score![s].goals}.${e.score![s].behinds} (${points(e.score![s])})`).join(', ')}.` : '';
  const and = (...bits: (string | false | undefined | null)[]): string => bits.filter(Boolean).join(', ');
  switch (e.kind) {
    case 'passage': return 'The ball is in the middle for a bounce.';
    case 'bounce': return 'The umpire bounces the ball.';
    case 'tap': return e.away ? `${man} wins the tap${other ? ` to ${other}` : ''}.` : `${man} wins the tap${other ? ` over ${other}` : ''}, and it spills.`;
    case 'clearance': return `${man} clears it for ${team}.`;
    case 'gather': return `${man} picks it up${e.contested ? ' in a contest' : ''}.`;
    case 'kick': return `${and(`${man} kicks${other ? ` to ${other}` : ''}${e.metres === undefined ? '' : `, ${saidMetres(e.metres, 5)} metres`}`, e.inside50 && 'inside fifty', e.across && 'across the ground')}.`;
    case 'handball': return `${man} handballs${other ? ` to ${other}` : ''}${e.away ? ' out of the tackle' : ''}.`;
    case 'run-bounce': return `${man} takes a bounce on the run.`;
    case 'mark': return `${and(`${man} marks${other && e.contested ? ` over ${other}` : ''}`, e.grab && 'a big grab', e.contested && !e.grab && 'contested', e.intercept && 'an intercept', e.led && 'on the lead')}.`;
    case 'spoil': return `${man} spoils${other ? ` ${other}` : ''}.`;
    case 'drop': return `${man} drops the mark${other ? `, with ${other} on him` : ''}.`;
    case 'tackle': return `${man} tackles ${other ?? 'his man'}${e.away ? ', who gets a handball off' : ', and the ball spills'}.`;
    case 'rebound': return `${team} bring it out of their back half.`;
    case 'set-shot': return `${man} goes back for a set shot${metres}.`;
    case 'shot': return `${man} ${e.how === 'snap' ? 'snaps' : 'shoots'}${metres}${e.how === 'run' ? ' on the run' : ''}.`;
    case 'goal': return `Goal to ${e.man === null ? team : man}.${score}`;
    case 'behind': return `${e.man === null ? `Rushed behind to ${team}` : `Behind to ${man}`}${e.post ? ', off the post' : ''}.${score}`;
    case 'out': return e.full ? `Out on the full off ${man}.` : e.man === null ? 'Out of bounds.' : `Out of bounds, last touched by ${man}.`;
    case 'time': return `The siren goes${e.man === null ? '' : `, and ${man} still has his kick`}.`;
    case 'swap': return `${man} to ${spot(0)}, ${other ?? 'the other man'} to ${spot(1)}.`;
    case 'call': return `${team} call for ${CALL_WORDS[e.call ?? 'long']}${e.man === null ? '' : `, and ${man} drops back`}.`;
    case 'call-off': return `${team} are done with ${CALL_WORDS[e.call ?? 'long']}${e.why === 'done' ? ', three entries on' : ''}.`;
    case 'end': return `Full time.${score}`;
    case 'quarter-start': return 'The quarter starts.';
    case 'quarter-end': return `The quarter ends.${score}`;
    case 'throw-in': return 'The boundary umpire throws it in.';
    case 'ball-up': return 'The umpire balls it up.';
    case 'kick-in': return `${e.man === null ? team : man} kicks in after the behind.`;
    case 'free': return `Free kick to ${e.man === null ? team : man}${other ? ` against ${other}` : ''}.`;
  }
}
