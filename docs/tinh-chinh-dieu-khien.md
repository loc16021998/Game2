# Tinh chỉnh điều khiển & cảm giác

Mọi thông số nằm trong **`src/config/controls.ts`**:

- **`PHYSICS`**: vật lý. Đổi nhóm này là đổi độ khó.
- **`FEEL`**: góc xoay, input, nhịp thua / chơi lại, "sát nút". Nhóm này chỉ đổi cảm nhận.

Hitbox nằm ở `BIRD.HITBOX_SCALE` trong `src/config/balance.ts`. Va chạm luôn là **hình tròn** quanh tâm chim, bán kính `RADIUS × HITBOX_SCALE` (16 × 0,75 = 12px). Góc nghiêng và co giãn thân chỉ là hình vẽ, nên chim chúc 80° hay ngẩng 24° thì va chạm vẫn như nhau.

## 1. Vật lý (`PHYSICS`)

| Thông số | Hiện tại | Tăng lên thì… | Giảm xuống thì… |
|---|---|---|---|
| `FLAP_VY` (lực bật, âm = lên) | −445 px/s | bật cao, "phóng" | bật thấp, phải tap dày |
| `GRAVITY_UP` (trọng lực lúc lên) | 1600 px/s² | bật gọn, ngắn | bay lên "lơ lửng" |
| `GRAVITY` (trọng lực lúc rơi) | 1500 px/s² | rơi nặng, gắt | rơi bồng bềnh |
| `MAX_FALL` (rơi tối đa) | 620 px/s | rơi cắm, khó cứu | rơi chậm, dễ cứu |

- **Độ cao 1 cú vỗ** = `FLAP_VY² / (2·GRAVITY_UP)` ≈ 61,9px. **Lên tới đỉnh sau** `|FLAP_VY| / GRAVITY_UP` ≈ 0,28s.
  Muốn đổi "độ gọn" mà giữ nguyên độ khó thì đổi `FLAP_VY` và `GRAVITY_UP` **cùng nhau** sao cho độ cao gần như cũ. Ví dụ −460 / 1710 vẫn cho ≈ 61,9px nhưng đỉnh tới sớm hơn (0,27s).
- **Tap lúc đang rơi:** vận tốc được **đặt lại** bằng `FLAP_VY`, không cộng dồn. Mọi cú tap cho cùng một đường bay, dù đang rơi nhanh hay đang bay lên, nên dễ đoán. Tap dồn dập thì chim leo đều chứ không vọt lên.
- ⚠ `src/game/safety.ts` suy ra khe nhỏ nhất và tốc độ leo từ `PHYSICS`. Đổi `PHYSICS` thì phải chạy lại bot mô phỏng và test `tests/feel.test.ts` (test có kiểm tra độ cao cú vỗ ≈ 61,6px và tốc độ leo ≈ 242px/s).
- `STEP` (1/120s) **giữ nguyên**: thử thách ngày, thách đấu và replay cần nó để mọi máy chạy giống hệt nhau.
- `RENDER_LEAD`: vẽ bù phần thời gian lẻ giữa 2 bước vật lý, để màn 90/120/144 Hz cuộn mượt. Chỉ ảnh hưởng hình vẽ, không đụng va chạm. Đặt `false` để so sánh.

## 2. Góc xoay (`FEEL.TILT_*`)

Mỗi bước: `rot += (đích − rot) · (1 − e^(−rate·dt))`. Đây là lerp theo deltaTime, nên 60 / 120 / 240 bước mỗi giây cho cùng kết quả (có test kiểm tra).

| Thông số | Hiện tại | Ý nghĩa |
|---|---|---|
| `TILT_UP` | −0,42 rad (≈ 24°) | góc ngẩng khi bay lên |
| `TILT_SNAP` | 0,55 | ngay lúc chạm, kéo sẵn 55% góc về phía ngẩng, nên khung hình kế tiếp đã thấy cú vỗ |
| `TILT_RATE_UP` | 24 /s | ngẩng gần như tức thì (~90% sau 0,1s) |
| `TILT_HOLD_VY` | 140 px/s | rơi chậm hơn mức này thì đầu về ~ngang, chưa chúc; đọc rõ "đang ở đỉnh" |
| `TILT_DIVE` | 1,4 rad (≈ 80°) | góc chúc khi rơi hết tốc; từ `HOLD_VY` tới `MAX_FALL` chúc dần theo k² |
| `TILT_RATE_DOWN` | 7,5 /s | tốc độ chúc: nhỏ = chúc chậm, lười; lớn = giật |

