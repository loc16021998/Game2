import type { DeathRecord } from '../src/game/death.ts';

/** Bản ghi 1 ván giả cho test (mặc định: ván thường, thua vì đâm ống đứng yên). */
export function run(p: Partial<DeathRecord> = {}): DeathRecord {
  return {
    cause: 'hit_static',
    greed: null,
    context: 'hit_static',
    obstacleKind: 'static',
    fakeoutVariant: null,
    score: 0,
    stage: 'warmup',
    combo: 0,
    maxCombo: 0,
    pickups: 0,
    stars: 0,
    trapsPassed: 0,
    durationMs: 10_000,
    pipes: 0,
    mode: 'normal',
    at: Date.now(),
    ...p,
  } as DeathRecord;
}

export const resetStorage = () => localStorage.clear();
