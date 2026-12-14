# Hiệu năng — vòng lặp, hạt hiệu ứng, rung / chớp

## Những gì đang giữ cho game mượt

| Hạng mục | Cơ chế | Ở đâu |
|---|---|---|
| Kẹp deltaTime | `dt = min(khoảng cách khung, PHYSICS.MAX_FRAME_DT = 0,05s)`; vật lý chạy bước cố định 1/120s → mỗi khung tối đa 6 bước, không "dồn" bước sau khi giật hay quay lại app | `src/main.ts` (`frame`), `src/config/controls.ts` |
| Vẽ bù thời gian lẻ | vẽ đúng vị trí "lúc này" giữa 2 bước vật lý → cuộn đều ở 60 / 90 / 120 / 144 Hz | `Game.render(lead)` |
| Trần devicePixelRatio | màn 3x vẽ ở **2x**; máy được phát hiện yếu → **1,5x** (ít hơn ~44% pixel phải tô so với 2x) | `MAX_DPR`, `MAX_DPR_LITE` trong `src/main.ts` |
| Phát hiện máy yếu | đang chơi mà ≥ 1/2 số khung chậm hơn 25ms ở 2 đợt đo liên tiếp → chế độ nhẹ (một chiều trong phiên) | `watchPerf` trong `src/main.ts` |
| Pool hạt cố định | 160 hạt tạo sẵn 1 lần, đầy thì ghi đè hạt cũ nhất; chữ nổi tối đa 10; vòng sóng pool 4 | `src/game/Particles.ts` |
| Rung có trần | trauma ≤ 1, giảm 1,9/giây → rung tối đa ~0,5s; lệch tối đa 9px logic; máy yếu bỏ góc xoay | `SCREEN_FX` trong `src/config/effects.ts`, `src/game/ScreenFx.ts` |
| Chớp có trần | tối đa 3 lớp chớp chồng nhau, mỗi lớp ≤ 0,45s; **máy yếu chỉ tô 1 lớp mạnh nhất** | `src/game/ScreenFx.ts` |
| Bộ ghi replay không tạo rác | 216 khung (3,6s) xoay vòng: khung cũ bị đẩy ra được **ghi đè** cho khung mới (chim, ống, vật phẩm, nền) | `ReplayBuffer.recycle`, `Game.snap`, `copyTo` |
| Vệt bay / tuyết không tạo object | điểm vệt bay cuối được dùng lại làm điểm đầu; hạt tuyết / cánh mai rơi khỏi màn được đặt lại tại chỗ | `Bird.updateVisuals`, `Weather.spawn` |
| Âm thanh có trần voice | tối đa 24 voice, giới hạn theo nhóm | `src/config/sfx.ts` |

## Đo được (Chrome headless, màn 390×693 @3x, stage 4, bot tự lái, có tuyết + vật phẩm dày)

| | Trước (v1.6.6) | Sau (v1.6.7) |
|---|---|---|
| Cấp phát bộ nhớ khi chơi (ổn định, sau 5s) | ~79 KB/s | **~20 KB/s** (−75%) |
| Trong đó bộ ghi replay | ~65 KB/s | ~10 KB/s |
| Canvas khi máy yếu (CSS 390px, DPR 3) | 780px (2x) | **585px (1,5x)** |
| Bài dồn hiệu ứng, CPU chậm 6× | 54,8–54,9 fps | 53,8–54,8 fps (trong sai số) |

Ghi chú trung thực: trên Chrome máy tính, FPS trước / sau gần như bằng nhau — máy tính dư sức dọn 80 KB/s rác. Lợi ích nằm ở **điện thoại yếu**: ít rác → ít lần dừng thu gom rác (GC) giữa ván; canvas 1,5x → GPU tô ít pixel hơn. Headless không đo được phần tô pixel của GPU, nên cần kiểm chứng trên máy thật như dưới đây.

## Kiểm chứng FPS / độ mượt trên điện thoại

**Cách 1 — dòng đo trong game (bản dev):**
1. Chạy `npm run dev` (đã mở sẵn cho mạng LAN), mở `http://<IP máy tính>:5173/?debug=1` trên điện thoại (cùng Wi-Fi).
2. Với `?debug=1` dòng thông tin hiện sẵn dưới mặt đất (nút `ℹ info` trong bảng 🐞 để bật / tắt):
   `fps 60 · tệ nhất 17ms · >25ms 0/120 · dpr 2.00` (+ `MÁY YẾU` khi đã chuyển chế độ nhẹ), dòng trên có `hạt N` = số hạt đang sống.
3. Chơi 1–2 phút, để ý: `fps` ≥ 55; `tệ nhất` thỉnh thoảng < 35ms; `>25ms` chỉ vài khung / 120. Lúc va chạm (chớp + rung + mảnh vỡ) `hạt` không vượt 160.

**Cách 2 — Chrome DevTools từ xa (Android):** cắm cáp, mở `chrome://inspect` trên máy tính → Inspect → tab **Performance** (ghi 10–20s khi chơi) hoặc **Performance monitor** (CPU, JS heap). Heap nên đi lên rất chậm theo răng cưa thưa; trước đây răng cưa dày hơn do bộ ghi replay.

**Cách 3 — iPhone:** Safari Mac → Develop → [iPhone] → Timelines → ghi khi chơi, xem "Frames" và "JavaScript & Events".

**Mốc nên thử:**
| # | Làm gì | Mong đợi |
|---|---|---|
| 1 | Chơi tới stage 4 (gió dày) với sự kiện tuyết | fps ổn định, không khựng khi tuyết rơi |
| 2 | Ăn combo dài + va chạm (chớp, rung, mảnh vỡ) | không khựng đúng lúc va chạm; rung tắt trong ~0,5s |
| 3 | Thua → Xem lại → Lưu clip | replay mượt, đúng pha vừa chơi |
| 4 | Chơi liên tục 5–10 ván | không chậm dần (không rò bộ nhớ) |
| 5 | Bật tiết kiệm pin (Android) | sau vài giây game tự sang `MÁY YẾU`, `dpr 1.50`, vẫn chơi được, rung không xoay |
| 6 | Chuyển app 10s rồi quay lại | tự tạm dừng; quay lại không "nhảy cóc" vật lý |

## Chỉnh nếu cần

- Nét hơn trên máy mạnh: `MAX_DPR = 3` (tốn ~2,25 lần pixel so với 2). Nhẹ hơn nữa cho máy yếu: `MAX_DPR_LITE = 1.25`.
- Ngưỡng máy yếu: `watchPerf` (25ms, 1/2 số khung, 2 đợt × 90 khung).
- Trần hạt: `MAX_PARTICLES` trong `Particles.ts`; rung / chớp: `SCREEN_FX`, `FX_PRESETS` trong `src/config/effects.ts`.
