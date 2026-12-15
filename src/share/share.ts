import { SHARE, gameUrl } from '../config/share';
import type { RankTier } from '../data/badges';
import type { Skin } from '../data/skins';

/** Dữ liệu 1 ván dùng cho cả chia sẻ văn bản lẫn thẻ ảnh. */
export interface ShareResult {
  score: number;
  best: number;
  isNewBest: boolean;
  rank: RankTier;
  deathLabel: string;
  greedLabel: string | null;
  line: string;
  lineKind: 'roast' | 'excuse';
  /** nhãn câu thoại đúng như màn thua đang hiện (✨ CÂU HIẾM, gói giọng, thách đấu…); thiếu → theo lineKind */
  lineTag?: string | null;
  /** câu hiếm → nhãn tím trên thẻ ảnh */
  lineRare?: boolean;
  maxCombo: number;
  stageColors: readonly [string, string];
  /** số thứ tự stage → cảnh nền của thẻ */
  scene: number;
  /** 'Thử thách ngày 09/12' nếu là ván daily */
  dailyLabel: string | null;
  skin: Skin;
  /** Phase 9: link thách đấu cùng chuỗi ống (thay cho link game) */
  challengeUrl?: string | null;
  /** đang chơi thách đấu của ai + thắng hay chưa */
  vs?: { name: string; target: number; win: boolean } | null;
  /** Phase 19: lời thách tự viết đi kèm link thách đấu */
  taunt?: string | null;
}

export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'manual';

/** Bọc câu thoại trong “…”; câu đã nằm trọn trong ngoặc kép (lời nhắn thách đấu) thì giữ nguyên, không bọc 2 lần. */
export function quoted(line: string): string {
  const t = line.trim();
  return /^[“"«][^]*[”"»]$/.test(t) && t.length > 1 ? `“${t.slice(1, -1)}”` : `“${t}”`;
}

export function buildShareText(d: ShareResult, withUrl: boolean): string {
  const lines = [
    d.dailyLabel
      ? `📅 ${SHARE.GAME_NAME} — ${d.dailyLabel}: ${d.score} điểm (best hôm nay ${d.best})`
      : `🐔 ${SHARE.GAME_NAME}: ${d.score} điểm${d.isNewBest ? ' — KỶ LỤC MỚI! 🏆' : ` (Best ${d.best})`}`,
    `${d.rank.icon} Danh hiệu: ${d.rank.name}`,
    `💀 ${stripEmoji(d.deathLabel)}${d.greedLabel ? ` · ${stripEmoji(d.greedLabel)}` : ''}`,
    quoted(d.line),
  ];
  if (d.vs) lines.splice(1, 0, d.vs.win ? `⚔️ Đã vượt mặt ${d.vs.name} (${d.vs.target} điểm)!` : `⚔️ Đang phục thù ${d.vs.name} (${d.vs.target} điểm)`);
  if (d.challengeUrl) {
    // link thách đấu luôn kèm (kể cả khi Web Share có ô url riêng — nhiều app chỉ giữ phần chữ)
    if (d.taunt) lines.push(`💬 “${d.taunt}”`);
    lines.push(`⚔️ Dám vượt ${d.score} điểm của mình không? Cùng chuỗi ống: ${d.challengeUrl}`);
    return lines.join('\n');
  }
  const url = gameUrl();
  if (withUrl && url) lines.push(`👉 Thử vượt mình đi: ${url}`);
  else lines.push(d.dailyLabel ? `Cùng bộ đề hôm nay — vào vượt mình đi! ${SHARE.HASHTAGS}` : `Ai vượt được mình không? ${SHARE.HASHTAGS}`);
  return lines.join('\n');
}

const stripEmoji = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '');

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/**
 * Chia sẻ văn bản: Web Share API → clipboard → execCommand → 'manual' (hiện ô để tự copy).
 * `forceFallback` dùng để test luồng fallback trên máy có hỗ trợ share (?share=copy).
 */
export async function shareText(d: ShareResult, forceFallback = false): Promise<ShareOutcome> {
  const url = d.challengeUrl ? null : gameUrl();
  if (!forceFallback && typeof navigator.share === 'function') {
    const data: ShareData = { title: SHARE.GAME_NAME, text: buildShareText(d, false) };
    if (url) data.url = url;
    try {
      if (!navigator.canShare || navigator.canShare(data)) {
        await navigator.share(data);
        return 'shared';
      }
    } catch (e) {
      if (isAbort(e)) return 'cancelled'; // người dùng tự đóng bảng share → không làm gì thêm
      // NotAllowedError / lỗi khác (trình duyệt nhúng) → rơi xuống fallback
    }
  }
  return (await copyText(buildShareText(d, true))) ? 'copied' : 'manual';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* thử cách cũ */
  }
  // http trên LAN / WebView cũ: dùng textarea + execCommand
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;';
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/** Gửi file ảnh qua Web Share (Level 2) nếu được hỗ trợ. */
export function canShareFile(file: File): boolean {
  try {
    return typeof navigator.share === 'function' && !!navigator.canShare && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareFile(file: File, d: ShareResult): Promise<ShareOutcome> {
  try {
    await navigator.share({ files: [file], title: SHARE.GAME_NAME, text: buildShareText(d, true) });
    return 'shared';
  } catch (e) {
    return isAbort(e) ? 'cancelled' : 'manual';
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
