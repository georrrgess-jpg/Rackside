/** V11 After Hours UI: markup and actions that need no browser (hub, locks, rewards, Saved Shots, plugin wiring). */
import { describe, it, expect } from 'vitest';
import { newSave, type SaveData } from '../src/game/save';
import { LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS } from '../src/game/chapters-v11';
import { commitLeave, commitEncounterWin, addShot } from '../src/game/v11';
import { ACTIONS, SCREENS, slot } from '../src/ui/plugins';
import { homeScreen } from '../src/ui/screens';
import { ENGINE_VERSION } from '../src/core/table';
import '../src/features';
import { hubScreen, shotsScreen, ahUi } from '../src/features/afterhours';

const open = (): SaveData => ({ ...newSave(0), xp: 20, onboarding: { ...newSave(0).onboarding, tutorial: 'done' } });
const host = (s: SaveData) => ({ data: s, root: {}, screen: 'afterhours', persist() {}, render() {}, go() {}, toast() {}, reducedMotion: () => true, ctl: null }) as never;

describe('After Hours UI', () => {
  it('registers its screens, slots and actions', () => {
    expect(SCREENS.afterhours).toBeTruthy();
    expect(SCREENS['ah-shots']).toBeTruthy();
    for (const a of ['ah-line', 'ah-slot', 'ah-enc', 'ah-enc-go', 'ah-next', 'ah-save-shot', 'ah-try', 'ah-del-yes', 'ah-equip']) expect(ACTIONS[a], a).toBeTypeOf('function');
    expect(slot('mode-afterhours', open())).toContain('After Hours');
  });

  it('locked save: hub and Home tile say how it opens, nothing is startable', () => {
    const s = newSave(0);
    expect(hubScreen(host(s))).toContain('Finish the first lesson');
    expect(slot('mode-afterhours', s)).toContain('locked');
    expect(slot('home-ah', s)).toBe('');
  });

  it('hub shows the objective with a big button and all six layouts directly selectable', () => {
    const s = open();
    const html = hubScreen(host(s));
    expect(html).toContain('Next up');
    expect(html).toContain('ah-obj-go');
    expect(LEAVE_LAYOUTS.length).toBe(6);
    for (const l of LEAVE_LAYOUTS) expect(html).toContain(`data-act="ah-line:${l.id}"`);
    expect(html.match(/ah-line rec/g)?.length).toBe(1);
    expect(slot('home-ah', s)).toContain('ah-go:');
  });

  it('every Board card and slot is playable, and the spotlight card is first', () => {
    ahUi.tab = 'board';
    const html = hubScreen(host(open()));
    for (const c of BOARD_CARDS) for (let i = 0; i < 3; i++) expect(html).toContain(`data-act="ah-slot:${c.id}:${i}"`);
    expect(html).toContain('This week');
    expect(html).toContain('All cards');
    ahUi.tab = 'lines';
  });

  it('Velvet: locked encounters name the exact requirement, unlocked ones start', () => {
    ahUi.tab = 'velvet';
    const s = open();
    let html = hubScreen(host(s));
    expect(html).toContain('Clear any two Leave Lines at Bronze');
    commitLeave(s, LEAVE_LAYOUTS[0].id, 1, {});
    commitLeave(s, LEAVE_LAYOUTS[1].id, 1, {});
    html = hubScreen(host(s));
    expect(html).toContain(`data-act="ah-enc:${ENCOUNTERS[0].id}"`);
    expect(html).toContain(`Win ${ENCOUNTERS[0].name}`);
    commitEncounterWin(s, ENCOUNTERS[0].id);
    expect(hubScreen(host(s))).toContain('Won');
    ahUi.tab = 'lines';
  });

  it('collection counts owned items out of 8 and explains locks', () => {
    const html = hubScreen(host(open()));
    expect(html).toContain('After Hours 0 / 8');
    expect(html).toContain('ah-why:');
  });

  it('Saved Shots screen: four slots, damaged clip shows a reason and only Delete', () => {
    const s = open();
    const clip = { id: 0, v: 1, e: ENGINE_VERSION, p: [[0, 2000, 2200], [1, 6000, 2200]], s: [1000, 500, 0, 0], c: -1, t: 0, h: 0, z: [3000, 2200], l: 'Potted 1' };
    const html0 = shotsScreen(host(s));
    expect(html0.match(/Empty slot/g)?.length).toBe(4);
    const id = addShot(s, clip as never);
    expect(id).toBeGreaterThan(0);
    const html = shotsScreen(host(s));
    expect(html).toContain('Try This Shot');
    expect(html).toContain(`data-act="ah-del:${id}"`);
    // an older engine clip cannot load: reason + Delete, no Try
    s.v11.shots[0] = { ...(s.v11.shots[0] as object), e: 0 } as never;
    const bad = shotsScreen(host(s));
    expect(bad).toContain('cannot be replayed');
    expect(bad).not.toContain('Try This Shot');
    expect(bad).toContain('Delete Shot');
  });

  it('Home Compete lists After Hours and Club shows the collection row', () => {
    const s = open();
    expect(homeScreen(s, true)).toContain('data-act="nav:afterhours"');
    expect(slot('club-ah', s)).toContain('0 / 8');
  });
});
