/**
 * V19: a one-slot callback the Scene fires after it really painted a frame (idle frames never call it), plus the
 * table's on-screen rectangle (CSS px, rails included) so a recorder can crop to it.
 */
export const frameTap: { fn: (() => void) | null; table: { x: number; y: number; w: number; h: number } | null } = { fn: null, table: null };
