import { STAGES, type StageConfig } from '../config/balance';

/**
 * BỐI CẢNH LÀNG QUÊ & PHỐ VIỆT NAM — mỗi stage một cảnh, 2 lớp (xa / gần), vẽ sẵn 1 lần thành dải ảnh lặp ngang
 * rồi mỗi khung chỉ drawImage → nhiều chi tiết mà vẫn nhẹ. Chỉ trang trí, không đụng tới va chạm.
 *   warmup    — làng buổi sáng: núi đá vôi, ruộng lúa, luỹ tre, hàng cau, nhà ngói, đống rơm, trâu
 *   speedup   — làng lúc hoàng hôn (cùng bố cục, nhuộm nắng chiều)
 *   mindgames — phố cổ lúc chập tối: nhà tường vàng mái ngói, dây đèn lồng
 *   chaos     — phố đêm: nhà ống cao thấp, biển hiệu, bồn nước, cột điện chằng dây
 * Bố cục cố định (không ngẫu nhiên) nên mọi máy, replay và ảnh chia sẻ đều giống nhau.
 */
export type Layer = 'far' | 'near';
export const STRIP = { W: 720, H: 200 } as const;
const PX = 2; // điểm ảnh / px logic
type C = CanvasRenderingContext2D;

export const sceneIndex = (t: StageConfig): number => Math.max(0, STAGES.findIndex((s) => s.id === t.id));

const cache = new Map<string, HTMLCanvasElement>();
/** Bỏ ảnh cảnh dựng sẵn → lần vẽ sau tự dựng lại (xem dropTubes). */
export const dropScenery = (): void => cache.clear();
export function sceneStrip(scene: number, layer: Layer): HTMLCanvasElement {
  const key = `${scene}:${layer}`;
  let cv = cache.get(key);
  if (!cv) cache.set(key, (cv = build(scene, layer)));
  return cv;
}

/** Dựng sẵn mọi dải (gọi lúc rảnh) → không khựng khi lên stage lần đầu. */
export function warmScenery(idle: (fn: () => void) => void): void {
  const jobs = STAGES.flatMap((_, i) => [() => sceneStrip(i, 'far'), () => sceneStrip(i, 'near')]);
  const next = () => {
    const job = jobs.shift();
    if (!job) return;
    job();
    idle(next);
  };
  idle(next);
}

/** Vẽ dải cảnh lặp ngang; `y` = mặt đất, `off` = px đã cuộn, `k` = phóng to (thẻ chia sẻ). */
export function drawStrip(c: C, scene: number, layer: Layer, W: number, y: number, off: number, k = 1): void {
  const img = sceneStrip(scene, layer);
  const w = STRIP.W * k;
  const h = STRIP.H * k;
  for (let x = -(((off % w) + w) % w); x < W; x += w) c.drawImage(img, x, y - h, w, h);
}

function build(scene: number, layer: Layer): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = STRIP.W * PX;
  cv.height = STRIP.H * PX;
  const c = cv.getContext('2d')!;
  const st = STAGES[scene] ?? STAGES[0];
  const tiled = (fn: (c: C) => void) => {
    // vẽ 3 lần lệch nhau 1 chu kỳ → vật nằm vắt qua mép vẫn liền khi lặp
    for (const dx of [-STRIP.W, 0, STRIP.W]) {
      c.setTransform(PX, 0, 0, PX, dx * PX, STRIP.H * PX);
      fn(c);
    }
  };
  const tint = (color: string, a: number) => {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = a;
    c.fillStyle = color;
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  };
  const city = scene >= 2;
  if (layer === 'far') {
    tiled(scene === 3 ? skyline : karst);
    tint(st.hills[0], scene === 3 ? 0.55 : 0.5);
    tint(st.sky[1], scene === 3 ? 0.12 : 0.35);
    if (scene === 3) tiled(skylineLights);
  } else {
    tiled(scene === 3 ? nightStreet : scene === 2 ? oldTown : village);
    tint(st.hills[1], [0.22, 0.45, 0.5, 0.52][scene] ?? 0.3);
    if (city) tiled(scene === 3 ? nightLights : oldTownLights);
  }
  return cv;
}

