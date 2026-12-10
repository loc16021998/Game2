/**
 * Phase 14 — SỰ KIỆN THEO MÙA. Chỉ là dữ liệu: thêm / sửa ngày thoải mái.
 *  - windows: khoảng ngày (tính cả 2 đầu, giờ máy người chơi).
 *      'MM-DD'      → lặp lại mỗi năm (được phép vắt qua năm mới: from '12-20', to '01-05')
 *      'YYYY-MM-DD' → đúng năm đó (Tết âm lịch đổi ngày mỗi năm)
 *  - coinMult: nhân xu mỗi ván trong thời gian sự kiện
 *  - Đồ giới hạn: TRAILS (data/shop.ts) / SKINS (data/skins.ts) có `event: id` → chỉ MUA được khi sự kiện đang diễn ra,
 *    mua rồi thì giữ mãi.
 */
export type Weather = 'snow' | 'petals';
export type PipeDecor = 'snow' | 'ribbon';

export interface DateWindow {
  from: string;
  to: string;
}

export interface SeasonEvent {
  id: string;
  name: string;
  icon: string;
  tagline: string;
  windows: DateWindow[];
  weather: Weather;
  pipeDecor: PipeDecor;
  coinMult: number;
}

export const EVENTS: readonly SeasonEvent[] = [
  {
    id: 'xmas',
    name: 'Giáng Sinh Ống Nước',
    icon: '🎄',
    tagline: 'Tuyết rơi, ống vẫn cứng như thường',
    windows: [{ from: '12-01', to: '12-31' }],
    weather: 'snow',
    pipeDecor: 'snow',
    coinMult: 1.5,
  },
  {
    id: 'tet',
    name: 'Tết Bay Lên',
    icon: '🧧',
    tagline: 'Năm mới vỗ cánh, lì xì bằng xu',
    // ~1 tuần trước tới ~1 tuần sau mùng 1 Tết
    windows: [
      { from: '2027-01-30', to: '2027-02-14' },
      { from: '2028-01-19', to: '2028-02-03' },
      { from: '2029-02-06', to: '2029-02-20' },
      { from: '2030-01-27', to: '2030-02-10' },
    ],
    weather: 'petals',
    pipeDecor: 'ribbon',
    coinMult: 1.5,
  },
];

export const eventById = (id: string | null | undefined): SeasonEvent | null => EVENTS.find((e) => e.id === id) ?? null;
