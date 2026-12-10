import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTS, QUEST_COINS, MAX_STARS } from '../src/data/campaign.ts';
import { STAGES, RULES } from '../src/config/balance.ts';
import {
  CAMPAIGN_KEY,
  isUnlocked,
  loadCampaign,
  nextQuest,
  recordQuest,
  saveCampaign,
  selectQuest,
  starText,
  starsFor,
  suggestQuest,
  totalStars,
} from '../src/meta/campaign.ts';

beforeEach(() => localStorage.clear());

test('dữ liệu ải hợp lệ: id/seed duy nhất, sao tăng dần, độ khó không giảm và trong thang', () => {
  assert.equal(QUESTS.length, 12);
  assert.equal(new Set(QUESTS.map((q) => q.id)).size, QUESTS.length);
  assert.equal(new Set(QUESTS.map((q) => q.seed)).size, QUESTS.length);
  const maxDiff = STAGES[STAGES.length - 1].minScore + RULES.lastStageRampScore;
  let prev = -1;
  for (const q of QUESTS) {
    assert.ok(q.stars[0] > 0 && q.stars[0] < q.stars[1] && q.stars[1] < q.stars[2], q.id);
    assert.ok(q.diff >= prev && q.diff <= maxDiff, q.id);
    prev = q.diff;
  }
});

test('sao theo số ống', () => {
  const q = QUESTS[0];
  assert.equal(starsFor(q, 0), 0);
  assert.equal(starsFor(q, q.stars[0] - 1), 0);
  assert.equal(starsFor(q, q.stars[0]), 1);
  assert.equal(starsFor(q, q.stars[1]), 2);
  assert.equal(starsFor(q, 999), 3);
  assert.equal(starText(2), '★★☆');
});

test('mở khóa tuần tự + thưởng xu chỉ lần đầu', () => {
  let st = loadCampaign();
  assert.ok(isUnlocked(st, 'q1'));
  assert.ok(!isUnlocked(st, 'q2'));
  assert.equal(recordQuest(st, 'q2', 50), null, 'ải khóa → không ghi');
  assert.equal(nextQuest(st, 'q1'), null);

  const r1 = recordQuest(st, 'q1', QUESTS[0].stars[1])!;
  assert.equal(r1.stars, 2);
  assert.equal(r1.newStars, 2);
  assert.equal(r1.coins, QUEST_COINS.star[0] + QUEST_COINS.star[1]);
  assert.equal(r1.unlocked?.id, 'q2');
  st = r1.state;
  assert.ok(isUnlocked(st, 'q2'));
  assert.equal(nextQuest(st, 'q1')?.id, 'q2');

  const r2 = recordQuest(st, 'q1', 3); // tệ hơn → giữ sao cũ, không xu
  assert.equal(r2!.coins, 0);
  assert.equal(r2!.state.stars.q1, 2);
  assert.equal(r2!.unlocked, null);
  assert.equal(r2!.state.plays.q1, 2);

  const r3 = recordQuest(r2!.state, 'q1', 100)!;
  assert.equal(r3.newStars, 1);
  assert.equal(r3.coins, QUEST_COINS.star[2]);
  assert.ok(r3.isNewBest);
  assert.equal(totalStars(r3.state), 3);
});

test('đủ sao mọi ải → thưởng trọn bộ đúng 1 lần', () => {
  let st = loadCampaign();
  let last = null;
  for (const q of QUESTS) {
    last = recordQuest(st, q.id, q.stars[2])!;
    st = last.state;
  }
  assert.equal(totalStars(st), MAX_STARS);
  assert.ok(last!.allStarsNow);
  assert.equal(last!.coins, QUEST_COINS.star[0] + QUEST_COINS.star[1] + QUEST_COINS.star[2] + QUEST_COINS.allStars);
  const again = recordQuest(st, 'q12', 99)!;
  assert.equal(again.coins, 0);
  assert.ok(!again.allStarsNow);
});

test('gợi ý ải, chọn ải, lưu/đọc + dữ liệu hỏng', () => {
  let st = loadCampaign();
  assert.equal(suggestQuest(st).id, 'q1');
  st = recordQuest(st, 'q1', 5)!.state;
  assert.equal(suggestQuest(st).id, 'q2');
  assert.equal(selectQuest(st, 'q5').current, null, 'không chọn được ải khóa');
  st = selectQuest(st, 'q2');
  saveCampaign(st);
  assert.deepEqual(loadCampaign(), st);

  localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ stars: { q1: 9, qx: 3, q2: -1, q3: 'a' }, best: null, current: 'q9', allClaimed: 'yes' }));
  const bad = loadCampaign();
  assert.deepEqual(bad.stars, { q1: 3 });
  assert.deepEqual(bad.best, {});
  assert.equal(bad.current, null, 'ải khóa / sửa tay → bỏ chọn');
  assert.equal(bad.allClaimed, false);
  localStorage.setItem(CAMPAIGN_KEY, '"rác"');
  assert.deepEqual(loadCampaign().stars, {});
});
