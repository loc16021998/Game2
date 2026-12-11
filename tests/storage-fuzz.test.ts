import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { KEY_PREFIX } from '../src/utils/storage.ts';
import { loadStats } from '../src/meta/stats.ts';
import { loadDaily, setTodayOverride } from '../src/meta/daily.ts';
import { applyRun, loadMissions } from '../src/meta/missions.ts';
import { loadProfile } from '../src/meta/profile.ts';
import { loadWallet } from '../src/meta/wallet.ts';
import { loadCampaign } from '../src/meta/campaign.ts';
import { loadChallenge } from '../src/meta/challenge.ts';
import { loadGhost, offerGhost } from '../src/meta/ghost.ts';
import { loadHistory, recordHistory } from '../src/meta/history.ts';
import { loadPractice } from '../src/meta/practice.ts';
import { loadRunLog } from '../src/meta/runlog.ts';
import { loadSettings } from '../src/meta/settings.ts';
import { loadVoice } from '../src/meta/voice.ts';
import { equippedSkin } from '../src/meta/skins.ts';
import { alreadyConfirmed, enqueue, pendingCount } from '../src/online/outbox.ts';
import { collectLine, loadAlbum } from '../src/meta/album.ts';
import { RARE_LINES } from '../src/data/album.ts';
import { loadWeekly, recapToShow, recaps, recordWeekRun } from '../src/meta/weekly.ts';
import { loadRivals, syncRival } from '../src/meta/rivals.ts';
import { loadTaunt } from '../src/meta/taunt.ts';
import { run } from './helpers.ts';

/**
 * Bản phát hành: dữ liệu localStorage có thể trống, cũ (khác cấu trúc), sửa tay hoặc hỏng.
 * Mọi hàm đọc phải trả về giá trị an toàn, KHÔNG BAO GIỜ ném lỗi (lỗi lúc khởi động = màn hình đen).
 */
const KEYS = [
  'album', 'best', 'campaign', 'challenge', 'daily', 'dailyGhost', 'eventSeen', 'hintsSeen', 'history', 'installSnoozeUntil', 'lastDeath',
  'lbConfirmed', 'lbOutbox', 'missions', 'mode', 'muted', 'practice', 'profile', 'progress', 'recentLines', 'rivals', 'runlog', 'settings',
  'skin', 'stats', 'voice', 'taunt', 'wallet', 'weekly',
].map((k) => KEY_PREFIX + k);

const GARBAGE = ['5', '"chuỗi"', 'null', 'true', '[]', '[null,1,"x",{}]', '{}', '{"a":null}', 'không phải JSON {', '', '{"top":[null,5],"daily":7,"ys":"x","date":3}'];

const loadAll = () => {
  const stats = loadStats();
  const daily = loadDaily();
  equippedSkin(stats, daily);
  loadMissions();
  applyRun(run({ score: 4, pipes: 4 }));
  loadProfile();
  loadWallet();
  loadCampaign();
  loadChallenge();
  loadGhost();
  offerGhost({ hz: 20, ys: [1, 2, 3], score: 4 });
  loadHistory();
  recordHistory({ score: 4, context: 'hit_static', at: 1 }, null);
  recordHistory({ score: 4, context: 'hit_static', at: 1 }, '2026-12-10');
  loadPractice();
  loadRunLog();
  loadSettings();
  loadVoice();
  collectLine(loadAlbum(), RARE_LINES[0]);
  enqueue({ player: 'p', name: 'n', score: 3, pipes: 3, durationMs: 1, board: 'all', skin: 'classic', v: '1' } as never);
  pendingCount();
  alreadyConfirmed('all', 3);
  loadTaunt();
  loadRivals();
  { const c = loadChallenge(); if (c) syncRival(c); }
  recaps(loadWeekly(loadRunLog));
  recapToShow(loadWeekly());
  recordWeekRun({ at: Date.now(), s: 3, p: 3, c: 'hit_static', st: 'warmup', m: 'normal', d: 1, k: 0 }, false);
};

beforeEach(() => localStorage.clear());
afterEach(() => setTodayOverride(null));

test('lần đầu mở game (localStorage trống) → mọi loader chạy được', () => {
  assert.doesNotThrow(loadAll);
});

for (const g of GARBAGE) {
  test(`mọi khóa = ${JSON.stringify(g)} → không loader nào ném lỗi`, () => {
    for (const k of KEYS) localStorage.setItem(k, g);
    assert.doesNotThrow(loadAll);
  });
}

test('thách đấu cũ thiếu trường → điền giá trị an toàn', () => {
  localStorage.setItem(KEY_PREFIX + 'challenge', JSON.stringify({ seed: 7, target: 12 }));
  const c = loadChallenge()!;
  assert.equal(c.name, 'Bạn bí ẩn');
  assert.equal(c.diffBy, 'score');
  assert.equal(c.attempts, 0);
  assert.equal(typeof c.key, 'string');
});

test('lịch sử có mục hỏng → bỏ mục hỏng, giữ mục tốt', () => {
  localStorage.setItem(KEY_PREFIX + 'history', JSON.stringify({ top: [null, { score: 9, context: 'hit_static', at: 1 }, { score: 'x' }], daily: { '2026-12-10': 5, bad: 3 } }));
  const h = loadHistory();
  assert.deepEqual(h.top, [{ score: 9, context: 'hit_static', at: 1 }]);
  assert.deepEqual(h.daily, { '2026-12-10': 5 });
});
