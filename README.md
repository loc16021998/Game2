# Flap Roast

Game arcade dọc (9:16) cho mobile — TypeScript + Canvas 2D + Vite, chạy dạng PWA.

```bash
npm install
npm run dev       # http://localhost:5173 (đã mở --host để test trên điện thoại cùng mạng LAN)
npm run build     # type-check + chạy test + build ra dist/
npm test          # toàn bộ test tự động (cần Node ≥ 23.6)
npm run preview   # chạy thử bản build (service worker chỉ bật ở bản build)
npm run lb:dev    # máy chủ bảng xếp hạng thử nghiệm (http://localhost:8787)
npm run lb:test   # test lõi bảng xếp hạng
```

## Điều khiển
| Phím | Tác dụng |
|---|---|
| Tap / Click / Space / ↑ | Vỗ cánh · bắt đầu · chơi lại |
| M | Bật/tắt âm thanh |

## Cấu trúc
```
src/
  config/balance.ts        ★ MỌI thông số cân bằng: vật lý, 4 loại chướng ngại, 4 stage, vật phẩm, an toàn
  game/
    Game.ts                state machine + vòng chơi, combo, ghi nhận nguyên nhân thua, HUD
    stages.ts              tra stage theo điểm + nội suy tốc độ/khe/biên độ trong stage
    safety.ts              giới hạn vật lý (leo/rơi tối đa, khe tối thiểu, spacing theo tốc độ)
    death.ts               DeathCause / GreedTag / DeathContext (6 kiểu thua) / DeathRecord
    obstacles/Obstacle.ts  static · moving_vertical · fakeout_gap (squeeze/jaw/shift) · decoy_bait
    obstacles/Spawner.ts   chọn loại theo trọng số stage, đặt khe & vật phẩm, kẹp theo safety
    pickups/Pickup.ts      risk_coin · combo_star (lip / offpath / trap / bait)
    Bird.ts Particles.ts Background.ts config.ts
  data/excuses.ts          ★ kho câu thoại theo 6 kiểu thua (+ theo loại bẫy, kiểu tham, tình huống điểm)
  data/badges.ts           ★ 5 danh hiệu theo điểm + huy hiệu thành tích
  config/share.ts          ★ tên game, LINK GAME (placeholder), kích thước thẻ ảnh
  meta/stats.ts            thống kê localStorage: bestScore, totalRuns, bestCombo, unlockedBadges…
  ui/roasts.ts             bộ sinh câu theo ngữ cảnh + chống lặp 10 câu gần nhất
  share/share.ts           Web Share API → clipboard → execCommand → copy tay
  share/resultCard.ts      vẽ thẻ kết quả PNG 1080×1350
  data/skins.ts            ★ skin gà (màu + phụ kiện) và điều kiện mở khóa
  data/hints.ts            ★ chữ gợi ý lần đầu
  meta/daily.ts            Thử thách ngày: seed theo ngày, best hôm nay, chuỗi ngày
  meta/skins.ts            skin đã mở / đang mặc
  meta/settings.ts         cài đặt người chơi (âm lượng, rung, chuyển động, bóng ma)
  meta/ghost.ts            đường bay best Thử thách ngày hôm nay
  utils/haptics.ts         rung cảm ứng (navigator.vibrate), mẫu rung ở config/effects.ts → HAPTICS
  config/effects.ts        ★ preset rung / chớp / chuyển cảnh (cường độ, thời lượng, mức giảm cho reduced-motion)
  config/pwa.ts            ★ ngưỡng gợi ý cài đặt, thời gian ẩn, tần suất kiểm tra cập nhật
  game/ScreenFx.ts         screenShake (trauma + nhiễu mượt) · screenFlash · fade chuyển cảnh
  pwa/register.ts          đăng ký SW, báo bản mới; dev tự gỡ SW cũ
  pwa/install.ts           banner "Cài vào màn hình chính" (Android prompt / hướng dẫn iOS / WebView)
  debug/debug.ts           query string, phím tắt, bảng 🐞 cho mobile
  config/leaderboard.ts    ★ URL máy chủ bảng xếp hạng ('' = tắt online), timeout, số dòng top
  online/api.ts            gọi API (timeout, phân loại lỗi tạm thời / bị từ chối)
  online/outbox.ts         hàng đợi gửi điểm khi mất mạng + nhớ điểm máy chủ đã nhận
  meta/profile.ts          mã người chơi ngẫu nhiên + biệt danh
  meta/history.ts          kỷ lục trên máy: top 10 ván thường, best Thử thách 14 ngày
  data/missions.ts         ★ kho nhiệm vụ hằng ngày (dễ / vừa / khó), XP thưởng
  data/levels.ts           ★ công thức XP mỗi ván + đường cong lên cấp
  meta/missions.ts         chọn 3 nhiệm vụ theo ngày, cộng tiến độ, đổi nhiệm vụ 1 lần/ngày
  meta/progress.ts         tổng XP / cấp độ
  meta/challenge.ts        link thách đấu: mã hoá / đọc ?vs=…, tiến độ thắng-thua
  config/music.ts          ★ nhạc nền: hợp âm, giai điệu, tempo + lớp nhạc theo stage
  audio/Music.ts           bộ phát nhạc chiptune tự sinh (Web Audio, lên lịch theo đồng hồ audio)
  meta/backup.ts           mã sao lưu / khôi phục dữ liệu (FR1.…)
  meta/practice.ts         chế độ luyện tập: tốc độ 60–100%, stage bắt đầu
  game/a11y.ts             cờ hiển thị tương phản cao (đọc khi vẽ ống / bẫy / vật phẩm)
  game/Replay.ts           bộ đệm vòng ghi ~3.6s cuối + bộ phát quay chậm (thuần logic, có test)
  share/clip.ts            quay clip replay (MediaRecorder + canvas.captureStream), chú thích trên clip
  data/shop.ts             ★ vệt bay bán trong cửa hàng (giá) + luật kiếm xu COIN_RULES
  meta/wallet.ts           ví xu: kiếm, mua, đồ đã có, vệt bay đang dùng
  game/trails.ts           vẽ 9 kiểu vệt bay (dùng chung cho game, replay, ô xem trước)
  data/events.ts           ★ sự kiện theo mùa: ngày diễn ra, thời tiết, trang trí ống, hệ số xu
  meta/events.ts           tìm sự kiện đang diễn ra theo ngày máy (khoảng lặp hằng năm / năm cụ thể)
  game/Weather.ts          tuyết / cánh mai rơi
  game/decor.ts            cờ trang trí ống (tuyết trên nắp, ruy băng vàng)
  meta/runlog.ts           nhật ký 200 ván gần nhất (chỉ ván được tính) cho phân tích
  meta/insights.ts         ★ tổng hợp + luật đưa lời khuyên (ngưỡng ở INSIGHTS)
  data/voicePacks.ts       ★ 3 bộ câu thoại thưởng (mốc ngày mở, nhãn, câu) + tỉ lệ xuất hiện VOICE_CHANCE
  meta/voice.ts            đếm ngày xong cả 3 nhiệm vụ, mở / bật / tắt bộ câu thoại
  data/campaign.ts         ★ 12 ải thử thách: seed cố định, độ khó bắt đầu, mốc sao (số ống), xu thưởng
  meta/campaign.ts         tiến độ ải: sao / best / lượt, mở khóa tuần tự, thưởng sao mới
tests/                     test tự động (node:test, chạy thẳng TypeScript — không cần cài thêm gì)
public/og-image.svg        ★ ảnh xem trước khi gửi link (npm run icons → og-image.png 1200×630)
server/
  lb-core.mjs              lõi API dùng chung: kiểm tra điểm hợp lý, lọc tên, giới hạn tần suất
  dev-server.mjs           máy chủ Node lưu file JSON (test / tự host)
  worker.js wrangler.toml  bản Cloudflare Worker + D1 (production)
  lb-core.test.mjs         test lõi (node:test)
  audio/Sfx.ts  utils/storage.ts  utils/rng.ts
```

## Hệ thống gameplay

**Chướng ngại vật**
| Loại | Mô tả |
|---|---|
| `static` | ống chuẩn giữ nhịp |
| `moving_vertical` | màu xanh ngọc, dao động sin (biên độ theo stage, tần số `OBSTACLE.moving.freq`) |
| `fakeout_gap` | trông như ống thường với khe *dễ*; khi còn `warn+move+react` giây nữa tới chim thì **rung + nhấp nháy đỏ + tia sáng quét + vạch đứt và mũi tên chỉ mép đích** trong 0.42s, sau đó dịch mượt 0.28s. Biến thể: `squeeze` (2 mép khép), `jaw` (1 mép đớp vào), `shift` (cả khe trượt) |
| `decoy_bait` | đồng xu mồi có "làn gió" hút mắt ở vùng giữa, khe thật nằm sát trần hoặc sát đất |

**Đảm bảo công bằng** (`safety.ts`): tốc độ leo được tính từ vật lý thật (vỗ 4 lần/giây → ~243 px/s, chỉ dùng 80%). Spawner kẹp mọi tâm khe, mồi và vật phẩm sao cho từ *mọi* vị trí của ống trước (kể cả biên độ ống di chuyển) đều tới kịp. Khe tối thiểu là 107.6 px, và spacing tự nới để giữa 2 ống luôn có ≥ 0.8 s.

**Stage** — `KHỞI ĐỘNG NHẸ` (0–4) → `⚡ TĂNG TỐC` (5–11) → `🧠 BẪY TÂM LÝ` (12–19) → `🌀 HỖN LOẠN CÓ KIỂM SOÁT` (20+). Mỗi stage có tốc độ, độ rộng khe, trọng số loại ống, tỉ lệ vật phẩm, bảng màu và nhịp bpm riêng (nền nhún theo nhịp; từ stage 3 có thêm beat âm thanh rất nhỏ). Chuyển stage có toast nhỏ không chặn và âm thanh chuyển nhịp.

**Vật phẩm** — `risk_coin` +2, `combo_star` +3; ăn liên tiếp thì thưởng thêm +1 mỗi bậc, tối đa +3. Bỏ lỡ vật phẩm thì mất combo (né mồi nhử thì không mất).

**Kiểu thua (6)** — `hit_static · hit_moving · hit_trap · fell_bottom · hit_ceiling · greedy_fail`. `greedy_fail` ưu tiên hơn nguyên nhân vật lý khi có cờ tham: `took_bait` (dính bẫy ngay sau khi ăn mồi), `after_grab` (chết trong 0.8 s sau khi nhặt), `chasing` (chết khi đang gần vật phẩm chưa nhặt), `lost_streak` (chết trong 1.5 s sau khi đứt combo ≥ 2). Bản ghi đầy đủ lưu ở `localStorage['flapRoast.lastDeath']`.

## Meta (Phase 3)

**Câu thoại** — mỗi lần thua tự random câu mới theo kiểu thua (65% cà khịa / 35% bào chữa; ~20% câu theo tình huống điểm). 10 câu gần nhất lưu ở `flapRoast.recentLines` và không lặp lại; nút “🎲 Đổi câu cà khịa khác”.

**Danh hiệu** — `Tập Sự Run Tay` 0–4 · `Né Tạm Ổn` 5–11 · `Cứng Đầu Có Tổ Chức` 12–19 · `Bậc Thầy Né Bẫy` 20–34 · `Huyền Thoại Phím Cách` 35+. Game Over hiện danh hiệu của ván; lần đầu đạt thì chip phát sáng + “DANH HIỆU MỚI MỞ KHÓA!” + chuông. Huy hiệu thành tích hiện thành chip nhỏ. Nút 🎖️ (góc trái) mở bảng thống kê & bộ sưu tập.

**localStorage** — `flapRoast.stats` = `{ bestScore, totalRuns, bestCombo, unlockedBadges, totalPickups, deaths }` (tự migrate `flapRoast.best` cũ).

**Chia sẻ** — “Chơi lại” khóa 380 ms (thanh nạp) để không bấm nhầm. “📤 Chia sẻ” dùng `navigator.share`, không có thì copy vào clipboard + toast; copy thất bại thì mở ô copy tay. “🖼️ Thẻ ảnh” tạo PNG 1080×1350: gửi file qua Web Share nếu được, tải PNG, hoặc nhấn giữ ảnh để lưu (Zalo/Messenger). Sửa link ở `src/config/share.ts` → `GAME_URL`.

## PWA & mobile (Phase 4)

**Icon** — nguồn: `public/icons/icon.svg` (thường) và `public/icons/icon-maskable.svg` (tràn viền, hình chính trong ~80% giữa). Thay icon thật: sửa 2 SVG rồi `npm run icons` (cần Chrome/Edge; hoặc `CHROME_PATH=...`), hoặc đặt thẳng PNG cùng tên: `icon-192/512.png`, `icon-maskable-192/512.png`, `apple-touch-icon.png` (180, không trong suốt), `favicon-32.png`.

