import { describe, expect, it } from 'vitest';
import { pollCoachCall, setCoachSpeed } from '../../scripts/e2e-coach-call.mjs';

const made = { call: 'hit-up', made: true, badge: 'Hit-up', lit: true };
describe('QA match speed around a coach call', () => {
  const blocked = Object.assign(new Error('speed button covered'), { name: 'TimeoutError' });
  const live = {
    halfTimePending: async () => false,
    playHalfTime: async () => { throw new Error('unexpected half-time'); },
    finished: async () => false,
  };
  it('continues the half once when the first tap lands but the next hits the sheet', async () => {
    let pending = false;
    let speed = 1;
    const actions: string[] = [];
    const restored = await setCoachSpeed(8, {
      ...live,
      halfTimePending: async () => pending,
      playHalfTime: async () => { actions.push('Continue'); pending = false; },
      matchSpeed: async target => {
        actions.push(`${speed}→${target}`);
        if (speed === 1) { speed = 2; pending = true; throw blocked; }
        speed = target;
      },
    });
    expect(restored).toBe(true);
    expect(actions).toEqual(['1→8', 'Continue', '2→8']);
    expect(speed).toBe(8);
  });
  it('plays an already open half-time before trying the button', async () => {
    const actions: string[] = [];
    await setCoachSpeed(1, { ...live, halfTimePending: async () => true,
      playHalfTime: async () => { actions.push('Continue'); },
      matchSpeed: async speed => { actions.push(`×${speed}`); } });
    expect(actions).toEqual(['Continue', '×1']);
  });
  it('stops at a real final whistle, including one during the tap', async () => {
    let over = false;
    let attempts = 0;
    const options = { ...live, finished: async () => over,
      matchSpeed: async () => { attempts++; over = true; throw blocked; } };
    expect(await setCoachSpeed(8, options)).toBe(false);
    expect(await setCoachSpeed(8, options)).toBe(false);
    expect(attempts).toBe(1);
  });
  it('propagates an unrelated timeout, a wrong speed and a failed retry', async () => {
    await expect(setCoachSpeed(8, { ...live, matchSpeed: async () => { throw blocked; } })).rejects.toBe(blocked);
    let pending = false;
    const options = { ...live, halfTimePending: async () => pending, playHalfTime: async () => { pending = false; } };
    await expect(setCoachSpeed(8, { ...options, matchSpeed: async () => {
      pending = true; throw new Error('wrong speed');
    } })).rejects.toThrow('wrong speed');
    pending = false;
    let attempts = 0;
    await expect(setCoachSpeed(8, { ...options, matchSpeed: async () => {
      attempts++; pending = true; throw blocked;
    } })).rejects.toBe(blocked);
    expect(attempts).toBe(2);
  });
});

describe('QA coach-call polling across half-time', () => {
  it('continues a half-time sheet that appears after the initial check, then requires a real call', async () => {
    let halfTime = false; let continued = 0; let attempts = 0;
    const events: string[] = [];
    const result = await pollCoachCall({
      halfTimePending: async () => { events.push('check'); return halfTime; },
      playHalfTime: async () => { events.push('continue'); continued++; halfTime = false; },
      attemptCall: async () => {
        events.push('call'); attempts++;
        // Reproduce QA: replay restores the half-time tick; its card appears
        // between the initial check and the first attempt at the coach tray.
        if (attempts === 1) { halfTime = true; return null; }
        return continued === 1 ? made : null;
      },
      wait: async () => { events.push('wait'); }, attempts: 3,
    });
    expect(result).toEqual({ call: made, empty: 1, refused: [] });
    expect(events).toEqual(['check', 'call', 'wait', 'check', 'continue', 'call']);
    expect(continued).toBe(1);
  });
  it('continues half-time already present before the first attempt', async () => {
    let pending = true; let continued = 0;
    const result = await pollCoachCall({ halfTimePending: async () => pending,
      playHalfTime: async () => { pending = false; continued++; }, attemptCall: async () => made, wait: async () => {} });
    expect(result.call).toEqual(made); expect(continued).toBe(1);
  });
  it('stops without exhausting attempts when full time removes the coach tray mid-poll', async () => {
    let attempts = 0; let fullTime = false; const waits: number[] = [];
    const result = await pollCoachCall({
      halfTimePending: async () => false,
      playHalfTime: async () => { throw new Error('unexpected half-time'); },
      attemptCall: async () => { attempts++; fullTime = attempts === 2; return null; },
      finished: async () => fullTime,
      wait: async ms => { waits.push(ms); }, attempts: 5,
    });
    expect(result).toEqual({ call: null, finished: true, empty: 2, refused: [] });
    expect(attempts).toBe(2); expect(waits).toEqual([250]);
  });
  it('does not turn a permanently empty tray into a passing call or extend the attempt bound', async () => {
    let attempts = 0; const waits: number[] = [];
    const result = await pollCoachCall({ halfTimePending: async () => false,
      playHalfTime: async () => { throw new Error('unexpected'); }, attemptCall: async () => { attempts++; return null; },
      wait: async ms => { waits.push(ms); }, attempts: 3 });
    expect(result).toEqual({ call: null, empty: 3, refused: [] });
    expect(attempts).toBe(3); expect(waits).toEqual([250, 250, 250]);
  });
  it('retains refused attempts and propagates a broken half-time interaction', async () => {
    const result = await pollCoachCall({ halfTimePending: async () => false, playHalfTime: async () => {},
      attemptCall: async () => ({ ...made, made: false }), wait: async () => {}, attempts: 2 });
    expect(result).toEqual({ call: null, empty: 0, refused: ['hit-up', 'hit-up'] });
    await expect(pollCoachCall({ halfTimePending: async () => true,
      playHalfTime: async () => { throw new Error('Continue not tappable'); }, attemptCall: async () => made, wait: async () => {} })).rejects.toThrow('Continue not tappable');
  });
});
