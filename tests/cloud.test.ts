import { describe, it, expect, afterEach } from 'vitest';
import { CloudSave, type CloudHost, type CloudState } from '../src/game/cloud';

type Body = Record<string, unknown>;
function fakeClaude(store: Map<string, Body>, opts: { failWrite?: string } = {}) {
  const db = {
    doc: (path: string) => ({
      get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
      set: async (b: Body) => {
        if (opts.failWrite) throw { code: opts.failWrite };
        store.set(path, JSON.parse(JSON.stringify(b)));
      },
    }),
  };
  const user = { id: async () => 'u1' };
  (globalThis as { claude?: unknown }).claude = { use: async (n: string) => (n === 'db' ? db : n === 'user' ? user : null) };
}
function host(init: { json: string; fresh: boolean; at: number }) {
  const h = { json: init.json, adopted: '' as string, states: [] as CloudState[] };
  const api: CloudHost = {
    json: () => h.json,
    isFresh: () => init.fresh,
    localAt: () => init.at,
    adopt: (j) => {
      h.adopted = j;
      h.json = j;
      return true;
    },
    onState: (s) => h.states.push(s),
  };
  return { h, api };
}
const PATH = 'data/users/u1/save';

afterEach(() => {
  delete (globalThis as { claude?: unknown }).claude;
});

describe('cloud save', () => {
  it('does nothing without the claude runtime (hosted builds)', async () => {
    const { h, api } = host({ json: '{"xp":1}', fresh: false, at: 1 });
    const c = new CloudSave(api);
    await c.start();
    expect(c.state).toBe('off');
    expect(h.states).toEqual([]);
  });

  it('a fresh device adopts the saved game', async () => {
    const store = new Map<string, Body>([[PATH, { v: 1, save: '{"xp":500}', at: 10 }]]);
    fakeClaude(store);
    const { h, api } = host({ json: '{"xp":0}', fresh: true, at: 999 });
    await new CloudSave(api).start();
    expect(h.adopted).toBe('{"xp":500}');
  });

  it('a newer cloud save replaces an older local one, and an older one never does', async () => {
    const store = new Map<string, Body>([[PATH, { v: 1, save: '{"xp":500}', at: 10 }]]);
    fakeClaude(store);
    const older = host({ json: '{"xp":100}', fresh: false, at: 5 });
    await new CloudSave(older.api).start();
    expect(older.h.adopted).toBe('{"xp":500}');
    const newer = host({ json: '{"xp":900}', fresh: false, at: 20 });
    await new CloudSave(newer.api).start();
    expect(newer.h.adopted).toBe('');
    expect(store.get(PATH)?.save).toBe('{"xp":900}');
  });

  it('keeps the local save when the viewer may not write (view-only sharing)', async () => {
    fakeClaude(new Map(), { failWrite: 'invalid_argument' });
    const { api } = host({ json: '{"xp":1}', fresh: false, at: 1 });
    const c = new CloudSave(api);
    await c.start();
    expect(c.state).toBe('off');
  });

  it('writes the latest state after changes', async () => {
    const store = new Map<string, Body>();
    fakeClaude(store);
    const { h, api } = host({ json: '{"xp":1}', fresh: false, at: 1 });
    const c = new CloudSave(api);
    await c.start();
    h.json = '{"xp":2}';
    c.mark();
    await c.flush();
    expect(store.get(PATH)?.save).toBe('{"xp":2}');
    expect(c.state).toBe('synced');
  });
});
