/** Hằng số hiển thị / bố cục. Thông số gameplay nằm ở src/config/balance.ts */
export const WORLD = { W: 360, H: 640, GROUND_H: 84 } as const;
export const GROUND_Y = WORLD.H - WORLD.GROUND_H;

export const STORAGE_KEYS = {
  /** Phase 1–2: chỉ còn dùng để migrate sang STATS */
  BEST: 'flapRoast.best',
  MUTED: 'flapRoast.muted',
  LAST_DEATH: 'flapRoast.lastDeath',
  /** Phase 3: { bestScore, totalRuns, bestCombo, unlockedBadges, totalPickups, deaths } */
  STATS: 'flapRoast.stats',
  /** Phase 3: 10 câu thoại gần nhất (chống lặp, giữ qua reload) */
  RECENT_LINES: 'flapRoast.recentLines',
  /** Phase 5 */
  DAILY: 'flapRoast.daily',
  SKIN: 'flapRoast.skin',
  MODE: 'flapRoast.mode',
  HINTS: 'flapRoast.hintsSeen',
  /** Phase 6 */
  SETTINGS: 'flapRoast.settings',
  GHOST: 'flapRoast.dailyGhost',
} as const;

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