**Service Worker** — nguồn `pwa/sw.src.js`; khi build, `pwa/vite-plugin-sw.ts` gắn version = hash nội dung bản build và danh sách precache → `dist/sw.js`. HTML network-first (timeout 3s, offline dùng cache), `/assets/*` cache-first, icon/manifest stale-while-revalidate. Mỗi bản build một cache `flap-roast-<hash>`, bản cũ bị xoá khi activate. Trang đang mở nhận banner “🔄 Đã có bản mới — Tải lại” (chỉ hiện ở màn chờ / Game Over). SW chỉ chạy ở bản build (`npm run build && npm run preview`), dev tự gỡ SW cũ.

**Cảm ứng** — vỗ cánh bằng `pointerdown` (không đợi click); chạm vào nút / banner / bảng không tính là vỗ cánh. Khóa cuộn, pull-to-refresh, zoom (pinch & double-tap), chọn chữ, menu nhấn giữ. Khung 9:16 nằm trong vùng `env(safe-area-inset-*)`. Nút tiện ích tối thiểu 44×44px.

**Tạm dừng** — tự dừng khi tab ẩn / chuyển app / khóa màn hình / cửa sổ mất focus (âm thanh cũng tắt). Tiếp tục: chạm / Space → đếm ngược 3-2-1 (0.9s), chim đứng yên trong lúc đếm. Nút ⏸ (góc trái khi đang chơi) hoặc phím `P` / `Esc`.

**Hiệu ứng** — rung + chớp theo kiểu va chạm (trắng: ống, đỏ: bẫy, vàng: tham), chớp nhẹ khi ăn xu/sao, rung nhẹ khi lên stage, “mở màn” mạnh hơn khi vào stage Hỗn loạn. `prefers-reduced-motion`: rung còn 12%, chớp 35%, animation CSS gần như tắt.

## Skin · Thử thách ngày · Gợi ý (Phase 5)

**Skin** — 8 skin, chỉ đổi hình (hitbox/vật lý giữ nguyên). Mở bằng danh hiệu 5/12/20/35đ, huy hiệu Tham Thì Thâm, Chết Đủ Kiểu, và chuỗi 3 ngày Thử thách. Chọn trong 🎖️ → “Skin chim”. Skin mới mở hiện chip “🎨 Skin mới” ở Game Over; thẻ ảnh dùng skin đang mặc.

**Thử thách ngày** — nút 📅 (cạnh 🎖️, ở màn chờ / Game Over) bật/tắt. Ống thứ *i* dùng RNG sinh từ (seed của ngày, *i*) → cùng ngày, mọi người gặp cùng loại ống / biến thể / vị trí vật phẩm. Tốc độ và độ rộng khe vẫn theo điểm, nên ai nhặt đồ nhiều sẽ lên stage nhanh hơn. Lưu `flapRoast.daily`: best hôm nay, số lượt, chuỗi ngày liên tiếp (theo giờ máy). Ván daily vẫn tính vào thống kê và huy hiệu chung.

**Độ khó Thử thách ngày (Phase 6)** — tính theo *số ống đã vượt* thay vì điểm → mọi người gặp thế giới giống hệt nhau theo thời gian, kể cả độ rộng khe và tốc độ; nhặt đồ chỉ cộng điểm. Chế độ thường vẫn tính theo điểm.

**Bóng ma (Phase 6)** — mỗi ván Thử thách ngày ghi đường bay (30 mẫu/giây). Ván tốt nhất hôm nay được lưu ở `flapRoast.dailyGhost` và hiện thành chim trắng mờ “👻 điểm” để đua; tới chỗ nó thua thì hiện “👻 dừng ở N” rồi mờ dần. Sang ngày mới tự bỏ.

**Cài đặt ⚙️ (Phase 6)** — âm lượng, tắt tiếng, rung (Android; iPhone không hỗ trợ rung từ web), rung & chớp màn hình (Tự động theo hệ thống / Giảm / Đầy đủ), bóng ma bật/tắt, xem lại gợi ý, xoá dữ liệu (chạm 2 lần), số phiên bản + thời điểm build.

**Gợi ý lần đầu** — 4 gợi ý, mỗi cái hiện 1 lần: tap, ống nhấp nháy (làm chậm 50% trong 0.7s), mồi nhử (0.6s), vật phẩm. Lưu `flapRoast.hintsSeen`.

## Góp ý trong game (v1.2.0)
- ⚙️ → **💬 Góp ý cho game**: chọn loại (điều khiển / quá khó / lỗi / ý tưởng / câu cà khịa), gõ ≤ 500 ký tự, bấm **Copy** rồi tự dán gửi qua Zalo / Messenger. Game **không gửi gì đi đâu**.
- Tick "Kèm thông tin" (mặc định bật, xem trước được): phiên bản, loại máy tóm tắt (vd. "iPhone · iOS 17.4 · app đã cài · màn 390×844 @3x"), số ván / best / cấp, hay chết vì gì, hay dừng ở stage nào, 5 ván gần nhất, cài đặt khác mặc định. **Không** có biệt danh, mã người chơi hay chuỗi user-agent đầy đủ.
- Không copy tự động được (WebView cũ) → hiện ô chữ đã chọn sẵn để copy tay.
- Sửa kèm: Esc giờ đóng bảng cả khi con trỏ đang ở ô gõ.
- Code: `src/meta/feedback.ts` (hàm thuần, có test).

## Ống di động dễ đọc hơn (v1.1.2)
Bot mô phỏng: ống di động là loại gây chết nhiều nhất (16–23% mỗi lần gặp, ống đứng yên 1–7%) và gần như không dễ hơn khi chơi giỏi lên — người chơi không biết khe sẽ chạy tới đâu.
- **Thanh hành trình** phía trước ống (phía chim bay tới): đoạn tâm khe sẽ chạy qua, chấm = vị trí hiện tại.
- **Mũi tên ▲▼ trên 2 nắp ống**: hướng khe đang chạy, mờ dần lúc sắp đổi chiều.
- Chỉ là hình vẽ — tốc độ, biên độ, hitbox, độ khó không đổi. Chỉnh trong `OBSTACLE.moving.cue` (`config/balance.ts`).
- Giá trị của thông tin này (bot nhắm khe hiện tại → bot đoán trước khe khi tới nơi, 200 ván): chết ở ống di động 16,9% → 12,7% (trung bình), 22% → 16,1% (mới chơi) — mức tối đa nếu người chơi tận dụng hết.

## Nhãn "Chết vì tham" công bằng hơn (v1.1.1)
Bot mô phỏng **không bao giờ đuổi vật phẩm** vẫn bị gắn nhãn 🤑 tham ở 22–26% số lần chết. Nguyên nhân: chỉ cần có đồng xu trong bán kính 72px lúc chết, hoặc vừa nhặt một đồng xu nằm sẵn trên đường bay, là bị tính tham.
- Giờ chỉ tính tham khi có **ý định**: vật phẩm nằm lệch > 40px khỏi đường bay an toàn (nối tâm các khe thật; ống đổi khe → khe đích) **và** (vừa nhặt nó, hoặc chim đã lệch ≥ 24px về phía nó). Đứt combo chỉ tính khi combo có ≥ 1 vật phẩm phải đi vòng. "Cắn câu mồi nhử" giữ nguyên.
- Kết quả (250 ván/bot): bot trung bình 26% → ~16%, bot mới chơi 22% → ~14% (phần còn lại chủ yếu là ăn mồi nhử / đâm mép ống ngay cạnh đồng xu); bot cố tình đuổi đồ vẫn bị nhận ra ~64–70%.
- Ống, bẫy, điểm, xu, combo không đổi — chỉ đổi cách phân loại cái chết (câu cà khịa, thống kê, chương "Chết vì tham" trong sổ tay).
- Code: `src/game/greed.ts` (hàm thuần, có test), ngưỡng `PICKUPS.greed.detour / lean` trong `config/balance.ts`.

## Bàn phím và cỡ chữ lớn (v1.8.7)

- Tổ hợp Ctrl / Cmd / Alt trả về cho trình duyệt (trước đây Ctrl+R ở màn thua mở "Xem lại" thay vì tải lại trang).
- `trapTab`: phím Tab chạy vòng trong bảng đang mở.
- `fitTitle`: tên game tự co khi cỡ chữ hệ thống lớn.

## Đổi tên khi mất mạng, nút Chơi lại luôn thấy (v1.8.6)

- Đổi tên lúc offline được xếp hàng (`flapRoast.lbRename`) và gửi trước các điểm đang chờ; điểm chờ luôn đi kèm tên hiện tại. Máy chủ từ chối tên → về tên cũ, không mất điểm.
- Máy chủ bận / gửi dồn (429, 5xx): tự thử lại sau 5 giây thay vì đợi mở lại game.
- `.over-cta`: Chơi lại + hàng nút phụ ghim ở đáy thẻ thua khi nội dung dài hơn màn.

## Mở hai tab không mất tiến độ (v1.8.5)

- `adoptFromOtherTab` (main.ts) nghe sự kiện `storage`: tab khác ghi dữ liệu thì tab này nạp lại. Thêm dữ liệu mới được giữ trong bộ nhớ ở main.ts thì phải thêm một dòng vào đây.
- `recordChallenge(score, playing)` ghi điểm vào đúng thách đấu của ván vừa chơi.
- Service worker không còn chép trang mới vào kho của bản cũ (tránh trắng màn khi mất mạng đúng lúc có bản mới); máy chủ lỗi 5xx thì dùng bản đã lưu.

## Rà soát trợ năng, sao lưu và bảng xếp hạng (v1.8.4)

- **Bảng xếp hạng (server, deploy riêng bằng `wrangler deploy`)**: không còn từ chối ván ăn vật phẩm rồi thua trước ống đầu tiên; từ cấm ngắn (`BAD_ALONE`) chỉ chặn khi đứng riêng thành một từ, nên "Gà Đụng Ống", "Đĩa Bay" dùng được.
- **Trợ năng**: công tắc trong Cài đặt có tên cho trình đọc màn hình; tab bảng xếp hạng là `radiogroup`; chữ phụ đạt tương phản 4,5:1 ở các màn đã quét bằng axe-core.
- **Sao lưu**: mã dài hơn `CODE_LONG` thì khuyên tải file thay vì nhắn tin; mã dán kèm chữ phía trước vẫn đọc được.

## Chạy được trên máy cũ (v1.8.3)

Trước bản này, iPhone dừng ở iOS 15 (6s, 7, SE đời đầu) và WebView / Chrome trước 105 mở game ra giao diện vỡ và chạm không chơi được, vì thiếu đơn vị `cqw` và lệnh `roundRect`.

- `src/compat.ts`: bổ sung `roundRect`; thiếu `cqw` thì viết lại CSS thành `calc()` theo cỡ khung game, kèm `@container`. Trình duyệt mới không chạy phần này.
- Bỏ `:has()` và `Object.hasOwn`. Khi viết mã mới, tránh API / cú pháp CSS ra sau năm 2021, hoặc bổ sung vào `compat.ts`.
- Vòng lặp game hẹn khung sau trước khi chạy khung này → một lỗi lẻ không làm game đứng hình.
- Đã chơi thử trên Chromium 97 và WebKit 15.4. `npm run e2e:compat` giữ cho không hỏng lại.

## Rà soát sau khi đổi hình (v1.8.1)

- **Ống tàng hình khi quay lại app**: ống và cảnh nền là ảnh dựng sẵn trong canvas phụ; điện thoại có thể xoá trắng chúng lúc app nằm nền. `rebuildArt()` (main.ts) dựng lại khi trang hiện trở lại, khi canvas báo `contextrestored` và khi về từ bộ nhớ đệm trang. Có bài kiểm trong `npm run e2e`.
- **Gợi ý lần đầu** (bẫy, mồi nhử, vật phẩm) vẽ trên mặt đất, không còn che gà và khe giữa ván.
- **Máy rất chậm** (dưới ~36 fps) được nhận ra sau khoảng 5–6 giây chơi, trước đây có thể tới 14 giây.
- **Cửa hàng**: hình xem trước thu nhỏ lại, và vệt bay (cả trong ván) bắt đầu từ sau đuôi (`TAIL_CLEAR`) để không bị đuôi gà che.
- **v1.8.2**: chữ trên nút vàng một dòng (Bật luyện tập, Thẻ ảnh để khoe…) nằm đúng giữa nút.

## Nhân vật & bối cảnh riêng (v1.8.0)

Chỉ đổi hình và chữ: hitbox, vật lý, độ khó, chuỗi ống của từng ngày / link thách đấu **giữ nguyên**.

