import type { FakeoutVariant } from '../config/balance';
import type { DeathContext, GreedTag } from '../game/death';

/**
 * KHO CÂU THOẠI LÚC THUA — chỉ là dữ liệu, sửa/thêm thoải mái, không đụng logic.
 *
 * Quy ước:
 *  - Mỗi câu nên ≤ ~75 ký tự để đọc kịp trên màn hình dọc.
 *  - `excuse` = người chơi tự bào chữa (giọng "mình").
 *  - `roast`  = game cà khịa người chơi (giọng "bạn"), nhẹ nhàng, không xúc phạm.
 *  - Placeholder: {score} {best} {gap} (điểm còn thiếu tới Best) {pickups} {combo} {rank}
 *  - Mỗi ngữ cảnh nên có ≥ 12 câu (excuse + roast) để cơ chế chống lặp 10 câu gần nhất luôn còn câu mới.
 */
export interface LinePool {
  excuse: readonly string[];
  roast: readonly string[];
}

export const LINES: Record<DeathContext, LinePool> = {
  hit_static: {
    excuse: [
      'Mình chỉ đang kiểm tra độ cứng của ống. Kết quả: rất cứng.',
      'Cái ống đó mọc ra lúc mình chớp mắt.',
      'Mình tưởng ống làm bằng mây.',
      'Mình đang thử nghiệm vật lý va chạm. Vì khoa học!',
      'Ống đứng yên quá, mình tưởng là hình nền.',
      'Mình định chào hỏi cái ống thôi, ai ngờ nó không né.',
    ],
    roast: [
      'Cái ống đứng yên từ đầu game. Đứng. Yên.',
      'Hitbox đã nhỏ hơn 25% rồi đó. Vẫn trúng. Ấn tượng.',
      'Bạn và cái ống: một cái ôm không ai mong đợi.',
      'Ống không di chuyển. Ống không lừa. Ống chỉ… ở đó.',
      'Bạn đâm ống như thể nó nợ tiền bạn.',
      'Đề bài dễ nhất game, và bạn chọn đáp án sai.',
      'Ống tĩnh 1 — Bạn 0. Trận này không có VAR.',
    ],
  },
  hit_moving: {
    excuse: [
      'Nó di chuyển! Ống thì phải đứng yên chứ, ai dạy nó vậy?',
      'Mình canh đúng nhịp. Là ống lệch nhịp với mình.',
      'Mình đang bắt nhịp bài khác trong đầu, không phải nhịp này.',
      'Ống nhảy lên đúng lúc mình nhảy xuống. Định mệnh.',
      'Mình tính đúng rồi, chỉ là ống tính đúng hơn.',
    ],
    roast: [
      'Ống lên xuống đều như nhịp thở. Bạn thì không.',
      'Nó báo trước bằng cả một quỹ đạo hình sin mà…',
      'Canh thời gian kiểu này thì trễ hẹn là cái chắc.',
      'Bạn lệch nhịp như hát karaoke sau 2 lon.',
      'Ống nhún nhảy theo nhạc. Bạn nhún nhảy theo cảm tính.',
      'Timing của bạn giống xe buýt: đến lúc không ai cần.',
      'Ống đi lên, bạn đi lên. Ống đi xuống, bạn… vẫn đi lên.',
    ],
  },
  hit_trap: {
    excuse: [
      'Ống gian lận! Ống tử tế ai lại tự đổi khe?',
      'Nó nhấp nháy, mình tưởng nó đang vẫy tay chào.',
      'Mình thấy cảnh báo rồi, chỉ là mình tin vào tình người.',
      'Khe hở đó hứa hẹn với mình rồi lật kèo. Đau.',
      'Mình bị thao túng tâm lý. Có nhân chứng hẳn hoi.',
    ],
    roast: [
      'Nó đã nhấp nháy cảnh báo rồi mà… tín hiệu rõ thế còn gì!',
      'Bị ống lừa. Đau hơn bị người yêu cũ lừa.',
      'Ống bẫy: 1 — Niềm tin của bạn: 0.',
      'Đèn đỏ nhấp nháy nghĩa là "dừng lại", không phải "lao vào".',
      'Bẫy tâm lý hoạt động hoàn hảo. Cảm ơn bạn đã hợp tác.',
      'Bạn tin khe hở như tin lời hứa "mai mình trả".',
      'Có vạch đứt nét chỉ đường rồi đó. Bạn chọn đi đường riêng.',
    ],
  },
  fell_bottom: {
    excuse: [
      'Mình chỉ muốn đáp xuống nghỉ chân một chút thôi.',
      'Con chim nhớ đất mẹ, mình không nỡ cản.',
      'Mình đang suy nghĩ chiến thuật, quên mất phải bay.',
      'Ngón tay mình đang đi họp. Nó sẽ quay lại sau.',
      'Mình kiểm tra trọng lực còn hoạt động không. Còn.',
    ],
    roast: [
      'Trọng lực: 1 — Bạn: 0.',
      'Bạn chọn mặt đất. Mặt đất cũng chọn bạn.',
      'Nhấn nút đi chứ! Chim chứ có phải gà luộc đâu.',
      'Quên đập cánh là lỗi phổ biến của… cục đá.',
      'Bạn mải suy nghĩ về cuộc đời. Cuộc đời thì rơi tự do.',
      'Newton nhìn bạn và gật gù: "Đúng như tôi tính."',
      'Con chim tự hỏi: "Ủa, chủ mình đi đâu rồi?"',
    ],
  },
  hit_ceiling: {
    excuse: [
      'Mình muốn xem trên trời có gì. Có trần nhà.',
      'Bay cao là ước mơ. Trần nhà là thực tế.',
      'Mình bay lên trời tìm chân lý. Chân lý là: có trần.',
      'Bàn phím nhạy quá. Hoặc mình mạnh tay quá. Chắc bàn phím.',
      'Mình hào hứng hơi quá. Lỗi tại nhạc nền.',
    ],
    roast: [
      'Bay cao quá rồi đó Icarus.',
      'Tap ít thôi, đây là chim chứ không phải tên lửa.',
      'Bạn spam nút như đang săn sale 12.12.',
      'Trần nhà không có điểm thưởng đâu, đừng tìm nữa.',
      'Bạn có biết là không cần bấm 8 lần một giây không?',
      'Tham vọng cao. Kiểm soát thấp. Kết quả: đụng trần.',
      'Con chim xin được đập cánh nhẹ nhàng hơn, cảm ơn.',
    ],
  },
  greedy_fail: {
    excuse: [
      'Mình không tham, mình chỉ… sưu tầm.',
      'Đồng xu đó gọi tên mình. Thật đấy.',
      'Ăn xong rồi mới chết, vậy là lời rồi.',
      'Ít ra mình chết lúc túi đầy.',
      'Mình đang đầu tư dài hạn, chỉ là hơi lỗ ngắn hạn.',
    ],
    roast: [
      'Tham thì thâm. Ông bà dặn rồi mà.',
      'Bạn lao theo vật phẩm như thấy sale 50%.',
      'Vật phẩm vẫn ở đó. Bạn thì không.',
      '+{pickups} vật phẩm, −1 mạng. Kinh tế học kiểu gì vậy?',
      'Đồng xu đặt ở chỗ nguy hiểm là có lý do đó bạn ơi.',
      'Rủi ro cao, lợi nhuận cao, và… bạn đã chọn phần rủi ro.',
      'Ví đầy, mạng hết. Một nước đi rất "đầu tư coin".',
    ],
  },
};

