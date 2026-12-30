import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../../src/core/events';
import { createNewGame, getState, setState } from '../../../src/core/state';
import { STAFF_APPOINTMENT_PRICES, hireAttackCoach, staffWage } from '../../../src/systems/staff';
import { closeScreen } from '../../../src/ui/dom';
import { openStaffScreen } from '../../../src/ui/screens/board';
import { fmtMoney } from '../../../src/utils/money';
import { stubDocument, type StubNode } from '../stubDom';

beforeEach(() => {
  bus.clear();
  stubDocument();
  createNewGame('Staff FC', 7, { openAll: true });
});

afterEach(() => {
  closeScreen();
  bus.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Staff cards', () => {
  it('shows the wage and fee before hire, and only rolls the name from the bar', () => {
    const fee = STAFF_APPOINTMENT_PRICES.analyst;
    const wage = staffWage(getState(), 'analyst');
    setState({ money: fee });
    const screen = openStaffScreen() as unknown as StubNode;
    const analyst = () => screen.querySelector('[data-staff-card="analyst"]')!;

    expect(analyst().textContent).toContain(`${fmtMoney(wage)}/wk`);
    expect(analyst().textContent).not.toContain('appointed');
    expect(screen.querySelector('[data-staff-action]')).toBeNull();
    const rngSeed = getState().rngSeed;
    analyst().click();
    expect(analyst().attrs['aria-pressed']).toBe('true');
    expect(getState().rngSeed).toBe(rngSeed);
    expect(getState().staff).toHaveLength(0);

    const action = screen.querySelector('[data-staff-action="analyst"]')!;
    expect(action.textContent).toBe(`Hire · ${fmtMoney(fee)}`);
    action.click();
    const member = getState().staff[0]!;
    expect(member.wage).toBe(wage);
    expect(getState().money).toBe(0);
    expect(analyst().textContent).toContain(`${member.name} · appointed`);
    expect(screen.querySelector('[data-staff-action="analyst"]')!.textContent).toBe('Release');
  });

  it('shows why a hire is blocked', () => {
    setState({ money: 0 });
    const screen = openStaffScreen() as unknown as StubNode;
    const analyst = screen.querySelector('[data-staff-card="analyst"]')!;
    analyst.click();
    expect(analyst.attrs['aria-disabled']).toBe('true');
    expect(screen.querySelector('[data-staff-action="analyst"]')!.disabled).toBe(true);
    expect(screen.querySelector('.nrl-shop-reason')!.textContent).toBe('Not enough cash');
  });

  it('is SQUAD\'s third tab, and sends the empty attack coach\'s job to Plays, where he sits beside his plays', () => {
    const opened: string[] = [];
    bus.on('ui:openScreen', ({ id }) => opened.push(id));
    const screen = openStaffScreen() as unknown as StubNode;
    expect(screen.querySelector('.nrl-sq-tabs')!.querySelectorAll('[data-seg]').map(b => b.textContent)).toEqual(['Players', 'Recruit', 'Staff']);
    expect(screen.querySelector('[data-seg="staff"]')!.attrs['aria-pressed']).toBe('true');
    expect(screen.querySelectorAll('[data-staff-card]').map(b => b.attrs['data-staff-card'])).toEqual(['assistantCoach', 'analyst', 'welfare', 'attackCoach']);
    screen.querySelector('[data-staff-card="attackCoach"]')!.click();
    const go = screen.querySelector('[data-staff-action="attackCoach"]')!;
    expect(go.textContent).toBe('Open Plays');
    go.click();
    expect(opened).toEqual(['plays']);
  });

  it('shows every job before round 4, locked with when it opens', () => {
    createNewGame('Early FC', 7);
    const screen = openStaffScreen() as unknown as StubNode;
    for (const card of screen.querySelectorAll('[data-staff-card]')) {
      expect(card.attrs['aria-disabled']).toBe('true');
      expect(card.textContent).toContain('Opens at round 4');
      card.click();
      expect(screen.querySelector('[data-staff-action]')!.disabled).toBe(true);
    }
  });

  it('releases the attack coach in two taps', () => {
    hireAttackCoach('direct');
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const screen = openStaffScreen() as unknown as StubNode;
    screen.querySelector('[data-staff-card="attackCoach"]')!.click();
    const release = screen.querySelector('[data-staff-action="attackCoach"]')!;
    release.click();
    expect(release.textContent).toBe('Really release?');
    expect(getState().staff).toHaveLength(1);
    now.mockReturnValue(1300);
    release.click();
    expect(getState().staff).toEqual([]);
  });
});
