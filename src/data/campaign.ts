/**
 * Phase 16: Ải thử thách — 12 màn cố định (cùng chuỗi ống mỗi lần chơi).
 *  - `seed`: chuỗi ống cố định → chơi lại thuộc đường, ai cũng gặp giống nhau.
 *  - `diff`: độ khó bắt đầu (cùng thang điểm với STAGES: 0 / 5 / 12 / 20, tối đa 32 là hết tăng).
 *  - `stars`: số ỐNG cần vượt cho 1 / 2 / 3 sao (nhặt đồ không tính → không "cày" sao bằng tham đồ).
 */
export interface QuestDef {
  id: string;
  name: string;
  icon: string;
  seed: number;
  diff: number;
  stars: readonly [number, number, number];
  /** mô tả ngắn hiện trong danh sách */
  tip: string;
}

export const QUESTS: readonly QuestDef[] = [
  { id: 'q1', name: 'Khởi động', icon: '🐣', seed: 0x51a01, diff: 0, stars: [5, 10, 15], tip: 'Làm quen nhịp vỗ' },
  { id: 'q2', name: 'Gió lên', icon: '🍃', seed: 0x51a02, diff: 3, stars: [6, 12, 18], tip: 'Sắp sang tăng tốc' },
  { id: 'q3', name: 'Tăng tốc', icon: '⚡', seed: 0x51a03, diff: 5, stars: [6, 12, 20], tip: 'Vào thẳng stage 2' },
  { id: 'q4', name: 'Chim lì', icon: '🦤', seed: 0x51a04, diff: 8, stars: [8, 14, 22], tip: 'Ống lắc nhiều hơn' },
  { id: 'q5', name: 'Bẫy đầu tiên', icon: '🪤', seed: 0x51a05, diff: 12, stars: [5, 10, 16], tip: 'Mở màn bằng bẫy tâm lý' },
  { id: 'q6', name: 'Tâm lý chiến', icon: '🧠', seed: 0x51a06, diff: 14, stars: [6, 12, 20], tip: 'Đừng tin ống nào' },
  { id: 'q7', name: 'Ống lắc lư', icon: '🎢', seed: 0x51a07, diff: 17, stars: [8, 15, 24], tip: 'Bền bỉ là thắng' },
  { id: 'q8', name: 'Hỗn loạn', icon: '🌀', seed: 0x51a08, diff: 20, stars: [5, 10, 15], tip: 'Vào thẳng stage cuối' },
  { id: 'q9', name: 'Bão tố', icon: '🌪️', seed: 0x51a09, diff: 24, stars: [6, 12, 18], tip: 'Nhanh và hẹp' },
  { id: 'q10', name: 'Không ngơi nghỉ', icon: '😤', seed: 0x51a0a, diff: 28, stars: [8, 14, 20], tip: 'Gần tốc độ tối đa' },
  { id: 'q11', name: 'Tử thần', icon: '💀', seed: 0x51a0b, diff: 32, stars: [6, 12, 18], tip: 'Khó nhất ngay từ ống đầu' },
  { id: 'q12', name: 'Trùm cuối', icon: '👑', seed: 0x51a0c, diff: 32, stars: [10, 20, 30], tip: 'Ải dài nhất — giữ bình tĩnh' },
];

/** Xu thưởng khi đạt sao LẦN ĐẦU (sao 1 / 2 / 3), và khi đủ 3 sao mọi ải. */
export const QUEST_COINS = { star: [10, 15, 25] as const, allStars: 150 };

export const questById = (id: string): QuestDef | undefined => QUESTS.find((q) => q.id === id);
export const questIndex = (id: string): number => QUESTS.findIndex((q) => q.id === id);
export const MAX_STARS = QUESTS.length * 3;
