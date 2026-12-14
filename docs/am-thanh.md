# Âm thanh — tinh chỉnh & test trên điện thoại

Mọi tiếng được **tổng hợp bằng Web Audio API** ngay trong trình duyệt, không có file âm thanh nào.

| File | Vai trò |
|---|---|
| `src/config/sfx.ts` | **Bảng thông số**: âm lượng, giới hạn voice, tần số / thời lượng từng tiếng, trần cao độ combo |
| `src/audio/SynthEngine.ts` | Lõi: tạo AudioContext + bus, voice pool, chống tràn node, cắt tiếng mượt |
| `src/audio/Sfx.ts` | "Công thức" từng tiếng + mở khoá âm thanh iOS / Android + tắt tiếng / âm lượng |
| `src/audio/Music.ts` | Nhạc nền (không đổi), phát vào `musicBus` |

## Đường tín hiệu

```
voice (1 lần phát) ─┐
voice              ─┼─ sfxBus (âm lượng hiệu ứng) ─┐
…                  ─┘                              ├─ masterGain (tắt tiếng = 0) ─ limiter ─ loa
nhạc nền ─ musicBus (âm lượng nhạc) ───────────────┘
```

- **Tắt tiếng** chỉ kéo `masterGain` về 0 (mượt 20 ms) → hiệu ứng và nhạc cùng tắt / bật, đồng bộ với nút 🔊 và phím M. Khi đang tắt tiếng, game không tạo node nào.
- **Limiter** (`AUDIO_MIX.LIMITER`) ở cuối: nhiều tiếng chồng nhau không vượt ngưỡng → không rè.
- **Chống tràn node** (`SFX_LIMITS` + `AUDIO_MIX.MAX_VOICES`): mỗi nhóm có khoảng cách tối thiểu giữa 2 lần phát và số lần kêu chồng tối đa; vượt thì cắt lần cũ nhất trong 5 ms (không click). Đo trong Chrome: tap dồn 40 lần → tối đa 3 voice cùng lúc.

## 5 nhóm tiếng chính

| Tiếng | Khi nào | Cấu tạo | Thông số chính (`SFX.*`) |
|---|---|---|---|
| `flap` | mỗi lần vỗ cánh | gió ngắn (noise qua bandpass quét 2600 → 900 Hz) + "phụp" sine 300 → 520 Hz, ~45 ms | `jitterCents` (±45 cent ngẫu nhiên), `rapidDuck` (tap dồn nhỏ lại 65%), `airVol`, `bodyVol` |
| `trap_telegraph` | **1 lần mỗi bẫy**, đúng lúc vào pha báo động 0,3 s (đầu ống bắt đầu rung) | "tạch" + 2 nốt kim loại C6 → G6, ~150 ms | `notes`, `step`, `vol`, `shimmerVol` |
| `near_miss` | lướt sát ống / lách bẫy | "vút" gió doppler 5200 → 1400 Hz + ánh kim D7, ~100 ms | `streakSemis` (+1 bán cung mỗi lần liên tiếp), `streakCap` (tối đa 4) |
| `risk_pickup` / combo | ăn vật phẩm sát mép ống, trong bẫy, mồi nhử, ngôi sao combo | arpeggio G5–B5–D6–G6 + lấp lánh quãng 8, ~280 ms | `SFX.combo.semisPerCombo` (+1 bán cung / bậc combo), `capSemis` (trần +7 = quãng 5) — xu thường cũng theo trần này |
| `bonk` + `fail` | va chạm | "bộp" sine 190 → 58 Hz có rung hoạt hình + tiếng nứt; 0,12 s sau là 3 nốt "rớt nhịp" Eb–D–Db kèn đồ chơi, nốt cuối trượt xuống; **hết sau ~0,5 s** | `bonk.*`, `fail.delay`, `fail.step`, `fail.slideDur` |

Tiếng thua kết thúc trước khi màn thua hiện (~1 s) và **bị cắt ngay nếu người chơi bấm chơi lại**. Tiếng "triangle trượt xuống" cũ ở màn thua đã gộp vào `fail`.