const rect = (c: C, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
};
const poly = (c: C, color: string, ...p: number[]) => {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.fill();
};
const oval = (c: C, color: string, x: number, y: number, rx: number, ry: number, rot = 0) => {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fill();
};
const line = (c: C, color: string, w: number, ...p: number[]) => {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.stroke();
};

// ───────────── LỚP XA ─────────────

/** Núi đá vôi: khối dựng đứng, đỉnh tròn, chân có cây bụi. */
function karst(c: C): void {
  const dome = (x: number, w: number, h: number, lean: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x - w / 2, 0);
    c.bezierCurveTo(x - w * 0.46, -h * 0.55, x - w * 0.36 + lean, -h * 1.02, x + lean, -h);
    c.bezierCurveTo(x + w * 0.3 + lean, -h * 0.98, x + w * 0.4, -h * 0.5, x + w / 2, 0);
    c.fill();
  };
  for (const [x, w, h, l] of [[60, 120, 118, 8], [190, 90, 92, -6], [330, 130, 142, -10], [470, 100, 104, 10], [600, 140, 128, 4]]) dome(x, w, h, l, '#a9c7c4');
  for (const [x, w, h, l] of [[0, 110, 84, -4], [128, 84, 74, 6], [262, 96, 98, 8], [400, 110, 80, -6], [534, 84, 92, -4], [664, 90, 70, 5]]) {
    dome(x, w, h, l, '#7fa9a0');
    // vách đá sáng
    c.save();
    c.globalAlpha = 0.35;
    line(c, '#e8f1ec', 2.5, x - w * 0.12 + l, -h * 0.78, x - w * 0.18 + l * 0.5, -h * 0.5);
    line(c, '#e8f1ec', 2, x + w * 0.1 + l, -h * 0.62, x + w * 0.12, -h * 0.38);
    c.restore();
  }
  // rặng cây chân núi
  for (let x = 0; x < STRIP.W; x += 24) oval(c, '#6f9c80', x, -34, 18, 10 + ((x * 7) % 11));
  rect(c, '#6f9c80', 0, -36, STRIP.W, 36);
}

const TOWERS: readonly (readonly [number, number, number])[] = [
  [0, 46, 110], [50, 34, 148], [92, 52, 96], [150, 30, 176], [188, 48, 120], [244, 38, 140], [290, 56, 88], [352, 34, 164],
  [392, 46, 112], [446, 30, 186], [482, 54, 100], [544, 40, 152], [592, 48, 92], [646, 32, 134], [684, 34, 108],
];
function skyline(c: C): void {
  for (const [i, [x, w, h]] of TOWERS.entries()) {
    rect(c, i % 2 ? '#6a5a94' : '#5a4c86', x, -h, w, h);
    if (i % 3 === 0) rect(c, '#5a4c86', x + w * 0.3, -h - 10, w * 0.4, 10);
    if (i % 4 === 1) line(c, '#6a5a94', 2, x + w / 2, -h, x + w / 2, -h - 18);
  }
}
function skylineLights(c: C): void {
  c.globalAlpha = 0.5;
  for (const [i, [x, w, h]] of TOWERS.entries())
    for (let r = 0; r * 11 < h - 24; r++)
      for (let k = 0; k * 9 < w - 10; k++)
        if ((i * 31 + r * 17 + k * 23 + r * k * 5) % 7 < 2) rect(c, (r + k) % 3 ? '#ffdf9a' : '#a9d8ff', x + 5 + k * 9, -h + 8 + r * 11, 4, 5);
  for (const [i, [x, w, h]] of TOWERS.entries()) if (i % 4 === 1) oval(c, '#ff5a6e', x + w / 2, -h - 18, 2, 2);
  c.globalAlpha = 1;
}

// ───────────── LÀNG QUÊ ─────────────