- **Gà trống lì đòn** (`src/game/Bird.ts`): mào, yếm, đuôi 3 lông, chân, mỏ quặp, mi mắt sụp và miếng băng cá nhân. Hitbox vẫn là vòng tròn quanh thân, nên đuôi / mào / chân quẹt vào ống không tính là thua. 16 skin giữ nguyên `id`; `SkinPalette` có thêm `comb` (màu mào) và `tail` (3 màu đuôi), bỏ trống thì tự lấy màu mặc định. Mũ che đỉnh đầu thì giấu mào (`HIDES_COMB`).
- **Ống tre** (`src/game/obstacles/Obstacle.ts`): vàng tre = đứng yên (và bẫy *chưa lộ*, cố ý giống hệt), xanh ngọc = lên xuống, đỏ = bẫy đã lộ. Dấu hiệu nhẹ của bẫy chưa lộ: nút dây lạt ở miệng ống bị tuột. Mỗi loại ống được vẽ sẵn thành một ảnh đúng độ nét của canvas (`drawSegment` chỉ dán ảnh; muốn đổi nét vẽ thì sửa `paintTube`).
- **Bối cảnh theo stage** (`src/game/scenery.ts`): làng buổi sáng → làng hoàng hôn → phố cổ đèn lồng → phố đêm nhà ống. Mỗi cảnh 2 lớp, vẽ sẵn một lần thành dải ảnh 720px lặp ngang; mỗi khung chỉ `drawImage`. Màu lấy theo `hills` / `sky` trong `STAGES`. Thẻ kết quả và bản tin tuần dùng chung các dải này.
- **Màu đất** `GROUND_BOTTOM` (Background.ts) phải trùng màu nền `html` trong `styles.css` (màn hình dài).
- **Sổ tay**: câu đổi chữ (chim → gà, ống nước → ống tre) thì đổi id; `RENAMED_LINES` trong `src/data/album.ts` chuyển id cũ sang id mới để người chơi cũ không mất câu đã sưu tầm.
- Icon và ảnh xem trước link: sửa SVG trong `public/` rồi chạy `npm run icons`.

## Thống kê ẩn danh & nhận góp ý (v1.7.0)
Chỉ hoạt động khi đã cấu hình máy chủ (`src/config/leaderboard.ts`); để trống → game không gửi gì đi đâu, như trước. Máy chủ đang dùng: `https://flap-roast-lb.flaproast.workers.dev`. `npm run dev` không nối máy chủ thật trừ khi đặt `VITE_LB_URL`. Mã vào `/admin` nằm ở `server/.admin-key.txt` trên máy người phát triển (không vào git).
- **Thống kê**: chỉ gửi **số đếm theo ngày** (lượt vào, người mới, quay lại sau 1 / 7 ngày, số ván, thua ở stage nào, lượt chia sẻ, vào từ link thách đấu). Không kèm mã người chơi, biệt danh hay loại máy; máy chủ không lưu IP. "Quay lại hôm sau" tính trên máy người chơi.
- **Tắt được** ở ⚙️ → 📈; tự tắt khi trình duyệt bật Global Privacy Control / Do Not Track. Chrome headless (bài test) không được đếm.
- **Góp ý**: nút **📨 Gửi góp ý** gửi đúng nội dung ô xem trước, chỉ khi người chơi bấm. Nút Copy vẫn còn.
- **Trang `/admin`** (cần mã): số liệu theo ngày, góp ý, xoá người có tên xấu / điểm gian lận.
- Máy chủ đổi từ KV sang D1 (SQL): 2 người gửi điểm cùng lúc không đè nhau; đổi tên áp dụng cho mọi bảng.
- Code: `src/online/metrics.ts`, `server/metrics.mjs`, `server/admin-page.mjs`. Kiểm bằng `npm run e2e:online`, `npm run lb:test`.

## Qua nửa đêm khi game đang mở (v1.6.15)
- **Để máy qua đêm ở màn chờ / màn thua** rồi chạm chơi: Thử thách ngày từng ra **đề hôm qua** nhưng điểm ghi cho hôm nay. Giờ trước mỗi lần chạm / phím, khi quay lại tab và mỗi 5 giây (từ v1.6.16, không cần chạm), game kiểm ngày: sang ngày mới thì đổi bộ đề, bóng ma, nhiệm vụ, sự kiện và best hôm nay.
- **Ván vắt qua nửa đêm** (hoặc tạm dừng rồi hôm sau chơi tiếp): điểm, lịch sử, chuỗi ngày và bảng xếp hạng tính cho **ngày của bộ đề** (trước đây tính cho hôm nay, chuỗi ngày có thể gãy oan); bóng ma đề cũ không làm mốc cho đề mới.
- Code: `syncDay()`, `dailyDay` trong `src/main.ts`; `recordDaily(prev, score, day)`, `offerGhost(trace, day)`. Kiểm bằng `npm run e2e:midnight`.

## Thông báo "Đủ chương sổ tay" không đè bảng (v1.6.14)
- Thông báo **📖 Đủ chương… / ĐỦ CẢ SỔ TAY!** (hiện 1,3 giây sau khi thua) từng đè lên bảng người chơi vừa mở và hiện cả lúc đang chơi nếu bấm Chơi lại ngay. Giờ nó chờ đóng bảng mới hiện; nếu đã vào ván mới thì **giữ lại**, hiện ở màn thua ván sau (thưởng không bị mất thông báo). Tiếng + rung đi kèm cũng phát đúng lúc thông báo hiện.

## Rà soát toàn bộ lần 2 (v1.6.13)
- **Lỗi JS khi bỏ thách đấu nhanh**: mở link thách đấu rồi bấm ✕ Bỏ trong 0,4 giây đầu → lời chào thách đấu đọc dữ liệu đã bị xoá và văng lỗi. Giờ lời chào soạn đúng lúc hiện, thách đấu đã bỏ thì thôi không chào.
- **Thông báo che bảng vừa mở**: lời chào sự kiện, "Lên cấp", "Đủ xu mua", "Bóng ma mới" hiện trễ vài trăm ms nên hay đè lên nút trong bảng người chơi vừa mở. Giờ mở bảng thì thông báo cũ tắt; thông báo trễ chờ đến khi đóng bảng mới hiện (bỏ hẳn nếu đã vào ván).
- **Thẻ thua ván đầu tiên**: thêm hàng huy hiệu làm thẻ cao hơn khung → nút Chơi lại bị ép bẹp, mất dòng "Chạm ra ngoài cũng được". Giờ các khối giữ đủ cao, thẻ cuộn khi thiếu chỗ.
- Audit bố cục thêm 2 kiểu lỗi: chữ trong nút bị cắt theo chiều dọc (CLIP-V) và thông báo đè nút của bảng đang mở (TOAST-OVER).

## Gợi ý không đè chữ "Tạm dừng" (v1.6.12)
- Bấm ⏸ ngay đầu ván: gợi ý "👆 Tap nhẹ, đều tay" từng vẽ đè lên chữ **TẠM DỪNG**. Giờ gợi ý ẩn trong lúc tạm dừng và đếm ngược 3-2-1; đồng hồ gợi ý cũng đứng yên → chơi tiếp thì hiện nốt phần thời gian còn lại.

## Kiểm thử e2e (Chrome headless)
Sáu bài, đều tự bật server + Chrome headless (hồ sơ tạm ngoài repo) và chỉ tắt đúng các tiến trình mình bật. Cần Chrome (tự tìm ở đường dẫn cài mặc định; khác thì đặt `CHROME_PATH`).

| Lệnh | Kiểm gì | Thời gian |
|---|---|---|
| `npm run e2e` (`-- --repeat 10`) | **Thao tác chạm** trên bản dev, 23 kiểm tra / lượt: chạm hụt quanh nút ở màn chờ, chip Luyện tập, nút Back, tạm dừng / tiếp tục, tắt tiếng khi đang chơi, ẩn tab, phím P, tap dồn lúc chết (không bấm nhầm nút phụ, không chơi lại ngay), mở khoá rồi Chơi lại | ~9s / lượt |
| `npm run e2e:layout` (`-- --only phone-360` · `-- --shots <thư mục>`) | **Bố cục** ở 9 kiểu máy (điện thoại 320/360/390, máy tính 1280×720 / 740×360 / 900×300, máy tính bảng cửa sổ thấp, máy gập tư thế quyển sách, điện thoại xoay ngang) × màn chờ (thường / ngày / luyện tập / ải / thách đấu), 7 bảng ở màn chờ, đang chơi, tạm dừng, màn thua, 5 bảng ở màn thua: nút bị che / chồng nhau / nhỏ hơn vùng chạm tối thiểu của máy đó, chữ bị cắt / tràn, phần tử ra ngoài màn. `--shots` lưu ảnh từng màn để soi bằng mắt | ~2,5 phút |
| `npm run e2e:release` (`-- --no-build`) | **Bản build thật**: `npm run build` → `vite preview` → không lộ debug, đúng version, manifest + icon + `sw.js`, service worker điều khiển trang, **tải lại khi mất mạng vẫn chơi được** (ngắt mạng cả service worker, xoá bộ nhớ đệm HTTP), luồng chơi bằng chạm thật, nút Back đóng bảng, không lỗi JS (29 kiểm tra) | ~15s + build |
| `npm run e2e:notebook` | **Thông báo thưởng sổ tay** ("📖 Đủ chương / ĐỦ CẢ SỔ TAY!"): dựng sổ tay thiếu đúng câu ván sẽ ra (cố định `Math.random` + `?seed`) → mở bảng ngay khi thua thì thông báo không đè, đóng bảng mới hiện; bấm Chơi lại ngay thì không hiện giữa ván và vẫn hiện ở màn thua sau (7 kiểm tra) | ~20s |
| `npm run e2e:midnight` | **Qua nửa đêm khi game đang mở**: dịch đồng hồ của trang (không đụng giờ máy) sang hôm sau lúc ở màn chờ, màn thua và giữa ván → đúng đề, đúng ngày ghi điểm, chuỗi ngày không gãy ; không chạm gì thì chip ngày, đề, bảng nhiệm vụ tự đổi (16 kiểm tra) | ~40s |
| `npm run e2e:compat` | **Máy cũ** (iOS 15, WebView / Chrome trước 105): tắt `roundRect` + `cqw` trong Chrome mới, so vị trí từng phần tử với bản bình thường ở 3 cỡ máy, chơi hết 1 ván | ~20s |
| `npm run e2e:online` | **Phần online** với máy chủ chạy thử (dữ liệu tạm ngoài repo): lên bảng xếp hạng, đổi tên, đếm lượt vào / số ván, tắt thống kê, gửi góp ý, trang `/admin`, máy chủ sập vẫn chơi được (20 kiểm tra) | ~30s |

- Mỗi tình huống chạy ở ván riêng và chờ đúng trạng thái (không ngủ cố định); vị trí nút đo theo bố cục cuối (bỏ qua hoạt ảnh đang chạy) → kết quả ổn định giữa các lần chạy.
- Biến môi trường: `E2E_PORT` (mặc định 5179 cho dev, 5180 cho preview), `E2E_DEBUG_PORT` (9333), `E2E_URL` (dùng server có sẵn).
- Giới hạn: audit bố cục chỉ thấy phần tử HTML — chữ / hình vẽ trên canvas (HUD, gợi ý chạm) cần xem bằng ảnh `--shots`.

## Điện thoại gập (v1.6.11)
- **Gập / mở khi đang chơi**: nhận biết "điện thoại hay màn lớn" được tính lại mỗi lần gập, mở, xoay, đổi cỡ cửa sổ (trước đây chỉ tính 1 lần lúc tải trang). Gập lại khi đang cầm ngang → hiện nhắc xoay dọc và tự tạm dừng.
- **Nhắc "Xoay dọc" chỉ khi xoay thật sự giúp được**: màn dài kiểu điện thoại (cạnh ngắn < 600px, tỉ lệ ≥ 1,5). Màn trong gần vuông của máy gập ngang và màn ngoài nhỏ gần vuông của máy gập dọc → không nhắc, nút co theo khung.
- **Gập dở** (Viewport Segments API, Chrome Android 138+): tư thế *quyển sách* (nếp dọc) → game nằm trọn nửa trái; tư thế *laptop* (nếp ngang) → game nằm trọn nửa trên. Nửa còn lại là bàn chạm ("👆 Chạm nửa này cũng vỗ cánh"). Mở phẳng → bố cục như cũ.
- Kiểm tra giả lập (Chrome DevTools Protocol: kích thước màn ngoài / màn trong, nếp gấp dọc / ngang): 11/11.

