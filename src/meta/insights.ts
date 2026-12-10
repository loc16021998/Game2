import { STAGES, type ObstacleKind } from '../config/balance';
import { DEATH_CONTEXTS, type DeathContext } from '../game/death';
import type { RunEntry } from './runlog';

/** Phase 15: tổng hợp nhật ký ván → số liệu + lời khuyên. Thuần logic (có test). */

export const INSIGHTS = {
  /** cần ít nhất chừng này ván mới phân tích */
  MIN_RUNS: 5,
  /** cửa sổ so sánh xu hướng */
  WINDOW: 20,
  /** số ván hiện trên biểu đồ */
  CHART_RUNS: 40,
  /** nguyên nhân chiếm ≥ tỉ lệ này → đáng khuyên */
  TOP_CAUSE: 0.35,
  /** ≥ tỉ lệ này số ván dừng ở 1 stage → "bức tường" */
  WALL: 0.5,
  /** chênh TB ≥ tỉ lệ này → coi là lên / xuống tay */
  TREND: 0.15,
} as const;

export type TipAction = { kind: 'practice'; stage: number; speed: number } | { kind: 'daily' };

export interface Tip {
  id: string;
  icon: string;
  title: string;
  text: string;
  action?: TipAction;
}

export interface Share<K> {
  key: K;
  n: number;
  pct: number;
}