/** Mái ngói hai đầu đao hơi cong. */
function tiledRoof(c: C, x: number, y: number, w: number, h: number, color: string, dark: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - 8, y + 1);
  c.quadraticCurveTo(x + 4, y - 4, x + w * 0.16, y - h);
  c.lineTo(x + w * 0.84, y - h);
  c.quadraticCurveTo(x + w - 4, y - 4, x + w + 8, y + 1);
  c.closePath();
  c.fill();
  c.save();
  c.clip();
  for (let k = 1; k * 5 < h; k++) rect(c, dark, x - 8, y - k * 5, w + 16, 1);
  c.restore();
  rect(c, dark, x + w * 0.14, y - h - 2, w * 0.72, 3.5);
  rect(c, dark, x - 7, y - 0.5, w + 14, 2);
}
/** Nhà ngói ba gian. */
function house(c: C, x: number, y: number, w: number): void {
  rect(c, '#f3e2b4', x, y - 26, w, 26);
  rect(c, '#b9a06a', x, y - 4, w, 4);
  const bay = w / 3;
  for (let i = 0; i < 3; i++) {
    const bx = x + i * bay + bay * 0.2;
    rect(c, '#7a4a2a', bx, i === 1 ? y - 21 : y - 19, bay * 0.6, i === 1 ? 21 : 11);
    rect(c, '#a8693c', bx + bay * 0.28, i === 1 ? y - 21 : y - 19, 1.2, i === 1 ? 21 : 11);
  }
  tiledRoof(c, x, y - 25, w, 22, '#c9573a', '#9c3d28');
}
/** Cây cau: thân mảnh có khấc, tán lá xoè. */
function arecaPalm(c: C, x: number, y: number, h: number, lean = 0): void {
  const tx = x + lean;
  line(c, '#a39a78', 3.2, x, y, x + lean * 0.4, y - h * 0.5, tx, y - h);
  for (let k = 8; k < h; k += 9) rect(c, '#7d7457', x + lean * (k / h) - 1.8, y - k, 3.6, 1);
  line(c, '#7fb04d', 4, tx, y - h + 6, tx, y - h - 1);
  for (const [dx, dy] of [[-20, 4], [-18, -7], [-8, -16], [6, -17], [17, -9], [20, 3]]) {
    c.fillStyle = dy > 0 ? '#3f8a45' : '#54a04d';
    c.beginPath();
    c.moveTo(tx, y - h);
    c.quadraticCurveTo(tx + dx * 0.5, y - h + dy - 7, tx + dx, y - h + dy + 4);
    c.quadraticCurveTo(tx + dx * 0.45, y - h + dy + 1, tx, y - h + 2);
    c.fill();
  }
}
/** Luỹ tre: nhiều thân cong, ngọn rủ. */
function bambooGrove(c: C, x: number, y: number, s: number): void {
  for (const [dx, h, b] of [[-26, 62, -24], [-14, 82, -16], [-3, 94, -4], [9, 86, 12], [21, 70, 22]]) {
    const tx = x + (dx + b) * s;
    const ty = y - h * s;
    c.strokeStyle = '#6f9a3f';
    c.lineWidth = 2.6 * s;
    c.beginPath();
    c.moveTo(x + dx * 0.5 * s, y);
    c.quadraticCurveTo(x + dx * s, y - h * 0.7 * s, tx, ty);
    c.stroke();
    for (let k = 0; k < 5; k++) {
      const u = 0.45 + k * 0.13;
      const lx = x + (dx * 0.5 * (1 - u) + (dx + b) * u) * s;
      const ly = y - h * u * s;
      oval(c, k % 2 ? '#4f8f3c' : '#68a843', lx - 7 * s, ly + 2 * s, 11 * s, 4.2 * s, 0.35);
      oval(c, k % 2 ? '#68a843' : '#4f8f3c', lx + 7 * s, ly + 1 * s, 11 * s, 4.2 * s, -0.35);
    }
  }
}
function haystack(c: C, x: number, y: number): void {
  line(c, '#8a6a35', 2, x, y - 24, x, y - 38);
  c.fillStyle = '#e2bb55';
  c.beginPath();
  c.moveTo(x - 17, y);
  c.bezierCurveTo(x - 19, y - 18, x - 9, y - 30, x, y - 33);
  c.bezierCurveTo(x + 9, y - 30, x + 19, y - 18, x + 17, y);
  c.fill();
  for (const dx of [-9, -2, 6]) line(c, '#bd9338', 1, x + dx * 0.5, y - 24, x + dx, y - 4);
}
function buffalo(c: C, x: number, y: number): void {
  const k = '#5a5560';
  oval(c, k, x, y - 13, 16, 8.5);
  for (const dx of [-11, -6, 7, 11]) rect(c, k, x + dx - 1.6, y - 9, 3.4, 9);
  oval(c, k, x + 18, y - 15, 7, 5, 0.5);
  c.strokeStyle = '#3c3842';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(x + 14, y - 23, 6, Math.PI * 0.05, Math.PI * 0.95);
  c.stroke();
  line(c, k, 1.5, x - 16, y - 15, x - 19, y - 5);
}
function banana(c: C, x: number, y: number): void {
  line(c, '#9aa653', 5, x, y, x, y - 24);
  for (const [dx, dy] of [[-18, -10], [-12, -24], [3, -30], [15, -20], [18, -6]]) {
    c.fillStyle = dx < 0 ? '#5aa647' : '#75ba50';
    c.beginPath();
    c.moveTo(x, y - 22);
    c.quadraticCurveTo(x + dx * 0.2, y - 28 + dy, x + dx, y - 20 + dy);
    c.quadraticCurveTo(x + dx * 0.9, y - 16 + dy * 0.5, x, y - 22);
    c.fill();
  }
}
function village(c: C): void {
  // ruộng lúa từng thửa sau làng
  rect(c, '#9ccb5a', 0, -34, STRIP.W, 34);
  for (const [x, w, col] of [[0, 150, '#b9d65c'], [170, 120, '#dcc95a'], [310, 170, '#a9d060'], [500, 100, '#dcc95a'], [610, 100, '#b9d65c']] as const) poly(c, col, x, -34, x + w, -34, x + w + 14, -20, x - 10, -20);
  c.save();
  c.globalAlpha = 0.35;
  for (let x = 0; x < STRIP.W; x += 9) line(c, '#5f8f35', 1, x, -21, x + 2, -26);
  c.restore();
  bambooGrove(c, 46, -22, 1);
  bambooGrove(c, 96, -20, 0.8);
  house(c, 142, -18, 84);
  arecaPalm(c, 132, -18, 88, -5);
  arecaPalm(c, 240, -18, 98, 6);
  arecaPalm(c, 254, -16, 74, 3);
  haystack(c, 286, -16);
  buffalo(c, 350, -15);
  banana(c, 408, -18);
  bambooGrove(c, 452, -22, 0.85);
  house(c, 500, -20, 72);
  banana(c, 590, -16);
  arecaPalm(c, 616, -18, 92, -4);
  haystack(c, 650, -15);
  bambooGrove(c, 694, -22, 0.72);
  // bờ ruộng gần + cỏ lau
  rect(c, '#7fb04d', 0, -16, STRIP.W, 16);
  for (let x = 0; x < STRIP.W; x += 12) {
    const h = 6 + ((x * 5) % 7);
    poly(c, '#6a9c42', x, -14, x + 2, -14 - h, x + 4, -14, x + 7, -12 - h, x + 9, -14);
  }
}

