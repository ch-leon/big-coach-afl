import { afterEach, describe, expect, it, vi } from 'vitest';
import { layoutPref } from '../../src/ui/layoutPref';

afterEach(() => vi.unstubAllGlobals());

function store(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) });
  return values;
}

describe('layoutPref', () => {
  it('reads a saved layout, and the default for nothing or an unknown value', () => {
    store({ 'aussie-sim.buildView': 'list', 'aussie-sim.recruitView': 'sideways' });
    expect(layoutPref('aussie-sim.buildView', ['cards', 'list'], 'cards').read()).toBe('list');
    expect(layoutPref('aussie-sim.recruitView', ['cards', 'list'], 'list').read()).toBe('list');
    expect(layoutPref('aussie-sim.missingView', ['cards', 'list'], 'cards').read()).toBe('cards');
  });

  it('writes the plain layout name under the key, so a pick saved before the helper still reads', () => {
    const values = store();
    const pref = layoutPref('aussie-sim.squadView', ['pitch', 'cards', 'list'], 'cards');
    pref.write('pitch');
    expect(values.get('aussie-sim.squadView')).toBe('pitch');
    expect(pref.read()).toBe('pitch');
  });

  it('survives device storage that throws', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    const pref = layoutPref('aussie-sim.buildView', ['cards', 'list'], 'cards');
    expect(pref.read()).toBe('cards');
    expect(() => pref.write('list')).not.toThrow();
  });
});
