/**
 * V19: a one-slot callback the Scene fires after it really painted a frame (idle frames never call it), plus the
 * table's on-screen rectangle (CSS px, rails included) so a recorder can crop to it.
 * V26: `work` is how long that paint took (ms) and `minor` is true when the frame differs from the last one only by
 * the cue's idle breath (or a slow pocket pulse), so a recorder can skip it.
 */
export const frameTap: { fn: (() => void) | null; table: { x: number; y: number; w: number; h: number } | null; work: number; minor: boolean } = { fn: null, table: null, work: 0, minor: false };