// ───────────── PHỐ CỔ ─────────────

const SHOPS: readonly (readonly [number, number, number])[] = [
  [0, 92, 1], [96, 76, 2], [176, 100, 1], [280, 84, 2], [368, 96, 1], [468, 78, 2], [550, 92, 1], [646, 70, 2],
];
function oldTown(c: C): void {
  rect(c, '#6b4a3a', 0, -40, STRIP.W, 40); // tường sau, lấp khe giữa các nhà
  for (const [i, [x, w, fl]] of SHOPS.entries()) {
    const h = fl === 2 ? 74 : 46;
    rect(c, ['#f0b94a', '#e8a53f', '#f5c866', '#e3b15c'][i % 4], x, -h, w, h);
    rect(c, '#8a5a2c', x, -8, w, 8);
    if (fl === 2) {
      rect(c, '#b8752c', x - 2, -42, w + 4, 3);
      tiledRoof(c, x + 2, -36, w - 4, 9, '#9a4530', '#6f2d20');
      for (let k = 0; k < 2; k++) rect(c, '#4f6f5a', x + w * (0.18 + k * 0.4), -66, w * 0.22, 19);
    }
    const n = 3;
    for (let k = 0; k < n; k++) rect(c, '#5c3820', x + 6 + (k * (w - 12)) / n + 2, -32, (w - 12) / n - 4, 24);
    tiledRoof(c, x, -h + 1, w, fl === 2 ? 24 : 26, '#a84a33', '#74301f');
  }
  // cây trước phố
  for (const x of [94, 366, 642]) {
    line(c, '#5c4030', 4, x, 0, x, -40);
    oval(c, '#5d8a4a', x - 10, -48, 16, 12);
    oval(c, '#6b9a52', x + 9, -54, 17, 13);
  }
  rect(c, '#8c7a74', 0, -6, STRIP.W, 6);
}
const LANTERN = ['#ff5a4d', '#ffc23d', '#ff8a3d', '#ff6fa3', '#7fd6c2'];
function oldTownLights(c: C): void {
  for (const [i, [x, w]] of SHOPS.entries())
    for (let k = 0; k < 3; k++)
      if ((i + k) % 3) {
        c.globalAlpha = 0.5;
        rect(c, '#ffcf70', x + 8 + (k * (w - 12)) / 3 + 2, -30, (w - 12) / 3 - 8, 20);
      }
  c.globalAlpha = 1;
  for (let s = 0; s < 6; s++) {
    const x0 = s * 120;
    c.strokeStyle = 'rgba(45,25,50,0.7)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x0, -88);
    c.quadraticCurveTo(x0 + 60, -62, x0 + 120, -88);
    c.stroke();
    for (let k = 0; k < 5; k++) {
      const u = (k + 0.5) / 5;
      const lx = x0 + 120 * u;
      const ly = -88 + 26 * 2 * u * (1 - u);
      const col = LANTERN[(s * 2 + k) % LANTERN.length];
      c.globalAlpha = 0.2;
      oval(c, col, lx, ly + 7, 11, 11);
      c.globalAlpha = 0.92;
      oval(c, col, lx, ly + 7, 5, 5.5);
      rect(c, '#7a3a20', lx - 2, ly + 1, 4, 1.5);
      rect(c, '#ffe08a', lx - 0.7, ly + 12.5, 1.4, 4);
    }
  }
  c.globalAlpha = 1;
}

