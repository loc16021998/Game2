import { MAX_STARS, QUESTS, QUEST_COINS, questById, questIndex, type QuestDef } from '../data/campaign';
import { storage } from '../utils/storage';
import { count, finiteNum } from '../utils/validate';

/** Phase 16: tiến độ Ải thử thách */
export const CAMPAIGN_KEY = 'flapRoast.campaign';

export interface CampaignState {
  /** số sao tốt nhất mỗi ải (0..3) */
  stars: Record<string, number>;
  /** số ống tốt nhất mỗi ải */
  best: Record<string, number>;
  /** số lượt đã chơi mỗi ải */
  plays: Record<string, number>;
  /** ải đang chọn (null = chưa chọn) */
  current: string | null;
  /** đã nhận thưởng đủ 3 sao mọi ải */
  allClaimed: boolean;
}

const fresh = (): CampaignState => ({ stars: {}, best: {}, plays: {}, current: null, allClaimed: false });

function cleanMap(raw: unknown, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!questById(k)) continue;
    if (finiteNum(v) && v >= 0) out[k] = count(v, 0, max);
  }
  return out;
}

export function loadCampaign(): CampaignState {
  const raw = storage.getJSON<Partial<CampaignState>>(CAMPAIGN_KEY);
  if (!raw || typeof raw !== 'object') return fresh();
  const st: CampaignState = {
    stars: cleanMap(raw.stars, 3),
    best: cleanMap(raw.best, 1e5),
    plays: cleanMap(raw.plays, 1e7),
    current: typeof raw.current === 'string' && questById(raw.current) ? raw.current : null,
    allClaimed: raw.allClaimed === true,
  };
  if (st.current && !isUnlocked(st, st.current)) st.current = null;
  return st;
}

export function saveCampaign(st: CampaignState): void {
  storage.setJSON(CAMPAIGN_KEY, st);
}

/** Số sao đạt được với `pipes` ống. */
export function starsFor(q: QuestDef, pipes: number): number {
  return q.stars.filter((n) => pipes >= n).length;
}

/** Ải đầu luôn mở; ải sau mở khi ải trước có ≥ 1 sao. */
export function isUnlocked(st: CampaignState, id: string): boolean {
  const i = questIndex(id);
  if (i < 0) return false;
  return i === 0 || (st.stars[QUESTS[i - 1].id] ?? 0) >= 1;
}

export const totalStars = (st: CampaignState): number => QUESTS.reduce((s, q) => s + (st.stars[q.id] ?? 0), 0);

/** Ải tiếp theo sau `id` (nếu đã mở). */
export function nextQuest(st: CampaignState, id: string): QuestDef | null {
  const n = QUESTS[questIndex(id) + 1];
  return n && isUnlocked(st, n.id) ? n : null;
}

/** Ải nên chơi: ải mở xa nhất còn thiếu sao, không thì ải cuối. */
export function suggestQuest(st: CampaignState): QuestDef {
  let pick = QUESTS[0];
  for (const q of QUESTS) {
    if (!isUnlocked(st, q.id)) break;
    pick = q;
    if ((st.stars[q.id] ?? 0) === 0) break;
  }
  return pick;
}

export function selectQuest(st: CampaignState, id: string | null): CampaignState {
  if (id !== null && !isUnlocked(st, id)) return st;
  return { ...st, current: id };
}

export interface QuestResult {
  state: CampaignState;
  quest: QuestDef;
  stars: number;
  prevStars: number;
  /** sao mới đạt lần đầu ở ván này */
  newStars: number;
  /** xu thưởng sao mới (+ thưởng trọn bộ) */
  coins: number;
  allStarsNow: boolean;
  isNewBest: boolean;
  /** ải vừa mở khóa nhờ ván này */
  unlocked: QuestDef | null;
}

export function recordQuest(st: CampaignState, id: string, pipes: number): QuestResult | null {
  const quest = questById(id);
  if (!quest || !isUnlocked(st, id)) return null;
  const p = Math.max(0, Math.floor(pipes));
  const prevStars = st.stars[id] ?? 0;
  const stars = starsFor(quest, p);
  const prevBest = st.best[id] ?? 0;
  const next: CampaignState = {
    ...st,
    stars: { ...st.stars, [id]: Math.max(prevStars, stars) },
    best: { ...st.best, [id]: Math.max(prevBest, p) },
    plays: { ...st.plays, [id]: (st.plays[id] ?? 0) + 1 },
  };
  let coins = 0;
  for (let k = prevStars; k < stars; k++) coins += QUEST_COINS.star[k];
  const allStarsNow = !st.allClaimed && totalStars(next) === MAX_STARS;
  if (allStarsNow) {
    coins += QUEST_COINS.allStars;
    next.allClaimed = true;
  }
  const after = QUESTS[questIndex(id) + 1];
  const unlocked = prevStars === 0 && stars > 0 && after ? after : null;
  return { state: next, quest, stars, prevStars, newStars: Math.max(0, stars - prevStars), coins, allStarsNow, isNewBest: p > prevBest, unlocked };
}

/** "★★☆" */
export const starText = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);
