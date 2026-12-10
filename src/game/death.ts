import type { FakeoutVariant, ObstacleKind, StageId } from '../config/balance';

export type DeathCause = 'hit_static' | 'hit_moving' | 'hit_trap' | 'fell_bottom' | 'hit_ceiling';
/** Lý do "tham": cắn mồi, chết ngay sau khi nhặt, đang lao theo đồ, hoặc vừa đứt combo. */
export type GreedTag = 'took_bait' | 'after_grab' | 'chasing' | 'lost_streak';
/** 6 ngữ cảnh thua dùng cho câu thoại / thống kê. greedy_fail ưu tiên hơn nguyên nhân vật lý. */
export type DeathContext = DeathCause | 'greedy_fail';

export const DEATH_CONTEXTS: readonly DeathContext[] = [
  'hit_static',
  'hit_moving',
  'hit_trap',
  'fell_bottom',
  'hit_ceiling',
  'greedy_fail',
];

/** Bản ghi lần thua — lưu localStorage (flapRoast.lastDeath). */
export interface DeathRecord {
  cause: DeathCause;
  greed: GreedTag | null;
  context: DeathContext;
  obstacleKind: ObstacleKind | null;
  fakeoutVariant: FakeoutVariant | null;
  score: number;
  stage: StageId;
  combo: number;
  maxCombo: number;
  pickups: number;
  /** Phase 8: số ngôi sao combo đã nhặt, số ống bẫy (fakeout / mồi nhử) đã vượt */
  stars?: number;
  trapsPassed?: number;
  /** Phase 7: thời gian chơi (ms, không tính tạm dừng) và số ống đã vượt — máy chủ dùng để kiểm tra điểm hợp lý */
  durationMs: number;
  pipes: number;
  mode: 'normal' | 'daily' | 'challenge' | 'quest';
  /** Phase 9: seed của ván + cách tính độ khó → link thách đấu cùng chuỗi ống */
  seed?: number;
  diffBy?: 'score' | 'pipes';
  /** Phase 11: ván luyện tập (không tính gì) */
  practice?: boolean;
  at: number;
}

export const contextOf = (cause: DeathCause, greed: GreedTag | null): DeathContext => (greed ? 'greedy_fail' : cause);

export function causeForObstacle(kind: ObstacleKind): DeathCause {
  switch (kind) {
    case 'static':
      return 'hit_static';
    case 'moving_vertical':
      return 'hit_moving';
    case 'fakeout_gap':
    case 'decoy_bait':
      return 'hit_trap';
  }
}

export const CAUSE_LABEL: Record<DeathCause, string> = {
  hit_static: '🧱 Đâm ống đứng yên',
  hit_moving: '↕️ Đâm ống di động',
  hit_trap: '🪤 Dính bẫy đánh lừa',
  fell_bottom: '⬇️ Rơi xuống đất',
  hit_ceiling: '⬆️ Đụng trần',
};

export const CONTEXT_LABEL: Record<DeathContext, string> = {
  ...CAUSE_LABEL,
  greedy_fail: '🤑 Chết vì tham',
};

export const GREED_LABEL: Record<GreedTag, string> = {
  took_bait: '🤑 Cắn câu mồi nhử',
  after_grab: '🤑 Tham ăn',
  chasing: '🤑 Lao theo vật phẩm',
  lost_streak: '💔 Vừa đứt combo',
};
