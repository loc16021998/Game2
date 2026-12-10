import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { activeEvent, eventOpen, setEventOverride, windowRange } from '../src/meta/events.ts';
import { EVENTS } from '../src/data/events.ts';
import { TRAILS } from '../src/data/shop.ts';
import { SKINS } from '../src/data/skins.ts';
import { coinsForRun } from '../src/meta/wallet.ts';

afterEach(() => setEventOverride(null));

const d = (y: number, m: number, day: number, h = 12) => new Date(y, m - 1, day, h);

test('sự kiện: Giáng Sinh cả tháng 12, tính cả 2 đầu, số ngày còn lại', () => {
  assert.equal(activeEvent(d(2026, 11, 30)), null);
  const a = activeEvent(d(2026, 12, 1, 0));
  assert.equal(a?.event.id, 'xmas');
  assert.equal(a?.daysLeft, 31);
  const b = activeEvent(d(2026, 12, 31, 23));
  assert.equal(b?.event.id, 'xmas');
  assert.equal(b?.daysLeft, 1);
  assert.equal(activeEvent(d(2027, 1, 1, 0)), null);
});

test('sự kiện: Tết theo ngày cố định từng năm', () => {
  assert.equal(activeEvent(d(2027, 2, 6))?.event.id, 'tet');
  assert.equal(activeEvent(d(2027, 2, 14, 23))?.event.id, 'tet');
  assert.equal(activeEvent(d(2027, 2, 15)), null);
  assert.equal(activeEvent(d(2028, 1, 26))?.event.id, 'tet');
});

test('khoảng ngày lặp hằng năm vắt qua năm mới', () => {
  const w = { from: '12-20', to: '01-05' };
  assert.ok(windowRange(w, new Date(2026, 11, 25)));
  assert.ok(windowRange(w, new Date(2027, 0, 5)));
  assert.equal(windowRange(w, new Date(2027, 0, 6)), null);
  assert.equal(windowRange(w, new Date(2026, 11, 19)), null);
  assert.equal(windowRange({ from: 'abc', to: '01-05' }, new Date()), null);
});

test('ép sự kiện (debug) + đồ giới hạn chỉ bán đúng sự kiện', () => {
  setEventOverride('tet');
  assert.equal(activeEvent(d(2026, 6, 1))?.event.id, 'tet');
  assert.ok(eventOpen('tet'));
  assert.ok(!eventOpen('xmas'));
  assert.ok(eventOpen(undefined), 'đồ thường luôn bán');
  setEventOverride('none');
  assert.equal(activeEvent(d(2026, 12, 10)), null);
});

test('dữ liệu: mọi đồ giới hạn trỏ tới sự kiện có thật; các khoảng ngày hợp lệ', () => {
  const ids = new Set(EVENTS.map((e) => e.id));
  for (const t of TRAILS) if (t.event) assert.ok(ids.has(t.event), t.id);
  for (const k of SKINS) if (k.unlock !== 'free' && 'shop' in k.unlock && k.unlock.event) assert.ok(ids.has(k.unlock.event), k.id);
  for (const e of EVENTS) for (const w of e.windows) assert.match(`${w.from}|${w.to}`, /^(\d{4}-)?\d{2}-\d{2}\|(\d{4}-)?\d{2}-\d{2}$/);
});

test('xu sự kiện: ×1.5 làm tròn, hệ số lạ bị chặn', () => {
  const base = { pipes: 10, pickups: 2, daily: false, challengeWin: false, missions: [] as never[], allMissions: false };
  assert.equal(coinsForRun(base).total, 14);
  const ev = coinsForRun({ ...base, mult: 1.5 });
  assert.equal(ev.total, 21);
  assert.deepEqual(ev.parts.at(-1), { label: 'sự kiện', n: 7 });
  assert.equal(coinsForRun({ ...base, mult: 0.2 }).total, 14);
  assert.equal(coinsForRun({ ...base, mult: Infinity }).total, 14);
  assert.equal(coinsForRun({ ...base, mult: 100 }).total, 70, 'tối đa ×5');
});
