import type { GameId } from './core/types'
export interface Field { key: string; label: string; min: number; max: number; step?: number; unit?: string; hint?: string }
export interface Meta { id: GameId; title: string; blurb: string; color: string; seats: [number, number]; fields: Field[]; rules: string[] }
export const META: Record<GameId, Meta> = {
  tienlen: {
    id: 'tienlen', title: 'Tiến Lên', blurb: 'Bài lá miền Nam, 2 đến 4 người. Ai hết bài trước thì về nhất.', color: '#1D6E4E', seats: [2, 4],
    fields: [{ key: 'bet', label: 'Mỗi bậc thắng thua', min: 1, max: 500, step: 5, unit: 'xu' }, { key: 'turnSec', label: 'Thời gian mỗi lượt', min: 10, max: 90, step: 5, unit: 'giây' }],
    rules: [
      'Mỗi người 13 lá. Lá lớn dần từ 3 tới A rồi 2 (heo). Cùng số thì so chất: bích nhỏ nhất, rồi chuồn, rô, cơ.',
      'Ván đầu, ai cầm lá nhỏ nhất (thường là 3 bích) đi trước và phải đánh lá đó. Ván sau, người về nhất đi trước.',
      'Đánh lá lẻ, đôi, sám (ba lá), tứ quý, sảnh (3 lá liền trở lên, không có heo) hoặc đôi thông (3 đôi liền trở lên). Người sau phải đánh cùng kiểu, cùng số lá và lớn hơn, hoặc bỏ lượt.',
      'Chặt heo: 3 đôi thông hoặc tứ quý chặt được một heo; 4 đôi thông hoặc tứ quý chặt được đôi heo.',
      'Bỏ lượt thì phải chờ vòng sau. Ai cũng bỏ thì người đánh sau cùng được ra bài mới.',
      'Xu: 4 người thì nhất +3, nhì +1, ba −1, bét −3 bậc; 3 người: +2, 0, −2; 2 người: +2, −2.',
    ],
  },
  xidach: { id: 'xidach', title: 'Xì Dzách', blurb: 'Rút bài sao cho gần 21 nút nhất, đấu với nhà cái.', color: '#7B2CBF', seats: [1, 7], fields: [], rules: [] },
  baicao: { id: 'baicao', title: 'Bài Cào', blurb: 'Ba lá, so nút với nhà cái. Ba tiên là lớn nhất.', color: '#B9500A', seats: [1, 8], fields: [], rules: [] },
  baucua: { id: 'baucua', title: 'Bầu Cua Tôm Cá', blurb: 'Đặt xu lên linh vật, lắc ba hột và chờ kết quả.', color: '#C8102E', seats: [1, 10], fields: [], rules: [] },
  oanquan: { id: 'oanquan', title: 'Ô Ăn Quan', blurb: 'Rải sỏi, ăn ô trống, giành quan. Hai người đấu trí.', color: '#8A5A2B', seats: [2, 2], fields: [], rules: [] },
  cangua: { id: 'cangua', title: 'Cờ Cá Ngựa', blurb: 'Gieo xúc xắc, xuất ngựa, đá ngựa đối thủ, về chuồng trước.', color: '#2160C4', seats: [2, 4], fields: [], rules: [] },
}
export const GAME_ORDER: GameId[] = ['tienlen', 'xidach', 'baicao', 'baucua', 'oanquan', 'cangua']
