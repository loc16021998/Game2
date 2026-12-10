import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { WALLET_KEY, buy, coinsForRun, earn, equipTrail, loadWallet, ownsTrail, saveWallet } from '../src/meta/wallet.ts';
import { COIN_RULES, TRAILS } from '../src/data/shop.ts';
import { SKINS } from '../src/data/skins.ts';

beforeEach(() => localStorage.clear());

const base = { pipes: 0, pickups: 0, daily: false, challengeWin: false, missions: [] as ('easy' | 'medium' | 'hard')[], allMissions: false };

test('xu mỗi ván: ống + vật phẩm + thưởng', () => {
  assert.equal(coinsForRun(base).total, 0);
  assert.deepEqual(coinsForRun(base).parts, []);
  const r = coinsForRun({ pipes: 12, pickups: 3, daily: true, challengeWin: true, missions: ['easy', 'hard'], allMissions: true });
  const want =
    12 * COIN_RULES.perPipe + 3 * COIN_RULES.perPickup + COIN_RULES.daily + COIN_RULES.challengeWin + COIN_RULES.mission.easy + COIN_RULES.mission.hard + COIN_RULES.allMissions;
  assert.equal(r.total, want);
  assert.equal(r.parts.length, 6);
  assert.equal(coinsForRun({ ...base, pipes: -5, pickups: 2.7 }).total, 2 * COIN_RULES.perPickup, 'số âm / lẻ bị chặn');
});

test('ví: kiếm, mua, không mua trùng, thiếu xu, id lạ', () => {
  let w = loadWallet();
  assert.deepEqual(w, { coins: 0, earned: 0, owned: [], trail: 'skin' });
  w = earn(w, 300);
  assert.equal(w.coins, 300);
  const poor = buy(w, 'trail:rainbow', 900);
  assert.deepEqual(poor, { ok: false, reason: 'poor', need: 600 });
  const ok = buy(w, 'trail:heart', 280);
  assert.ok(ok.ok);
  if (!ok.ok) return;
  w = ok.state;
  assert.equal(w.coins, 20);
  assert.equal(w.earned, 300, 'tiêu xu không làm giảm tổng đã kiếm');
  assert.deepEqual(buy(w, 'trail:heart', 0), { ok: false, reason: 'owned' });
  assert.equal(buy(w, 'hack:<script>', 0).ok, false);
  assert.equal(buy(w, 'skin:gold', -5).ok, false);
});

test('vệt bay: chỉ dùng được món đã mua; dữ liệu sửa tay bị chặn', () => {
  let w = earn(loadWallet(), 1000);
  assert.equal(equipTrail(w, 'fire').trail, 'skin', 'chưa mua → không đổi');
  const r = buy(w, 'trail:fire', 650);
  assert.ok(r.ok);
  if (!r.ok) return;
  w = equipTrail(r.state, 'fire');
  assert.equal(w.trail, 'fire');
  assert.ok(ownsTrail(w, 'skin'), 'vệt mặc định luôn có');
  saveWallet(w);
  assert.deepEqual(loadWallet(), w);
  localStorage.setItem(WALLET_KEY, JSON.stringify({ coins: -50, earned: 'x', owned: ['trail:fire', 'trail:fire', 7], trail: 'rainbow' }));
  assert.deepEqual(loadWallet(), { coins: 0, earned: 0, owned: ['trail:fire'], trail: 'skin' });
  localStorage.setItem(WALLET_KEY, '{hỏng');
  assert.equal(loadWallet().coins, 0);
});

test('cửa hàng: id duy nhất, giá tăng dần, skin bán bằng xu có giá hợp lệ', () => {
  const ids = TRAILS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  const regular = TRAILS.filter((t) => !t.event);
  for (let i = 1; i < regular.length; i++) assert.ok(regular[i].price > regular[i - 1].price);
  const shop = SKINS.filter((k) => k.unlock !== 'free' && 'shop' in k.unlock);
  assert.ok(shop.length >= 3);
  for (const k of shop) assert.ok(k.unlock !== 'free' && 'shop' in k.unlock && k.unlock.shop > 0 && /^[a-z0-9_-]+$/.test(k.id));
});

test('skin mua bằng xu: khoá cho tới khi có trong ví', async () => {
  const { isSkinUnlocked } = await import('../src/meta/skins.ts');
  const { loadStats } = await import('../src/meta/stats.ts');
  const { loadDaily } = await import('../src/meta/daily.ts');
  const melon = SKINS.find((k) => k.id === 'melon')!;
  assert.equal(isSkinUnlocked(melon, loadStats(), loadDaily()), false);
  const r = buy(earn(loadWallet(), 250), 'skin:melon', 250);
  assert.ok(r.ok);
  if (r.ok) saveWallet(r.state);
  assert.equal(isSkinUnlocked(melon, loadStats(), loadDaily()), true);
});