## Máy tính bảng cảm ứng, cửa sổ thấp (v1.6.10)
- Màn cảm ứng: `--tap: clamp(30px, 14cqw, 44px)`. Khung game ≥ ~315px ngang (mọi điện thoại cầm dọc) vẫn đúng **44px**; khung hẹp hơn (máy tính bảng chia đôi màn hình, cửa sổ thấp) thì nút co theo khung nhưng không dưới 30px → không còn nút đè nhau.
- Lớp nhắc "Xoay dọc màn hình" (và tự tạm dừng khi xoay) **chỉ còn trên điện thoại** (cạnh ngắn màn hình < 600px). Máy tính bảng ở cửa sổ ngang thấp vẫn chơi được thay vì bị che kín.
- Kiểm tra cảm ứng ở 1200×450, 800×420, 1024×360, 700×560 (màn máy tính bảng): 0 chỗ đè / che; điện thoại 320×568, 360×640, 390×844: nút vẫn 44px.

## Cửa sổ máy tính thấp không còn nút đè nhau (v1.6.9)
- Vùng chạm tối thiểu gom về một biến `--tap` (`src/styles.css`): **44px** trên điện thoại / máy cảm ứng (không đổi).
- Máy dùng chuột với cửa sổ cao ≤ 620px (khung game dọc chỉ còn ~170–350px ngang): `--tap` hạ còn **26px** → 5 nút tròn trên cùng, hàng nút màn chờ, ♡ / Chơi lại ở màn thua co theo khung, không đè lên nhau. Ở cửa sổ cao 300px, thẻ thua giờ vừa khung, không phải cuộn.
- Kiểm tra ở 740×360, 900×300, 1024×500, 1280×400, 1280×620: 0 chỗ đè / che (trước khi sửa: 42 ở 740×360 + 900×300).

## Rà soát thao tác & giao diện (v1.6.8)
- **Thẻ thua khoá theo nút Chơi lại** (~0,35s): tap dồn lúc vừa chết rơi vào thẻ không còn bấm nhầm *Thách bạn / Xem lại / Thẻ ảnh / Đổi câu*; vẫn đang tap dồn thì khoá giữ thêm ~0,2s sau lần chạm cuối.
- **Chip chế độ ở màn chờ** (Luyện tập · Ải · Thách đấu) tính là vùng nút: chạm hụt quanh *Chỉnh / ✕ Tắt / Đổi ải / ✕ Thoát / ✕ Bỏ* không vô tình bắt đầu ván.
- **Chip stage trên HUD mờ dần** khi chim bay sát trần (chim nằm ngay dưới chip) → không bị che đúng lúc nguy hiểm.
- Màn tạm dừng: điện thoại hiện "Chạm màn hình để tiếp tục", máy tính "Click / Space để tiếp tục".
- **Thẻ ảnh** dùng đúng nhãn câu thoại đang hiện (✨ CÂU HIẾM tím, gói giọng, lời nhắn thách đấu; nhãn dài tự thu nhỏ); câu đã có ngoặc kép không bị bọc 2 lần (““…””) ở cả thẻ ảnh lẫn văn bản chia sẻ.
- Nhãn "📖 MỚI" ở màn thua: vùng chạm vô hình nới lên ≥ 45px trên màn 320px.

## Tối ưu máy yếu: bộ nhớ & DPR (v1.6.7)
- Bộ ghi replay (60 khung/giây) **tái sử dụng khung cũ** thay vì tạo mới; vệt bay và tuyết / cánh mai dùng lại object → cấp phát khi chơi ~79 → ~20 KB/s (ít lần dừng GC giữa ván trên điện thoại yếu).
- Máy bị phát hiện yếu: canvas hạ từ DPR 2 xuống **1,5** (ít hơn ~44% pixel), chớp màn hình chỉ tô 1 lớp mạnh nhất.
- Dòng đo FPS / khung tệ nhất / số hạt / DPR trong debug info (`?debug=1`). Chi tiết + cách kiểm chứng trên điện thoại: [docs/hieu-nang.md](docs/hieu-nang.md).
- Gameplay, vật lý, hiệu ứng (khi máy bình thường) không đổi.

## Bộ âm thanh tổng hợp (v1.6.6)
- Toàn bộ tiếng vẫn tổng hợp bằng Web Audio (không file). Tách 3 lớp: **bảng thông số** `src/config/sfx.ts`, **lõi** `src/audio/SynthEngine.ts` (bus, voice pool, chống tràn node), **công thức tiếng** `src/audio/Sfx.ts`. Hướng dẫn chỉnh + 12 mốc test trên điện thoại: [docs/am-thanh.md](docs/am-thanh.md).
- Làm lại 5 nhóm: `flap` (gió + "phụp" mềm, lệch cao độ ±45 cent, tap dồn nhỏ lại), `trap_telegraph` (1 lần / bẫy, đúng lúc vào pha báo động), `near_miss` ("vút" doppler), `risk_pickup` + combo (arpeggio đi lên, +1 bán cung / bậc, trần +7), `bonk` + `fail` ("bộp" + 3 nốt rớt nhịp, hết sau ~0,5s, bị cắt khi chơi lại).
- `masterGain` riêng cho tắt tiếng (hiệu ứng + nhạc đồng bộ), `sfxBus` / `musicBus` cho 2 thanh âm lượng; giới hạn voice theo nhóm + toàn cục (24); tự mở / mở lại AudioContext ở mọi thao tác (pointerdown / touchend / click / keydown).

## Biểu cảm · vệt bay · cảnh báo bẫy (v1.6.5)
- **Biểu cảm** (`Bird.ts`): `normal`, `flap` (co giãn + nheo mắt gắng sức), `falling` (rơi sâu: nhìn xuống + mồ hôi, thân vươn theo hướng lao), `panic` (sát mép / vừa thoát chết sát nút: mắt to, run nhẹ, mồ hôi văng), `happy`, `excited` (vật phẩm rủi ro / combo: mắt sao), `bonk` (va chạm: thân bẹp + mắt X → mắt xoáy). Ngưỡng ở `EXPRESSION` (`src/config/effects.ts`).
- **Vệt bay**: bóng mờ sau mốc 10 điểm / lên stage và khi combo ≥ 3; tia sáng 4 cánh tại mép vừa lướt sát; vòng sóng + mảnh vỡ màu ống tại **đúng điểm va chạm** (`MOTION_FX`).
- **Cảnh báo bẫy** (`TRAP_CUE`): nắp ống bẫy chưa lộ có ốc vít lỏng (gợi ý nhẹ); 0,3s cuối của pha cảnh báo 0,42s là **báo động** — đầu ống sắp dịch rung theo chiều sẽ dịch, viền nắp nhấp nháy nhanh dần, "!" đập mạnh hơn, mũi tên nhỏ chạy về mép đích. Thân ống không còn rung ngang. Thời gian bẫy / hitbox / vật lý không đổi.
- Hiệu năng: render cảnh nặng nhất (bẫy báo động + bóng mờ) chênh ~0,1–0,2ms/khung ở CPU chậm 4×; bài dồn hiệu ứng CPU chậm 6×: 51,9 → 51,6 fps (trong mức nhiễu). Máy yếu / giảm chuyển động: 2 bóng mờ, bớt hạt va chạm.

## Màn mở đầu gọn & gợi ý chạm (v1.6.4)
- Màn chờ là **sân khấu**: tên game 1 dòng + 🏆 best · danh hiệu nhỏ ở trên; phần giữa để trống cho chim nhấp nhô; chip chế độ + hàng nút tiện ích sát mặt đất. Bỏ 2 dòng chữ hướng dẫn.
- **Gợi ý chạm vẽ trên canvas** (`src/game/TapCue.ts`): vòng sóng lan quanh chim + bàn tay găng trắng "gõ" theo nhịp + nhãn `TAP` (máy có chuột: `CLICK · SPACE`). Chạm lần đầu → ván chạy ngay ở pointerdown, gợi ý phóng nhẹ rồi tan trong 0,3s. Giảm chuyển động → gợi ý đứng yên.
- **Nhịp làm quen**: 3 ống đầu mỗi ván lệch độ cao ≤ 55px so với ống trước (`RULES.introPipes` / `introMaxStep`); bẫy vẫn chỉ từ điểm 5. Bot "mới chơi" chết dưới 5 điểm: 21,2% → 14,8%, điểm TB các mức không đổi.
- **Nút tiện ích an toàn**: mọi nút chặn nổi bọt `pointerdown`; ở màn chờ, chạm hụt vào khe giữa các nút tròn trên cùng hoặc hàng nút dưới không bắt đầu ván.
- Thông báo ở màn chờ nằm dưới tên game (không che tên), bề ngang gọn 1–2 dòng.

## Config điều khiển & cuộn mượt (v1.6.3)
- Mọi thông số vật lý / góc xoay / input / nhịp thua gom vào **`src/config/controls.ts`** (`PHYSICS`, `FEEL`; `balance.ts` re-export nên import cũ vẫn chạy). Hướng dẫn chỉnh + 12 mốc test trên máy thật: [docs/tinh-chinh-dieu-khien.md](docs/tinh-chinh-dieu-khien.md).
- **Vẽ bù thời gian lẻ** (`PHYSICS.RENDER_LEAD`): ống / vật phẩm / đất / chim vẽ đúng vị trí "lúc này" thay vì theo bước vật lý 1/120s gần nhất → hết giật lăn tăn ở màn 90 / 144 Hz và khung lệch nhịp ở 60 Hz (giả lập: độ lệch quãng đi mỗi khung 1,82 → 0,33px ở 60 Hz lệch nhịp; 0,67 → 0,01px ở 144 Hz; 90 Hz đều tuyệt đối khi tốc độ không đổi). Va chạm / điểm / replay không đổi.
- Góc xoay lerp theo deltaTime dạng mũ `1 − e^(−rate·dt)` (giống nhau ở mọi bước thời gian); phần "ngẩng ngay lúc chạm" thành `FEEL.TILT_SNAP`.

## Hiệu ứng theo nhịp (v1.6.2)
Chỉ hình / tiếng — luật, điểm, va chạm không đổi.
- **Game nóng lên**: vệt gió ngang mảnh (pool 10 vệt, 1 lần vẽ) xuất hiện từ tốc độ ~185px/s và dày dần theo tốc độ; vẽ sau nền, trước ống → không che khe. Lên stage: viền sáng màu stage mới ở mép trên/dưới (~0,7s) + một đợt gió lùa. Mỗi mốc 10 điểm: số điểm đổi màu stage + phóng nhẹ, vòng sáng loang quanh số, chuông 2 nốt nhỏ.
- **Ăn đồ / combo**: tia toả hình nón theo đà bay (10→18 hạt theo combo) thay cho nổ tròn; vòng sóng khi đồ sát mép ống hoặc từ combo x2; chữ `+3` bay nhanh tắt sau 0,55s, nhãn ngắn `x3` đổi màu nóng dần (trắng → vàng → cam → đỏ cam).
- **Khoảnh khắc thua**: khựng 0,07s đúng lúc va chạm (chớp + rung + tiếng đâm cùng nhịp) → rơi → chạm đất có bụi + tiếng “bịch” → thẻ thua rơi xuống (0,34s) → câu cà khịa **đóng dấu** (trễ 0,3s) kèm tiếng cộp + rung nhẹ đúng khung → nhãn lắc 1 lần. “Đổi câu” đóng dấu lại. Câu cà khịa chữ đậm hơn, ngắt dòng cân đối.
- “Giảm chuyển động”: không có gió, hoạt ảnh thẻ rút gần như tức thì, rung giảm mạnh.

## Nhận diện trực quan (v1.6.1)
Chỉ đổi phần vẽ — va chạm, vật lý, điểm, độ khó không đổi.
- **Chiều sâu**: 4 tầng parallax núi (×0,05) → đồi xa (×0,12) → *sương phối cảnh* (phủ màu chân trời 0→38%) → đồi gần (×0,3) → ống/chim/đất. Mây nhỏ (xa) mờ hơn mây lớn. Chim có viền sáng mờ ngoài nét viền nên luôn tách khỏi nền.
- **Bẫy**: ống bẫy vẫn ngụy trang như ống thường tới lúc báo động (luật chơi). Từ lúc lộ: đoạn ống bẫy đỏ (nhấp nháy khi báo, đỏ cố định khi đang / đã dịch) + sọc chéo + ⚠ trên nắp. Mồi nhử treo trên **dây câu có phao đỏ**. Ống di động giữ màu xanh ngọc + thanh hành trình + mũi tên.
- **Cảnh báo cạnh nhân vật**: lúc bẫy báo động, tia đứt nét chạy từ mỏ chim tới khe đích + bong bóng “!” trên đầu chim (mắt người chơi luôn nhìn chim).
- **Biểu cảm** (`Bird.mood`, Game đặt mỗi bước): thường · tập trung (ống ≤ 70px phía trước hoặc bẫy đang báo: chau mày, nhìn thẳng) · sợ (hở < 10px với mép khe hoặc lao nhanh sát đất: mắt to, con ngươi co, mồ hôi, há mỏ) · vui 0,55s sau khi ăn đồ (mắt ^, má hồng) · va chạm: mắt xoáy + 3 sao quay quanh đầu. Mỏ há nhẹ mỗi cú vỗ.
- **Máy yếu** (`game/quality.ts`, tự bật khi đo thấy khung chậm liên tục): bỏ sương, mây 2 tầng, viền sáng chim. Tín hiệu gameplay (cảnh báo, ký hiệu bẫy, biểu cảm) luôn vẽ.

