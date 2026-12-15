import { CHALLENGE_LINES, GREED_LINES, LINES, SITUATION_LINES, TRAP_LINES } from './excuses';
import { VOICE_PACKS } from './voicePacks';
import { CONTEXT_LABEL, DEATH_CONTEXTS } from '../game/death';

/**
 * Phase 17 — SỔ TAY CÀ KHỊA: sưu tầm mọi câu thoại đã nhận.
 * Mỗi chương = một kho câu sẵn có (không đổi logic chọn câu), cộng thêm chương "Câu hiếm" mới.
 * Khóa của câu = hash ngắn của câu gốc (chưa thay placeholder) → lưu gọn, sửa câu thì câu đó coi như câu mới.
 */

/** Câu hiếm: chỉ xuất hiện ở câu ĐẦU TIÊN của ván được tính, xác suất RARE_CHANCE. Sửa / thêm thoải mái. */
export const RARE_LINES: readonly string[] = [
  'Nhà khoa học xác nhận: ống tre không di chuyển. Bạn thì có.',
  'Con gà xin nghỉ phép. Lý do: chủ chơi quá liều.',
  'Hôm nay sao Thuỷ nghịch hành. Mai là hết lý do rồi đó.',
  'Bạn vừa mở khoá câu hiếm. Tiếc là không mở khoá được kỹ năng.',
  'Ống tre họp khẩn: "Người này không đáng sợ như mình tưởng".',
  'Bạn bay như viết luận văn: mở bài hay, kết bài sập.',
  'Nếu thua là nghệ thuật, bạn đang có triển lãm riêng.',
  'Một chú gà đã hy sinh để bạn đọc được câu này. Trân trọng nhé.',
  'Tỷ lệ gặp câu này là 6%. Tỷ lệ bạn qua ống tiếp theo cũng tầm đó.',
  'Bạn đã truyền cảm hứng cho trọng lực. Nó tự hào lắm.',
  'Đây là câu hiếm. Giống như lần bạn bay đẹp vậy.',
  'Bảo hiểm gà không chi trả cho kiểu bay này.',
];
export const RARE_CHANCE = 0.06;
export const RARE_TAG = '✨ CÂU HIẾM';

/** Xu thưởng (1 lần mỗi chương). */
export const ALBUM_COINS = { chapter: 30, rare: 100, all: 200 } as const;

export interface Chapter {
  id: string;
  name: string;
  icon: string;
  /** câu gốc, đã bỏ trùng (câu đã thuộc chương trước thì không tính lại) */
  lines: readonly string[];
  /** id bộ câu thoại thưởng (chương chỉ mở khi đã mở bộ đó) */
  pack?: string;
  coins: number;
}

/** FNV-1a 32-bit → base36 (≤ 7 ký tự). */
export function lineId(raw: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * v1.8.0: nhân vật đổi từ chim sang gà → vài câu đổi chữ nên đổi id. Id cũ → id mới để người chơi cũ KHÔNG mất câu đã sưu tầm.
 * Sau này sửa chữ một câu mà muốn giữ câu đó trong sổ: thêm 1 dòng `idCũ: 'idMới'`.
 */
export const RENAMED_LINES: Readonly<Record<string, string>> = {
  '1joswt0': '1uw5bdr',
  'pcrbgf': 'licvze',
  '1gn21t3': '1fa5ipx',
  'eqttax': '1mmzc64',
  'juuext': 'z43hzv',
  '1d13jy1': '16fco3',
  'w051o9': '1xyq8rf',
  '1xmgsf6': '336om',
  'mv5v8e': '1xwf4bo',
  '1qodrp5': '6k5f5r',
  '1bgmgrt': '18jc0pr',
  'sb9uhw': 'iym1xi',
  'l1ptwv': 'dy8435',
  '1hgjy44': '85mp7a',
  'yrd8yo': 'en4csi',
  '1mhl2il': '1adobcv',
  'r3nyye': 'oj7rl0',
  'fva1yp': '1fn4r2f',
};

const splitIcon = (label: string): [string, string] => {
  const i = label.indexOf(' ');
  return [label.slice(0, i), label.slice(i + 1)];
};

function build(): Chapter[] {
  const seen = new Set<string>();
  const uniq = (list: readonly string[]) =>
    list.filter((t) => {
      if (seen.has(t)) return false;
      seen.add(t);
      return true;
    });
  const out: Chapter[] = [];
  for (const ctx of DEATH_CONTEXTS) {
    const [icon, name] = splitIcon(CONTEXT_LABEL[ctx]);
    const extra =
      ctx === 'greedy_fail'
        ? Object.values(GREED_LINES).flatMap((p) => [...p.excuse, ...p.roast])
        : ctx === 'hit_trap'
          ? Object.values(TRAP_LINES).flatMap((l) => [...(l ?? [])])
          : [];
    out.push({ id: ctx, icon, name, lines: uniq([...LINES[ctx].roast, ...LINES[ctx].excuse, ...extra]), coins: ALBUM_COINS.chapter });
  }
  out.push({ id: 'situation', icon: '📈', name: 'Tình huống điểm số', lines: uniq(Object.values(SITUATION_LINES).flat()), coins: ALBUM_COINS.chapter });
  out.push({ id: 'challenge', icon: '⚔️', name: 'Thách đấu bạn bè', lines: uniq(Object.values(CHALLENGE_LINES).flat()), coins: ALBUM_COINS.chapter });
  for (const p of VOICE_PACKS) out.push({ id: `pack:${p.id}`, icon: p.icon, name: p.name, lines: uniq(p.lines), pack: p.id, coins: ALBUM_COINS.chapter });
  out.push({ id: 'rare', icon: '✨', name: 'Câu hiếm', lines: uniq(RARE_LINES), coins: ALBUM_COINS.rare });
  return out.filter((c) => c.lines.length > 0);
}

export const CHAPTERS: readonly Chapter[] = build();
export const TOTAL_LINES = CHAPTERS.reduce((n, c) => n + c.lines.length, 0);

/** id câu → { câu gốc, chương } */
export const LINE_INDEX: ReadonlyMap<string, { raw: string; chapter: Chapter }> = new Map(
  CHAPTERS.flatMap((chapter) => chapter.lines.map((raw) => [lineId(raw), { raw, chapter }] as const)),
);

export const chapterById = (id: string): Chapter | undefined => CHAPTERS.find((c) => c.id === id);

/** Câu để hiển thị trong sổ (placeholder → "…"). */
export const albumText = (raw: string): string => raw.replace(/\{[a-z]+\}/g, '…');
