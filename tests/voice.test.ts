import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_PACKS } from '../src/data/voicePacks.ts';
import { VOICE_KEY, activePacks, loadVoice, nextPack, recordFullDay, saveVoice, togglePack } from '../src/meta/voice.ts';
import { packRoast, clearRecentLines, RECENT_SIZE } from '../src/ui/roasts.ts';
import type { DeathRecord } from '../src/game/death.ts';

beforeEach(() => {
  localStorage.clear();
  clearRecentLines();
});

test('dữ liệu bộ câu thoại: id duy nhất, mốc ngày tăng dần, đủ câu cho chống lặp', () => {
  assert.equal(new Set(VOICE_PACKS.map((p) => p.id)).size, VOICE_PACKS.length);
  let prev = 0;
  for (const p of VOICE_PACKS) {
    assert.ok(p.need > prev, p.id);
    prev = p.need;
    assert.ok(p.lines.length > RECENT_SIZE, `${p.id} cần > ${RECENT_SIZE} câu`);
    assert.equal(new Set(p.lines).size, p.lines.length, `${p.id} có câu trùng`);
  }
});

test('mở bộ theo số ngày xong 3 nhiệm vụ, cùng ngày chỉ tính 1 lần', () => {
  let st = loadVoice();
  assert.equal(activePacks(st).length, 0);
  assert.equal(nextPack(st)?.id, VOICE_PACKS[0].id);
  const r1 = recordFullDay(st, '2026-12-10');
  assert.deepEqual(r1.unlocked.map((p) => p.id), ['mc']);
  st = r1.state;
  const again = recordFullDay(st, '2026-12-10');
  assert.equal(again.state.fullDays, 1);
  assert.equal(again.unlocked.length, 0);
  st = recordFullDay(st, '2026-12-11').state;
  const r3 = recordFullDay(st, '2026-12-12');
  assert.deepEqual(r3.unlocked.map((p) => p.id), ['mom']);
  assert.equal(activePacks(r3.state).length, 2);
});

test('bật / tắt bộ đã mở; bộ chưa mở không đổi; lưu / đọc + dữ liệu hỏng', () => {
  let st = recordFullDay(loadVoice(), '2026-12-10').state;
  st = togglePack(st, 'mc');
  assert.deepEqual(st.off, ['mc']);
  assert.equal(activePacks(st).length, 0);
  assert.deepEqual(togglePack(st, 'poet'), st, 'bộ chưa mở');
  st = togglePack(st, 'mc');
  assert.deepEqual(st.off, []);
  saveVoice(st);
  assert.deepEqual(loadVoice(), st);
  localStorage.setItem(VOICE_KEY, JSON.stringify({ fullDays: -3, lastFullDate: 'hôm qua', off: ['mc', 'xx', 'mc', 5] }));
  assert.deepEqual(loadVoice(), { fullDays: 0, lastFullDate: null, off: ['mc'] });
});

test('câu từ bộ thưởng: thay placeholder, có nhãn riêng, không lặp 10 câu gần nhất', () => {
  const rec = { score: 7, pickups: 2, maxCombo: 3, context: 'hit_static', cause: 'hit_static' } as DeathRecord;
  const p = VOICE_PACKS[0];
  const seen: string[] = [];
  for (let i = 0; i < RECENT_SIZE; i++) {
    const r = packRoast({ record: rec, best: 20, isNewBest: false, rankName: 'Tập Sự' }, p.lines, p.tag);
    assert.equal(r.tag, p.tag);
    assert.ok(!/\{\w+\}/.test(r.text), r.text);
    assert.ok(!seen.includes(r.key), 'lặp câu');
    seen.push(r.key);
  }
});