/** Câu thêm theo chi tiết của greedy_fail (trộn thêm vào pool khi trùng tag). */
export const GREED_LINES: Record<GreedTag, LinePool> = {
  took_bait: {
    excuse: ['Đồng xu lấp lánh quá, mình không cưỡng lại được.'],
    roast: ['Cắn câu ngọt xớt. Mồi nhử ghi điểm, bạn thì không.', 'Đồng xu đó là mồi. Và bạn là cá.'],
  },
  after_grab: {
    excuse: ['Mình chỉ ghé nhặt đồ một tí, ống chen ngang.'],
    roast: ['Ăn xu xong ăn luôn cái ống. Combo hơi lạ.', 'Nhặt được đồ rồi thì nhớ bay tiếp chứ!'],
  },
  chasing: {
    excuse: ['Mình đang trên đường đi nhặt đồ thì ống chen ngang.'],
    roast: ['Mắt dán vào đồng xu, cánh dán vào cái ống.', 'Bạn đuổi theo vật phẩm như đuổi theo deadline.'],
  },
  lost_streak: {
    excuse: ['Mất combo làm mình sốc tâm lý. Hoàn toàn hợp lý.'],
    roast: ['Đứt combo xong là đứt luôn. Tâm lý yếu quá bạn ơi.', 'Combo x{combo} bay màu, kéo theo luôn con chim.'],
  },
};

