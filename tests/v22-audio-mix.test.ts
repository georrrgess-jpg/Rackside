import { describe, it, expect, afterEach } from 'vitest';
import { AudioEngine } from '../src/audio/engine';
import { newSave, repair } from '../src/game/save';

describe('V22.2: sharing the phone audio with other apps', () => {
  afterEach(() => {
    delete (globalThis as { navigator?: unknown }).navigator;
    delete (globalThis as { document?: unknown }).document;
  });

  it('defaults to keeping the player\'s music playing, and an older save gets the default', () => {
    expect(newSave(1).settings.mixAudio).toBe(true);
    const old = JSON.parse(JSON.stringify(newSave(1)));
    delete old.settings.mixAudio;
    expect(repair(old).save.settings.mixAudio).toBe(true);
  });

  it('asks the browser for the ambient audio session (which mixes) while mixing, and playback when it is off', () => {
    const session = { type: 'auto' };
    (globalThis as { navigator?: unknown }).navigator = { userAgent: 'test', platform: 'x', maxTouchPoints: 0, audioSession: session };
    const e = new AudioEngine();
    e.unlock(); // no AudioContext in the test: the session is still armed first
    expect(session.type).toBe('ambient');
    e.setMix(false);
    expect(session.type).toBe('playback');
    e.setMix(true);
    expect(session.type).toBe('ambient');
  });
});