## Cảm giác điều khiển (v1.6.0)
Luật, điểm, hitbox, độ khó khe giữ nguyên. Thông số trong `PHYSICS` / `FEEL` (`config/balance.ts`).
- **Cú vỗ gọn hơn**: trọng lực 2 pha — bay lên `GRAVITY_UP` 1600 (cú vỗ `FLAP_VY` −445), rơi giữ `GRAVITY` 1500 / `MAX_FALL` 620. Độ cao 1 cú vỗ 61,9px (cũ 61,6px), lên đỉnh sau 0,278s (cũ 0,287s). `safety.ts` tính theo đúng 2 pha. Bot mô phỏng 250 ván × 3 trình độ, cùng seed: điểm TB 9,8→9,8 · 14,5→14,8 · 20,2→21,1 (trong biên nhiễu).
- **Góc nghiêng**: chạm là ngóc ngay (kéo sẵn 55% góc trong lúc chạm, rồi xoay nhanh 24/s); quanh đỉnh giữ đầu ngang (rơi < 140px/s); chỉ chúi dần (k²) khi rơi nhanh. Thân co-giãn nhẹ 0,14s mỗi cú vỗ.
- **Chạm khi đang đếm ngược tiếp tục**: chạm trong 0,25s cuối được giữ lại và vỗ cánh đúng lúc chơi tiếp (trước đây bị nuốt).
- **Thoát chết sát nút**: khoảng hở hitbox–ống < 5px (ống di động < 6px, bẫy đổi khe < 9px) khi vượt ống → tia sáng nhỏ ở mép, vệt gió sau lưng, chữ nhỏ “SÁT NÚT!” / “LÁCH BẪY!” / “SÁT NÚT x2”, tiếng “vút” nhỏ, rung 5ms. Bot: ~4–6% số ống. Không cộng điểm.
- **Chơi lại**: chết → bảng thua trung vị 0,97s (cũ 1,28s; cú rơi sau khi chết nhanh hơn ×1,45, nằm đất 0,3s thay vì 0,4s); khóa 0,35s (cũ 0,38s); đang tap dồn (< 0,13s giữa 2 lần chạm) thì không tính là Chơi lại. Chơi lại không dựng lại màn chờ (xử lý chạm ~0,1ms).

## Rà soát & làm đẹp (v1.5.1)
Chỉ đổi phần vẽ / giao diện — va chạm, tốc độ, khoảng hở, điểm không đổi.
- **Tràn màn hình trên máy màn dài** (dài hơn 9:16, đa số điện thoại hiện nay): 2 dải tối trên / dưới khung game được thay bằng màu trời của stage hiện tại (chuyển màu mượt khi đổi stage) và màu đất — trông như game tràn màn hình. Tối theo khung khi thua / tạm dừng; chạm vào đó cũng vỗ cánh. Thanh trạng thái Android đổi màu theo trời. Desktop / màn ngang giữ khung nổi như cũ.
- **Nền có chiều sâu**: mặt trời (ngày) ↔ mặt trăng (đêm) có quầng sáng mờ, dãy núi xa nhạt theo phối cảnh, viền sáng trên đồi.
- **Ống 3D hơn**: vệt sáng mảnh, mép phải tối, bóng nắp đổ xuống thân, viền sáng / tối trên nắp. **Mặt đất**: ngọn cỏ nhô lên, lớp đất đậm dần, sỏi nhỏ. Màu đáy đất `GROUND_BOTTOM` (Background.ts) phải trùng nền trang trong styles.css.
- **Giao diện**: tiêu đề nhún nhẹ ở màn chờ, vệt sáng lướt qua nút Chơi lại (tắt theo “Giảm chuyển động”). Nới vùng chạm ≥ 44px cho nhãn “📖 MỚI”, ♡ ở màn thua, nút loại góp ý.
- **Rà lỗi**: test bấm loạn ngẫu nhiên (1.950 bước, 5 seed: bấm mọi nút, phím tắt, Back, chết, đổi cỡ màn, tải lại) không phát hiện lỗi JS / 2 bảng cùng mở / dữ liệu NaN. Hiệu năng (CPU chậm 6×): không đổi so với trước.

## Sổ đối thủ (Phase 20, v1.5.0)
- Trước đây mở link thách đấu mới là mất thách đấu cũ. Nay mọi link đã nhận được ghi vào **⚔️ Sổ đối thủ** (🎖️ → ⚔️ Sổ đối thủ · thắng x/y), mới nhất trước, tối đa 30 mục.
- Mỗi mục: tên người gửi, điểm cần vượt, trạng thái (🆕 chưa đấu / ⏳ best x/y · n lượt / ✅ đã thắng), ngày gần nhất, lời thách (nếu có). Tổng kết: số thách đấu, số người, thắng / chưa thắng.
- **⚔️ Đấu / ↻ Đấu lại**: thành thách đấu hiện tại với đúng chuỗi ống đó, giữ tiến độ cũ. Mục đang đấu ghi “Đang đấu”. **✕** bấm 2 lần mới xoá (mục đang đấu không xoá được). “✕ Bỏ” ở chip thách đấu chỉ thoát chế độ, sổ vẫn giữ.
- Tiến độ trong sổ chỉ tăng (mở lại link cũ không xoá kết quả). Lần đầu cập nhật: thách đấu đang chơi được nhận vào sổ.
- Không thưởng xu / không vào bảng xếp hạng (link có thể bị sửa tay). Code: `src/meta/rivals.ts` (`flapRoast.rivals`, thuần, có test).

## Lời thách tự viết (Phase 19, v1.4.0)
- **Người gửi**: lần đầu bấm ⚔️ **Thách bạn** → bảng ✍️ mời viết 1 câu (≤ 60 ký tự, 6 câu gợi ý chọn nhanh, xem trước bạn bè sẽ thấy gì). “Lưu & gửi” / “Gửi không kèm lời thách” (chỉ lần này). Sau đó bấm Thách bạn là gửi thẳng; sửa lời ở ⚙️ → ✍️ Lời thách kèm link.
- Link thêm tham số `t=`; văn bản chia sẻ có dòng `💬 “…”` trước link.
- **Người nhận**: toast khi mở link + dòng lời thách trong chip ⚔️ ở màn chờ. Thua ở lượt lẻ (1, 3, 5…) → câu đầu ở màn thua là lời thách (nhãn “⚔️ <TÊN> NHẮN”); đổi câu / lượt chẵn → câu thách đấu có sẵn. Lời thách không vào Sổ tay cà khịa.
- **An toàn**: chỉ hiển thị bằng textContent; bỏ ký tự điều khiển / vô hình / đảo chiều chữ và `< >`; câu có link hoặc tên miền bị bỏ hẳn (cả khi sửa tay link). Link cũ không có `t` chạy như trước. Không lọc từ ngữ thô tục (lời thách giữa bạn bè, người gửi tự chịu).
- Code: `src/meta/taunt.ts` (làm sạch, gợi ý, lưu `flapRoast.taunt`; có test), `meta/challenge.ts` (trường `taunt`; mở lại cùng thách đấu giữ tiến độ, lấy lời theo link mới nhất).

## Bản tin tuần (Phase 18, v1.3.0)
- **Tổng kết thứ Hai → Chủ nhật** (giờ máy): best tuần, số ván, ống đã qua, số ngày chơi /7, thời gian bay, vật phẩm, số lần phá kỷ lục, kiểu thua nhiều nhất, so với tuần liền trước (best / TB ống mỗi ván / số ván).
- **Danh hiệu tuần** kèm câu cà khịa, chọn theo thứ tự: 🚀 phá kỷ lục ≥ 2 lần → 🗓️ chơi đủ 7/7 ngày → 📈 TB ống/ván tăng ≥ 25% → kiểu thua chiếm ≥ 35% (từ 5 ván) → 🔁 ≥ 100 ván → 🐦 mặc định.
- **Tự hiện 1 lần**: sang tuần mới, lần đầu mở game (đang ở màn chờ, không có bảng khác, không mở từ link thách đấu) bật bản tin tuần trước nếu tuần đó có ≥ 3 ván. Xem lại bất cứ lúc nào: 🎖️ → 📰 Bản tin tuần (tab Tuần trước / Tuần này).
- **Khoe**: thẻ ảnh 1080×1350 (gửi ảnh / tải PNG) hoặc copy chữ; copy không được thì hiện ô để copy tay.
- Chỉ tính ván giống phân tích lối chơi (không debug, luyện tập, ải). Số liệu gộp theo tuần ở `flapRoast.weekly` (giữ 3 tuần, không bị giới hạn 200 ván của nhật ký); lần đầu cập nhật dựng lại tuần này + tuần trước từ nhật ký sẵn có (không biết lần phá kỷ lục cũ → tính 0).
- Code: `src/meta/weekly.ts` (thuần, có test), `src/share/weeklyCard.ts` (thẻ ảnh + văn bản).

## Sổ tay cà khịa (Phase 17, v1.1.0)
- **Sưu tầm câu thoại**: 161 câu chia 12 chương — 6 kiểu thua (gồm câu tham / câu bẫy), tình huống điểm, thách đấu, 3 bộ câu thoại thưởng (khóa đến khi mở bộ), và chương ✨ **Câu hiếm** mới (12 câu, 6% ở câu đầu ván, ưu tiên câu chưa có).
- **Luật chống cày**: chỉ câu ĐẦU TIÊN của mỗi ván được tính mới vào sổ; bấm 🎲 đổi câu, ván luyện tập, ván debug gian lận không tính.
- **Thưởng**: đủ 1 chương +30 xu (chương hiếm +100), đủ cả sổ +200 — mỗi mốc 1 lần.
- **Màn thua**: nhãn “📖 MỚI · n/161” cạnh nhãn câu (chạm để mở sổ), nút ♡ lưu câu yêu thích.
- **Sổ tay** (🎖️ → 📖 Sổ tay cà khịa): mục ♥ Yêu thích, từng chương có tiến độ + xu thưởng, câu chưa gặp chỉ hiện số lượng.
- Lần đầu cập nhật: các câu gần đây (10 câu chống lặp) được nhận sẵn vào sổ, không phát thưởng.
- Dữ liệu: `src/data/album.ts` (chương, câu hiếm, xu), `src/meta/album.ts` (`flapRoast.album`: id câu = hash FNV-1a của câu gốc). Sửa nội dung một câu → câu đó tính là câu mới.

## Tối ưu máy yếu (v1.0.1)
Gameplay và cảm giác chơi giữ nguyên; chỉ đổi cách vẽ / giới hạn tài nguyên.
- **Vòng lặp**: `PHYSICS.MAX_FRAME_DT` 0.1 → 0.05s (tối đa 6 bước vật lý / khung, máy yếu không bị dồn bước). Canvas giới hạn DPR 2 (`MAX_DPR` trong main.ts) — màn 3x bớt 2,25 lần số pixel; chỉ cấp phát lại canvas khi kích thước đổi thật.
- **Particle**: pool cố định 160 object tạo sẵn (trước: tạo object mới mỗi hạt, trần 300); đầy thì ghi đè hạt cũ nhất. Hạt xoay vẽ bằng `setTransform` tính sẵn thay cho save/restore từng hạt. Chữ nổi tối đa 10, chuỗi font cache theo cỡ.
- **Rung / chớp**: chớp tối đa 3 lớp, màu dựng sẵn + `globalAlpha` (không tạo chuỗi rgba mỗi khung); rung < 0.05px bỏ hẳn transform; vignette dùng 1 gradient cache. Biên độ / thời lượng không đổi (rung ≤ 9px, tắt hẳn sau ≤ 0,53s; chớp ≤ 0,45s).
- **Tự nhận máy yếu**: đang chơi mà ≥ 1/2 số khung > 25ms ở 2 đợt đo liên tiếp (90 khung/đợt) → rung bỏ góc xoay (vẫn lệch vị trí). Góc xoay làm cả cảnh lệch khỏi lưới pixel — bench: bỏ xoay 20 → 36 fps ở cảnh hiệu ứng dày, CPU chậm 6×. Dev: xem `perf` trong console.
- Đo: CPU throttle 6×, cảnh fx dày (chết + nổ + chớp mỗi 0,25s), màn 3x: 17,8 → 24,6 fps nhờ DPR 2; cấp phát JS 6,3 → 5,3 KB/khung, particle không còn cấp phát.

