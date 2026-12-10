import { RULES, STAGES, type StageConfig } from '../config/balance';
import { minSpacing } from './safety';

export interface StageParams {
  idx: number;
  stage: StageConfig;
  speed: number;
  gap: number;
  moveAmp: number;
  spacing: number;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function stageIndexFor(score: number): number {
  let idx = 0;
  for (let i = 0; i < STAGES.length; i++) if (score >= STAGES[i].minScore) idx = i;
  return idx;
}

/** Thông số hiện tại: nội suy liên tục trong stage, spacing luôn ≥ mức an toàn theo tốc độ. */
export function stageParams(score: number): StageParams {
  const idx = stageIndexFor(score);
  const stage = STAGES[idx];
  const next = STAGES[idx + 1];
  const span = next ? next.minScore - stage.minScore : RULES.lastStageRampScore;
  const k = Math.max(0, Math.min(1, (score - stage.minScore) / span));
  const speed = lerp(stage.speed[0], stage.speed[1], k);
  return {
    idx,
    stage,
    speed,
    gap: lerp(stage.gap[0], stage.gap[1], k),
    moveAmp: lerp(stage.moveAmp[0], stage.moveAmp[1], k),
    spacing: Math.max(stage.spacing, minSpacing(speed)),
  };
}