## 3. Input

- Vỗ cánh ở **`pointerdown`**: chạm xuống là vỗ, không đợi `click` (vốn trễ 100–300ms). Chuột, cảm ứng và bút dùng chung một đường xử lý.
- Phím Space / ↑ / W bỏ qua phím giữ (`e.repeat`), nên giữ phím không thành tap liên tục.
- **Tap nhanh liên tiếp:** mỗi lần chạm vỗ ngay, không giới hạn tần suất. Nhiều ngón cùng lúc thì mỗi ngón là một cú vỗ.
- **Nút UI không làm chim vỗ:** chạm vào `button`, bảng (`.sheet`), toast, banner, bảng debug, hay chữ trên thẻ thua thì không tính là vỗ cánh. Mọi phần tử bấm được ngoài bảng đều là `<button>`.
- `RESUME_BUFFER` (0,25s): chạm trong 0,25s cuối của đếm ngược "tiếp tục" thì được giữ lại, chim vỗ ngay khi chơi tiếp.
- `RETRY_LOCK` (0,35s) và `RETRY_MASH_GAP` (0,13s): chống bấm nhầm Chơi lại khi vừa chết.

## 3b. Màn chờ & nhịp vào ván
| Thông số | File | Ý nghĩa |
|---|---|---|
| `TAP_CUE.PERIOD` | `src/game/TapCue.ts` | giây giữa 2 lần "gõ" của bàn tay gợi ý (1,15) |
| `TAP_CUE.RING_FROM / RING_TO` | `src/game/TapCue.ts` | bán kính vòng sóng quanh chim (22 → 50px logic) |
| `TAP_CUE.FADE` | `src/game/TapCue.ts` | thời gian gợi ý tan sau chạm đầu (0,3s) — chỉ là hình, ván đã chạy từ lúc chạm |
| `RULES.introPipes` | `src/config/balance.ts` | số ống đầu ván dùng nhịp làm quen (3) |
| `RULES.introMaxStep` | `src/config/balance.ts` | độ lệch tâm khe tối đa giữa 2 ống liền nhau trong nhịp làm quen (55px) |

## 3c. Biểu cảm, vệt bay, cảnh báo bẫy (`src/config/effects.ts`, chỉ hình ảnh)
| Thông số | Mặc định | Tăng lên thì |
|---|---|---|
| `TRAP_CUE.ALERT` | 0,3 s | pha báo động dài hơn (tối đa = `OBSTACLE.fakeout.warnTime` 0,42 s). Không đổi thời gian phản ứng — muốn người chơi có thêm thời gian thật thì tăng `warnTime` (bẫy dễ hơn) |
| `TRAP_CUE.TREMBLE_PX` / `TREMBLE_HZ` | 2 px / 38 Hz | đầu ống rung mạnh / gắt hơn (giữ ≤ 3 px để không nhầm với khe đang dịch thật) |
| `TRAP_CUE.BLINK_HZ_FROM` → `BLINK_HZ_TO` | 6 → 14 Hz | viền nhấp nháy nhanh hơn. Người nhạy cảm ánh sáng: hạ `BLINK_HZ_TO` (~8) |
| `TRAP_CUE.TELL_ALPHA` | 0,5 | ốc vít lỏng trên ống bẫy chưa lộ rõ hơn; 0 = tắt hẳn (bẫy lừa "khó đoán" như trước) |
| `EXPRESSION.FALL_VY` / `FALL_HOLD` | 380 px/s / 0,16 s | mặt "rơi sâu" xuất hiện muộn hơn |
| `EXPRESSION.PANIC_MARGIN` | 10 px | mặt hoảng xuất hiện sớm hơn khi tới gần ống |
| `EXPRESSION.BONK_TIME` | 0,45 s | mắt X giữ lâu hơn trước khi đổi sang mắt xoáy |
| `MOTION_FX.AFTERIMAGES` / `AFTERIMAGE_ALPHA` | 3 / 0,4 | nhiều / đậm bóng mờ hơn (máy yếu luôn dùng 2) |
| `MOTION_FX.IMPACT_SHARDS` | 10 | nhiều mảnh vỡ hơn (máy yếu: 6) |