## Bản phát hành đầu tiên (v1.0.0)
Các bản 1.1–1.7.2 là bản phát triển nội bộ; số phiên bản cho người chơi bắt đầu lại từ **1.0.0** (chỉ để hiển thị — Service Worker cập nhật theo hash nội dung nên không ảnh hưởng máy đã cài).
- **Không còn công cụ debug trong bản phát hành**: `npm run build` loại bảng 🐞, phím tắt (1–4, G, K, F…) và mọi tham số `?debug=1`/`?god`/`?stage`… khỏi bundle. Cần test trên máy thật → `npm run build:debug` (ra `dist-debug/`, hiện `v1.0.0-debug`). `npm run deploy` từ chối nếu `dist/` có công cụ debug.
- **Dữ liệu an toàn**: mọi loader localStorage đã được kiểm tra với dữ liệu trống / sai kiểu / hỏng (`tests/storage-fuzz.test.ts`). Sửa 4 chỗ có thể làm game không mở được: lịch sử kỷ lục, hàng đợi gửi điểm, thách đấu cũ, gợi ý đã xem / câu thoại gần đây. Khôi phục sao lưu khi máy hết dung lượng → trả lại dữ liệu cũ thay vì ghi dở.
- Metadata: mô tả trang = mô tả manifest, thêm `twitter:title/description`, link dự phòng trên thẻ ảnh trỏ về GitHub Pages; SW bỏ qua `/api/` cả khi đặt ở subpath.

## Sửa lỗi máy thật (v1.7.2)
- **Khung hình bị khựng** (GC, kéo thanh thông báo, máy yếu): trước đây chạy bù tới 0.25s trong 1 khung → chim tụt / ống lao tới đột ngột. Nay chạy bù tối đa `PHYSICS.MAX_FRAME_DT` = 0.1s, khựng lâu hơn thì game chậm lại một nhịp.
- **iOS chưa có tiếng ở lần chạm đầu:** iOS chỉ mở âm thanh ở `touchend` / `click` (pointerdown sinh từ touchstart không đủ) → thêm listener mở khoá ở 2 sự kiện đó (tự gỡ khi âm thanh đã chạy), phát 1 mẫu im lặng khi tạo AudioContext, tiếng vỗ cánh đầu được lên lịch trong lúc `resume()` chưa xong thay vì bị bỏ.
- **Rè khi nhiều tiếng chồng nhau:** hiệu ứng + nhạc đi qua 1 bộ giới hạn (DynamicsCompressor) trước khi ra loa.
- **iOS vuốt quay lại trang (bfcache):** `pageshow` đặt lại đồng hồ vòng lặp và cho phép bật lại âm thanh.

## Rà soát kỹ thuật (v1.7.1)
Không đổi gameplay / luật / câu thoại / giao diện — chỉ dọn dẹp và gia cố:
- **Dữ liệu lưu trữ:** mọi hàm đọc `localStorage` kiểm tra kiểu qua `src/utils/validate.ts` (thống kê, Thử thách ngày, nhiệm vụ, hồ sơ, ví, ải, câu thoại). Mã sao lưu khôi phục được mọi khóa `flapRoast.*` nên dữ liệu sai kiểu không còn gây NaN / văng lỗi (vd. nhiệm vụ thiếu `prog`).
- **Xoá dữ liệu** xoá theo tiền tố `flapRoast.` (giữ tắt tiếng, gợi ý cài, sự kiện đã chào) — tính năng mới thêm khóa không phải nhớ cập nhật danh sách.
- **Dọn trạng thái:** tắt tiếng giữa ván → ngừng hẳn bộ lên lịch nhạc; đóng bảng clip → dừng video lặp; rời app khi đang quay clip → huỷ clip (không ghi khung đứng hình).
- **Hiệu năng:** lọc ống / vật phẩm / chớp màn hình tại chỗ (`src/utils/array.ts`) thay vì tạo mảng mới 120 lần/giây; gradient ống tạo 1 lần cho mỗi màu; gradient trời + màu đồi chỉ dựng lại khi màu đổi (màu chuyển stage nay chốt vào đích); replay chép vệt bay theo tham chiếu, dùng lại bảng màu nền. Đo trên Chrome (3000 bước mô phỏng): cấp phát phần mô phỏng ~9.5 MB → ~8.0 MB.

## Câu thoại thưởng & best hôm nay (v1.7.0)
- **Bộ câu thoại thưởng:** xong cả 3 nhiệm vụ trong 1 ngày = +1 ngày (chơi thêm trong cùng ngày không tính lại). Mở 🎙️ **Bình Luận Viên** ở 1 ngày, 📱 **Tin Nhắn Của Mẹ** ở 3 ngày, 📜 **Thi Sĩ Lục Bát** ở 7 ngày. Bộ đã mở xen vào câu cà khịa ở Game Over với xác suất 30% (nhãn riêng, vd. “🎙️ BÌNH LUẬN VIÊN”); ván vừa mở bộ mới thì câu đầu tiên lấy luôn từ bộ đó. Dùng chung cơ chế chống lặp 10 câu.
- Bảng 🎯 nhiệm vụ có mục **🎙️ Bộ câu thoại thưởng**: tiến độ `1/3`, câu mẫu, chạm để bật / tắt từng bộ. Lưu ở `flapRoast.voice` (có trong mã sao lưu).
- **Nút 📅** có nhãn nhỏ: “MỚI” nếu hôm nay chưa chơi Thử thách ngày, không thì là best hôm nay.
- Test nhanh: `?debug=1&day=2026-12-10` giả lập ngày; console `meta.fullDays(7)` mở cả 3 bộ, `meta.missions()` xem nhiệm vụ.

## Ải thử thách (Phase 16, v1.6.0)
Nút **🗺️** ở màn chờ (cạnh 🐢) mở danh sách **12 ải**:
- Mỗi ải có **chuỗi ống cố định** (seed riêng) — chơi lại là gặp đúng những ống đó, thuộc đường dần. Ải sau bắt đầu ở độ khó cao hơn (ải 3 vào thẳng ⚡ Tăng tốc, ải 5 vào 🧠 Bẫy tâm lý, ải 8 vào 🌀 Hỗn loạn, ải 11–12 ở tốc độ tối đa).
- **⭐ theo số ống vượt** (nhặt đồ không tính): 3 mốc mỗi ải, ví dụ ải 1 là 5 / 10 / 15 ống. HUD hiện `★★☆ còn 3 ống` dưới chip stage, đạt sao có chữ + rung.
- **1 sao mở ải tiếp theo.** Sao đạt lần đầu thưởng xu: 10 / 15 / 25 cho sao 1 / 2 / 3; đủ 36 sao thưởng thêm 150 xu (1 lần).
- Game Over của ải: ô phải hiện số sao ván này, ruy-băng “⭐ +N SAO” khi có sao mới, chip “🔓 Mở ải N”; nút giữa đổi thành **▶ Ải tiếp** (về màn chờ của ải sau) hoặc **🗺️ Chọn ải**; nút chính là “↻ CHƠI LẠI ẢI”.
- Ván ải vẫn tính XP, nhiệm vụ, xu, thống kê, nhưng **không** vào phân tích lối chơi, lịch sử kỷ lục hay bảng xếp hạng (bắt đầu ở độ khó khác nên không so được với ván thường). Link thách đấu không tạo từ ván ải.
- Lưu ở `flapRoast.campaign` (có trong mã sao lưu). Chip ải ở màn chờ: “Đổi ải” / “✕ Thoát” về chế độ thường; 📅 hoặc 🐢 cũng thoát ải.

## Rà soát trải nghiệm (v1.5.1)
- **Replay:** mở replay giờ focus vào nút ✕ Đóng — trước đây focus nằm ở 🎬 Lưu clip nên nhấn Space để bỏ qua lại vô tình bắt đầu quay clip.
- **Nút Back (Android / vuốt lùi)** đóng bảng đang mở thay vì thoát game; bảng mở từ bảng khác (Cài đặt → Sao lưu) chỉ cần 1 lần Back.
- **Điện thoại xoay ngang** (cao ≤ 500px, cảm ứng): lớp nhắc “Xoay dọc màn hình để chơi”, game tự tạm dừng — trước đây khung dọc co còn ~190px, các nút chồng lên nhau.
- **Vùng chạm ≥ 44px:** nút chọn tốc độ / stage / tab, nút mua trong cửa hàng, nút gợi ý trong phân tích (40→44px); “🎲 Đổi” nhiệm vụ, “Chỉnh / ✕ Tắt / ✕ Bỏ” trong chip được nới vùng chạm vô hình (không đổi bố cục).
- **Toast** không còn hiện đè điểm số trong lúc chơi (vd. lời chào sự kiện khi vừa mở game đã bấm chơi).
- **Máy cảm ứng:** ẩn dòng “Desktop: Click / Space · M” và phần phím tắt trên nút Chơi lại (“Chạm ra ngoài cũng được”) → màn chờ thoáng hơn, chip không còn sát chim.
- Pill màn chờ không bẻ dòng khi cấp / xu lớn (xu ≥ 100.000 hiện gọn “1,2 Tr”); chip luyện tập nằm cùng vị trí với chip Thử thách ngày / thách đấu; nút “Mua?” trong cửa hàng tự trở về giá sau 3 giây.

## Phân tích lối chơi (Phase 15, v1.5.0)
🎖️ Bộ sưu tập → **📊 Phân tích lối chơi** (mở khi đã có ≥ 5 ván được ghi):
- 4 ô số: số ván đã ghi, TB 20 ván gần nhất (▲/▼ so với 20 ván trước), trung vị · best, tổng thời gian bay.
- **💡 Gợi ý** (tối đa 3, kèm nút hành động): nguyên nhân thua chiếm ≥ 35% (bẫy / ống di động / rơi / đụng trần / tham / ống đứng yên), “bức tường” khi ≥ 50% ván gần đây dừng ở cùng 1 stage, đang lên / xuống tay (±15%), ván quá ngắn. Nút **🐢 Luyện stage N · 75%** bật thẳng chế độ luyện tập ở đúng stage; **📅** chuyển sang Thử thách ngày.
- Biểu đồ cột điểm 40 ván gần nhất + vạch Best; chạm / rê chuột lên cột để xem lúc chơi, điểm, nguyên nhân.
- Thanh ngang: thua vì đâu (6 kiểu), hay dừng ở stage nào. Bảng 10 ván gần nhất (cho trình đọc màn hình).
- Nhật ký `flapRoast.runlog` (~60 byte/ván, 200 ván, có trong mã sao lưu). Ván luyện tập / debug không ghi. Chỉ ghi từ bản 1.5.0 — dữ liệu cũ không có chi tiết từng ván.

## Sự kiện theo mùa (Phase 14, v1.4.0)
Tự bật theo **ngày trên máy người chơi**, không cần server:
| Sự kiện | Thời gian | Hiệu ứng | Đồ giới hạn (🛒 tab 🎁 Sự kiện) |
|---|---|---|---|
| 🎄 Giáng Sinh Ống Tre | 1–31/12 hằng năm | tuyết rơi, tuyết đọng trên nắp ống | vệt Bông Tuyết (300), skin Chim Ông Già Noel — mũ Noel (600) |
| 🧧 Tết Bay Lên | ~1 tuần quanh mùng 1 Tết (ghi sẵn 2027–2030) | cánh mai rơi, ruy băng vàng trên ống | vệt Cánh Mai (300), skin Thần Tài Lì Xì (600) |

- Trong sự kiện: **xu ×1.5** mỗi ván; chip sự kiện ở màn chờ (chạm → tab Sự kiện), thông báo 1 lần khi sự kiện bắt đầu.
- Đồ giới hạn chỉ **mua** được khi sự kiện đang diễn ra; mua rồi giữ mãi (hiện ở tab Vệt bay / Skin). Chưa mua mà hết hạn → ẩn khỏi cửa hàng, trong 🎖️ báo “hẹn mùa sau”.
- Trang trí chỉ là hình: tuyết nhô ≤3px trên nắp ống, ruy băng màu vàng (tránh đỏ để không lẫn với cảnh báo bẫy), không đổi hitbox. Tương phản cao → tắt hạt rơi; “Giảm chuyển động” → ít hạt hơn. Chip sự kiện tự ẩn khi đang có chip Thử thách ngày / thách đấu / luyện tập (để không che chim).
- Thêm sự kiện: thêm 1 mục vào `EVENTS` (`src/data/events.ts`) + (tuỳ chọn) đồ có `event: 'id'` trong `TRAILS` / `SKINS`. **Tết đổi ngày mỗi năm → nhớ thêm năm mới vào `windows`.**
- Debug: `?debug=1&event=xmas` / `tet` / `none`.

