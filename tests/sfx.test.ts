import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sfx } from '../src/audio/Sfx.ts';
import { AUDIO_MIX, SFX, SFX_LIMITS, comboPitch } from '../src/config/sfx.ts';

// ───────── AudioContext giả lập (đủ cho đồ thị node của game) ─────────
class Param {
  value = 0;
  log: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) { this.log.push(['set', v, t]); this.value = v; return this; }
  exponentialRampToValueAtTime(v: number, t: number) { this.log.push(['exp', v, t]); return this; }
  linearRampToValueAtTime(v: number, t: number) { this.log.push(['lin', v, t]); return this; }
  setTargetAtTime(v: number, t: number) { this.log.push(['target', v, t]); this.value = v; return this; }
  cancelScheduledValues() { return this; }
}
class Node {
  connect(n: unknown) { return n; }
  disconnect() {}
}
class Src extends Node {
  started = 0;
  stopped = 0;
  frequency = new Param();
  detune = new Param();
  type = 'sine';
  buffer: unknown = null;
  constructor(ctx: MockCtx) { super(); ctx.sources.push(this); }
  start() { this.started++; }
  stop() { this.stopped++; }
}
class MockCtx {
  currentTime = 0;
  state = 'suspended';
  sampleRate = 8000;
  destination = new Node();
  resumes = 0;
  sources: Src[] = [];
  gains: { gain: Param }[] = [];
  resume() { this.resumes++; this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { const g = Object.assign(new Node(), { gain: new Param() }); this.gains.push(g); return g; }
  createOscillator() { return new Src(this); }
  createBufferSource() { return new Src(this); }
  createBiquadFilter() { return Object.assign(new Node(), { type: '', frequency: new Param(), Q: new Param() }); }
  createDynamicsCompressor() {
    return Object.assign(new Node(), { threshold: new Param(), knee: new Param(), ratio: new Param(), attack: new Param(), release: new Param() });
  }
  createBuffer(_c: number, len: number) { const d = new Float32Array(len); return { getChannelData: () => d }; }
}

function setup(muted = false) {
  const ctx = new MockCtx();
  const sfx = new Sfx(muted, () => ctx as unknown as AudioContext);
  sfx.unlock();
  ctx.state = 'running';
  return { ctx, sfx };
}

test('mở khoá: tạo context 1 lần, resume() chỉ gọi 1 lần dù chạm dồn', () => {
  const ctx = new MockCtx();
  ctx.resume = function () { this.resumes++; return new Promise(() => {}); }; // resume treo (iOS đang xử lý)
  const sfx = new Sfx(false, () => ctx as unknown as AudioContext);
  for (let i = 0; i < 10; i++) sfx.unlock();
  assert.equal(ctx.resumes, 1);
});

test('tắt tiếng: masterGain về 0 rồi về 1; âm lượng hiệu ứng / nhạc giữ nguyên', () => {
  const { ctx, sfx } = setup();
  const [master, sfxBus, musicBus] = ctx.gains; // thứ tự tạo trong SynthEngine.create
  sfx.setVolume(0.5);
  sfx.setMuted(true);
  assert.equal(master.gain.value, 0);
  assert.equal(sfxBus.gain.value, AUDIO_MIX.SFX_VOLUME * 0.5);
  sfx.setMuted(false);
  assert.equal(master.gain.value, 1);
  assert.ok(musicBus.gain.value > 0);
});

test('đang tắt tiếng → không tạo node nào (không tốn CPU)', () => {
  const { ctx, sfx } = setup(true);
  const n = ctx.sources.length;
  sfx.flap(); sfx.bonk(); sfx.riskPickup(5); sfx.trapTelegraph(); sfx.nearMiss(3);
  assert.equal(ctx.sources.length, n);
});

test('tap dồn: vỗ cánh không bao giờ vượt trần voice của nhóm', () => {
  const { ctx, sfx } = setup();
  for (let i = 0; i < 200; i++) {
    sfx.flap();
    sfx.flap(); // 2 lần trong cùng 1 thời điểm → lần sau bị bỏ (gap)
    ctx.currentTime += 0.02;
    assert.ok(sfx.activeVoices <= SFX_LIMITS.flap.voices, `voices ${sfx.activeVoices}`);
  }
});

test('va chạm + nhặt đồ liên tục: tổng voice ≤ MAX_VOICES', () => {
  const { ctx, sfx } = setup();
  for (let i = 0; i < 300; i++) {
    sfx.flap(); sfx.coin(i); sfx.riskPickup(i); sfx.nearMiss(i); sfx.bonk(); sfx.trapTelegraph(); sfx.score(); sfx.milestone(); sfx.badge(); sfx.pop();
    ctx.currentTime += 0.004;
    assert.ok(sfx.activeVoices <= AUDIO_MIX.MAX_VOICES);
  }
});

test('âm báo động bẫy: gọi 2 lần sát nhau chỉ kêu 1 lần', () => {
  const { ctx, sfx } = setup();
  const n0 = ctx.sources.length;
  sfx.trapTelegraph();
  const n1 = ctx.sources.length;
  ctx.currentTime += 0.05;
  sfx.trapTelegraph();
  assert.ok(n1 > n0);
  assert.equal(ctx.sources.length, n1);
});

test('vỗ cánh: cao độ lệch ngẫu nhiên trong ±jitterCents', () => {
  const { ctx, sfx } = setup();
  const lo = SFX.flap.bodyFreq[0] * Math.pow(2, -SFX.flap.jitterCents / 1200);
  const hi = SFX.flap.bodyFreq[0] * Math.pow(2, SFX.flap.jitterCents / 1200);
  const seen = new Set<number>();
  for (let i = 0; i < 40; i++) {
    const before = ctx.sources.length;
    sfx.flap();
    const osc = ctx.sources.slice(before).find((s) => s.frequency.log.length);
    const f = osc!.frequency.log[0][1];
    assert.ok(f >= lo - 1e-6 && f <= hi + 1e-6, `f ${f}`);
    seen.add(Math.round(f));
    ctx.currentTime += 0.2;
  }
  assert.ok(seen.size > 3, 'có biến thiên');
});

test('combo: cao độ tăng dần theo combo và có trần', () => {
  assert.equal(comboPitch(0), 1);
  assert.equal(comboPitch(1), 1);
  for (let c = 1; c < 30; c++) assert.ok(comboPitch(c + 1) >= comboPitch(c));
  assert.equal(comboPitch(999), Math.pow(2, SFX.combo.capSemis / 12));
  assert.ok(Math.pow(2, SFX.combo.capSemis / 12) <= 1.5, 'trần ≤ quãng 5');
});

test('tiếng thua ngắn (< 0,7s) và bị cắt khi chơi lại', () => {
  const F = SFX.fail;
  const end = F.delay + (F.notes.length - 1) * F.step + F.slideDur + 0.04;
  assert.ok(end < 0.7, `kết thúc ở ${end.toFixed(2)}s`);
  const { sfx } = setup();
  sfx.bonk();
  assert.equal(sfx.activeVoices, 2); // bonk + fail
  sfx.cancelFail();
  assert.equal(sfx.activeVoices, 1);
});
