import { storage } from '../utils/storage';

/**
 * Phase 11 — Chế độ Luyện tập: chậm lại và/hoặc bắt đầu thẳng ở stage khó để tập.
 * Ván luyện tập KHÔNG tính: kỷ lục, danh hiệu, thống kê, XP, nhiệm vụ, bảng xếp hạng, thách đấu.
 * localStorage['flapRoast.practice'] = { on, speed, stage }
 */
export const PRACTICE_KEY = 'flapRoast.practice';
export const PRACTICE_SPEEDS = [0.6, 0.75, 0.9, 1] as const;

export interface PracticeState {
  on: boolean;
  /** hệ số thời gian (1 = bình thường) */
  speed: number;
  /** stage bắt đầu 0..3 */
  stage: number;
}

export const DEFAULT_PRACTICE: PracticeState = { on: false, speed: 0.75, stage: 0 };

export function loadPractice(): PracticeState {
  const raw = storage.getJSON<Partial<PracticeState>>(PRACTICE_KEY) ?? {};
  const speed = PRACTICE_SPEEDS.includes(raw.speed as (typeof PRACTICE_SPEEDS)[number]) ? (raw.speed as number) : DEFAULT_PRACTICE.speed;
  const stage = Number.isInteger(raw.stage) && (raw.stage as number) >= 0 && (raw.stage as number) <= 3 ? (raw.stage as number) : 0;
  return { on: raw.on === true, speed, stage };
}

export function savePractice(p: PracticeState): void {
  storage.setJSON(PRACTICE_KEY, p);
}

export const practiceLabel = (p: PracticeState): string => `${Math.round(p.speed * 100)}% · từ stage ${p.stage + 1}`;