## Ví xu & cửa hàng (Phase 13, v1.3.0)
**🪙 Xu** — mỗi ván được tính: +1/ống, +2/vật phẩm, +5 lượt Thử thách ngày đầu tiên trong ngày, +20 lần đầu thắng 1 thách đấu, nhiệm vụ +10/20/40 (dễ/vừa/khó), xong cả 3 nhiệm vụ +30. Ván luyện tập / debug không có xu. Game Over hiện “+N🪙” cạnh XP; khi vừa đủ tiền mua món rẻ nhất chưa có → toast nhắc. Luật ở `COIN_RULES` (`src/data/shop.ts`).

**🛒 Cửa hàng** — pill 🪙 ở màn chờ (cạnh thanh cấp). Chỉ bán đồ trang trí, **không đổi hitbox / độ khó**:
- 6 vệt bay: Bong Bóng (150), Pixel (220), Thả Tim (320), Sao Lấp Lánh (450), Đuôi Lửa (650), Cầu Vồng (900). Vệt mua được luôn hiện (vệt mặc định chỉ hiện khi vừa vỗ cánh), dài gấp đôi.
- 3 skin: Dưa Hấu Giải Nhiệt (250), Ninja Ống Nước (500), Đại Gia Mạ Vàng (1200) — `unlock: { shop: giá }` trong `data/skins.ts`; trong 🎖️ chạm skin còn khoá sẽ mở thẳng tab Skin của cửa hàng.
- Mua: chạm giá → nút đổi “Mua? −N🪙” (3 giây) → chạm lần nữa để mua, tự dùng luôn. Thiếu xu → báo còn thiếu bao nhiêu.

Ví lưu ở `flapRoast.wallet` (đã nằm trong mã sao lưu; dữ liệu sửa tay sai kiểu bị bỏ qua). Console dev: `meta.coins(500)`.

## Replay pha thua & clip (Phase 12, v1.2.0)
**📼 Xem lại** — nút đầu tiên ở hàng dưới card Game Over (hoặc phím **R**). Game luôn ghi ~3.6 giây cuối (60 khung/giây, chỉ lúc đang chơi + lúc rơi), phát lại ở 0.6×, **0.25× quanh khoảnh khắc va chạm**, viền đỏ nét đứt quanh cái ống đã "xử" bạn, vòng đỏ + nhãn nguyên nhân tại điểm va chạm, thanh tiến độ có vạch đỏ đánh dấu lúc thua. Chạm / Space / Enter / Esc để đóng; tự đóng sau khi phát hết. Ván quá ngắn (< 0.5s) → nút mờ.

**🎬 Lưu clip** — trong lúc xem lại: phát lại từ đầu và quay thành video dọc 540×960 (≈7–8 giây, ~1 MB) có tên game, điểm, nguyên nhân, câu cà khịa và link game. Xong → bảng xem trước với **📤 Gửi clip** (Web Share có file) / **⬇️ Tải video**. Safari ra MP4, Chrome ra MP4 hoặc WebM tuỳ phiên bản. Trình duyệt không có MediaRecorder → nút tự ẩn. Đang quay thì chạm nhầm không huỷ, chỉ nút **✕ Huỷ**. Thông số ở `REPLAY` (`src/game/Replay.ts`) và `CLIP` (`src/share/clip.ts`).

## Luyện tập & trợ năng (Phase 11, v1.1.0)
**🐢 Luyện tập** — nút 🐢 cạnh thanh cấp ở màn hình chờ: chọn tốc độ game (60 / 75 / 90 / 100%) và stage bắt đầu (1–4, vào thẳng với điểm đầu stage đó). Thẻ xanh “LUYỆN TẬP” hiện ở màn chờ (Chỉnh / ✕ Tắt), HUD có 🐢. Ván luyện tập **không tính**: kỷ lục, thống kê, huy hiệu, XP, nhiệm vụ, lịch sử, bảng xếp hạng đều không đổi; Game Over ghi “🐢 luyện tập: không tính”. Chỉ dùng được ở chế độ thường — chuyển sang Thử thách ngày / thách đấu tự tắt. Lưu ở `flapRoast.practice`.

**♿ Tương phản cao** — ⚙️ Cài đặt → “Tương phản cao”: nền giảm màu, viền ống/vật phẩm đen dày, ống di chuyển có mũi tên ⇕, đoạn ống sắp đóng (bẫy) có sọc chéo — phân biệt bẫy bằng hình chứ không chỉ bằng màu (hỗ trợ mù màu).

**Trình đọc màn hình** — vùng `#sr-live` (aria-live) đọc: lên stage, vượt điểm thách đấu, tạm dừng / tiếp tục, kết quả ván (nguyên nhân + điểm + câu cà khịa).

## Phát hành (Phase 10)
**Test tự động** — `npm test` chạy 65 test logic + 5 test máy chủ (≈1 giây), `npm run build` tự chạy test trước, lỗi là dừng:
| File | Kiểm tra |
|---|---|
| `tests/spawner.test.ts` | cùng seed → cùng chuỗi ống; 300 thế giới × 60 ống: khe luôn ≥ mức tối thiểu, vật phẩm luôn với tới được |
| `tests/missions.test.ts` | 3 nhiệm vụ/ngày đúng độ khó, cộng dồn vs ván tốt nhất, XP nhận 1 lần, đổi 1 lần/ngày, qua ngày mới |
| `tests/challenge.test.ts` | link thách đấu mã hoá ↔ đọc lại, chặn link độc hại, thắng/hoà/thua, chữ chia sẻ |
| `tests/levels.test.ts` | đường cong cấp, XP mỗi ván, mốc danh hiệu 0/5/12/20/35 |
| `tests/insights.test.ts` | nhật ký giữ 200 ván + bỏ dòng hỏng, số liệu cơ bản, lời khuyên theo nguyên nhân / bức tường / xu hướng, không lặp nút |
| `tests/events.test.ts` | ngày bắt đầu/kết thúc, số ngày còn lại, khoảng vắt qua năm mới, Tết theo năm, đồ giới hạn trỏ đúng sự kiện, xu ×1.5 |
| `tests/wallet.test.ts` | xu mỗi ván, mua / trùng / thiếu xu / id lạ, chỉ dùng vệt đã mua, chặn dữ liệu sửa tay, skin cửa hàng |
| `tests/replay.test.ts` | lấy mẫu 60 Hz, bộ đệm vòng giữ đúng vạch va chạm, tốc độ chậm/siêu chậm, thời lượng phát |
| `tests/campaign.test.ts` | 12 ải hợp lệ (seed/id không trùng, mốc sao tăng, độ khó trong thang), sao theo số ống, mở khóa tuần tự, xu chỉ cho sao mới, thưởng trọn bộ 1 lần, dữ liệu sửa tay |
| `tests/daily.test.ts` | dateKey đúng định dạng, PRNG theo seed ngày lặp lại được / khác ngày thì khác, nhiệm vụ đổi đúng lúc sang ngày |
| `tests/voice.test.ts` | bộ câu thoại: mở theo số ngày, cùng ngày chỉ tính 1 lần, bật/tắt, dữ liệu hỏng, câu thay đủ placeholder + không lặp |
| `tests/robustness.test.ts` | dữ liệu hỏng / sai kiểu (thống kê, ngày, nhiệm vụ thiếu tiến độ, hồ sơ, ví) không gây NaN / lỗi; xoá dữ liệu theo tiền tố; lọc mảng tại chỗ |
| `tests/feedback.test.ts` | tóm tắt loại máy không lộ user-agent; góp ý không kèm số liệu chỉ 3 dòng, cắt 500 ký tự; số liệu kèm theo xếp đúng thứ tự |
| `tests/greed.test.ts` | đường bay an toàn nội suy đúng; xu trên đường bay tự nhiên không tính đi vòng; chết gần xu mà không lệch về phía nó không tính "lao theo đồ" |
| `tests/album.test.ts` | id câu không trùng, ghi câu mới/cũ, thưởng chương & cả sổ đúng 1 lần, yêu thích, câu hiếm ưu tiên câu chưa có, nhận câu gần đây lần đầu, lọc dữ liệu hỏng |
| `tests/particles.test.ts` | pool particle không vượt trần, tái sử dụng object, chữ nổi tối đa 10 |
| `tests/storage-fuzz.test.ts` | lần đầu mở (trống) + 11 kiểu dữ liệu rác ở MỌI khóa `flapRoast.*` → không loader nào ném lỗi; thách đấu / lịch sử cũ được điền giá trị an toàn |
| `tests/meta.test.ts` | thống kê, câu cà khịa không lặp 10 câu, chuỗi Thử thách ngày, sao lưu ↔ khôi phục |
Test chạy thẳng mã nguồn `src/` (Node tự bỏ kiểu TS; `tests/ts-hooks.mjs` thêm đuôi `.ts`, `tests/setup.mjs` giả localStorage). Vì vậy trong `src/` **không dùng** parameter property / enum / namespace ở các module logic.

**💾 Sao lưu / khôi phục** — ⚙️ Cài đặt → “Sao lưu / khôi phục dữ liệu”: mã `FR1.…` (copy hoặc tải file .json) chứa kỷ lục, cấp, skin, huy hiệu, chuỗi ngày, nhiệm vụ, tên & mã người chơi. Dán mã / chọn file ở máy khác → xem trước “Best · Lv · số ván” → chạm 2 lần để ghi đè. Không sao lưu: bóng ma, điểm đang chờ gửi, tắt tiếng. Lý do: Safari iOS có thể xoá dữ liệu web sau ~7 ngày không mở (trừ khi đã “Thêm vào MH chính”).

**Ảnh xem trước link** — thẻ Open Graph trong `index.html` + `public/og-image.png` (1200×630). Facebook/Zalo cần URL tuyệt đối: build với `VITE_SITE_URL=https://ten-mien-cua-ban npm run build` (hoặc đặt `GAME_URL` trong `src/config/share.ts`); thiếu thì build in cảnh báo. Kiểm tra sau khi deploy: https://developers.facebook.com/tools/debug/

**Checklist phát hành**
1. Đặt `GAME_URL` trong `src/config/share.ts` (link chia sẻ + link thách đấu).
2. (Tuỳ chọn) deploy bảng xếp hạng (Phase 7) và đặt `URL` trong `src/config/leaderboard.ts`.
3. `npm run build` → đưa thư mục `dist/` lên hosting tĩnh có HTTPS (Cloudflare Pages, Netlify, GitHub Pages, Vercel…). Không cần cấu hình gì thêm: `base: './'`, SW tự đổi phiên bản.
4. Trên điện thoại thật: Thêm vào MH chính (iOS Safari + Android Chrome), chơi offline, thử link thách đấu qua Zalo/Messenger, sao lưu → khôi phục sang máy khác.

## Thách đấu bạn bè & nhạc nền (Phase 9)
**Thách đấu qua link** — nút **⚔️ Thách bạn** ở Game Over chia sẻ kết quả kèm link `…/?vs=<seed>.<p|s>.<điểm>.<skin>&n=<tên>`.
- Mỗi ván giờ đều có *seed*; người mở link chơi **cùng chuỗi ống** (loại ống, biến thể bẫy, vị trí vật phẩm). Link từ Thử thách ngày (`p`) còn giữ cả độ khó theo số ống → thế giới giống hệt; link từ ván thường (`s`) thì độ khó vẫn theo điểm như bình thường.
- Mở link → vào chế độ ⚔️, màn chờ hiện “<tên> thách vượt N”, HUD hiện “⚔️ còn X”; vượt điểm → “VƯỢT MẶT <tên>!”. Game Over: ô phải là điểm người thách, ruy-băng “⚔️ THẮNG!”, câu cà khịa riêng (thắng / thua sát nút / thua xa), thua thì nút thành **PHỤC THÙ**. Chia sẻ lại → link mới với điểm của mình (cùng seed).
- “✕ Bỏ” để về chế độ thường; nút 📅 chuyển sang Thử thách ngày. Lưu `flapRoast.challenge` (lượt, best, đã thắng).
- Ván thách đấu vẫn tính thống kê / XP / nhiệm vụ nhưng **không** gửi bảng xếp hạng và không vào “Kỷ lục của tôi” (link có thể bị sửa tay).
- Test trên máy: link dùng địa chỉ hiện tại nếu chưa đặt `GAME_URL` → mở link đó ở tab ẩn danh / máy khác cùng mạng.

