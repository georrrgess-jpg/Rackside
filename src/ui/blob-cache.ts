/**
 * Blob URL caches with a size cap (V22). Baked art (cue images, loupes, trim previews, venue backdrops) is kept as
 * blob: URLs; without a cap and without revoking, every bake stayed in memory for the whole session.
 *
 * Eviction takes the least recently used entry whose URL is not on screen right now, and revokes it. A URL that an
 * element still shows is never revoked here, so nothing visible can break; it is skipped until it is unused.
 */

/** is a blob: URL shown by any element right now (an <img> src, or an inline background)? */
export function blobInUse(u: string): boolean {
  if (!u || !u.startsWith('blob:') || typeof document === 'undefined') return false;
  try {
    return !!document.querySelector(`img[src="${u}"], [style*="${u}"]`);
  } catch {
    return true;
  }
}

/** revoke a blob: URL once nothing shows it (checked now, then again a few seconds later if it is still on screen) */
export function revokeWhenUnused(u: string, tries = 6): void {
  if (!u || !u.startsWith('blob:') || typeof URL?.revokeObjectURL !== 'function') return;
  if (!blobInUse(u)) {
    URL.revokeObjectURL(u);
    return;
  }
  if (tries > 0 && typeof window !== 'undefined') window.setTimeout(() => revokeWhenUnused(u, tries - 1), 5000);
}

/**
 * A capped key -> blob URL map. `onEvict` lets the owner forget derived state (a "baked" flag) for an evicted key.
 * Entries that are '' (a failed bake) are kept like any other.
 */
export class BlobCache {
  private m = new Map<string, string>();
  constructor(
    readonly max: number,
    private onEvict?: (key: string) => void,
  ) {}
  get size(): number {
    return this.m.size;
  }
  has(k: string): boolean {
    return this.m.has(k);
  }
  /** read and mark as recently used */
  get(k: string): string | undefined {
    const u = this.m.get(k);
    if (u !== undefined) {
      this.m.delete(k);
      this.m.set(k, u);
    }
    return u;
  }
  /** store (a different URL under the same key frees the old one once it is off screen) */
  set(k: string, u: string): void {
    const old = this.m.get(k);
    this.m.delete(k);
    this.m.set(k, u);
    if (old && old !== u) revokeWhenUnused(old);
    this.trim(k);
  }
  /** drop a key; its URL is revoked once nothing shows it */
  delete(k: string): void {
    const old = this.m.get(k);
    this.m.delete(k);
    if (old) revokeWhenUnused(old);
  }
  /** `keep`: the entry just stored (its owner is about to show it, so it is never the one evicted) */
  private trim(keep: string): void {
    if (this.m.size <= this.max) return;
    for (const [k, u] of this.m) {
      if (this.m.size <= this.max) break;
      if (k === keep || blobInUse(u)) continue;
      this.m.delete(k);
      if (u && u.startsWith('blob:')) URL.revokeObjectURL?.(u);
      this.onEvict?.(k);
    }
  }
}
