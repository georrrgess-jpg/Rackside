/**
 * Cloud save for the published artifact: each player's save is kept in their own private document in the
 * artifact's database (`data/users/<id>/save`), so progress survives reloads, cleared browser storage and
 * other devices. The browser copy stays the fast local save; the cloud copy follows it a moment later.
 *
 * Only active where the claude.ai viewer grants `db` and `user` (the artifact build declares both). Hosted
 * builds and viewers without data access keep the local save exactly as before.
 */

type Snap = { exists: boolean; data(): Record<string, unknown> | undefined };
type DocRef = { get(): Promise<Snap>; set(d: Record<string, unknown>): Promise<void> };
type DbApi = { doc(path: string): DocRef };
type UserApi = { id(): Promise<string | null> };
type ClaudeRuntime = { use(name: string): Promise<unknown> };

export type CloudState = 'off' | 'connecting' | 'synced' | 'saving' | 'error';

export interface CloudHost {
  /** the current save as JSON */
  json(): string;
  /** whether the local save is a brand-new one (nothing played on this device) */
  isFresh(): boolean;
  /** when the local save last changed (ms), 0 if unknown */
  localAt(): number;
  /** adopt a newer save from the cloud; return false to keep the local one */
  adopt(json: string, at: number): boolean;
  /** state changed (for Settings) */
  onState(s: CloudState): void;
}

const DOC_VERSION = 1;
const MAX_BYTES = 240_000; // documents are capped at 256 KiB
const WRITE_DELAY = 1500;

export class CloudSave {
  state: CloudState = 'off';
  private ref: DocRef | null = null;
  private dirty = false;
  private timer = 0;
  private writing: Promise<void> | null = null;
  private lastSent = '';
  private dead = false;
  private retried = false;

  constructor(private host: CloudHost) {}

  /** connect, reconcile local and cloud, then keep the cloud copy current */
  async start(): Promise<void> {
    const claude = (globalThis as { claude?: ClaudeRuntime }).claude;
    if (!claude || typeof claude.use !== 'function') return;
    this.set('connecting');
    try {
      const [db, user] = (await Promise.all([claude.use('db'), claude.use('user')])) as [DbApi | null, UserApi | null];
      const id = db && user ? await user.id() : null;
      if (!db || !id) return this.set('off');
      this.ref = db.doc(`data/users/${id}/save`);
      const snap = await withTimeout(this.ref.get(), 10_000);
      const body = snap.exists ? snap.data() : undefined;
      const cloudJson = typeof body?.save === 'string' ? body.save : '';
      const cloudAt = typeof body?.at === 'number' ? body.at : 0;
      if (cloudJson && (this.host.isFresh() || cloudAt > this.host.localAt()) && this.host.adopt(cloudJson, cloudAt)) {
        this.lastSent = cloudJson;
        this.set('synced');
        return;
      }
      // the local save is the newer one (or the cloud is empty): send it up
      this.set('synced');
      this.mark();
      await this.flush();
    } catch (e) {
      // never write before the cloud copy has been read: a newer save there must not be overwritten
      this.ref = null;
      this.fail(e);
      if (!this.dead && !this.retried) {
        this.retried = true;
        (setTimeout as (f: () => void, ms: number) => number)(() => void this.start(), 15_000);
      }
    }
  }

  /** the local save changed: write it to the cloud after a short pause */
  mark(): void {
    if (!this.ref || this.dead) return;
    this.dirty = true;
    if (!this.timer) this.timer = (setTimeout as (f: () => void, ms: number) => number)(() => void this.flush(), WRITE_DELAY);
  }

  /** write now if anything is pending (page hidden or closing) */
  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = 0;
    if (!this.ref || this.dead || !this.dirty) return;
    // one write at a time per document: wait for the one in flight, then send the latest state
    if (this.writing) {
      await this.writing;
      return this.flush();
    }
    this.dirty = false;
    const json = this.host.json();
    if (json === this.lastSent) return;
    if (json.length > MAX_BYTES) return this.fail({ code: 'too_large' });
    this.set('saving');
    const ref = this.ref;
    this.writing = ref
      .set({ v: DOC_VERSION, save: json, at: Date.now() })
      .then(() => {
        this.lastSent = json;
        if (!this.dirty) this.set('synced');
      })
      .catch((e) => {
        const code = (e as { code?: string })?.code;
        if (code === 'unavailable' || code === 'resource_exhausted') {
          // transient: try again shortly
          this.dirty = true;
          this.set('error');
          if (!this.timer) this.timer = (setTimeout as (f: () => void, ms: number) => number)(() => void this.flush(), 4000 + Math.random() * 2000);
        } else this.fail(e);
      })
      .finally(() => {
        this.writing = null;
      });
    await this.writing;
  }

  private fail(e: unknown): void {
    const code = (e as { code?: string })?.code;
    // a viewer who cannot write (view-only sharing), a revoked grant or a save too big: keep local only
    if (code === 'invalid_argument' || code === 'revoked' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed' || code === 'too_large' || code === 'quota_exceeded') this.dead = true;
    this.set(this.dead ? 'off' : 'error');
  }

  private set(s: CloudState): void {
    if (this.state === s) return;
    this.state = s;
    this.host.onState(s);
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject({ code: 'unavailable' }), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}
