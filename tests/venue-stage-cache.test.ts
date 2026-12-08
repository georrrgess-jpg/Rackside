import { describe, it, expect } from 'vitest';
import { ROOM_CAP } from '../src/features/venue-stage';

describe('venue stage room cache', () => {
  it('keeps only a few baked rooms (each is about 0.9 MB of pixels)', () => {
    expect(ROOM_CAP).toBeGreaterThanOrEqual(2);
    expect(ROOM_CAP).toBeLessThanOrEqual(12);
  });
});
