/**
 * BỘ CÂU THOẠI THƯỞNG — mở bằng số ngày làm xong cả 3 nhiệm vụ hằng ngày.
 * Chỉ là dữ liệu, sửa/thêm thoải mái. Câu dùng được cho MỌI kiểu thua (không theo ngữ cảnh).
 * Placeholder giống kho câu chính: {score} {best} {pickups} {combo} {rank} {gap}
 * Mỗi bộ nên có ≥ 10 câu để cơ chế chống lặp 10 câu gần nhất còn câu mới.
 */
export interface VoicePack {
  id: string;
  name: string;
  icon: string;
  /** nhãn hiện trên câu thoại ở Game Over */
  tag: string;
  /** số ngày xong cả 3 nhiệm vụ để mở */
  need: number;
  lines: readonly string[];
}

export const VOICE_PACKS: readonly VoicePack[] = [
  {
    id: 'mc',
    name: 'Bình Luận Viên',
    icon: '🎙️',
    tag: '🎙️ BÌNH LUẬN VIÊN',
    need: 1,
    lines: [
      'VÀ ĐÓ LÀ MỘT PHA XỬ LÝ… KHÔNG AI HIỂU NỔI! {score} điểm, thưa quý vị!',
      'Chú chim lao lên, lao lên nữa… và thôi, chúng ta nghỉ giải lao.',
      'Một pha bóng — à nhầm, một pha ống — đáng để chiếu chậm 10 lần.',
      'Thống kê cho thấy: 100% số lần chạm ống đều dẫn tới Game Over.',
      'Huấn luyện viên đang ôm đầu trên băng ghế chỉ đạo.',
      'Combo x{combo}! Khán giả đứng dậy… rồi ngồi xuống ngay sau đó.',
      'Tỉ số chung cuộc: Ống 1 — Chim 0. Hẹn gặp lại ở lượt về.',
      'Kỷ lục {best} vẫn đứng vững như kiềng ba chân.',
      'Một màn trình diễn mà bình luận viên xin phép… không bình luận.',
      'Nếu đây là chung kết, chúng ta sẽ có loạt sút luân lưu. Tiếc là không.',
      'Pha nhặt {pickups} món đồ thật đẹp mắt — tiếc là ống còn đẹp hơn.',
      'VAR đã kiểm tra: không có lỗi nào ngoài lỗi của bạn.',
    ],
  },
  {
    id: 'mom',
    name: 'Tin Nhắn Của Mẹ',
    icon: '📱',
    tag: '📱 MẸ NHẮN',
    need: 3,
    lines: [
      'Mẹ: Con chơi được {score} điểm hả? Con nhà bác Ba được {best} đấy.',
      'Mẹ: Ngủ sớm đi con, cái ống nó không chạy đi đâu đâu.',
      'Mẹ: Mẹ thấy con vỗ cánh nhiều quá, mỏi tay không con?',
      'Mẹ: Con ơi điện thoại nóng rồi, cất đi ăn cơm.',
      'Mẹ: Thua thì chơi lại, mẹ không trách. Nhưng rửa bát xong đã.',
      'Mẹ: Con chim này giống con hồi nhỏ, cứ lao đầu vào cột.',
      'Mẹ: Mẹ đếm rồi, con nhặt {pickups} món. Tham như bố con.',
      'Mẹ: {rank} là cái gì? Có xin được việc không con?',
      'Mẹ: Thôi con nghỉ tay đi, mẹ gửi con cái video nấu canh chua này.',
      'Mẹ: Sao con không chơi game gì có ích, kiểu… học tiếng Anh?',
      'Mẹ: Còn {gap} điểm nữa là bằng kỷ lục hả? Cố lên con, mẹ tin con. Một chút.',
      'Mẹ: Đã xem ✓✓',
    ],
  },
  {
    id: 'poet',
    name: 'Thi Sĩ Lục Bát',
    icon: '📜',
    tag: '📜 THƠ CÀ KHỊA',
    need: 7,
    lines: [
      'Chim ơi bay chẳng tới trời / Đâm đầu vào ống, cuộc đời còn đâu.',
      'Trăm năm trong cõi người ta / Ống xanh với cánh thật là ghét nhau.',
      'Được {score} điểm thì đã sao / Kỷ lục {best} vẫn cao hơn nhiều.',
      'Vỗ cánh như thể giận ai / Mà ống chẳng giận, vẫn ngồi đợi ta.',
      'Gió đưa cành trúc la đà / Chim bay một đoạn rồi… ra đi liền.',
      'Lên cao thì sợ đụng trần / Xuống thấp lại sợ đất gần chân mây.',
      'Nhặt {pickups} món, lòng tham sao / Ống kia đứng đó cười chào biệt li.',
      'Thua rồi chớ có buồn lâu / Chạm thêm cái nữa, bắt đầu lại thôi.',
      'Ai ơi chớ vội chê chim / Chim tuy bay dở nhưng tim rất bền.',
      'Ngó lên ống, ngó xuống đất / Ngó qua kỷ lục, thật thật buồn ghê.',
      'Combo x{combo} là đây / Rồi tan như khói, như mây cuối chiều.',
    ],
  },
];

export const voicePackById = (id: string): VoicePack | undefined => VOICE_PACKS.find((p) => p.id === id);

/** Xác suất câu thoại ở Game Over lấy từ bộ thưởng (khi đã mở ít nhất 1 bộ đang bật). */
export const VOICE_CHANCE = 0.3;