Mức âm đo bằng OfflineAudioContext (đỉnh, thang 0–1, âm lượng mặc định): vỗ cánh 0,032 · sát nút 0,035 · xu 0,04 · va chạm + thua 0,06 · báo động 0,074 · đồ rủi ro 0,077 · **8 tiếng dồn cùng lúc 0,168** (còn xa ngưỡng méo).

## Mẹo chỉnh

- Vỗ cánh **chói / mệt tai** khi chơi lâu → giảm `flap.airVol` hoặc hạ `flap.airFreq[0]`; muốn "mỏng" hơn thì tăng `airQ`.
- Muốn tiếng vỗ **ít lặp** hơn → tăng `jitterCents` (đừng quá ~80 cent kẻo nghe lệch tông).
- Âm báo động **lẫn với tiếng xu** → đổi `trap_telegraph.notes` sang quãng xa hơn hoặc tăng `shimmerVol` (nghe "kim loại" hơn).
- Combo nghe **lên quá cao** → giảm `combo.capSemis` (vd. 5).
- Tiếng thua **dài** → giảm `fail.slideDur` / `fail.step`. Giữ tổng `delay + (số nốt − 1) × step + slideDur` dưới ~0,7 s (có test tự động).
- Lỗi "rè" khi có quá nhiều tiếng → giảm `AUDIO_MIX.MAX_VOICES` hoặc `voices` của nhóm hay bị dồn.

## Mở khoá âm thanh trên iOS / Android

- `sfx.installAutoUnlock(document)` nghe `pointerdown`, `touchend`, `click`, `keydown` (capture, passive — không chặn gì). iOS chỉ cho mở ở `touchend` / `click`, Android / desktop mở ngay ở `pointerdown`.
- Lần chạm đầu: tạo AudioContext, phát 1 mẫu im lặng (mở đường ra loa iOS), gọi `resume()` đúng 1 lần dù chạm dồn. Tiếng vỗ cánh đầu tiên vẫn được lên lịch trong lúc `resume()` đang chạy, không bị nuốt.
- Sau cuộc gọi / chuyển app (iOS báo `interrupted`) → lần chạm kế tiếp tự `resume()`.
- Ẩn tab / chuyển app → `suspend()` (không kêu nền, đỡ pin); quay lại thì lần chạm kế tiếp bật lại.

## Checklist test trên điện thoại

| # | Làm gì | Mong đợi |
|---|---|---|
| 1 | Mở game (lần đầu, chưa chạm) | im lặng hoàn toàn |
| 2 | Chạm để bắt đầu (iPhone: gạt nút chuông sang **bật tiếng** — khi gạt im lặng, iOS tắt âm thanh web, đó là hành vi hệ thống) | nghe ngay tiếng vỗ cánh đầu tiên |
| 3 | Tap thật nhanh 3–4 giây | tiếng vỗ mềm, hơi khác nhau mỗi lần, không chói, không rè, không trễ dần |
| 4 | Chờ tới ống bẫy (từ 5 điểm) | đúng 1 tiếng "ti-TING" lúc đầu ống bắt đầu rung, trước khi khe dịch |
| 5 | Lướt sát ống | "vút" nhẹ; sát nút liên tiếp thì cao dần chút ít |
| 6 | Ăn xu sát mép / ngôi sao, giữ combo | arpeggio đi lên, combo càng cao càng sáng, tới x8 không cao thêm |
| 7 | Đâm ống | "bộp" trầm + 3 nốt rớt nhịp, tắt trước khi màn thua hiện |
| 8 | Thua rồi bấm Chơi lại ngay khi được | ván mới không bị tiếng thua đè lên |
| 9 | Bấm 🔊 giữa lúc nhạc + hiệu ứng đang kêu | tắt / bật mượt, không "bụp", nhạc và hiệu ứng cùng tắt |
| 10 | Chuyển app / khoá màn hình rồi quay lại, chạm | âm thanh chạy lại bình thường |
| 11 | Đang chơi có cuộc gọi đến (iPhone), tắt máy rồi chạm | âm thanh tự chạy lại |
| 12 | Cài đặt → kéo âm lượng hiệu ứng / nhạc | đổi ngay, độc lập với nhau |
