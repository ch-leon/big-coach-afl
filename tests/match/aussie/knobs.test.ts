import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyAussie, checkAussie, listAussie, AUSSIE } from '../../../src/match/aussie/knobs';

const DOC = readFileSync(fileURLToPath(new URL('../../../docs/specs/aussie-rules-tuning.md', import.meta.url)), 'utf8');

describe('the match numbers', () => {
  it('each have a row in the tuning reference with the value the game uses', () => {
    const rows = Object.fromEntries([...DOC.matchAll(/^\| `([\w.]+)` \| (\S+) \| \S/gm)].map((m) => [m[1]!, Number(m[2])]));
    expect(rows).toEqual(Object.fromEntries(listAussie().map((k) => [k.path, k.value])));
  });
  it('can be overridden by name and put back', () => {
    const before = AUSSIE.mark.attacker;
    const undo = applyAussie({ 'mark.attacker': 44 });
    expect(AUSSIE.mark.attacker).toBe(44);
    undo();
    expect(AUSSIE.mark.attacker).toBe(before);
    expect(checkAussie({ 'mark.nope': 1 })).toHaveLength(1);
  });
});