/** Câu riêng cho từng loại bẫy (trộn vào hit_trap). */
export const TRAP_LINES: Partial<Record<FakeoutVariant | 'decoy_bait', readonly string[]>> = {
  squeeze: ['Khe hở bóp lại như ví cuối tháng. Bạn không lọt.'],
  jaw: ['Một mép ống đớp như cá sấu. Bạn là bữa trưa.'],
  shift: ['Khe hở dọn nhà đi chỗ khác. Bạn vẫn ở địa chỉ cũ.'],
  decoy_bait: ['Mồi ở giữa, đường thật ở mép. Bạn chọn ở giữa. Dĩ nhiên.'],
};

/** Câu theo tình huống điểm số (ưu tiên/trộn tùy điều kiện). */
export const SITUATION_LINES = {
  newBest: [
    'KỶ LỤC MỚI {score}! Tối nay được phép tự hào 5 phút.',
    'Best mới! Nhưng cái ống cuối cùng vẫn đang cười bạn đấy.',
    'Kỷ lục {score}! Chụp màn hình lại đi, hiếm lắm đó.',
    'Phá kỷ lục rồi! Danh hiệu {rank} xin chào.',
  ],
  zero: [
    '0 điểm. Ném một hòn đá lên còn bay xa hơn.',
    'Bạn vừa phát minh ra môn "rơi tự do có điều khiển".',
    'Không điểm nào. Kỷ lục về sự nhất quán.',
  ],
  nearBest: [
    'Còn {gap} điểm nữa là chạm Best. Vậy mà bạn chọn dừng lại.',
    'Best {best}. Bạn {score}. Toán học không biết nói dối.',
  ],
  high: [
    '{score} điểm! Ống nước bắt đầu thấy sợ bạn rồi đó.',
    'Bạn chơi hay tới mức thua cũng có phong cách.',
  ],
} as const;

/** Nhãn hiển thị trên Game Over. */
export const LINE_TAG = {
  excuse: '🛡️ LÝ DO CHÍNH ĐÁNG',
  roast: '🔥 CÀ KHỊA',
} as const;

/**
 * Phase 9 — câu cà khịa cho Thách đấu bạn bè. {name} = người thách, {gap} = chênh lệch điểm, {target} = điểm cần vượt.
 *  - win: thắng · close: thua sát nút (≤ 2đ) · lose: thua xa
 */
export const CHALLENGE_LINES: Record<'win' | 'close' | 'lose', readonly string[]> = {
  win: [
    'Vượt mặt {name} {gap} điểm. Gửi lại link cho {name} khóc chơi.',
    '{name} đặt {target} điểm, bạn đặt luôn dấu chấm hết.',
    'Thắng {name} rồi! Giờ là lúc gửi lại thách đấu, đừng khiêm tốn.',
    'Cùng một chuỗi ống, khác nhau ở tay. Tay bạn thắng.',
    '{name} sẽ cần một lời giải thích. Bạn thì không.',
  ],
  close: [
    'Thua {name} đúng {gap} điểm. Gần tới mức đau.',
    'Chỉ thiếu {gap} điểm — ống cuối chắc đã được {name} mua chuộc.',
    'Sát nút! Bấm Phục thù trước khi {name} kịp khoe.',
    'Cách {name} {gap} điểm. Lần sau vỗ cánh có tâm hơn chút.',
  ],
  lose: [
    '{name} đạt {target}, bạn còn thiếu {gap}. Khoảng cách này hơi xa để gọi là "suýt".',
    'Cùng chuỗi ống với {name} mà kết quả khác xa. Ống không có lỗi.',
    '{name} chưa cần nhìn lại phía sau đâu.',
    'Thua {name} {gap} điểm. Đề nghị luyện thêm rồi hẵng phục thù.',
    'Thách đấu này {name} thắng áp đảo. Nhưng phục thù là miễn phí.',
  ],
};