// ───────────── PHỐ ĐÊM ─────────────

/** x, rộng, số tầng, màu tường, biển hiệu ('' = không) */
const TUBES: readonly (readonly [number, number, number, string, string])[] = [
  [0, 46, 4, '#d98f8f', 'PHỞ'], [48, 40, 3, '#8fc0d9', ''], [90, 50, 5, '#e6d3a0', 'CÀ PHÊ'], [142, 38, 3, '#a7c89a', 'BÚN'],
  [182, 46, 4, '#d3a7d9', ''], [230, 42, 2, '#e0b184', 'TRÀ ĐÁ'], [274, 50, 5, '#93a9d9', 'KARAOKE'], [326, 40, 3, '#e6d3a0', ''],
  [368, 46, 4, '#8fd0c0', 'CƠM TẤM'], [416, 40, 5, '#d9a08f', ''], [458, 48, 3, '#b6b0dc', 'SỬA XE'], [508, 42, 4, '#e0c98f', ''],
  [552, 50, 2, '#9fc7a8', 'BÁNH MÌ'], [604, 40, 5, '#d99fb4', ''], [646, 72, 3, '#a5bfe0', 'TẠP HOÁ'],
];
const FLOOR = 23;
function nightStreet(c: C): void {
  for (const [i, [x, w, fl, wall]] of TUBES.entries()) {
    const h = fl * FLOOR + 6;
    rect(c, wall, x, -h, w, h);
    rect(c, 'rgba(0,0,0,0.18)', x + w - 6, -h, 6, h);
    rect(c, '#f4efe2', x - 1, -h, w + 2, 3);
    for (let k = 1; k < fl; k++) {
      const y = -k * FLOOR;
      rect(c, '#3b3350', x + 7, y - 17, w - 14, 13);
      // ban công lan can
      rect(c, '#f4efe2', x + 2, y - 2, w - 4, 2.5);
      for (let b = x + 4; b < x + w - 4; b += 4) rect(c, '#c9c2d6', b, y - 8, 1, 6);
      rect(c, '#c9c2d6', x + 3, y - 9, w - 6, 1.2);
      if ((i + k) % 3 === 0) oval(c, '#5fa05a', x + 9, y - 9, 5, 3.5); // chậu cây
    }
    rect(c, '#6a6078', x + 4, -18, w - 8, 18); // cửa cuốn
    for (let b = 1; b < 5; b++) rect(c, 'rgba(0,0,0,0.2)', x + 4, -18 + b * 3.6, w - 8, 1);
    if (i % 3 === 0) {
      // bồn nước inox trên mái
      rect(c, '#8d88a0', x + 9, -h - 5, 2, 5);
      rect(c, '#8d88a0', x + 24, -h - 5, 2, 5);
      c.fillStyle = '#d5d8e6';
      c.beginPath();
      c.roundRect(x + 6, -h - 15, 23, 10, 4);
      c.fill();
    } else if (i % 3 === 1) tiledRoof(c, x + 3, -h, w - 6, 9, '#b05a45', '#7c3a2c');
    else line(c, '#8d88a0', 1.4, x + 12, -h, x + 12, -h - 16, x + 6, -h - 16, x + 18, -h - 16);
  }
  rect(c, '#7c7590', 0, -4, STRIP.W, 4);
  // cột điện chằng dây
  for (const x of [88, 324, 552]) {
    rect(c, '#b3adbd', x - 2, -112, 4, 112);
    rect(c, '#8d88a0', x - 12, -106, 24, 3);
    rect(c, '#8d88a0', x - 10, -96, 20, 3);
    oval(c, '#57506b', x + 1, -82, 8, 6);
  }
  c.strokeStyle = '#2a2340';
  const poles = [88, 324, 552, 88 + STRIP.W];
  for (let p = 0; p < 3; p++)
    for (let k = 0; k < 5; k++) {
      c.lineWidth = k % 2 ? 1.6 : 1;
      c.beginPath();
      c.moveTo(poles[p], -105 + k * 5);
      c.quadraticCurveTo((poles[p] + poles[p + 1]) / 2, -78 + k * 6 + ((p + k) % 3) * 4, poles[p + 1], -105 + k * 5);
      c.stroke();
    }
}
const NEON = ['#ff6b81', '#5fe0d0', '#ffd24d', '#8fb4ff', '#ff9d4d'];
function nightLights(c: C): void {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, [x, w, fl, , sign]] of TUBES.entries()) {
    for (let k = 1; k < fl; k++)
      if ((i * 5 + k * 3) % 4 < 2) {
        c.globalAlpha = 0.62;
        rect(c, (i + k) % 3 ? '#ffd98a' : '#bfe3ff', x + 9, -k * FLOOR - 15, w - 18, 6);
      }
    if (!sign) continue;
    const col = NEON[i % NEON.length];
    c.globalAlpha = 0.16;
    rect(c, col, x - 2, -33, w + 4, 18);
    c.globalAlpha = 0.85;
    rect(c, '#2a1f45', x + 2, -30, w - 4, 12);
    c.strokeStyle = col;
    c.lineWidth = 1;
    c.strokeRect(x + 2, -30, w - 4, 12);
    c.fillStyle = col;
    c.font = '800 8px system-ui, "Segoe UI", Roboto, sans-serif';
    c.fillText(sign, x + w / 2, -23.6, w - 8);
  }
  for (const x of [88, 324, 552]) {
    c.globalAlpha = 0.2;
    oval(c, '#ffe6a8', x + 14, -70, 13, 13);
    c.globalAlpha = 0.9;
    line(c, '#b3adbd', 1.5, x, -76, x + 12, -76);
    oval(c, '#fff0c4', x + 14, -73, 4, 2.6);
  }
  c.globalAlpha = 1;
}
