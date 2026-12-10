import { EVENTS, eventById, type DateWindow, type SeasonEvent } from '../data/events';

export interface ActiveEvent {
  event: SeasonEvent;
  /** 0h ngày kế tiếp sau ngày cuối (giờ máy) */
  endsAt: Date;
  /** số ngày còn lại tính cả hôm nay (≥ 1) */
  daysLeft: number;
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Khoảng ngày [start, endExclusive) chứa `day`, hoặc null. */
export function windowRange(w: DateWindow, day: Date): { start: Date; end: Date } | null {
  const full = /^(\d{4})-(\d{2})-(\d{2})$/;
  const md = /^(\d{2})-(\d{2})$/;
  const f = w.from.match(full);
  const t = w.to.match(full);
  if (f && t) {
    const start = new Date(+f[1], +f[2] - 1, +f[3]);
    const end = new Date(+t[1], +t[2] - 1, +t[3] + 1);
    return day >= start && day < end ? { start, end } : null;
  }
  const fm = w.from.match(md);
  const tm = w.to.match(md);
  if (!fm || !tm) return null;
  // thử năm nay và năm trước (khoảng vắt qua năm mới)
  for (const y of [day.getFullYear(), day.getFullYear() - 1]) {
    const start = new Date(y, +fm[1] - 1, +fm[2]);
    let end = new Date(y, +tm[1] - 1, +tm[2] + 1);
    if (end <= start) end = new Date(y + 1, +tm[1] - 1, +tm[2] + 1);
    if (day >= start && day < end) return { start, end };
  }
  return null;
}

let override: string | null = null;
/** Debug: ép sự kiện ('none' = tắt), null = theo ngày thật */
export function setEventOverride(id: string | null): void {
  override = id;
}

export function activeEvent(now: Date = new Date()): ActiveEvent | null {
  const day = dayStart(now);
  if (override === 'none') return null;
  if (override) {
    const e = eventById(override);
    if (!e) return null;
    const endsAt = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7);
    return { event: e, endsAt, daysLeft: 7 };
  }
  for (const e of EVENTS) {
    for (const w of e.windows) {
      const r = windowRange(w, day);
      if (r) return { event: e, endsAt: r.end, daysLeft: Math.max(1, Math.round((r.end.getTime() - day.getTime()) / 86_400_000)) };
    }
  }
  return null;
}

/** Sự kiện đang diễn ra có đúng id này không (đồ giới hạn chỉ bán lúc đó). */
export const eventOpen = (id: string | undefined, now?: Date): boolean => !id || activeEvent(now)?.event.id === id;
