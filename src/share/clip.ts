/**
 * Phase 12: quay clip replay bằng MediaRecorder + canvas.captureStream.
 * Safari (iOS 14.5+) ra mp4, Chrome/Android ra webm. Không hỗ trợ → nút ẩn.
 */

import { quoted } from './share';

const MIMES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

export const CLIP = {
  W: 540,
  H: 960,
  FPS: 30,
  BITRATE: 2_500_000,
} as const;

export function clipMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined') return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  for (const m of MIMES) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* trình duyệt cũ */
    }
  }
  return null;
}

export function clipExt(mime: string): string {
  return mime.startsWith('video/mp4') ? 'mp4' : 'webm';
}

export interface ClipRecording {
  /** dừng và lấy file (null nếu không có dữ liệu) */
  stop(): Promise<Blob | null>;
  cancel(): void;
}

export function startClip(canvas: HTMLCanvasElement, mime: string): ClipRecording | null {
  let rec: MediaRecorder;
  let stream: MediaStream;
  try {
    stream = canvas.captureStream(CLIP.FPS);
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: CLIP.BITRATE });
  } catch {
    return null;
  }
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((res) => (rec.onstop = () => res()));
  const end = (): void => stream.getTracks().forEach((t) => t.stop());
  rec.start(250);
  return {
    async stop() {
      if (rec.state !== 'inactive') rec.stop();
      await stopped;
      end();
      return chunks.length ? new Blob(chunks, { type: mime.split(';')[0] }) : null;
    },
    cancel() {
      try {
        if (rec.state !== 'inactive') rec.stop();
      } catch {
        /* đã dừng */
      }
      end();
    },
  };
}

/** Chữ chú thích trên clip (toạ độ logic 360×640). */
export interface ClipCaption {
  score: number;
  cause: string;
  line: string;
  footer: string;
}

function wrap(c: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (c.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines) break;
    } else cur = t;
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    let l = lines[maxLines - 1];
    while (l.length > 1 && c.measureText(l + '…').width > maxW) l = l.slice(0, -1);
    lines[maxLines - 1] = l + '…';
  }
  return lines;
}

export function drawClipCaption(c: CanvasRenderingContext2D, cap: ClipCaption, font: string, groundY: number, w: number, h: number): void {
  c.save();
  // dải trên: tên game + điểm
  const top = c.createLinearGradient(0, 0, 0, 86);
  top.addColorStop(0, 'rgba(10,8,30,0.75)');
  top.addColorStop(1, 'rgba(10,8,30,0)');
  c.fillStyle = top;
  c.fillRect(0, 0, w, 86);
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.font = `900 20px ${font}`;
  c.textAlign = 'left';
  c.lineWidth = 4;
  c.strokeStyle = '#2b1d0e';
  c.strokeText('FLAP ROAST', 14, 26);
  c.fillStyle = '#ffd23f';
  c.fillText('FLAP ROAST', 14, 26);
  c.font = `800 13px ${font}`;
  c.fillStyle = '#ffffff';
  c.fillText(cap.cause, 14, 50);
  c.textAlign = 'right';
  c.font = `900 34px ${font}`;
  c.strokeText(String(cap.score), w - 14, 32);
  c.fillStyle = '#ffffff';
  c.fillText(String(cap.score), w - 14, 32);
  c.font = `800 10px ${font}`;
  c.fillText('ĐIỂM', w - 14, 56);

  // dải dưới (đè lên mặt đất): câu cà khịa + link
  c.fillStyle = 'rgba(10,8,30,0.82)';
  c.fillRect(0, groundY + 6, w, h - groundY - 6);
  c.textAlign = 'center';
  c.font = `800 13px ${font}`;
  c.fillStyle = '#ffffff';
  const lines = wrap(c, quoted(cap.line), w - 28, 3);
  const lh = 17;
  const y0 = groundY + 6 + (h - groundY - 6 - 16 - lines.length * lh) / 2 + lh / 2;
  lines.forEach((l, i) => c.fillText(l, w / 2, y0 + i * lh));
  c.font = `700 10px ${font}`;
  c.fillStyle = '#ffd23f';
  c.fillText(cap.footer, w / 2, h - 10);
  c.restore();
}