export interface Insights {
  runs: number;
  best: number;
  median: number;
  avgRecent: number;
  avgPrev: number | null;
  trend: 'up' | 'down' | 'flat' | null;
  totalMs: number;
  causes: Share<DeathContext>[];
  stages: Share<number>[];
  recent: RunEntry[];
  tips: Tip[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Stage ĐẦU TIÊN mà loại ống này đã dày (≥ 60% mức cao nhất) — tập ở đó dễ thở hơn stage cuối. */
export function stageFor(kind: ObstacleKind): number {
  const max = Math.max(...STAGES.map((st) => st.weights[kind]));
  const i = STAGES.findIndex((st) => max > 0 && st.weights[kind] >= max * 0.6);
  return Math.max(0, i);
}

export const stageIndexOf = (id: string): number => Math.max(0, STAGES.findIndex((s) => s.id === id));

const pct = (n: number, total: number) => (total ? n / total : 0);
const P = (x: number) => `${Math.round(x * 100)}%`;

function causeTip(c: Share<DeathContext>): Tip {
  const share = P(c.pct);
  switch (c.key) {
    case 'greedy_fail':
      return { id: 'greedy', icon: '🤑', title: 'Tham ăn quá', text: `${share} pha thua vì chạy theo vật phẩm. Món nằm lệch đường bay thường là mồi — bỏ qua cũng chẳng sao.` };
    case 'hit_trap':
      return {
        id: 'trap',
        icon: '🪤',
        title: 'Hay dính bẫy',
        text: `${share} pha thua do ống nhấp nháy. Thấy “!” là khe sắp dịch: chờ nó dịch xong rồi mới chui.`,
        action: { kind: 'practice', stage: stageFor('fakeout_gap'), speed: 0.75 },
      };
    case 'hit_moving':
      return {
        id: 'moving',
        icon: '↕️',
        title: 'Ống di động khó chịu',
        text: `${share} pha thua vì ống lên xuống. Canh lúc khe đang đi về phía chim rồi mới vào.`,
        action: { kind: 'practice', stage: stageFor('moving_vertical'), speed: 0.75 },
      };
    case 'fell_bottom':
      return {
        id: 'fall',
        icon: '⬇️',
        title: 'Hay rơi tự do',
        text: `${share} pha thua do rơi xuống đất. Vỗ sớm hơn một nhịp, đừng đợi chim chúi hẳn.`,
        action: { kind: 'practice', stage: 0, speed: 0.75 },
      };
    case 'hit_ceiling':
      return { id: 'ceiling', icon: '⬆️', title: 'Vỗ quá tay', text: `${share} pha thua vì đụng trần. Một cú vỗ đã bay khá cao — thả lỏng ngón tay.`, action: { kind: 'practice', stage: 0, speed: 0.75 } };
    default:
      return {
        id: 'static',
        icon: '🧱',
        title: 'Ống đứng yên cũng đâm',
        text: `${share} pha thua vào ống đứng yên. Giữ nhịp tap đều, nhắm vào giữa khe chứ không phải mép.`,
        action: { kind: 'practice', stage: 0, speed: 0.9 },
      };
  }
}

/** 2 lời khuyên cùng dẫn tới 1 nút giống hệt → chỉ giữ nút ở lời khuyên đầu */
function dedupeActions(tips: Tip[]): Tip[] {
  const seen = new Set<string>();
  return tips.map((t) => {
    if (!t.action) return t;
    const k = JSON.stringify(t.action);
    if (seen.has(k)) return { ...t, action: undefined };
    seen.add(k);
    return t;
  });
}

export function analyze(log: readonly RunEntry[]): Insights {
  const runs = log.length;
  const scores = log.map((r) => r.s);
  const W = INSIGHTS.WINDOW;
  const recentW = scores.slice(-W);
  const prevW = scores.slice(-2 * W, -W);
  const avgRecent = avg(recentW);
  const avgPrev = prevW.length >= Math.min(10, W) ? avg(prevW) : null;
  let trend: Insights['trend'] = null;
  if (avgPrev !== null) {
    const base = Math.max(1, avgPrev);
    const d = (avgRecent - avgPrev) / base;
    trend = d >= INSIGHTS.TREND ? 'up' : d <= -INSIGHTS.TREND ? 'down' : 'flat';
  }

  const causeN = new Map<DeathContext, number>();
  for (const r of log) causeN.set(r.c, (causeN.get(r.c) ?? 0) + 1);
  const causes = DEATH_CONTEXTS.map((key) => ({ key, n: causeN.get(key) ?? 0, pct: pct(causeN.get(key) ?? 0, runs) }))
    .filter((c) => c.n > 0)
    .sort((a, b) => b.n - a.n || DEATH_CONTEXTS.indexOf(a.key) - DEATH_CONTEXTS.indexOf(b.key));

  const stageN = STAGES.map(() => 0);
  for (const r of log) stageN[stageIndexOf(r.st)]++;
  const stages = stageN.map((n, key) => ({ key, n, pct: pct(n, runs) }));

  const tips: Tip[] = [];
  if (runs >= INSIGHTS.MIN_RUNS) {
    // 1) nguyên nhân nổi trội
    const top = causes[0];
    if (top && top.pct >= INSIGHTS.TOP_CAUSE) tips.push(causeTip(top));
    // 2) bức tường stage (bỏ stage đầu nếu người chơi mới — ai cũng chết ở đó trước)
    const recentLog = log.slice(-W);
    const recentStage = STAGES.map(() => 0);
    for (const r of recentLog) recentStage[stageIndexOf(r.st)]++;
    const wall = recentStage.indexOf(Math.max(...recentStage));
    if (wall > 0 && wall < STAGES.length - 1 && pct(recentStage[wall], recentLog.length) >= INSIGHTS.WALL) {
      tips.push({
        id: 'wall',
        icon: '🧗',
        title: `Bức tường stage ${wall + 1}`,
        text: `${P(pct(recentStage[wall], recentLog.length))} ván gần đây dừng ở ${STAGES[wall].label}. Vào thẳng stage này tập chậm vài lượt.`,
        action: { kind: 'practice', stage: wall, speed: 0.75 },
      });
    }
    // 3) xu hướng
    if (trend === 'up') {
      tips.push({ id: 'up', icon: '📈', title: 'Đang lên tay', text: `TB ${W} ván gần nhất ${avgRecent.toFixed(1)} điểm, cao hơn ${P((avgRecent - avgPrev!) / Math.max(1, avgPrev!))} so với trước. Giữ nhịp này!` });
    } else if (trend === 'down') {
      tips.push({
        id: 'down',
        icon: '😮‍💨',
        title: 'Hơi đuối tay',
        text: `TB gần đây ${avgRecent.toFixed(1)} điểm, thấp hơn trước. Nghỉ 5 phút, hoặc đổi gió với Thử thách ngày.`,
        action: { kind: 'daily' },
      });
    }
    // 4) ván quá ngắn
    const medD = median(log.slice(-W).map((r) => r.d));
    if (tips.length < 3 && medD > 0 && medD < 4000) {
      tips.push({ id: 'short', icon: '⏱️', title: 'Ván ngắn quá', text: `Nửa số ván gần đây chưa tới ${(medD / 1000).toFixed(1)} giây. Vỗ nhẹ vài cái lúc đầu để bắt nhịp rồi hẵng tăng tốc.`, action: { kind: 'practice', stage: 0, speed: 0.6 } });
    }
  }

  return {
    runs,
    best: scores.length ? Math.max(...scores) : 0,
    median: median(scores),
    avgRecent,
    avgPrev,
    trend,
    totalMs: log.reduce((s, r) => s + r.d, 0),
    causes,
    stages,
    recent: log.slice(-INSIGHTS.CHART_RUNS),
    tips: dedupeActions(tips.slice(0, 3)),
  };
}
