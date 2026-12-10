import { CONTEXT_LABEL } from '../game/death';
import { STAGES } from '../config/balance';
import type { Insights } from './insights';

/**
 * Bước 4 (v1.2) — Góp ý trong game: KHÔNG gửi đi đâu, chỉ dựng đoạn văn bản để người chơi copy rồi tự dán gửi.
 * Không chứa biệt danh / mã người chơi / chuỗi user-agent đầy đủ — chỉ tóm tắt loại máy + số liệu chơi.
 */
export const FEEDBACK_KINDS = [
  { id: 'control', label: '🎮 Điều khiển / hiển thị' },
  { id: 'hard', label: '😵 Quá khó / bẫy' },
  { id: 'bug', label: '🐞 Gặp lỗi' },
  { id: 'idea', label: '💡 Ý tưởng / muốn thêm' },
  { id: 'lines', label: '😂 Câu cà khịa' },
] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]['id'];

export const FEEDBACK_MAX = 500;

export interface DeviceInfo {
  os: string;
  /** 'app đã cài' | 'trình duyệt' | 'trình duyệt trong Zalo/Messenger…' */
  shell: string;
  /** "390×844 @3x" */
  screen: string;
}

export interface FeedbackInput {
  version: string;
  kind: FeedbackKind;
  text: string;
  /** null = người chơi bỏ tick "kèm thông tin" */
  context: {
    device: DeviceInfo;
    totalRuns: number;
    best: number;
    level: number;
    insights: Insights | null;
    settings: string[];
  } | null;
}

const kindLabel = (k: FeedbackKind) => FEEDBACK_KINDS.find((x) => x.id === k)?.label ?? k;

export function buildFeedback(f: FeedbackInput): string {
  const text = f.text.trim().slice(0, FEEDBACK_MAX) || '(không ghi thêm)';
  const lines = [`[Góp ý Flap Roast v${f.version}]`, `Loại: ${kindLabel(f.kind)}`, `Nội dung: ${text}`];
  const c = f.context;
  if (c) {
    lines.push('— Thông tin kèm theo —');
    lines.push(`Máy: ${c.device.os} · ${c.device.shell} · màn ${c.device.screen}`);
    lines.push(`Đã chơi: ${c.totalRuns} ván · best ${c.best} · cấp ${c.level}`);
    const ins = c.insights;
    if (ins && ins.runs > 0) {
      lines.push(`Điểm: trung vị ${ins.median} · 10 ván gần đây TB ${Math.round(ins.avgRecent)}`);
      const top = <T extends { n: number }>(xs: readonly T[], k: number) => [...xs].filter((s) => s.n > 0).sort((a, b) => b.n - a.n).slice(0, k);
      const causes = top(ins.causes, 3);
      const stages = top(ins.stages, 2);
      if (causes.length) lines.push(`Hay chết vì: ${causes.map((s) => `${CONTEXT_LABEL[s.key]} ${Math.round(s.pct * 100)}%`).join(', ')}`);
      if (stages.length) lines.push(`Hay dừng ở: ${stages.map((s) => `stage ${s.key + 1} (${STAGES[s.key]?.label ?? ''}) ${Math.round(s.pct * 100)}%`).join(', ')}`);
      if (ins.recent.length) lines.push(`Ván gần nhất: ${ins.recent.slice(-5).reverse().map((r) => r.s).join(', ')} (mới nhất trước)`);
    }
    if (c.settings.length) lines.push(`Cài đặt: ${c.settings.join(', ')}`);
  }
  return lines.join('\n');
}

/** Tóm tắt loại máy từ user-agent — không đưa nguyên chuỗi UA vào góp ý. */
export function describeDevice(ua: string, standalone: boolean, inApp: boolean, w: number, h: number, dpr: number): DeviceInfo {
  const ios = /iPhone|iPad|iPod/.exec(ua)?.[0] ?? (/Macintosh/.test(ua) && /Mobile|Safari/.test(ua) && dpr > 1 ? 'iPad' : null);
  const iosV = /OS (\d+)[._](\d+)/.exec(ua);
  const andV = /Android (\d+(?:\.\d+)?)/.exec(ua);
  const os = ios
    ? `${ios}${iosV ? ` · iOS ${iosV[1]}.${iosV[2]}` : ''}`
    : andV
      ? `Android ${andV[1]}`
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'khác';
  const browser = /Zalo/i.test(ua)
    ? 'Zalo'
    : /FBAN|FBAV|FB_IAB|Messenger/i.test(ua)
      ? 'Facebook/Messenger'
      : /CriOS|Chrome\//.test(ua)
        ? 'Chrome'
        : /FxiOS|Firefox\//.test(ua)
          ? 'Firefox'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'trình duyệt khác';
  const shell = standalone ? 'app đã cài' : inApp ? `trình duyệt trong ${browser}` : browser;
  return { os, shell, screen: `${Math.round(w)}×${Math.round(h)} @${Math.round(dpr * 100) / 100}x` };
}