**Nhạc nền** — chiptune tự sinh (không file âm thanh): vòng Am–F–C–G, mỗi stage nhanh hơn và thêm lớp (bass → arpeggio → trống → giai điệu), đổi đúng đầu ô nhịp. Chỉ phát khi đang chơi; tạm dừng / thua / rời tab thì tắt dần. Chỉnh ở ⚙️ Cài đặt → 🎵 Nhạc nền (0 = tắt); nút tắt tiếng tắt cả nhạc. Khi bật nhạc, tiếng “beat” cũ của stage sau được thay bằng trống của nhạc.

## Nhiệm vụ hằng ngày & cấp độ (Phase 8)
- **3 nhiệm vụ mỗi ngày** — 1 Dễ (+40 XP), 1 Vừa (+80), 1 Khó (+150), chọn theo seed ngày nên mọi người cùng bộ. Xong cả 3: +100 XP. Được **đổi 1 nhiệm vụ chưa xong** mỗi ngày (🎲). Đổi bộ lúc nửa đêm (giờ máy).
- Nhiệm vụ kiểu *cộng dồn* (tổng ống, số lần đụng trần, số ngôi sao…) hoặc *trong 1 ván* (đạt 12 điểm, combo x3, 10 điểm không nhặt món nào…). Tính cho cả chế độ thường lẫn Thử thách ngày.
- **XP mỗi ván** = 2 + số ống + số vật phẩm (+3 nếu Thử thách ngày). Cấp L→L+1 cần 40 + 20×(L−1) XP (cấp 10 ≈ 1080 XP).
- **Phần thưởng**: skin mới ở cấp 3 (Cú Đêm Cày Rank), 6 (DJ Vỗ Cánh — tai nghe), 10 (Phượng Hoàng Lửa — mào lửa). Thêm skin theo cấp: `unlock: { level: N }` trong `data/skins.ts`.
- Giao diện: viên “Lv · thanh XP · 🎯 n/3” ở màn chờ; dòng XP chạy từ mức cũ lên mức mới ở Game Over (+ chip “⬆️ Lên cấp”, “🎯 Nhiệm vụ Vừa ✓”). Chạm vào → bảng 🎯 Nhiệm vụ.
- Lưu: `flapRoast.missions`, `flapRoast.progress`. Ván debug gian lận không tính XP / nhiệm vụ.

## Bảng xếp hạng (Phase 7)
Nút 🏆 (màn chờ / Game Over) mở bảng 3 tab: **Hôm nay** (Thử thách ngày — mọi người cùng bộ đề), **Mọi lúc** (chế độ thường), **Của tôi** (kỷ lục trên máy, luôn có kể cả khi không có mạng / chưa cấu hình máy chủ).

- Mở game lần đầu → tự tạo mã người chơi (UUID) + tên ngẫu nhiên kiểu `Sẻ#1234`; đổi tên ở cuối bảng 🏆 (2–16 ký tự).
- Thua với điểm **bằng/vượt best trên máy** của bảng đó → tự gửi; Game Over hiện chip `🌐 Hạng 7/120` cạnh nguyên nhân thua.
- Mất mạng → chip `📡 Chờ mạng`, điểm vào hàng đợi (`flapRoast.lbOutbox`, mỗi bảng giữ 1 điểm cao nhất) và tự gửi khi có mạng lại / mở lại game / quay lại tab.
- Ván debug (`god`, `score=`, nhảy stage) không được gửi.
- Chưa cấu hình URL → chỉ còn tab “Của tôi”, không gọi mạng.

**Chạy thử trên máy**
```bash
npm run lb:dev                                   # terminal 1 → http://localhost:8787, lưu server/.lb-data.sqlite
VITE_LB_URL=http://localhost:8787 npm run dev    # terminal 2 (PowerShell: $env:VITE_LB_URL="http://localhost:8787"; npm run dev)
```
Test trên điện thoại cùng Wi-Fi: dùng IP LAN, ví dụ `VITE_LB_URL=http://192.168.1.10:8787`.

**Máy chủ online — triển khai Cloudflare Worker + D1**
```bash
cd server
npx wrangler login                                        # mở trình duyệt, bấm Allow
npx wrangler d1 create flap-roast                         # chép database_id vào wrangler.toml
npx wrangler d1 execute flap-roast --remote --file schema.sql
npx wrangler deploy                                       # → https://flap-roast-lb.<tài-khoản>.workers.dev
npx wrangler secret put ADMIN_KEY                         # mã dài, ngẫu nhiên; KHÔNG ghi vào repo
```
Rồi đặt URL vào `src/config/leaderboard.ts` (`URL`) và build lại. Xem số liệu: `<URL>/admin`.

**API** (JSON, CORS mở): `GET /api/health` · `GET /api/leaderboard?board=all|daily:YYYY-MM-DD&limit=20&player=<id>` · `POST /api/scores {player,name,score,pipes,durationMs,board,skin,v}` · `POST /api/name {player,name}` · `POST /api/stats` · `POST /api/feedback` · `/admin` (xem `server/metrics.mjs`). Dữ liệu: `server/schema.sql`.

**Chống gian lận — giới hạn thật sự:** game chạy trên máy người chơi nên **không thể chống gian lận tuyệt đối**. Máy chủ chỉ chặn: điểm vượt số ống tối đa theo thời gian chơi, điểm > 7×số ống hoặc < số ống, ngày Thử thách lệch quá ±2 ngày, gửi < 3 giây/lần mỗi người, tên xấu / sai định dạng. Mã người chơi nằm ở localStorage nên có thể bị giả. Tên xấu / điểm gian lận lọt qua → xoá ở trang `/admin`.

## Debug / test nhanh
Luôn bật khi `npm run dev`. Bản phát hành (`npm run build`) **không** có debug; cần test bản build trên điện thoại thì dùng `npm run build:debug` (thư mục `dist-debug/`) rồi thêm `?debug=1`. Ván debug (nhảy stage, god) **không** ghi thống kê/huy hiệu, trừ khi thêm `?count=1`.

| Query | Ví dụ |
|---|---|
| `stage=1..4` hoặc id | `?stage=3` |
| `score=N` | `?score=19` (chạm stage 4 ngay ống đầu) |
| `force=<kind>` | `?force=decoy_bait` |
| `variant=squeeze\|jaw\|shift` | `?variant=jaw` (tự bật force fakeout) |
| `pickups=1` · `god=1` · `slow=0.4` · `seed=42` · `panel=1` | |
| `die=<kiểu thua>` | `?die=greedy_fail` (K/💀 luôn chết kiểu này) |
| `share=copy` | ép bỏ qua `navigator.share` để test fallback clipboard |
| `count=1` | ván debug vẫn lưu thống kê (test mở khóa danh hiệu cao) |
| `rm=1` | giả lập prefers-reduced-motion (phím `R`) |
| `install=1` | ép hiện banner cài đặt ở màn chờ |
| `day=YYYY-MM-DD` | giả lập “hôm nay” (test chuỗi ngày Thử thách) |
| `hints=1` | hiện lại các gợi ý lần đầu |

| Phím | | Phím | |
|---|---|---|---|
| `1`–`4` | nhảy stage | `G` | bất tử (hiện tên lỗi thay vì chết) |
| `F` | đổi loại ống ép | `H` | hitbox + tầm nhặt đồ |
| `V` | đổi biến thể fakeout | `T` | slow-mo 0.4× |
| `C` | ép mọi ống có vật phẩm | `I` | bảng thông số |
| `K` | chết ngay, xoay vòng 6 kiểu thua | `` ` `` | bảng 🐞 |

Trên mobile, nút 🐞 (dưới nút âm thanh) mở bảng có đủ các chức năng trên. Console (dev): `music.playing`, `meta.stats()`, `meta.recent()`, `meta.missions()`, `meta.xp(500)` (cộng XP để test lên cấp), `meta.reset()`, `game.debugKill('hit_trap')`. Bảng 🎖️ có nút xoá dữ liệu khi bật debug.

## Lộ trình
- **Phase 1 ✓** vòng chơi lõi, PWA, âm thanh, roast cơ bản.
- **Phase 2 ✓** hệ thống chướng ngại & bẫy, stage, vật phẩm rủi ro, ghi nhận nguyên nhân thua, công cụ debug.
- **Phase 3 ✓** câu thoại theo 6 kiểu thua + chống lặp, danh hiệu & huy hiệu, thống kê, chia sẻ văn bản / thẻ ảnh.
- **Phase 4 ✓** PWA (manifest, icon, SW có version), tối ưu cảm ứng iOS/Android, safe-area, auto-pause, rung/chớp/chuyển cảnh, responsive.
- **Phase 5 ✓** skin chim, Thử thách ngày (seed theo ngày + chuỗi), gợi ý lần đầu.
- **Phase 6 ✓** Thử thách ngày công bằng (độ khó theo số ống), bóng ma, cài đặt, rung cảm ứng.
- **Phase 7 ✓** bảng xếp hạng online (Hôm nay / Mọi lúc / Của tôi), biệt danh, hàng đợi offline, máy chủ Node + Cloudflare Worker dùng chung lõi.
- **Phase 8 ✓** nhiệm vụ hằng ngày (3 mức + đổi 1 lần/ngày), cấp độ & XP, 3 skin mở theo cấp.
- **Phase 9 ✓** thách đấu bạn bè qua link (cùng chuỗi ống, phục thù, gửi lại), nhạc nền tự sinh theo stage.
- **Phase 10 ✓ (v1.0.0)** test tự động (29 test, chặn build khi lỗi), sao lưu / khôi phục dữ liệu, ảnh xem trước link (Open Graph), sửa vật phẩm đôi khi đặt ở chỗ không với tới.
- **Phase 11 ✓ (v1.1.0)** chế độ luyện tập (chậm lại + chọn stage, không tính điểm), tương phản cao cho người mù màu, thông báo cho trình đọc màn hình.
- **Phase 12 ✓ (v1.2.0)** replay pha thua quay chậm (đánh dấu ống gây thua), quay clip dọc có chú thích để gửi bạn bè.
- **Phase 13 ✓ (v1.3.0)** ví xu kiếm từ ván chơi + nhiệm vụ, cửa hàng trang trí (6 vệt bay, 3 skin), mua 2 chạm.
- **Phase 14 ✓ (v1.4.0)** sự kiện theo mùa (Giáng Sinh, Tết): thời tiết, trang trí ống, xu ×1.5, đồ giới hạn.
- **Phase 15 ✓ (v1.5.0)** phân tích lối chơi: nhật ký ván, biểu đồ điểm, thua vì đâu / dừng ở stage nào, gợi ý kèm nút luyện đúng chỗ.
- **Phase 16 ✓ (v1.6.0)** ải thử thách: 12 màn chuỗi ống cố định, 3 sao theo số ống, mở khóa tuần tự, xu thưởng sao mới, nút “Ải tiếp”.
- **Phase 17 ✓ (v1.1.0)** Sổ tay cà khịa: sưu tầm 161 câu theo chương, câu hiếm, câu yêu thích, xu thưởng đủ chương.
- **Phase 20 ✓ (v1.5.0)** Sổ đối thủ: lưu mọi thách đấu đã nhận, thắng/thua từng người, đấu lại giữ tiến độ.
- **Phase 19 ✓ (v1.4.0)** Lời thách tự viết: kèm câu cà khịa riêng trong link thách đấu, bạn bè thấy khi mở link và khi thua.
- **Phase 18 ✓ (v1.3.0)** Bản tin tuần: tổng kết 7 ngày, danh hiệu tuần, so với tuần trước, thẻ ảnh để khoe, tự hiện 1 lần mỗi tuần.
- **v1.2.0** nút 💬 Góp ý trong Cài đặt: copy nội dung + số liệu chơi (không gửi đi đâu).
- **v1.1.2** ống di động có thanh hành trình + mũi tên hướng (chỉ hình vẽ).
- **v1.1.1** nhãn “Chết vì tham” theo ý định (lệch khỏi đường bay để lấy đồ), đo bằng bot mô phỏng.
- **v1.7.2** sửa lỗi máy thật: kẹp khung hình khựng 0.1s, mở âm thanh iOS ở touchend/click, bộ giới hạn chống rè, khôi phục bfcache.
- **v1.7.1** rà soát kỹ thuật: kiểm tra kiểu dữ liệu lưu trữ, xoá dữ liệu theo tiền tố, dọn nhạc / clip, giảm cấp phát mỗi khung hình.
- **v1.7.0** câu thoại thưởng theo ngày xong nhiệm vụ (3 bộ), best hôm nay trên nút 📅, test seed ngày.
- **v1.5.1** rà soát trải nghiệm: Space khi xem replay, nút Back, xoay ngang, vùng chạm 44px, toast khi chơi, màn chờ trên điện thoại.
- **Tiếp theo** đặt link production (`config/share.ts`) + URL bảng xếp hạng thật.
