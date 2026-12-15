import { STORAGE_KEYS } from '../game/config';
import type { GhostTrace } from '../game/Game';
import { storage } from '../utils/storage';
import { dateKey } from './daily';
import { finiteNum, isObj } from '../utils/validate';

/** Đường bay best Thử thách ngày hôm nay — localStorage['flapRoast.dailyGhost'], tự bỏ khi sang ngày mới. */
interface StoredGhost extends GhostTrace {
  date: string;
}

export function loadGhost(): GhostTrace | null {
  const g = storage.getJSON<StoredGhost>(STORAGE_KEYS.GHOST);
  if (!isObj(g) || g.date !== dateKey() || !Array.isArray(g.ys) || !g.ys.every(finiteNum) || !finiteNum(g.hz) || g.hz <= 0 || !finiteNum(g.score)) return null;
  return { hz: g.hz, ys: g.ys, score: g.score };
}

/** Lưu nếu tốt hơn bóng ma hiện tại (cùng điểm thì giữ ván bay lâu hơn). Trả về true nếu đã thay. `day` = ngày của bộ đề vừa chơi. */
export function offerGhost(t: GhostTrace, day = dateKey()): boolean {
  if (t.ys.length < 2 || day !== dateKey()) return false; // đề hôm qua: ống khác hẳn → không làm mốc cho hôm nay
  const cur = loadGhost();
  if (cur && (t.score < cur.score || (t.score === cur.score && t.ys.length <= cur.ys.length))) return false;
  storage.setJSON(STORAGE_KEYS.GHOST, { date: dateKey(), hz: t.hz, ys: t.ys, score: t.score } satisfies StoredGhost);
  return true;
}