## 4. Chạy thử trên điện thoại (bản dev, chỉnh số rồi thấy ngay)

1. Máy tính và điện thoại dùng chung Wi-Fi. Chạy `npm run dev` (đã có `--host`) và xem dòng `Network: http://192.168.x.x:5173/`.
2. Mở địa chỉ đó trên điện thoại. Sửa số trong `src/config/controls.ts` rồi lưu, trang sẽ tự tải lại.
3. Tham số debug hữu ích (chỉ bản dev):
   - `?debug=1&god=1`: không chết, để cảm nhận cú vỗ thoải mái.
   - `?stage=3`: vào thẳng stage nhanh.
   - `?seed=42`: luôn cùng một chuỗi ống, để so sánh trước và sau khi chỉnh.

## 5. Các mốc cần test trên máy thật

| # | Thao tác | Đạt khi |
|---|---|---|
| 1 | Tap 1 lần từ màn chờ | chim vỗ ngay lúc ngón chạm kính, không đợi nhấc tay; nghe tiếng vỗ ngay cả lần chạm đầu (iOS: tiếng có thể có từ lần nhấc tay đầu) |
| 2 | Tap đều ~4 lần/giây | chim giữ độ cao ổn định, đầu ngẩng/ngang xen kẽ, không chúc |
| 3 | Tap dồn 8–10 lần/giây | mọi lần chạm đều vỗ (không "nuốt" tap), chim leo đều tới trần, không vọt lên |
| 4 | Để rơi ~0,5s rồi tap | cú bật giống hệt tap lúc đang bay ngang: không yếu hơn vì đang rơi |
| 5 | Để rơi lâu (> 0,5s) | đầu chúc dần rồi chúc hẳn khi gần tốc độ tối đa; không lật đột ngột |
| 6 | Bay qua khe hẹp bằng 1–2 tap | thấy được "đỉnh" cú vỗ (đầu ngang một nhịp) để canh tap kế tiếp |
| 7 | Chạm nút ⏸ 🔊 ⚙️ khi đang chơi | chim **không** vỗ; nút hoạt động |
| 8 | ⏸ rồi chạm để tiếp tục, chạm thêm sát lúc đếm xong | chim vỗ đúng lúc chơi tiếp, không rơi |
| 9 | Chết rồi tap liên tục | không tự chơi lại; ngưng tay một chút rồi chạm thì vào ván mới ngay |
| 10 | Màn 90/120 Hz (Android: Cài đặt → Màn hình → Tốc độ làm mới; iPhone Pro: mặc định) | ống, đất và chim cuộn đều, không "rung lăn tăn" |
| 11 | Bật tiết kiệm pin / máy yếu | vẫn phản hồi chạm ngay; nếu giật thì hiệu ứng tự giảm (chế độ máy yếu) |
| 12 | Hai ngón chạm gần như cùng lúc | 2 cú vỗ, không kẹt, không phóng to / bôi đen chữ |
| 13 | Mở game lần đầu, chưa chạm gì | thấy ngay chim nhấp nhô + vòng sóng + bàn tay gõ + chữ TAP; tên game, best không che chim |
| 14 | Chạm hụt vào khe giữa 2 nút tròn trên cùng / hàng nút dưới | **không** bắt đầu ván |
| 15 | Chạm bất kỳ đâu quanh chim | ván bắt đầu ngay trong cú chạm đó, gợi ý tan mượt, 3 ống đầu thấp/cao gần nhau |

Khi chỉnh, nên đổi **một nhóm mỗi lần**. Ghi lại cảm nhận theo các mốc 2, 4, 5, 6, vì đó là 4 mốc lộ rõ nhất độ "nảy" và độ dễ kiểm soát.
